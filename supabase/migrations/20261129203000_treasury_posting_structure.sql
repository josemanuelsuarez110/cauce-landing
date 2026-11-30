begin;

-- =========================================================
-- ESTRUCTURA CONTABLE DE TESORERÍA
-- =========================================================

-- Las cuentas de control no admiten contabilización manual.
alter table public.treasury_movements
  add column counterpart_account_id uuid,
  add column accounting_journal_id uuid,
  add column transfer_id uuid;

alter table public.treasury_transfers
  add column accounting_journal_id uuid;

-- Un asiento puede representar dos patas de una transferencia.
alter table public.treasury_movements
  drop constraint treasury_movements_entry_unique;

alter table public.treasury_movements
  drop constraint treasury_movements_type_check;

alter table public.treasury_movements
  add constraint treasury_movements_type_check
  check (movement_type in (
    'receipt',
    'payment',
    'adjustment_in',
    'adjustment_out',
    'transfer_in',
    'transfer_out'
  ));

alter table public.treasury_movements
  add constraint treasury_movements_counterpart_fkey
  foreign key (
    counterpart_account_id,
    workspace_id,
    business_entity_id
  )
  references public.chart_of_accounts (
    id,
    workspace_id,
    business_entity_id
  )
  on update restrict on delete restrict;

alter table public.treasury_movements
  add constraint treasury_movements_journal_fkey
  foreign key (
    accounting_journal_id,
    workspace_id,
    business_entity_id
  )
  references public.accounting_journals (
    id,
    workspace_id,
    business_entity_id
  )
  on update restrict on delete restrict;

alter table public.treasury_transfers
  add constraint treasury_transfers_journal_fkey
  foreign key (
    accounting_journal_id,
    workspace_id,
    business_entity_id
  )
  references public.accounting_journals (
    id,
    workspace_id,
    business_entity_id
  )
  on update restrict on delete restrict;

alter table public.treasury_movements
  add constraint treasury_movements_transfer_fkey
  foreign key (
    transfer_id,
    workspace_id,
    business_entity_id
  )
  references public.treasury_transfers (
    id,
    workspace_id,
    business_entity_id
  )
  on update restrict on delete restrict;

create index treasury_movements_transfer_idx
  on public.treasury_movements (transfer_id)
  where transfer_id is not null;

create index treasury_movements_counterpart_idx
  on public.treasury_movements (counterpart_account_id);

-- =========================================================
-- PROTECCIÓN DE CUENTAS DE CONTROL
-- =========================================================

create or replace function private.guard_treasury_control_account()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $function$
begin
  if exists (
    select 1
    from public.treasury_accounts t
    where t.chart_account_id = new.id
      and t.workspace_id = new.workspace_id
      and t.business_entity_id = new.business_entity_id
  ) then
    if new.allow_manual_entries
       or not new.is_active
       or new.is_group
       or new.account_type <> 'asset' then
      raise exception 'Treasury control accounts must remain active auxiliary assets with manual posting disabled'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$function$;

revoke all on function private.guard_treasury_control_account()
from public, anon, authenticated, service_role;

create trigger chart_accounts_guard_treasury_control
before update on public.chart_of_accounts
for each row
execute function private.guard_treasury_control_account();

-- Las cuentas de tesorería se registran como no contabilizables manualmente.
create or replace function private.guard_treasury_account()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_currency text;
  v_account public.chart_of_accounts%rowtype;
begin
  select e.functional_currency_code
    into v_currency
  from public.business_entities e
  where e.id = new.business_entity_id
    and e.workspace_id = new.workspace_id;

  if not found or v_currency is distinct from new.currency_code then
    raise exception 'Treasury currency must match the entity functional currency'
      using errcode = '23514';
  end if;

  select a.*
    into v_account
  from public.chart_of_accounts a
  where a.id = new.chart_account_id
    and a.workspace_id = new.workspace_id
    and a.business_entity_id = new.business_entity_id
  for update;

  if not found
     or not v_account.is_active
     or v_account.is_group
     or v_account.account_type <> 'asset'
     or v_account.allow_manual_entries then
    raise exception 'Treasury requires an active auxiliary asset account with manual posting disabled'
      using errcode = '23514';
  end if;

  return new;
end;
$function$;

-- =========================================================
-- VALIDACIÓN DE CONTRAPARTIDAS Y DIARIOS
-- =========================================================

create or replace function private.validate_treasury_posting_references()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $function$
declare
  v_account public.chart_of_accounts%rowtype;
  v_journal public.accounting_journals%rowtype;
  v_treasury public.treasury_accounts%rowtype;
