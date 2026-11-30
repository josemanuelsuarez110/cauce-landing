begin;

-- Permisos mínimos para los nuevos datos de contabilización.
grant insert (counterpart_account_id, accounting_journal_id)
  on public.treasury_movements to authenticated;

grant update (counterpart_account_id, accounting_journal_id)
  on public.treasury_movements to authenticated;

grant insert (accounting_journal_id)
  on public.treasury_transfers to authenticated;

grant update (accounting_journal_id)
  on public.treasury_transfers to authenticated;

-- Intervalo del extracto. Se permite NULL en registros antiguos;
-- las nuevas conciliaciones y las que se completen deben tenerlo.
alter table public.treasury_reconciliations
  add column statement_start_date date;

alter table public.treasury_reconciliations
  add constraint treasury_reconciliations_statement_period_check
  check (
    statement_start_date is null
    or statement_start_date <= statement_date
  );

create index treasury_reconciliations_account_period_idx
  on public.treasury_reconciliations (
    treasury_account_id,
    statement_start_date,
    statement_date
  );

-- La fecha inicial es obligatoria para nuevas conciliaciones.
create or replace function private.guard_treasury_reconciliation_period()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $function$
begin
  if tg_op = 'UPDATE' and old.status <> 'draft' then
    raise exception 'Only draft reconciliations can be modified'
      using errcode = '55000';
  end if;

  if new.statement_start_date is null
     or new.statement_start_date > new.statement_date then
    raise exception 'A valid statement start date is required'
      using errcode = '23514';
  end if;

  return new;
end;
$function$;

drop trigger if exists treasury_reconciliations_period_guard
  on public.treasury_reconciliations;

create trigger treasury_reconciliations_period_guard
before insert or update on public.treasury_reconciliations
for each row
execute function private.guard_treasury_reconciliation_period();

-- La fecha inicial también queda disponible en las inserciones autenticadas.
grant insert (statement_start_date)
  on public.treasury_reconciliations to authenticated;

-- El estado no se modifica directamente desde el cliente.
-- La finalización se realiza exclusivamente mediante RPC.
revoke update on public.treasury_reconciliations from authenticated;

grant update (
  treasury_account_id,
  statement_start_date,
  statement_date,
  statement_reference,
  statement_opening_balance,
  statement_closing_balance,
  currency_code,
  notes
) on public.treasury_reconciliations to authenticated;

-- Las partidas se gestionan mediante funciones controladas.
revoke insert, update, delete
  on public.treasury_reconciliation_items from authenticated;

