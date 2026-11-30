begin;

-- 1. Estado de contabilizacion y metadatos.
alter table public.accounting_entries
  add column posted_at timestamptz,
  add column posted_by uuid
    references auth.users(id) on delete restrict;

alter table public.accounting_entries
  drop constraint accounting_entries_status_check;

alter table public.accounting_entries
  add constraint accounting_entries_status_check
    check (status in ('draft', 'posted')),
  add constraint accounting_entries_posting_metadata_check
    check (
      (status = 'draft' and posted_at is null and posted_by is null)
      or
      (status = 'posted' and posted_at is not null and posted_by is not null)
    );

create unique index accounting_entries_posted_number_unique
  on public.accounting_entries (
    workspace_id,
    business_entity_id,
    accounting_journal_id,
    accounting_period_id,
    entry_number
  )
  where entry_number is not null;

-- 2. Secuencias privadas por workspace, entidad, diario y periodo.
create table private.accounting_entry_sequences (
  workspace_id uuid not null,
  business_entity_id uuid not null,
  accounting_journal_id uuid not null,
  accounting_period_id uuid not null,
  last_number bigint not null default 0,

  constraint accounting_entry_sequences_pk
    primary key (
      workspace_id,
      business_entity_id,
      accounting_journal_id,
      accounting_period_id
    ),

  constraint accounting_entry_sequences_last_number_check
    check (last_number >= 0),

  constraint accounting_entry_sequences_journal_fkey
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
    on delete restrict,

  constraint accounting_entry_sequences_period_fkey
    foreign key (
      accounting_period_id,
      workspace_id,
      business_entity_id
    )
    references public.accounting_periods (
      id,
      workspace_id,
      business_entity_id
    )
    on delete restrict
);

-- 3. Auditoria privada de contabilizaciones.
create table private.accounting_entry_audit (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_entity_id uuid not null,
  accounting_entry_id uuid not null,
  event_type text not null,
  actor_id uuid not null references auth.users(id) on delete restrict,
  event_at timestamptz not null default clock_timestamp(),
  details jsonb not null default '{}'::jsonb,

  constraint accounting_entry_audit_event_type_check
    check (event_type = 'posted'),

  constraint accounting_entry_audit_entry_scope_fkey
    foreign key (
      accounting_entry_id,
      workspace_id,
      business_entity_id
    )
    references public.accounting_entries (
      id,
      workspace_id,
      business_entity_id
    )
    on delete restrict
);

create index accounting_entry_audit_entry_idx
  on private.accounting_entry_audit (
    accounting_entry_id,
    event_at desc
  );

revoke all on table private.accounting_entry_sequences
  from public, anon, authenticated, service_role;

revoke all on table private.accounting_entry_audit
  from public, anon, authenticated, service_role;

-- 4. Impedir cambios directos en cabeceras contabilizadas.
create or replace function private.guard_posted_accounting_entry()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $function$
begin
  if tg_op = 'DELETE' then
    if old.status = 'posted' then
      raise exception 'Posted accounting entries cannot be deleted'
        using errcode = '55000';
    end if;
    return old;
  end if;

  if old.status = 'posted' then
    raise exception 'Posted accounting entries are immutable'
      using errcode = '55000';
  end if;

  if new.status = 'posted'
     and current_setting('cauce.accounting_posting', true)
         is distinct from 'on' then
    raise exception 'Posting must use the authorized posting function'
      using errcode = '42501';
  end if;

  if new.status <> old.status
     and not (
       old.status = 'draft'
       and new.status = 'posted'
       and current_setting('cauce.accounting_posting', true) = 'on'
     ) then
    raise exception 'Invalid accounting entry status transition'
      using errcode = '55000';
  end if;

  return new;
end;
$function$;

revoke all on function private.guard_posted_accounting_entry()
  from public, anon, authenticated, service_role;

create trigger accounting_entries_guard_posted
before update or delete on public.accounting_entries
for each row
execute function private.guard_posted_accounting_entry();

