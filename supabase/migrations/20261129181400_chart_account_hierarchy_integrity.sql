-- CAUCE: integridad jerárquica del catálogo de cuentas.
-- Migración local consolidada. No modifica ni reemplaza el trigger de referencias
-- contabilizadas creado en 20261129154455.

BEGIN;

-- Verificación previa: no instalar las reglas sobre una jerarquía ya inconsistente.
DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.chart_of_accounts child
    JOIN public.chart_of_accounts parent
      ON parent.id = child.parent_account_id
     AND parent.workspace_id = child.workspace_id
     AND parent.business_entity_id = child.business_entity_id
    WHERE NOT parent.is_group
       OR NOT parent.is_active
       OR parent.account_type IS DISTINCT FROM child.account_type
  ) THEN
    RAISE EXCEPTION
      'Cannot install chart hierarchy integrity: existing parent/child relationships are inconsistent';
  END IF;

  IF EXISTS (
    WITH RECURSIVE walk(start_id, current_id, parent_id, path, cycle) AS (
      SELECT id, id, parent_account_id, ARRAY[id]::uuid[], false
      FROM public.chart_of_accounts
      UNION ALL
      SELECT w.start_id,
             parent.id,
             parent.parent_account_id,
             w.path || parent.id,
             parent.id = ANY(w.path)
      FROM walk w
      JOIN public.chart_of_accounts parent
        ON parent.id = w.parent_id
      WHERE w.parent_id IS NOT NULL
        AND NOT w.cycle
    )
    SELECT 1 FROM walk WHERE cycle
  ) THEN
    RAISE EXCEPTION
      'Cannot install chart hierarchy integrity: an existing hierarchy cycle was found';
  END IF;
END;
$preflight$;

-- Serializa escrituras estructurales antes de adquirir bloqueos de filas.
-- El bloqueo es transaccional y global al catálogo: es una decisión conservadora
-- para evitar carreras entre altas, cambios de padre, clasificación y activación.
-- No bloquea la contabilización, que solo toma bloqueos FOR SHARE sobre cuentas.
CREATE OR REPLACE FUNCTION private.lock_chart_account_hierarchy_writes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $function$
BEGIN
  PERFORM pg_advisory_xact_lock(20261129, 181400);
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION private.lock_chart_account_hierarchy_writes()
FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS chart_of_accounts_hierarchy_write_lock
ON public.chart_of_accounts;

CREATE TRIGGER chart_of_accounts_hierarchy_write_lock
BEFORE INSERT OR DELETE OR UPDATE OF
  parent_account_id, account_type, is_group, is_active
ON public.chart_of_accounts
FOR EACH STATEMENT
EXECUTE FUNCTION private.lock_chart_account_hierarchy_writes();


CREATE OR REPLACE FUNCTION private.guard_chart_account_hierarchy()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $function$
DECLARE
  v_parent public.chart_of_accounts%ROWTYPE;
  v_cycle boolean := false;
  v_has_descendants boolean := false;
