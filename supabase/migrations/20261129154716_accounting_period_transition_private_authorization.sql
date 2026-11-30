CREATE TABLE private.accounting_period_transition_authorizations (
  backend_pid integer NOT NULL,
  transaction_id bigint NOT NULL,
  period_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  transition text NOT NULL CHECK (transition IN ('close','lock')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (backend_pid, transaction_id, period_id)
);

REVOKE ALL ON TABLE private.accounting_period_transition_authorizations
FROM PUBLIC, anon, authenticated, service_role;


CREATE OR REPLACE FUNCTION private.guard_accounting_period_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth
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

    IF NEW.closed_at IS NULL OR NEW.closed_by IS DISTINCT FROM auth.uid() THEN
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

  IF NOT private.has_workspace_role(v_period.workspace_id, ARRAY['owner','admin']::text[]) THEN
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

  INSERT INTO private.accounting_period_transition_authorizations
    (backend_pid,transaction_id,period_id,actor_id,transition)
  VALUES
    (pg_backend_pid(),txid_current(),v_period.id,v_actor,'close');

  UPDATE public.accounting_periods
  SET status='closed',closed_at=clock_timestamp(),closed_by=v_actor
  WHERE id=v_period.id
    AND workspace_id=v_period.workspace_id
    AND business_entity_id=v_period.business_entity_id;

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

  IF NOT private.has_workspace_role(v_period.workspace_id, ARRAY['owner','admin']::text[]) THEN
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

  INSERT INTO private.accounting_period_transition_authorizations
    (backend_pid,transaction_id,period_id,actor_id,transition)
  VALUES
    (pg_backend_pid(),txid_current(),v_period.id,v_actor,'lock');

  UPDATE public.accounting_periods
  SET status='locked'
  WHERE id=v_period.id
    AND workspace_id=v_period.workspace_id
    AND business_entity_id=v_period.business_entity_id;

  RETURN v_period.id;
END;
$function$;

REVOKE ALL ON FUNCTION public.lock_accounting_period(uuid)
FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.lock_accounting_period(uuid)
TO authenticated;