-- 5. Bloquear modificaciones de lineas en asientos contabilizados.
-- En UPDATE se comprueban y bloquean ambos padres, en orden determinista.
create or replace function private.guard_posted_accounting_entry_lines()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $function$
declare
  v_parent record;
  v_status text;
begin
  if tg_op = 'INSERT' then
    select e.status
      into v_status
    from public.accounting_entries e
    where e.id = new.accounting_entry_id
      and e.workspace_id = new.workspace_id
      and e.business_entity_id = new.business_entity_id
    for update;

    if not found then
      raise exception 'Parent accounting entry not found'
        using errcode = '23503';
    end if;

    if v_status = 'posted' then
      raise exception 'Cannot add lines to a posted accounting entry'
        using errcode = '55000';
    end if;

    return new;

  elsif tg_op = 'UPDATE' then
    for v_parent in
      select e.id, e.status
      from public.accounting_entries e
      where e.id in (old.accounting_entry_id, new.accounting_entry_id)
      order by e.id
      for update
    loop
      if v_parent.status = 'posted' then
        raise exception 'Cannot modify lines belonging to a posted accounting entry'
          using errcode = '55000';
      end if;
    end loop;

    return new;

  else
    select e.status
      into v_status
    from public.accounting_entries e
    where e.id = old.accounting_entry_id
      and e.workspace_id = old.workspace_id
      and e.business_entity_id = old.business_entity_id
    for update;

    if not found then
      raise exception 'Parent accounting entry not found'
        using errcode = '23503';
    end if;

    if v_status = 'posted' then
      raise exception 'Cannot delete lines from a posted accounting entry'
        using errcode = '55000';
    end if;

    return old;
  end if;
end;
$function$;

revoke all on function private.guard_posted_accounting_entry_lines()
  from public, anon, authenticated, service_role;

create trigger accounting_entry_lines_guard_posted
before insert or update or delete on public.accounting_entry_lines
for each row
execute function private.guard_posted_accounting_entry_lines();

