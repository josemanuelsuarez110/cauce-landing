begin;

-- Un movimiento solo puede pertenecer a una conciliación.
-- Si existen duplicados previos, el índice fallará y deberá resolverse
-- la inconsistencia antes de aplicar esta migración.
create unique index treasury_reconciliation_items_movement_global_uidx
  on public.treasury_reconciliation_items (treasury_movement_id);

-- Evita contabilizar movimientos posteriores dentro de intervalos
-- que ya fueron conciliados.
create or replace function private.guard_treasury_movement_after_reconciliation()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
begin
  if new.status = 'posted'
     and (tg_op = 'INSERT' or old.status is distinct from 'posted') then

    perform 1
    from public.treasury_accounts a
    where a.id = new.treasury_account_id
      and a.workspace_id = new.workspace_id
      and a.business_entity_id = new.business_entity_id
    for update;

    if not found then
      raise exception 'Treasury account not found'
        using errcode = '23503';
    end if;

    if exists (
      select 1
      from public.treasury_reconciliations r
      where r.workspace_id = new.workspace_id
        and r.business_entity_id = new.business_entity_id
        and r.treasury_account_id = new.treasury_account_id
        and r.status = 'completed'
        and new.movement_date between
          r.statement_start_date and r.statement_date
    ) then
      raise exception 'Movement date belongs to a completed reconciliation'
        using errcode = '55000';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists treasury_movements_completed_reconciliation_guard
  on public.treasury_movements;

create trigger treasury_movements_completed_reconciliation_guard
before insert or update of status on public.treasury_movements
for each row
execute function private.guard_treasury_movement_after_reconciliation();

revoke all on function private.guard_treasury_movement_after_reconciliation()
  from public, anon, authenticated;

commit;