begin
  select * into v_treasury
  from public.treasury_accounts
  where id = new.treasury_account_id
    and workspace_id = new.workspace_id
    and business_entity_id = new.business_entity_id
  for share;

  if not found then
    raise exception 'Treasury account not found'
      using errcode = '23503';
  end if;

  select * into v_account
  from public.chart_of_accounts
  where id = new.counterpart_account_id
    and workspace_id = new.workspace_id
    and business_entity_id = new.business_entity_id
  for share;

  if not found or not v_account.is_active or v_account.is_group then
    raise exception 'Counterpart must be an active auxiliary account'
      using errcode = '23514';
  end if;

  if v_account.id = v_treasury.chart_account_id then
    raise exception 'Counterpart cannot be the treasury control account itself'
      using errcode = '23514';
  end if;

  if not v_account.allow_manual_entries
     and not exists (
       select 1
       from public.treasury_accounts t
       where t.chart_account_id = v_account.id
         and t.workspace_id = new.workspace_id
         and t.business_entity_id = new.business_entity_id
     ) then
    raise exception 'Counterpart account is not available for treasury posting'
      using errcode = '23514';
  end if;

  select * into v_journal
  from public.accounting_journals
  where id = new.accounting_journal_id
    and workspace_id = new.workspace_id
    and business_entity_id = new.business_entity_id
  for share;

  if not found or not v_journal.is_active then
    raise exception 'Treasury accounting journal must be active'
      using errcode = '23514';
  end if;

  if new.movement_type in ('transfer_in', 'transfer_out')
     and new.transfer_id is null then
    raise exception 'Transfer movements require a transfer reference'
      using errcode = '23514';
  end if;

  if new.movement_type not in ('transfer_in', 'transfer_out')
     and new.transfer_id is not null then
    raise exception 'Non-transfer movements cannot reference a transfer'
      using errcode = '23514';
  end if;

  return new;
end;
$function$;

revoke all on function private.validate_treasury_posting_references()
from public, anon, authenticated, service_role;

create trigger treasury_movements_validate_posting_references
before insert or update on public.treasury_movements
for each row
execute function private.validate_treasury_posting_references();

-- =========================================================
-- VALIDACIÓN DEL DIARIO DE TRANSFERENCIAS
-- =========================================================

create or replace function private.validate_treasury_transfer_journal()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $function$
declare
  v_journal public.accounting_journals%rowtype;
begin
  select * into v_journal
  from public.accounting_journals
  where id = new.accounting_journal_id
    and workspace_id = new.workspace_id
    and business_entity_id = new.business_entity_id
  for share;

  if not found or not v_journal.is_active then
    raise exception 'Transfer journal must be active'
      using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' and old.status <> 'draft' then
    raise exception 'Only draft transfers can be modified'
      using errcode = '55000';
  end if;

  if new.status = 'posted' then
    if not exists (
      select 1
      from public.treasury_movements o
      join public.treasury_movements i
        on i.id = new.incoming_movement_id
       and i.workspace_id = new.workspace_id
       and i.business_entity_id = new.business_entity_id
      where o.id = new.outgoing_movement_id
        and o.workspace_id = new.workspace_id
        and o.business_entity_id = new.business_entity_id
        and o.transfer_id = new.id
        and i.transfer_id = new.id
        and o.movement_type = 'transfer_out'
        and i.movement_type = 'transfer_in'
        and o.status = 'posted'
        and i.status = 'posted'
        and o.accounting_entry_id = i.accounting_entry_id
        and o.treasury_account_id = new.source_account_id
        and i.treasury_account_id = new.destination_account_id
        and o.amount = new.amount
        and i.amount = new.amount
        and o.currency_code = new.currency_code
        and i.currency_code = new.currency_code
    ) then
      raise exception 'Transfer requires two posted movements linked to the same accounting entry'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$function$;

revoke all on function private.validate_treasury_transfer_journal()
from public, anon, authenticated, service_role;

create trigger treasury_transfers_validate_journal
before insert or update on public.treasury_transfers
for each row
execute function private.validate_treasury_transfer_journal();

-- =========================================================
-- CONCILIACIÓN: SERIALIZACIÓN DE RESERVAS
-- =========================================================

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
  for update;

  if not found or v_reconciliation.status <> 'draft' then
    raise exception 'Reconciliation is not editable'
      using errcode = '55000';
  end if;

  -- El bloqueo exclusivo serializa todas las reservas del movimiento.
  select * into v_movement
  from public.treasury_movements
  where id = new.treasury_movement_id
    and workspace_id = new.workspace_id
    and business_entity_id = new.business_entity_id
  for update;

  if not found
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

commit;