-- 6. Funcion transaccional de contabilizacion.
create or replace function private.post_accounting_entry(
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
  v_actor uuid;
  v_entry public.accounting_entries%rowtype;
  v_period public.accounting_periods%rowtype;
  v_journal public.accounting_journals%rowtype;
  v_line_count bigint;
  v_total_debit numeric;
  v_total_credit numeric;
  v_invalid_accounts bigint;
  v_next_number bigint;
  v_entry_number text;
  v_posted_at timestamptz;
begin
  v_actor := auth.uid();

  if v_actor is null then
    raise exception 'Authentication required'
      using errcode = '28000';
  end if;

  -- Serializa la contabilizacion del mismo asiento.
  select e.*
    into v_entry
  from public.accounting_entries e
  where e.id = p_entry_id
  for update;

  if not found then
    raise exception 'Accounting entry not found'
      using errcode = 'P0002';
  end if;

  if not private.has_workspace_role(
    v_entry.workspace_id,
    array['owner', 'admin', 'member']::text[]
  ) then
    raise exception 'Insufficient workspace permissions'
      using errcode = '42501';
  end if;

  if v_entry.status <> 'draft' then
    raise exception 'Only draft entries can be posted'
      using errcode = '55000';
  end if;

  if v_entry.source_type <> 'manual' then
    raise exception 'Only manual entries can use this posting function'
      using errcode = '42501';
  end if;

  -- Bloquea el periodo para evitar contabilizar mientras se cierra.
  select p.*
    into v_period
  from public.accounting_periods p
  where p.id = v_entry.accounting_period_id
    and p.workspace_id = v_entry.workspace_id
    and p.business_entity_id = v_entry.business_entity_id
  for update;

  if not found
     or v_period.status <> 'open'
     or v_entry.entry_date not between v_period.start_date and v_period.end_date then
    raise exception 'Accounting period is not open or entry date is outside the period'
      using errcode = '55000';
  end if;

  -- Bloquea el diario frente a una desactivacion concurrente.
  select j.*
    into v_journal
  from public.accounting_journals j
  where j.id = v_entry.accounting_journal_id
    and j.workspace_id = v_entry.workspace_id
    and j.business_entity_id = v_entry.business_entity_id
  for share;

  if not found or not v_journal.is_active then
    raise exception 'Accounting journal is not active'
      using errcode = '55000';
  end if;

  -- El trigger de lineas bloquea el asiento padre durante cada cambio.
  -- Aqui el bloqueo del padre ya esta adquirido antes de sumar.
  select
    count(*),
    coalesce(sum(l.debit_amount), 0),
    coalesce(sum(l.credit_amount), 0)
  into
    v_line_count,
    v_total_debit,
    v_total_credit
  from public.accounting_entry_lines l
  where l.accounting_entry_id = v_entry.id
    and l.workspace_id = v_entry.workspace_id
    and l.business_entity_id = v_entry.business_entity_id;

  if v_line_count < 2 then
    raise exception 'An accounting entry requires at least two lines'
      using errcode = '23514';
  end if;

  if v_total_debit <= 0
     or v_total_credit <= 0
     or v_total_debit <> v_total_credit then
    raise exception 'Accounting entry is not balanced'
      using errcode = '23514';
  end if;

  -- Bloquea las cuentas utilizadas mientras se valida su estado.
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
    into v_invalid_accounts
  from public.accounting_entry_lines l
  join public.chart_of_accounts a
    on a.id = l.account_id
   and a.workspace_id = l.workspace_id
   and a.business_entity_id = l.business_entity_id
  where l.accounting_entry_id = v_entry.id
    and l.workspace_id = v_entry.workspace_id
    and l.business_entity_id = v_entry.business_entity_id
    and (
      not a.is_active
      or a.is_group
      or not a.allow_manual_entries
    );

  if v_invalid_accounts > 0 then
    raise exception 'Entry contains inactive or non-postable accounts'
      using errcode = '23514';
  end if;

  -- Asigna un numero atomico dentro de la combinacion entidad/diario/periodo.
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
  returning last_number into v_next_number;

  v_entry_number := format(
    '%s-%s-%s',
    v_journal.journal_code,
    v_period.period_code,
    lpad(v_next_number::text, greatest(6, char_length(v_next_number::text)), '0')
  );

  if char_length(v_entry_number) > 40 then
    raise exception 'Generated entry number exceeds 40 characters'
      using errcode = '22001';
  end if;

  v_posted_at := clock_timestamp();

  perform set_config('cauce.accounting_posting', 'on', true);

  update public.accounting_entries
  set
    status = 'posted',
    entry_number = v_entry_number,
    posted_at = v_posted_at,
    posted_by = v_actor,
    updated_by = v_actor,
    updated_at = v_posted_at
  where id = v_entry.id;

  perform set_config('cauce.accounting_posting', 'off', true);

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
      'entry_number', v_entry_number,
      'line_count', v_line_count,
      'total_debit', v_total_debit,
      'total_credit', v_total_credit,
      'journal_id', v_entry.accounting_journal_id,
      'period_id', v_entry.accounting_period_id
    )
  );

  return query
    select v_entry.id, v_entry_number, v_posted_at;
end;
$function$;

revoke all on function private.post_accounting_entry(uuid)
  from public, anon, service_role;

grant execute on function private.post_accounting_entry(uuid)
  to authenticated;

-- API publica: wrapper SECURITY INVOKER para llamadas Supabase RPC.
create or replace function public.post_accounting_entry(
  p_entry_id uuid
)
returns table (
  posted_entry_id uuid,
  assigned_entry_number text,
  posting_timestamp timestamptz
)
language sql
security invoker
set search_path = pg_catalog, public, private, auth
as $function$
  select *
  from private.post_accounting_entry(p_entry_id);
$function$;

revoke all on function public.post_accounting_entry(uuid)
  from public, anon, service_role;

grant execute on function public.post_accounting_entry(uuid)
  to authenticated;

commit;
