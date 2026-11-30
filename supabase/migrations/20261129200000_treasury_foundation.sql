begin;

-- =========================================================
-- CUENTAS DE TESORERÍA
-- =========================================================

create table public.treasury_accounts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_entity_id uuid not null,
  chart_account_id uuid not null,
  account_code text not null,
  account_name text not null,
  account_type text not null,
  currency_code text not null,
  bank_name text,
  bank_account_reference text,
  description text,
  is_active boolean not null default true,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint treasury_accounts_scope_unique
    unique (id, workspace_id, business_entity_id),

  constraint treasury_accounts_chart_fkey
    foreign key (chart_account_id, workspace_id, business_entity_id)
    references public.chart_of_accounts (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint treasury_accounts_currency_fkey
    foreign key (currency_code)
    references public.currencies(code)
    on update restrict on delete restrict,

  constraint treasury_accounts_type_check
    check (account_type in ('cash', 'bank')),

  constraint treasury_accounts_code_check
    check (char_length(btrim(account_code)) between 1 and 32),

  constraint treasury_accounts_name_check
    check (char_length(btrim(account_name)) between 2 and 120),

  constraint treasury_accounts_description_check
    check (description is null or char_length(btrim(description)) <= 500),

  constraint treasury_accounts_bank_reference_check
    check (bank_account_reference is null or char_length(btrim(bank_account_reference)) <= 120),

  constraint treasury_accounts_code_unique
    unique (business_entity_id, account_code),

  constraint treasury_accounts_chart_unique
    unique (business_entity_id, chart_account_id)
);

create index treasury_accounts_workspace_entity_idx
  on public.treasury_accounts (workspace_id, business_entity_id);

create trigger treasury_accounts_set_updated_at
  before update on public.treasury_accounts
  for each row execute function public.set_updated_at();

-- La cuenta contable debe ser una cuenta de activo, auxiliar y activa.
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
    and a.business_entity_id = new.business_entity_id;

  if not found
     or not v_account.is_active
     or v_account.is_group
     or v_account.account_type <> 'asset' then
    raise exception 'Treasury requires an active auxiliary asset account'
      using errcode = '23514';
  end if;

  return new;
end;
$function$;

create trigger treasury_accounts_validate
  before insert or update on public.treasury_accounts
  for each row execute function private.guard_treasury_account();

-- =========================================================
-- MOVIMIENTOS
-- =========================================================