BEGIN
  IF NEW.parent_account_id IS NOT NULL THEN
    SELECT *
      INTO v_parent
    FROM public.chart_of_accounts
    WHERE id = NEW.parent_account_id
      AND workspace_id = NEW.workspace_id
      AND business_entity_id = NEW.business_entity_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Parent account does not exist in the same entity'
        USING ERRCODE = '23503';
    END IF;

    IF NOT v_parent.is_group THEN
      RAISE EXCEPTION 'Parent account must be a group account'
        USING ERRCODE = '23514';
    END IF;

    IF NOT v_parent.is_active THEN
      RAISE EXCEPTION 'Parent account must be active'
        USING ERRCODE = '23514';
    END IF;

    IF v_parent.account_type IS DISTINCT FROM NEW.account_type THEN
      RAISE EXCEPTION 'Parent and child accounts must have the same account type'
        USING ERRCODE = '23514';
    END IF;

    IF TG_OP = 'UPDATE'
       AND NEW.parent_account_id IS DISTINCT FROM OLD.parent_account_id THEN
      WITH RECURSIVE ancestors(id, parent_account_id) AS (
        SELECT id, parent_account_id
        FROM public.chart_of_accounts
        WHERE id = NEW.parent_account_id
          AND workspace_id = NEW.workspace_id
          AND business_entity_id = NEW.business_entity_id

        UNION

        SELECT parent.id, parent.parent_account_id
        FROM public.chart_of_accounts parent
        JOIN ancestors ancestor
          ON parent.id = ancestor.parent_account_id
        WHERE parent.workspace_id = NEW.workspace_id
          AND parent.business_entity_id = NEW.business_entity_id
      )
      SELECT EXISTS (
        SELECT 1 FROM ancestors WHERE id = NEW.id
      )
      INTO v_cycle;

      IF v_cycle THEN
        RAISE EXCEPTION 'Account hierarchy cannot contain cycles'
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.account_type IS DISTINCT FROM OLD.account_type THEN
      WITH RECURSIVE descendants(id, account_type) AS (
        SELECT id, account_type
        FROM public.chart_of_accounts
        WHERE parent_account_id = OLD.id
          AND workspace_id = OLD.workspace_id
          AND business_entity_id = OLD.business_entity_id

        UNION

        SELECT child.id, child.account_type
        FROM public.chart_of_accounts child
        JOIN descendants parent
          ON child.parent_account_id = parent.id
        WHERE child.workspace_id = OLD.workspace_id
          AND child.business_entity_id = OLD.business_entity_id
      )
      SELECT EXISTS (
        SELECT 1
        FROM descendants
        WHERE account_type IS DISTINCT FROM NEW.account_type
      )
      INTO v_has_descendants;

      IF v_has_descendants THEN
        RAISE EXCEPTION 'Parent account type must match all descendant accounts'
          USING ERRCODE = '23514';
      END IF;
    END IF;

    IF OLD.is_group AND NOT NEW.is_group THEN
      WITH RECURSIVE descendants(id) AS (
        SELECT id
        FROM public.chart_of_accounts
        WHERE parent_account_id = OLD.id
          AND workspace_id = OLD.workspace_id
          AND business_entity_id = OLD.business_entity_id

        UNION

        SELECT child.id
        FROM public.chart_of_accounts child
        JOIN descendants parent
          ON child.parent_account_id = parent.id
        WHERE child.workspace_id = OLD.workspace_id
          AND child.business_entity_id = OLD.business_entity_id
      )
      SELECT EXISTS (SELECT 1 FROM descendants)
      INTO v_has_descendants;

      IF v_has_descendants THEN
        RAISE EXCEPTION 'An account with descendants must remain a group account'
          USING ERRCODE = '23514';
      END IF;
    END IF;

    IF OLD.is_active AND NOT NEW.is_active THEN
      WITH RECURSIVE descendants(id, is_active) AS (
        SELECT id, is_active
        FROM public.chart_of_accounts
        WHERE parent_account_id = OLD.id
          AND workspace_id = OLD.workspace_id
          AND business_entity_id = OLD.business_entity_id

        UNION

        SELECT child.id, child.is_active
        FROM public.chart_of_accounts child
        JOIN descendants parent
          ON child.parent_account_id = parent.id
        WHERE child.workspace_id = OLD.workspace_id
          AND child.business_entity_id = OLD.business_entity_id
      )
      SELECT EXISTS (
        SELECT 1 FROM descendants WHERE is_active
      )
      INTO v_has_descendants;

      IF v_has_descendants THEN
        RAISE EXCEPTION 'Deactivate active descendant accounts before their parent'
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.guard_chart_account_hierarchy()
FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS chart_of_accounts_guard_hierarchy
ON public.chart_of_accounts;

CREATE TRIGGER chart_of_accounts_guard_hierarchy
BEFORE INSERT OR UPDATE ON public.chart_of_accounts
FOR EACH ROW
EXECUTE FUNCTION private.guard_chart_account_hierarchy();

COMMIT;
