begin;

create extension if not exists btree_gist with schema extensions;

create table public.chart_of_accounts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_entity_id uuid not null,
  parent_account_id uuid null,
  account_code text not null,
  account_name text not null,
  description text null,
  account_type text not null,
  normal_balance text not null,
  is_group boolean not null default false,
  is_active boolean not null default true,
  allow_manual_entries boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint chart_of_accounts_id_workspace_entity_unique
    unique (id, workspace_id, business_entity_id),

  constraint chart_of_accounts_business_entity_account_code_unique
    unique (business_entity_id, account_code),

  constraint chart_of_accounts_business_entity_workspace_fkey
    foreign key (business_entity_id, workspace_id)
    references public.business_entities(id, workspace_id)
    on delete restrict,

  constraint chart_of_accounts_parent_scope_fkey
    foreign key (parent_account_id, workspace_id, business_entity_id)
    references public.chart_of_accounts(id, workspace_id, business_entity_id)
    on delete restrict,

  constraint chart_of_accounts_account_code_check
    check (
      account_code = btrim(account_code)
      and char_length(account_code) > 0
    ),

  constraint chart_of_accounts_account_name_check
    check (char_length(btrim(account_name)) > 0),

  constraint chart_of_accounts_parent_not_self_check
    check (parent_account_id is null or parent_account_id <> id),

  constraint chart_of_accounts_group_manual_entries_check
    check (not (is_group and allow_manual_entries)),

  constraint chart_of_accounts_account_type_check
    check (account_type in ('asset', 'liability', 'equity', 'income', 'expense')),

  constraint chart_of_accounts_normal_balance_check
    check (normal_balance in ('debit', 'credit'))
);

create index chart_of_accounts_workspace_entity_idx
on public.chart_of_accounts (workspace_id, business_entity_id);

create index chart_of_accounts_business_entity_workspace_idx
on public.chart_of_accounts (business_entity_id, workspace_id);

create index chart_of_accounts_entity_parent_idx
on public.chart_of_accounts (business_entity_id, parent_account_id);

create index chart_of_accounts_entity_type_active_idx
on public.chart_of_accounts (business_entity_id, account_type, is_active);

create trigger chart_of_accounts_set_updated_at
before update on public.chart_of_accounts
for each row
execute function public.set_updated_at();

alter table public.chart_of_accounts
enable row level security;

alter table public.chart_of_accounts
force row level security;

create policy chart_of_accounts_select_member
on public.chart_of_accounts
for select
to authenticated
using (
  private.is_workspace_member(workspace_id)
);

create policy chart_of_accounts_insert_admin
on public.chart_of_accounts
for insert
to authenticated
with check (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
);

create policy chart_of_accounts_update_admin
on public.chart_of_accounts
for update
to authenticated
using (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
)
with check (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
);

revoke all on table public.chart_of_accounts
from public, anon, authenticated;

grant select
on table public.chart_of_accounts
to authenticated;

grant insert (
  workspace_id,
  business_entity_id,
  parent_account_id,
  account_code,
  account_name,
  description,
  account_type,
  normal_balance,
  is_group,
  is_active,
  allow_manual_entries
)
on table public.chart_of_accounts
to authenticated;

grant update (
  parent_account_id,
  account_code,
  account_name,
  description,
  account_type,
  normal_balance,
  is_group,
  is_active,
  allow_manual_entries
)
on table public.chart_of_accounts
to authenticated;

grant all
on table public.chart_of_accounts
to service_role;

create table public.accounting_periods (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_entity_id uuid not null,
  period_code text not null,
  period_name text not null,
  start_date date not null,
  end_date date not null,
  status text not null default 'open',
  closed_at timestamptz null,
  closed_by uuid null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint accounting_periods_id_workspace_entity_unique
    unique (id, workspace_id, business_entity_id),

  constraint accounting_periods_business_entity_period_code_unique
    unique (business_entity_id, period_code),

  constraint accounting_periods_business_entity_workspace_fkey
    foreign key (business_entity_id, workspace_id)
    references public.business_entities(id, workspace_id)
    on delete restrict,

  constraint accounting_periods_no_date_overlap_excl
    exclude using gist (
      workspace_id with =,
      business_entity_id with =,
      daterange(start_date, end_date, '[]') with &&
    ),

  constraint accounting_periods_period_dates_check
    check (end_date >= start_date),

  constraint accounting_periods_period_code_check
    check (
      period_code = btrim(period_code)
      and char_length(period_code) > 0
    ),

  constraint accounting_periods_period_name_check
    check (char_length(btrim(period_name)) > 0),

  constraint accounting_periods_status_closed_at_check
    check (
      (status = 'open' and closed_at is null and closed_by is null)
      or (
        status in ('closed', 'locked')
        and closed_at is not null
        and closed_by is not null
      )
    ),

  constraint accounting_periods_status_check
    check (status in ('open', 'closed', 'locked'))
);