create table public.treasury_movements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_entity_id uuid not null,
  treasury_account_id uuid not null,
  accounting_period_id uuid not null,
  movement_type text not null,
  movement_date date not null,
  amount numeric(20,6) not null,
  currency_code text not null,
  description text not null,
  external_reference text,
  counterparty_name text,
  counterparty_reference text,
  status text not null default 'draft',
  accounting_entry_id uuid,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint treasury_movements_scope_unique
    unique (id, workspace_id, business_entity_id),

  constraint treasury_movements_account_fkey
    foreign key (treasury_account_id, workspace_id, business_entity_id)
    references public.treasury_accounts (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint treasury_movements_period_fkey
    foreign key (accounting_period_id, workspace_id, business_entity_id)
    references public.accounting_periods (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint treasury_movements_entry_fkey
    foreign key (accounting_entry_id, workspace_id, business_entity_id)
    references public.accounting_entries (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint treasury_movements_type_check
    check (movement_type in ('receipt', 'payment', 'adjustment_in', 'adjustment_out')),

  constraint treasury_movements_amount_check
    check (amount > 0),

  constraint treasury_movements_currency_check
    check (currency_code ~ '^[A-Z]{3}$'),

  constraint treasury_movements_description_check
    check (char_length(btrim(description)) between 1 and 500),

  constraint treasury_movements_reference_check
    check (external_reference is null or char_length(btrim(external_reference)) <= 120),

  constraint treasury_movements_counterparty_check
    check (counterparty_name is null or char_length(btrim(counterparty_name)) <= 180),

  constraint treasury_movements_status_check
    check (status in ('draft', 'posted', 'void')),

  constraint treasury_movements_posting_consistency
    check (
      (status = 'draft' and accounting_entry_id is null)
      or (status = 'posted' and accounting_entry_id is not null)
      or status = 'void'
    ),

  constraint treasury_movements_entry_unique
    unique (accounting_entry_id)
);

create index treasury_movements_account_date_idx
  on public.treasury_movements (treasury_account_id, movement_date desc);

create index treasury_movements_workspace_entity_date_idx
  on public.treasury_movements (workspace_id, business_entity_id, movement_date desc);

create index treasury_movements_period_idx
  on public.treasury_movements (accounting_period_id, status);

create trigger treasury_movements_set_updated_at
  before update on public.treasury_movements
  for each row execute function public.set_updated_at();

-- =========================================================
-- TRANSFERENCIAS
-- =========================================================

create table public.treasury_transfers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_entity_id uuid not null,
  source_account_id uuid not null,
  destination_account_id uuid not null,
  accounting_period_id uuid not null,
  transfer_date date not null,
  amount numeric(20,6) not null,
  currency_code text not null,
  description text not null,
  reference text,
  outgoing_movement_id uuid,
  incoming_movement_id uuid,
  status text not null default 'draft',
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint treasury_transfers_scope_unique
    unique (id, workspace_id, business_entity_id),

  constraint treasury_transfers_source_fkey
    foreign key (source_account_id, workspace_id, business_entity_id)
    references public.treasury_accounts (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint treasury_transfers_destination_fkey
    foreign key (destination_account_id, workspace_id, business_entity_id)
    references public.treasury_accounts (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint treasury_transfers_period_fkey
    foreign key (accounting_period_id, workspace_id, business_entity_id)
    references public.accounting_periods (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint treasury_transfers_outgoing_fkey
    foreign key (outgoing_movement_id, workspace_id, business_entity_id)
    references public.treasury_movements (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint treasury_transfers_incoming_fkey
    foreign key (incoming_movement_id, workspace_id, business_entity_id)
    references public.treasury_movements (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint treasury_transfers_amount_check
    check (amount > 0),

  constraint treasury_transfers_distinct_accounts
    check (source_account_id <> destination_account_id),

  constraint treasury_transfers_status_check
    check (status in ('draft', 'posted', 'void')),

  constraint treasury_transfers_consistency
    check (
      (status = 'draft' and outgoing_movement_id is null and incoming_movement_id is null)
      or
      (status = 'posted' and outgoing_movement_id is not null and incoming_movement_id is not null)
      or status = 'void'
    ),

  constraint treasury_transfers_currency_check
    check (currency_code ~ '^[A-Z]{3}$'),

  constraint treasury_transfers_description_check
    check (char_length(btrim(description)) between 1 and 500)
);

create index treasury_transfers_workspace_entity_date_idx
  on public.treasury_transfers (workspace_id, business_entity_id, transfer_date desc);

create trigger treasury_transfers_set_updated_at
  before update on public.treasury_transfers
  for each row execute function public.set_updated_at();

-- =========================================================
-- CONCILIACIONES
-- =========================================================

create table public.treasury_reconciliations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_entity_id uuid not null,
  treasury_account_id uuid not null,
  statement_date date not null,
  statement_reference text,
  statement_opening_balance numeric(20,6) not null default 0,
  statement_closing_balance numeric(20,6) not null,
  currency_code text not null,
  status text not null default 'draft',
  notes text,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint treasury_reconciliations_scope_unique
    unique (id, workspace_id, business_entity_id),

  constraint treasury_reconciliations_account_fkey
    foreign key (treasury_account_id, workspace_id, business_entity_id)
    references public.treasury_accounts (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint treasury_reconciliations_status_check
    check (status in ('draft', 'completed', 'void')),

  constraint treasury_reconciliations_currency_check
    check (currency_code ~ '^[A-Z]{3}$'),

  constraint treasury_reconciliations_reference_check
    check (statement_reference is null or char_length(btrim(statement_reference)) <= 120),

  constraint treasury_reconciliations_notes_check
    check (notes is null or char_length(btrim(notes)) <= 1000)
);

create table public.treasury_reconciliation_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_entity_id uuid not null,
  reconciliation_id uuid not null,
  treasury_movement_id uuid not null,
  matched_amount numeric(20,6) not null,
  created_at timestamptz not null default now(),

  constraint treasury_reconciliation_items_reconciliation_fkey
    foreign key (reconciliation_id, workspace_id, business_entity_id)
    references public.treasury_reconciliations (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint treasury_reconciliation_items_movement_fkey
    foreign key (treasury_movement_id, workspace_id, business_entity_id)
    references public.treasury_movements (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint treasury_reconciliation_items_amount_check
    check (matched_amount > 0),

  constraint treasury_reconciliation_items_unique
    unique (reconciliation_id, treasury_movement_id)
);

create index treasury_reconciliations_account_date_idx
  on public.treasury_reconciliations (treasury_account_id, statement_date desc);

create index treasury_reconciliation_items_movement_idx
  on public.treasury_reconciliation_items (treasury_movement_id);

create trigger treasury_reconciliations_set_updated_at
  before update on public.treasury_reconciliations
  for each row execute function public.set_updated_at();

-- =========================================================
-- RLS
-- =========================================================

alter table public.treasury_accounts enable row level security;
alter table public.treasury_accounts force row level security;
alter table public.treasury_movements enable row level security;
alter table public.treasury_movements force row level security;
alter table public.treasury_transfers enable row level security;
alter table public.treasury_transfers force row level security;
alter table public.treasury_reconciliations enable row level security;
alter table public.treasury_reconciliations force row level security;
alter table public.treasury_reconciliation_items enable row level security;
alter table public.treasury_reconciliation_items force row level security;

create policy treasury_accounts_select_member
  on public.treasury_accounts for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy treasury_accounts_insert_manager
  on public.treasury_accounts for insert to authenticated
  with check (
    (select private.has_workspace_role(workspace_id, array['owner','admin']::text[]))
    and created_by = (select auth.uid())
  );

create policy treasury_accounts_update_manager
  on public.treasury_accounts for update to authenticated
  using ((select private.has_workspace_role(workspace_id, array['owner','admin']::text[])))
  with check ((select private.has_workspace_role(workspace_id, array['owner','admin']::text[])));

create policy treasury_movements_select_member
  on public.treasury_movements for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy treasury_movements_insert_editor
  on public.treasury_movements for insert to authenticated
  with check (
    (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
    and created_by = (select auth.uid())
    and status = 'draft'
    and accounting_entry_id is null
  );

create policy treasury_movements_update_editor
  on public.treasury_movements for update to authenticated
  using (
    status = 'draft'
    and (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
  )
  with check (
    status = 'draft'
    and accounting_entry_id is null
    and (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
  );

create policy treasury_transfers_select_member
  on public.treasury_transfers for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy treasury_transfers_insert_editor
  on public.treasury_transfers for insert to authenticated
  with check (
    (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
    and created_by = (select auth.uid())
    and status = 'draft'
  );

create policy treasury_transfers_update_editor
  on public.treasury_transfers for update to authenticated
  using (
    status = 'draft'
    and (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
  )
  with check (
    status = 'draft'
    and (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
  );

create policy treasury_reconciliations_select_member
  on public.treasury_reconciliations for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy treasury_reconciliations_insert_editor
  on public.treasury_reconciliations for insert to authenticated
  with check (
    (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
    and created_by = (select auth.uid())
    and status = 'draft'
  );

create policy treasury_reconciliations_update_editor
  on public.treasury_reconciliations for update to authenticated
  using (
    status = 'draft'
    and (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
  )
  with check (
    status = 'draft'
    and (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
  );

create policy treasury_reconciliation_items_select_member
  on public.treasury_reconciliation_items for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy treasury_reconciliation_items_insert_editor
  on public.treasury_reconciliation_items for insert to authenticated
  with check (
    (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
    and exists (
      select 1
      from public.treasury_reconciliations r
      where r.id = reconciliation_id
        and r.workspace_id = treasury_reconciliation_items.workspace_id
        and r.business_entity_id = treasury_reconciliation_items.business_entity_id
        and r.status = 'draft'
    )
    and exists (
      select 1
      from public.treasury_movements m
      where m.id = treasury_movement_id
        and m.workspace_id = treasury_reconciliation_items.workspace_id
        and m.business_entity_id = treasury_reconciliation_items.business_entity_id
        and m.status = 'posted'
    )
  );

-- Ningún cliente puede cambiar estados contables ni eliminar registros.
revoke all on public.treasury_accounts,
  public.treasury_movements,
  public.treasury_transfers,
  public.treasury_reconciliations,
  public.treasury_reconciliation_items
from anon, authenticated;

grant select on public.treasury_accounts,
  public.treasury_movements,
  public.treasury_transfers,
  public.treasury_reconciliations,
  public.treasury_reconciliation_items
to authenticated;

grant insert (
  workspace_id, business_entity_id, chart_account_id, account_code,
  account_name, account_type, currency_code, bank_name,
  bank_account_reference, description, created_by
) on public.treasury_accounts to authenticated;

grant update (
  chart_account_id, account_code, account_name, account_type,
  currency_code, bank_name, bank_account_reference, description, is_active
) on public.treasury_accounts to authenticated;

grant insert (
  workspace_id, business_entity_id, treasury_account_id,
  accounting_period_id, movement_type, movement_date, amount,
  currency_code, description, external_reference,
  counterparty_name, counterparty_reference, created_by
) on public.treasury_movements to authenticated;

grant update (
  treasury_account_id, accounting_period_id, movement_type,
  movement_date, amount, currency_code, description,
  external_reference, counterparty_name, counterparty_reference
) on public.treasury_movements to authenticated;

grant insert (
  workspace_id, business_entity_id, source_account_id,
  destination_account_id, accounting_period_id, transfer_date,
  amount, currency_code, description, reference, created_by
) on public.treasury_transfers to authenticated;

grant update (
  source_account_id, destination_account_id, accounting_period_id,
  transfer_date, amount, currency_code, description, reference
) on public.treasury_transfers to authenticated;

grant insert (
  workspace_id, business_entity_id, treasury_account_id,
  statement_date, statement_reference, statement_opening_balance,
  statement_closing_balance, currency_code, notes, created_by
) on public.treasury_reconciliations to authenticated;

grant update (
  statement_date, statement_reference, statement_opening_balance,
  statement_closing_balance, currency_code, notes
) on public.treasury_reconciliations to authenticated;

grant insert (
  workspace_id, business_entity_id, reconciliation_id,
  treasury_movement_id, matched_amount
) on public.treasury_reconciliation_items to authenticated;

commit;
