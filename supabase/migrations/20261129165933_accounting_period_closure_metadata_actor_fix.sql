BEGIN;

CREATE OR REPLACE FUNCTION private.guard_accounting_period_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
DECLARE
  v_has_entries boolean;
  v_has_posted_entries boolean;
  v_authorized boolean := false;
  v_expected_transition text;
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    v_expected_transition :=
      CASE
        WHEN OLD.status = 'open' AND NEW.status = 'closed' THEN 'close'
        WHEN OLD.status = 'closed' AND NEW.status = 'locked' THEN 'lock'
        ELSE NULL
      END;

    IF v_expected_transition IS NULL THEN
      RAISE EXCEPTION 'Invalid accounting period status transition'
        USING ERRCODE = '55000';
    END IF;

    DELETE FROM private.accounting_period_transition_authorizations a
    WHERE a.backend_pid = pg_backend_pid()
      AND a.transaction_id = txid_current()
      AND a.period_id = OLD.id
      AND a.actor_id = auth.uid()
      AND a.transition = v_expected_transition
    RETURNING true INTO v_authorized;

    IF NOT coalesce(v_authorized,false) THEN
      RAISE EXCEPTION 'Accounting period status can only change through the authorized lifecycle functions'
        USING ERRCODE = '55000';
    END IF;

    IF OLD.status = 'open' AND NEW.status = 'closed' THEN
      IF NEW.closed_at IS NULL OR NEW.closed_by IS DISTINCT FROM auth.uid() THEN
        RAISE EXCEPTION 'Period closure requires authenticated closure metadata'
          USING ERRCODE = '42501';
      END IF;
    ELSIF OLD.status = 'closed' AND NEW.status = 'locked' THEN
      IF NEW.closed_at IS DISTINCT FROM OLD.closed_at
         OR NEW.closed_by IS DISTINCT FROM OLD.closed_by THEN
        RAISE EXCEPTION 'Locking a period cannot rewrite its closure metadata'
          USING ERRCODE = '55000';
      END IF;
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
      SELECT 1
      FROM public.accounting_entries e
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
      SELECT 1
      FROM public.accounting_entries e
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

COMMIT;
