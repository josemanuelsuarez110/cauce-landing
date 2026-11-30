begin;

-- =========================================================
-- CONTABILIZACIÓN PRIVADA DE OPERACIONES DE TESORERÍA
-- =========================================================

create or replace function private.post_treasury_accounting_entry(
  p_entry_id uuid
)
returns table (
  posted_entry_id uuid,
  assigned_entry_number text,
  posting_timestamp timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_actor uuid := auth.uid();
  v_entry public.accounting_entries%rowtype;
  v_period public.accounting_periods%rowtype;
  v_journal public.accounting_journals%rowtype;
  v_line_count bigint;
  v_debit numeric;
  v_credit numeric;
  v_invalid bigint;
  v_treasury_lines bigint;
  v_next bigint;
  v_number text;
  v_posted_at timestamptz;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select * into v_entry
  from public.accounting_entries
  where id = p_entry_id
  for update;

  if not found
     or v_entry.status <> 'draft'
     or v_entry.source_type <> 'system'
     or v_entry.source_reference is null then
    raise exception 'Invalid treasury accounting entry'
      using errcode = '42501';
  end if;

  if not private.has_workspace_role(
    v_entry.workspace_id,
    array['owner','admin','member']::text[]
  ) then
    raise exception 'Insufficient workspace permissions'
      using errcode = '42501';
  end if;

  -- El origen debe ser una operación real de tesorería.
  if not exists (
    select 1
    from public.treasury_movements m
    where m.id::text = v_entry.source_reference
      and m.workspace_id = v_entry.workspace_id
      and m.business_entity_id = v_entry.business_entity_id
      and m.status = 'draft'
  ) and not exists (
    select 1
    from public.treasury_transfers t
    where t.id::text = v_entry.source_reference
      and t.workspace_id = v_entry.workspace_id
      and t.business_entity_id = v_entry.business_entity_id
      and t.status = 'draft'
  ) then
    raise exception 'Treasury source operation not found or already processed'
      using errcode = '42501';
  end if;

  select * into v_period
  from public.accounting_periods
  where id = v_entry.accounting_period_id
    and workspace_id = v_entry.workspace_id
    and business_entity_id = v_entry.business_entity_id
  for update;

  if not found
     or v_period.status <> 'open'
     or v_entry.entry_date not between v_period.start_date and v_period.end_date then
    raise exception 'Accounting period is not open or date is invalid'
      using errcode = '55000';
  end if;

  select * into v_journal
  from public.accounting_journals
  where id = v_entry.accounting_journal_id
    and workspace_id = v_entry.workspace_id
    and business_entity_id = v_entry.business_entity_id
  for share;

  if not found or not v_journal.is_active then
    raise exception 'Accounting journal is inactive'
      using errcode = '55000';
  end if;

  select count(*),
         coalesce(sum(debit_amount),0),
         coalesce(sum(credit_amount),0)
    into v_line_count, v_debit, v_credit
  from public.accounting_entry_lines
  where accounting_entry_id = v_entry.id
    and workspace_id = v_entry.workspace_id
    and business_entity_id = v_entry.business_entity_id;

  if v_line_count < 2 or v_debit <= 0 or v_debit <> v_credit then
    raise exception 'Treasury accounting entry is not balanced'
      using errcode = '23514';
  end if;

  perform a.id
  from public.chart_of_accounts a
  join public.accounting_entry_lines l
    on l.account_id = a.id
   and l.workspace_id = a.workspace_id
   and l.business_entity_id = a.business_entity_id
  where l.accounting_entry_id = v_entry.id
    and l.workspace_id = v_entry.workspace_id
    and l.business_entity_id = v_entry.business_entity_id
  order by a.id
  for share of a;

  select count(*)
    into v_invalid
  from public.accounting_entry_lines l
  join public.chart_of_accounts a
    on a.id = l.account_id
   and a.workspace_id = l.workspace_id
   and a.business_entity_id = l.business_entity_id
  where l.accounting_entry_id = v_entry.id
    and (
      not a.is_active
      or a.is_group
      or (
        not a.allow_manual_entries
        and not exists (
          select 1
          from public.treasury_accounts t
          where t.chart_account_id = a.id
            and t.workspace_id = a.workspace_id
            and t.business_entity_id = a.business_entity_id
        )
      )
    );

  select count(*)
    into v_treasury_lines
  from public.accounting_entry_lines l
  join public.treasury_accounts t
    on t.chart_account_id = l.account_id
   and t.workspace_id = l.workspace_id
   and t.business_entity_id = l.business_entity_id
  where l.accounting_entry_id = v_entry.id
    and l.workspace_id = v_entry.workspace_id
    and l.business_entity_id = v_entry.business_entity_id;

  if v_invalid > 0 or v_treasury_lines = 0 then
    raise exception 'Invalid treasury posting accounts'
      using errcode = '23514';
  end if;

  insert into private.accounting_entry_sequences as s (
    workspace_id,
    business_entity_id,
    accounting_journal_id,
    accounting_period_id,
    last_number
  )
  values (
    v_entry.workspace_id,
    v_entry.business_entity_id,
    v_entry.accounting_journal_id,
    v_entry.accounting_period_id,
    1
  )
  on conflict (
    workspace_id,
    business_entity_id,
    accounting_journal_id,
    accounting_period_id
  )
  do update set last_number = s.last_number + 1
  returning last_number into v_next;

  v_number := format(
    '%s-%s-%s',
    v_journal.journal_code,
    v_period.period_code,
    lpad(v_next::text, greatest(6,char_length(v_next::text)), '0')
  );

  if char_length(v_number) > 40 then
    raise exception 'Generated entry number exceeds 40 characters'
      using errcode = '22001';
  end if;

  v_posted_at := clock_timestamp();

  insert into private.accounting_posting_authorizations (
    backend_pid, transaction_id, accounting_entry_id, actor_id
  )
  values (pg_backend_pid(), txid_current(), v_entry.id, v_actor);

  update public.accounting_entries
  set status = 'posted',
      entry_number = v_number,
      posted_at = v_posted_at,
      posted_by = v_actor,
      updated_by = v_actor,
      updated_at = v_posted_at
  where id = v_entry.id;

  insert into private.accounting_entry_audit (
    workspace_id,
    business_entity_id,
    accounting_entry_id,
    event_type,
    actor_id,
    details
  )
  values (
    v_entry.workspace_id,
    v_entry.business_entity_id,
    v_entry.id,
    'posted',
    v_actor,
    jsonb_build_object(
      'origin','treasury',
      'source_reference',v_entry.source_reference,
      'entry_number',v_number,
      'line_count',v_line_count,
      'total_debit',v_debit,
      'total_credit',v_credit,
      'journal_id',v_entry.accounting_journal_id,
      'period_id',v_entry.accounting_period_id
    )
  );

  return query select v_entry.id, v_number, v_posted_at;
end;
$function$;

revoke all on function private.post_treasury_accounting_entry(uuid)
from public, anon, authenticated, service_role;

-- =========================================================
-- RPC: CONTABILIZAR MOVIMIENTO INDIVIDUAL
-- =========================================================

create or replace function public.post_treasury_movement(
  p_movement_id uuid
)
returns table (
  movement_id uuid,
  accounting_entry_id uuid,
  entry_number text
)
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_actor uuid := auth.uid();
  v_m public.treasury_movements%rowtype;
  v_account public.treasury_accounts%rowtype;
  v_entry_id uuid;
  v_result record;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select * into v_m
  from public.treasury_movements
  where id = p_movement_id
  for update;

  if not found or v_m.status <> 'draft' or v_m.accounting_entry_id is not null then
    raise exception 'Movement is not available for posting'
      using errcode = '55000';
  end if;

  if not private.has_workspace_role(
    v_m.workspace_id,
    array['owner','admin','member']::text[]
  ) then
    raise exception 'Insufficient workspace permissions'
      using errcode = '42501';
  end if;

  if v_m.counterpart_account_id is null
     or v_m.accounting_journal_id is null then
    raise exception 'Movement requires a counterpart account and accounting journal'
      using errcode = '23514';
  end if;

  if v_m.movement_type in ('transfer_in','transfer_out') then
    raise exception 'Transfer legs must be posted through the transfer operation'
      using errcode = '42501';
  end if;

  select * into v_account
  from public.treasury_accounts
  where id = v_m.treasury_account_id
    and workspace_id = v_m.workspace_id
    and business_entity_id = v_m.business_entity_id
    and is_active
  for update;

  if not found then
    raise exception 'Treasury account is inactive or missing'
      using errcode = '23514';
  end if;

  v_entry_id := gen_random_uuid();

  insert into public.accounting_entries (
    id, workspace_id, business_entity_id,
    accounting_period_id, accounting_journal_id,
    entry_date, description, external_reference,
    source_type, source_reference, status, created_by, updated_by
  )
  values (
    v_entry_id, v_m.workspace_id, v_m.business_entity_id,
    v_m.accounting_period_id, v_m.accounting_journal_id,
    v_m.movement_date, v_m.description, v_m.external_reference,
    'system', v_m.id::text, 'draft', v_actor, v_actor
  );

  if v_m.movement_type in ('receipt','adjustment_in') then
    insert into public.accounting_entry_lines (
      workspace_id,business_entity_id,accounting_entry_id,
      line_number,account_id,description,debit_amount,credit_amount
    )
    values
      (v_m.workspace_id,v_m.business_entity_id,v_entry_id,1,
       v_account.chart_account_id,v_m.description,v_m.amount,0),
      (v_m.workspace_id,v_m.business_entity_id,v_entry_id,2,
       v_m.counterpart_account_id,v_m.description,0,v_m.amount);
  else
    insert into public.accounting_entry_lines (
      workspace_id,business_entity_id,accounting_entry_id,
      line_number,account_id,description,debit_amount,credit_amount
    )
    values
      (v_m.workspace_id,v_m.business_entity_id,v_entry_id,1,
       v_m.counterpart_account_id,v_m.description,v_m.amount,0),
      (v_m.workspace_id,v_m.business_entity_id,v_entry_id,2,
       v_account.chart_account_id,v_m.description,0,v_m.amount);
  end if;

  select * into v_result
  from private.post_treasury_accounting_entry(v_entry_id);

  update public.treasury_movements
  set status = 'posted',
      accounting_entry_id = v_entry_id
  where id = v_m.id;

  return query select v_m.id, v_entry_id, v_result.assigned_entry_number;
end;
$function$;

-- =========================================================
-- RPC: CONTABILIZAR TRANSFERENCIA CON UN SOLO ASIENTO
-- =========================================================

create or replace function public.post_treasury_transfer(
  p_transfer_id uuid
)
returns table (
  transfer_id uuid,
  accounting_entry_id uuid,
  entry_number text
)
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_actor uuid := auth.uid();
  v_t public.treasury_transfers%rowtype;
  v_source public.treasury_accounts%rowtype;
  v_destination public.treasury_accounts%rowtype;
  v_out uuid := gen_random_uuid();
  v_in uuid := gen_random_uuid();
  v_entry uuid := gen_random_uuid();
  v_result record;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select * into v_t
  from public.treasury_transfers
  where id = p_transfer_id
  for update;

  if not found or v_t.status <> 'draft' then
    raise exception 'Transfer is not available for posting'
      using errcode = '55000';
  end if;

  if not private.has_workspace_role(
    v_t.workspace_id,
    array['owner','admin','member']::text[]
  ) then
    raise exception 'Insufficient workspace permissions'
      using errcode = '42501';
  end if;

  if v_t.accounting_journal_id is null then
    raise exception 'Transfer requires an accounting journal'
      using errcode = '23514';
  end if;

  perform 1
  from public.accounting_periods
  where id = v_t.accounting_period_id
    and workspace_id = v_t.workspace_id
    and business_entity_id = v_t.business_entity_id
    and status = 'open'
    and v_t.transfer_date between start_date and end_date
  for update;

  if not found then
    raise exception 'Transfer accounting period is not open'
      using errcode = '55000';
  end if;

  select * into v_source
  from public.treasury_accounts
  where id = v_t.source_account_id
    and workspace_id = v_t.workspace_id
    and business_entity_id = v_t.business_entity_id
    and is_active
  for update;

  if not found then
    raise exception 'Source treasury account is inactive'
      using errcode = '23514';
  end if;

  select * into v_destination
  from public.treasury_accounts
  where id = v_t.destination_account_id
    and workspace_id = v_t.workspace_id
    and business_entity_id = v_t.business_entity_id
    and is_active
  for update;

  if not found
     or v_source.currency_code <> v_destination.currency_code
     or v_source.currency_code <> v_t.currency_code then
    raise exception 'Transfer accounts must be active and use the same currency'
      using errcode = '23514';
  end if;

  insert into public.treasury_movements (
    id,workspace_id,business_entity_id,treasury_account_id,
    accounting_period_id,movement_type,movement_date,amount,
    currency_code,description,external_reference,
    counterparty_name,counterparty_reference,
    status,transfer_id,counterpart_account_id,
    accounting_journal_id,created_by
  )
  values
    (v_out,v_t.workspace_id,v_t.business_entity_id,v_t.source_account_id,
     v_t.accounting_period_id,'transfer_out',v_t.transfer_date,v_t.amount,
     v_t.currency_code,v_t.description,v_t.reference,
     null,null,'draft',v_t.id,v_destination.chart_account_id,
     v_t.accounting_journal_id,v_actor),
    (v_in,v_t.workspace_id,v_t.business_entity_id,v_t.destination_account_id,
     v_t.accounting_period_id,'transfer_in',v_t.transfer_date,v_t.amount,
     v_t.currency_code,v_t.description,v_t.reference,
     null,null,'draft',v_t.id,v_source.chart_account_id,
     v_t.accounting_journal_id,v_actor);

  insert into public.accounting_entries (
    id,workspace_id,business_entity_id,
    accounting_period_id,accounting_journal_id,
    entry_date,description,external_reference,
    source_type,source_reference,status,created_by,updated_by
  )
  values (
    v_entry,v_t.workspace_id,v_t.business_entity_id,
    v_t.accounting_period_id,v_t.accounting_journal_id,
    v_t.transfer_date,v_t.description,v_t.reference,
    'system',v_t.id::text,'draft',v_actor,v_actor
  );

  insert into public.accounting_entry_lines (
    workspace_id,business_entity_id,accounting_entry_id,
    line_number,account_id,description,debit_amount,credit_amount
  )
  values
    (v_t.workspace_id,v_t.business_entity_id,v_entry,1,
     v_destination.chart_account_id,v_t.description,v_t.amount,0),
    (v_t.workspace_id,v_t.business_entity_id,v_entry,2,
     v_source.chart_account_id,v_t.description,0,v_t.amount);

  select * into v_result
  from private.post_treasury_accounting_entry(v_entry);

  update public.treasury_movements
  set status = 'posted', accounting_entry_id = v_entry
  where id in (v_out,v_in);

  update public.treasury_transfers
  set status = 'posted',
      outgoing_movement_id = v_out,
      incoming_movement_id = v_in
  where id = v_t.id;

  return query select v_t.id, v_entry, v_result.assigned_entry_number;
end;
$function$;

revoke all on function public.post_treasury_movement(uuid)
from public, anon;
revoke all on function public.post_treasury_transfer(uuid)
from public, anon;

grant execute on function public.post_treasury_movement(uuid) to authenticated;
grant execute on function public.post_treasury_transfer(uuid) to authenticated;

commit;
