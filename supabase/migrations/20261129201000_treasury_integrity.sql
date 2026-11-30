begin;

-- Valida movimientos contra la cuenta, moneda funcional y período.
create or replace function private.validate_treasury_movement()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $function$
declare
  v_account public.treasury_accounts%rowtype;
  v_period public.accounting_periods%rowtype;
begin
  select * into v_account
  from public.treasury_accounts
  where id = new.treasury_account_id
    and workspace_id = new.workspace_id
    and business_entity_id = new.business_entity_id
  for share;

  if not found or not v_account.is_active then
    raise exception 'Treasury account is unavailable'
      using errcode = '23514';
  end if;

  if new.currency_code is distinct from v_account.currency_code then
    raise exception 'Movement currency does not match treasury account'
      using errcode = '23514';
  end if;

  select * into v_period
  from public.accounting_periods
  where id = new.accounting_period_id
    and workspace_id = new.workspace_id
    and business_entity_id = new.business_entity_id
  for share;

  if not found
     or v_period.status <> 'open'
     or new.movement_date not between v_period.start_date and v_period.end_date then
    raise exception 'Movement period is not open or date is outside period'
      using errcode = '55000';
  end if;

  if tg_op = 'UPDATE'
     and old.status <> 'draft' then
    raise exception 'Only draft treasury movements can be modified'
      using errcode = '55000';
  end if;

  return new;
end;
$function$;

revoke all on function private.validate_treasury_movement()
from public, anon, authenticated, service_role;

create trigger treasury_movements_validate
before insert or update on public.treasury_movements
for each row execute function private.validate_treasury_movement();

-- Valida que las dos cuentas de una transferencia pertenezcan
-- a la misma entidad, estén activas y utilicen la misma moneda.
create or replace function private.validate_treasury_transfer()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $function$
declare
  v_source public.treasury_accounts%rowtype;
  v_destination public.treasury_accounts%rowtype;
  v_period public.accounting_periods%rowtype;
begin
  select * into v_source
  from public.treasury_accounts
  where id = new.source_account_id
    and workspace_id = new.workspace_id
    and business_entity_id = new.business_entity_id
  for share;

  select * into v_destination
  from public.treasury_accounts
  where id = new.destination_account_id
    and workspace_id = new.workspace_id
    and business_entity_id = new.business_entity_id
  for share;

  if not found or v_source.id is null or v_destination.id is null
     or not v_source.is_active or not v_destination.is_active then
    raise exception 'Transfer accounts must exist and be active'
      using errcode = '23514';
  end if;

  if v_source.currency_code is distinct from v_destination.currency_code
     or new.currency_code is distinct from v_source.currency_code then
    raise exception 'Transfer accounts must use the same currency'
      using errcode = '23514';
  end if;

  select * into v_period
  from public.accounting_periods
  where id = new.accounting_period_id
    and workspace_id = new.workspace_id
    and business_entity_id = new.business_entity_id
  for share;

  if not found
     or v_period.status <> 'open'
     or new.transfer_date not between v_period.start_date and v_period.end_date then
    raise exception 'Transfer period is not open or date is outside period'
      using errcode = '55000';
  end if;

  if tg_op = 'UPDATE' and old.status <> 'draft' then
    raise exception 'Only draft treasury transfers can be modified'
      using errcode = '55000';
  end if;

  return new;
end;
$function$;

revoke all on function private.validate_treasury_transfer()
from public, anon, authenticated, service_role;

create trigger treasury_transfers_validate
before insert or update on public.treasury_transfers
for each row execute function private.validate_treasury_transfer();

-- Valida moneda y cuenta de cada conciliación.
create or replace function private.validate_treasury_reconciliation()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $function$
declare
  v_account public.treasury_accounts%rowtype;
begin
  select * into v_account
  from public.treasury_accounts
  where id = new.treasury_account_id
    and workspace_id = new.workspace_id
    and business_entity_id = new.business_entity_id
  for share;

  if not found
     or new.currency_code is distinct from v_account.currency_code then
    raise exception 'Reconciliation account or currency is invalid'
      using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' and old.status <> 'draft' then
    raise exception 'Only draft reconciliations can be modified'
      using errcode = '55000';
  end if;

  return new;
end;
$function$;

revoke all on function private.validate_treasury_reconciliation()
from public, anon, authenticated, service_role;

create trigger treasury_reconciliations_validate
before insert or update on public.treasury_reconciliations
for each row execute function private.validate_treasury_reconciliation();

-- Los elementos conciliados deben corresponder a movimientos contabilizados
-- de la misma cuenta y no superar el importe del movimiento.
create or replace function private.validate_treasury_reconciliation_item()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $function$
declare
  v_reconciliation public.treasury_reconciliations%rowtype;
  v_movement public.treasury_movements%rowtype;
  v_existing numeric(20,6);
begin
  select * into v_reconciliation
  from public.treasury_reconciliations
  where id = new.reconciliation_id
    and workspace_id = new.workspace_id
    and business_entity_id = new.business_entity_id
  for share;

  select * into v_movement
  from public.treasury_movements
  where id = new.treasury_movement_id
    and workspace_id = new.workspace_id
    and business_entity_id = new.business_entity_id
  for share;

  if not found
     or v_reconciliation.id is null
     or v_movement.id is null
     or v_reconciliation.status <> 'draft'
     or v_movement.status <> 'posted'
     or v_reconciliation.treasury_account_id <> v_movement.treasury_account_id
     or v_reconciliation.currency_code <> v_movement.currency_code
     or v_movement.movement_date > v_reconciliation.statement_date then
    raise exception 'Reconciliation item does not match a posted movement'
      using errcode = '23514';
  end if;

  select coalesce(sum(i.matched_amount), 0)
    into v_existing
  from public.treasury_reconciliation_items i
  where i.treasury_movement_id = new.treasury_movement_id
    and i.id is distinct from new.id;

  if v_existing + new.matched_amount > v_movement.amount then
    raise exception 'Reconciled amount exceeds movement amount'
      using errcode = '23514';
  end if;

  return new;
end;
$function$;

revoke all on function private.validate_treasury_reconciliation_item()
from public, anon, authenticated, service_role;

create trigger treasury_reconciliation_items_validate
before insert or update on public.treasury_reconciliation_items
for each row execute function private.validate_treasury_reconciliation_item();

commit;
