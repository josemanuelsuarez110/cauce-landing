CREATE OR REPLACE FUNCTION private.guard_accounting_period_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, private, auth
AS $function$
DECLARE
  v_transition text;
  v_has_entries boolean;
  v_has_posted_entries boolean;
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    v_transition := current_setting('cauce.period_transition', true);

    IF NOT (
      (OLD.status = 'open' AND NEW.status = 'closed' AND v_transition = 'close')
      OR
      (OLD.status = 'closed' AND NEW.status = 'locked' AND v_transition = 'lock')
    ) THEN
      RAISE EXCEPTION 'Invalid accounting period status transition'
        USING ERRCODE = '55000';
    END IF;

    IF NEW.closed_at IS NULL
       OR NEW.closed_by IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Period transition requires authenticated closure metadata'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.status = 'closed'
       AND (
         NEW.closed_at IS DISTINCT FROM OLD.closed_at
         OR NEW.closed_by IS DISTINCT FROM OLD.closed_by
       ) THEN
      RAISE EXCEPTION 'Locking a period cannot rewrite its closure metadata'
        USING ERRCODE = '55000';
    END IF;
  ELSIF OLD.status IN ('closed', 'locked')
        AND (
          NEW.closed_at IS DISTINCT FROM OLD.closed_at
          OR NEW.closed_by IS DISTINCT FROM OLD.closed_by
        ) THEN
    RAISE EXCEPTION 'Closed period metadata is immutable'
      USING ERRCODE = '55000';
  END IF;

  IF (
    NEW.start_date IS DISTINCT FROM OLD.start_date
    OR NEW.end_date IS DISTINCT FROM OLD.end_date
  ) THEN
    SELECT EXISTS (
      SELECT 1 FROM public.accounting_entries e
      WHERE e.accounting_period_id = OLD.id
        AND e.workspace_id = OLD.workspace_id
        AND e.business_entity_id = OLD.business_entity_id
    ) INTO v_has_entries;

    IF v_has_entries THEN
      RAISE EXCEPTION 'Period dates cannot change after accounting entries exist'
        USING ERRCODE = '55000';
    END IF;
  END IF;

  IF (
    NEW.period_code IS DISTINCT FROM OLD.period_code
    OR NEW.period_name IS DISTINCT FROM OLD.period_name
  ) THEN
    SELECT EXISTS (
      SELECT 1 FROM public.accounting_entries e
      WHERE e.accounting_period_id = OLD.id
        AND e.workspace_id = OLD.workspace_id
        AND e.business_entity_id = OLD.business_entity_id
        AND e.status = 'posted'
    ) INTO v_has_posted_entries;

    IF v_has_posted_entries THEN
      RAISE EXCEPTION 'Period code and name are immutable after entries are posted'
        USING ERRCODE = '55000';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.guard_accounting_period_lifecycle()
FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER accounting_periods_guard_lifecycle
BEFORE UPDATE ON public.accounting_periods
FOR EACH ROW
EXECUTE FUNCTION private.guard_accounting_period_lifecycle();


CREATE OR REPLACE FUNCTION private.guard_accounting_journal_posted_references()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, private
AS $function$
BEGIN
  IF (
    NEW.journal_code IS DISTINCT FROM OLD.journal_code
    OR NEW.journal_name IS DISTINCT FROM OLD.journal_name
    OR NEW.journal_type IS DISTINCT FROM OLD.journal_type
  ) AND EXISTS (
    SELECT 1 FROM public.accounting_entries e
    WHERE e.accounting_journal_id = OLD.id
      AND e.workspace_id = OLD.workspace_id
      AND e.business_entity_id = OLD.business_entity_id
      AND e.status = 'posted'
  ) THEN
    RAISE EXCEPTION 'Journal code, name and type cannot change after posted entries reference the journal'
      USING ERRCODE = '55000';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.guard_accounting_journal_posted_references()
FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER accounting_journals_guard_posted_references
BEFORE UPDATE ON public.accounting_journals
FOR EACH ROW
EXECUTE FUNCTION private.guard_accounting_journal_posted_references();


CREATE OR REPLACE FUNCTION private.guard_chart_account_posted_references()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, private
AS $function$
BEGIN
  IF (
    NEW.account_code IS DISTINCT FROM OLD.account_code
    OR NEW.account_name IS DISTINCT FROM OLD.account_name
    OR NEW.account_type IS DISTINCT FROM OLD.account_type
    OR NEW.normal_balance IS DISTINCT FROM OLD.normal_balance
    OR NEW.parent_account_id IS DISTINCT FROM OLD.parent_account_id
    OR NEW.is_group IS DISTINCT FROM OLD.is_group
    OR NEW.allow_manual_entries IS DISTINCT FROM OLD.allow_manual_entries
  ) AND EXISTS (
    SELECT 1
    FROM public.accounting_entry_lines l
    JOIN public.accounting_entries e
      ON e.id = l.accounting_entry_id
     AND e.workspace_id = l.workspace_id
     AND e.business_entity_id = l.business_entity_id
    WHERE l.account_id = OLD.id
      AND l.workspace_id = OLD.workspace_id
      AND l.business_entity_id = OLD.business_entity_id
      AND e.status = 'posted'
  ) THEN
    RAISE EXCEPTION 'Account classification and identity cannot change after posted entries reference the account'
      USING ERRCODE = '55000';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.guard_chart_account_posted_references()
FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER chart_of_accounts_guard_posted_references
BEFORE UPDATE ON public.chart_of_accounts
FOR EACH ROW
EXECUTE FUNCTION private.guard_chart_account_posted_references();


CREATE OR REPLACE FUNCTION public.close_accounting_period(p_period_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth
AS $function$
DECLARE
  v_actor uuid;
  v_period public.accounting_periods%rowtype;
  v_draft_count bigint;
BEGIN
  v_actor := auth.uid();

  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '28000';
  END IF;

  SELECT p.* INTO v_period
  FROM public.accounting_periods p
  WHERE p.id = p_period_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Accounting period not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT private.has_workspace_role(
    v_period.workspace_id, ARRAY['owner','admin']::text[]
  ) THEN
    RAISE EXCEPTION 'Only workspace owners or admins can close accounting periods'
      USING ERRCODE = '42501';
  END IF;

  IF v_period.status <> 'open' THEN
    RAISE EXCEPTION 'Only open accounting periods can be closed'
      USING ERRCODE = '55000';
  END IF;

  SELECT count(*) INTO v_draft_count
  FROM public.accounting_entries e
  WHERE e.accounting_period_id = v_period.id
    AND e.workspace_id = v_period.workspace_id
    AND e.business_entity_id = v_period.business_entity_id
    AND e.status = 'draft';

  IF v_draft_count > 0 THEN
    RAISE EXCEPTION 'Cannot close period while draft accounting entries remain'
      USING ERRCODE = '55000',
            DETAIL = format('Draft entries remaining: %s', v_draft_count);
  END IF;

  PERFORM set_config('cauce.period_transition', 'close', true);

  UPDATE public.accounting_periods
  SET status = 'closed',
      closed_at = clock_timestamp(),
      closed_by = v_actor
  WHERE id = v_period.id
    AND workspace_id = v_period.workspace_id
    AND business_entity_id = v_period.business_entity_id;

  PERFORM set_config('cauce.period_transition', '', true);

  RETURN v_period.id;
END;
$function$;

REVOKE ALL ON FUNCTION public.close_accounting_period(uuid)
FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.close_accounting_period(uuid)
TO authenticated;


CREATE OR REPLACE FUNCTION public.lock_accounting_period(p_period_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth
AS $function$
DECLARE
  v_actor uuid;
  v_period public.accounting_periods%rowtype;
  v_draft_count bigint;
BEGIN
  v_actor := auth.uid();

  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '28000';
  END IF;

  SELECT p.* INTO v_period
  FROM public.accounting_periods p
  WHERE p.id = p_period_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Accounting period not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT private.has_workspace_role(
    v_period.workspace_id, ARRAY['owner','admin']::text[]
  ) THEN
    RAISE EXCEPTION 'Only workspace owners or admins can lock accounting periods'
      USING ERRCODE = '42501';
  END IF;

  IF v_period.status <> 'closed' THEN
    RAISE EXCEPTION 'Only closed accounting periods can be locked'
      USING ERRCODE = '55000';
  END IF;

  SELECT count(*) INTO v_draft_count
  FROM public.accounting_entries e
  WHERE e.accounting_period_id = v_period.id
    AND e.workspace_id = v_period.workspace_id
    AND e.business_entity_id = v_period.business_entity_id
    AND e.status = 'draft';

  IF v_draft_count > 0 THEN
    RAISE EXCEPTION 'Cannot lock period while draft accounting entries remain'
      USING ERRCODE = '55000',
            DETAIL = format('Draft entries remaining: %s', v_draft_count);
  END IF;

  PERFORM set_config('cauce.period_transition', 'lock', true);

  UPDATE public.accounting_periods
  SET status = 'locked'
  WHERE id = v_period.id
    AND workspace_id = v_period.workspace_id
    AND business_entity_id = v_period.business_entity_id;

  PERFORM set_config('cauce.period_transition', '', true);

  RETURN v_period.id;
END;
$function$;

REVOKE ALL ON FUNCTION public.lock_accounting_period(uuid)
FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.lock_accounting_period(uuid)
TO authenticated;

COMMENT ON FUNCTION public.close_accounting_period(uuid) IS
'Closes an open accounting period for an owner/admin only when no draft entries remain. Closure is irreversible through the public API.';
COMMENT ON FUNCTION public.lock_accounting_period(uuid) IS
'Locks a previously closed accounting period for an owner/admin. Locking is irreversible through the public API.';
