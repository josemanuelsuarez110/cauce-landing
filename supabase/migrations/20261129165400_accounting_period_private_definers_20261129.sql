BEGIN;

CREATE OR REPLACE FUNCTION private.close_accounting_period(p_period_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
DECLARE
  v_actor uuid;
  v_period public.accounting_periods%rowtype;
  v_draft_count bigint;
BEGIN
  v_actor := auth.uid();
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  SELECT p.* INTO v_period
  FROM public.accounting_periods p
  WHERE p.id = p_period_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Accounting period not found' USING ERRCODE = 'P0002';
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

REVOKE ALL ON FUNCTION private.close_accounting_period(uuid)
FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION private.close_accounting_period(uuid)
TO authenticated;

CREATE OR REPLACE FUNCTION private.lock_accounting_period(p_period_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
DECLARE
  v_actor uuid;
  v_period public.accounting_periods%rowtype;
  v_draft_count bigint;
BEGIN
  v_actor := auth.uid();
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  SELECT p.* INTO v_period
  FROM public.accounting_periods p
  WHERE p.id = p_period_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Accounting period not found' USING ERRCODE = 'P0002';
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

REVOKE ALL ON FUNCTION private.lock_accounting_period(uuid)
FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION private.lock_accounting_period(uuid)
TO authenticated;

CREATE OR REPLACE FUNCTION public.close_accounting_period(p_period_id uuid)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
  SELECT private.close_accounting_period(p_period_id);
$function$;

REVOKE ALL ON FUNCTION public.close_accounting_period(uuid)
FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.close_accounting_period(uuid)
TO authenticated;

CREATE OR REPLACE FUNCTION public.lock_accounting_period(p_period_id uuid)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
  SELECT private.lock_accounting_period(p_period_id);
$function$;

REVOKE ALL ON FUNCTION public.lock_accounting_period(uuid)
FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.lock_accounting_period(uuid)
TO authenticated;

COMMIT;