create index accounting_periods_workspace_entity_idx
on public.accounting_periods (workspace_id, business_entity_id);

create index accounting_periods_business_entity_workspace_idx
on public.accounting_periods (business_entity_id, workspace_id);

create index accounting_periods_entity_date_range_idx
on public.accounting_periods (business_entity_id, start_date, end_date);

create index accounting_periods_entity_status_idx
on public.accounting_periods (business_entity_id, status);

create trigger accounting_periods_set_updated_at
before update on public.accounting_periods
for each row
execute function public.set_updated_at();

alter table public.accounting_periods
enable row level security;

alter table public.accounting_periods
force row level security;

create policy accounting_periods_select_member
on public.accounting_periods
for select
to authenticated
using (
  private.is_workspace_member(workspace_id)
);

create policy accounting_periods_insert_admin
on public.accounting_periods
for insert
to authenticated
with check (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
);

create policy accounting_periods_update_admin
on public.accounting_periods
for update
to authenticated
using (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
  and status = 'open'
)
with check (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
  and status = 'open'
);

revoke all on table public.accounting_periods
from public, anon, authenticated;

grant select
on table public.accounting_periods
to authenticated;

grant insert (
  workspace_id,
  business_entity_id,
  period_code,
  period_name,
  start_date,
  end_date
)
on table public.accounting_periods
to authenticated;

grant update (
  period_code,
  period_name,
  start_date,
  end_date
)
on table public.accounting_periods
to authenticated;

grant all
on table public.accounting_periods
to service_role;

create table public.accounting_journals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_entity_id uuid not null,
  journal_code text not null,
  journal_name text not null,
  journal_type text not null,
  description text null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint accounting_journals_id_workspace_entity_unique
    unique (id, workspace_id, business_entity_id),

  constraint accounting_journals_business_entity_journal_code_unique
    unique (business_entity_id, journal_code),

  constraint accounting_journals_business_entity_workspace_fkey
    foreign key (business_entity_id, workspace_id)
    references public.business_entities(id, workspace_id)
    on delete restrict,

  constraint accounting_journals_journal_code_check
    check (
      journal_code = btrim(journal_code)
      and char_length(journal_code) > 0
    ),

  constraint accounting_journals_journal_name_check
    check (char_length(btrim(journal_name)) > 0),

  constraint accounting_journals_journal_type_check
    check (
      journal_type in (
        'general',
        'sales',
        'purchases',
        'cash_receipts',
        'cash_disbursements',
        'bank',
        'inventory',
        'payroll',
        'opening'
      )
    )
);

create index accounting_journals_workspace_entity_idx
on public.accounting_journals (workspace_id, business_entity_id);

create index accounting_journals_business_entity_workspace_idx
on public.accounting_journals (business_entity_id, workspace_id);

create index accounting_journals_entity_type_active_idx
on public.accounting_journals (business_entity_id, journal_type, is_active);

create trigger accounting_journals_set_updated_at
before update on public.accounting_journals
for each row
execute function public.set_updated_at();

alter table public.accounting_journals
enable row level security;

alter table public.accounting_journals
force row level security;

create policy accounting_journals_select_member
on public.accounting_journals
for select
to authenticated
using (
  private.is_workspace_member(workspace_id)
);

create policy accounting_journals_insert_admin
on public.accounting_journals
for insert
to authenticated
with check (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
);

create policy accounting_journals_update_admin
on public.accounting_journals
for update
to authenticated
using (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
)
with check (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
);

revoke all on table public.accounting_journals
from public, anon, authenticated;

grant select
on table public.accounting_journals
to authenticated;

grant insert (
  workspace_id,
  business_entity_id,
  journal_code,
  journal_name,
  journal_type,
  description,
  is_active
)
on table public.accounting_journals
to authenticated;

grant update (
  journal_code,
  journal_name,
  journal_type,
  description,
  is_active
)
on table public.accounting_journals
to authenticated;

grant all
on table public.accounting_journals
to service_role;

commit;