-- RPC: agregar una partida completa a una conciliación.
create or replace function public.add_treasury_reconciliation_item(
  p_reconciliation_id uuid,
  p_movement_id uuid,
  p_matched_amount numeric
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_actor uuid := auth.uid();
  v_reconciliation public.treasury_reconciliations%rowtype;
  v_movement public.treasury_movements%rowtype;
  v_item_id uuid := gen_random_uuid();
begin
  if v_actor is null then
    raise exception 'Authentication required'
      using errcode = '28000';
  end if;

  select * into v_reconciliation
  from public.treasury_reconciliations
  where id = p_reconciliation_id
  for update;

  if not found or v_reconciliation.status <> 'draft' then
    raise exception 'Reconciliation is not editable'
      using errcode = '55000';
  end if;

  if not private.has_workspace_role(
    v_reconciliation.workspace_id,
    array['owner','admin','member']::text[]
  ) then
    raise exception 'Insufficient workspace permissions'
      using errcode = '42501';
  end if;

  if v_reconciliation.statement_start_date is null then
    raise exception 'Reconciliation requires a statement start date'
      using errcode = '23514';
  end if;

  select * into v_movement
  from public.treasury_movements
  where id = p_movement_id
    and workspace_id = v_reconciliation.workspace_id
    and business_entity_id = v_reconciliation.business_entity_id
  for update;

  if not found
     or v_movement.status <> 'posted'
     or v_movement.treasury_account_id <> v_reconciliation.treasury_account_id
     or v_movement.currency_code <> v_reconciliation.currency_code
     or v_movement.movement_date < v_reconciliation.statement_start_date
     or v_movement.movement_date > v_reconciliation.statement_date then
    raise exception 'Movement is outside the reconciliation scope'
      using errcode = '23514';
  end if;

  if p_matched_amount is null
     or p_matched_amount <= 0
     or p_matched_amount <> v_movement.amount then
    raise exception 'A reconciliation item must match the full movement amount'
      using errcode = '23514';
  end if;

  insert into public.treasury_reconciliation_items (
    id,
    workspace_id,
    business_entity_id,
    reconciliation_id,
    treasury_movement_id,
    matched_amount
  )
  values (
    v_item_id,
    v_reconciliation.workspace_id,
    v_reconciliation.business_entity_id,
    v_reconciliation.id,
    v_movement.id,
    p_matched_amount
  );

  return v_item_id;
end;
$function$;

-- RPC: retirar una partida mientras la conciliación siga en borrador.
create or replace function public.remove_treasury_reconciliation_item(
  p_reconciliation_id uuid,
  p_item_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_actor uuid := auth.uid();
  v_reconciliation public.treasury_reconciliations%rowtype;
  v_deleted uuid;
begin
  if v_actor is null then
    raise exception 'Authentication required'
      using errcode = '28000';
  end if;

  select * into v_reconciliation
  from public.treasury_reconciliations
  where id = p_reconciliation_id
  for update;

  if not found or v_reconciliation.status <> 'draft' then
    raise exception 'Reconciliation is not editable'
      using errcode = '55000';
  end if;

  if not private.has_workspace_role(
    v_reconciliation.workspace_id,
    array['owner','admin','member']::text[]
  ) then
    raise exception 'Insufficient workspace permissions'
      using errcode = '42501';
  end if;

  delete from public.treasury_reconciliation_items
  where id = p_item_id
    and reconciliation_id = v_reconciliation.id
    and workspace_id = v_reconciliation.workspace_id
    and business_entity_id = v_reconciliation.business_entity_id
  returning id into v_deleted;

  return v_deleted is not null;
end;
$function$;

-- RPC: completar solo cuando las partidas cuadran exactamente
-- con el saldo final del extracto.
create or replace function public.complete_treasury_reconciliation(
  p_reconciliation_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_actor uuid := auth.uid();
  v_reconciliation public.treasury_reconciliations%rowtype;
  v_invalid bigint;
  v_unmatched bigint;
  v_signed_movements numeric(20,6);
  v_expected_closing numeric(20,6);
begin
  if v_actor is null then
    raise exception 'Authentication required'
      using errcode = '28000';
  end if;

  select * into v_reconciliation
  from public.treasury_reconciliations
  where id = p_reconciliation_id
  for update;

  if not found or v_reconciliation.status <> 'draft' then
    raise exception 'Reconciliation is not available for completion'
      using errcode = '55000';
  end if;

  if not private.has_workspace_role(
    v_reconciliation.workspace_id,
    array['owner','admin','member']::text[]
  ) then
    raise exception 'Insufficient workspace permissions'
      using errcode = '42501';
  end if;

  if v_reconciliation.statement_start_date is null
     or v_reconciliation.statement_start_date > v_reconciliation.statement_date then
    raise exception 'A valid statement period is required'
      using errcode = '23514';
  end if;

  -- Serializa la conciliación con las operaciones de esta cuenta.
  perform 1
  from public.treasury_accounts
  where id = v_reconciliation.treasury_account_id
    and workspace_id = v_reconciliation.workspace_id
    and business_entity_id = v_reconciliation.business_entity_id
  for update;

  if not found then
    raise exception 'Treasury account not found'
      using errcode = '23503';
  end if;

  -- No se admiten partidas parciales ni movimientos fuera del intervalo.
  select count(*)
    into v_invalid
  from public.treasury_reconciliation_items i
  join public.treasury_movements m
    on m.id = i.treasury_movement_id
   and m.workspace_id = i.workspace_id
   and m.business_entity_id = i.business_entity_id
  where i.reconciliation_id = v_reconciliation.id
    and (
      m.status <> 'posted'
      or m.treasury_account_id <> v_reconciliation.treasury_account_id
      or m.currency_code <> v_reconciliation.currency_code
      or m.movement_date < v_reconciliation.statement_start_date
      or m.movement_date > v_reconciliation.statement_date
      or i.matched_amount <> m.amount
    );

  if v_invalid > 0 then
    raise exception 'Reconciliation contains invalid or partial items'
      using errcode = '23514';
  end if;

  -- Todo movimiento contabilizado del intervalo debe estar conciliado.
  select count(*)
    into v_unmatched
  from public.treasury_movements m
  where m.workspace_id = v_reconciliation.workspace_id
    and m.business_entity_id = v_reconciliation.business_entity_id
    and m.treasury_account_id = v_reconciliation.treasury_account_id
    and m.currency_code = v_reconciliation.currency_code
    and m.status = 'posted'
    and m.movement_date between
      v_reconciliation.statement_start_date
      and v_reconciliation.statement_date
    and not exists (
      select 1
      from public.treasury_reconciliation_items i
      where i.reconciliation_id = v_reconciliation.id
        and i.treasury_movement_id = m.id
        and i.workspace_id = m.workspace_id
        and i.business_entity_id = m.business_entity_id
    );

  if v_unmatched > 0 then
    raise exception
      'Reconciliation has % posted movements not matched',
      v_unmatched
      using errcode = '23514';
  end if;

  select coalesce(
    sum(
      case
        when m.movement_type in (
          'receipt',
          'adjustment_in',
          'transfer_in'
        ) then i.matched_amount
        when m.movement_type in (
          'payment',
          'adjustment_out',
          'transfer_out'
        ) then -i.matched_amount
        else null
      end
    ),
    0
  )
  into v_signed_movements
  from public.treasury_reconciliation_items i
  join public.treasury_movements m
    on m.id = i.treasury_movement_id
   and m.workspace_id = i.workspace_id
   and m.business_entity_id = i.business_entity_id
  where i.reconciliation_id = v_reconciliation.id;

  v_expected_closing :=
    v_reconciliation.statement_opening_balance + v_signed_movements;

  if v_expected_closing <> v_reconciliation.statement_closing_balance then
    raise exception
      'Reconciliation does not balance: expected %, statement %',
      v_expected_closing,
      v_reconciliation.statement_closing_balance
      using errcode = '23514';
  end if;

  update public.treasury_reconciliations
  set status = 'completed'
  where id = v_reconciliation.id
    and workspace_id = v_reconciliation.workspace_id
    and business_entity_id = v_reconciliation.business_entity_id
    and status = 'draft';

  if not found then
    raise exception 'Reconciliation state changed unexpectedly'
      using errcode = '40001';
  end if;

  return true;
end;
$function$;

-- Acceso exclusivo a las operaciones controladas.
revoke all on function public.add_treasury_reconciliation_item(uuid,uuid,numeric)
  from public, anon;

revoke all on function public.remove_treasury_reconciliation_item(uuid,uuid)
  from public, anon;

revoke all on function public.complete_treasury_reconciliation(uuid)
  from public, anon;

grant execute on function public.add_treasury_reconciliation_item(uuid,uuid,numeric)
  to authenticated;

grant execute on function public.remove_treasury_reconciliation_item(uuid,uuid)
  to authenticated;

grant execute on function public.complete_treasury_reconciliation(uuid)
  to authenticated;

commit;
