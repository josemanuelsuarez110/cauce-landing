begin;

create table public.accounting_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_entity_id uuid not null,
  accounting_period_id uuid not null,
  accounting_journal_id uuid not null,
  entry_date date not null,
  entry_number text,
  description text not null,
  external_reference text,
  source_type text not null default 'manual',
  source_reference text,
  status text not null default 'draft',
  created_by uuid not null default auth.uid(),
  updated_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint accounting_entries_id_scope_unique
    unique (id, workspace_id, business_entity_id),

  constraint accounting_entries_entity_workspace_fkey
    foreign key (business_entity_id, workspace_id)
    references public.business_entities (id, workspace_id)
    on update restrict on delete restrict,

  constraint accounting_entries_period_scope_fkey
    foreign key (accounting_period_id, workspace_id, business_entity_id)
    references public.accounting_periods (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint accounting_entries_journal_scope_fkey
    foreign key (accounting_journal_id, workspace_id, business_entity_id)
    references public.accounting_journals (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint accounting_entries_created_by_fkey
    foreign key (created_by) references auth.users (id)
    on delete restrict,

  constraint accounting_entries_updated_by_fkey
    foreign key (updated_by) references auth.users (id)
    on delete restrict,

  constraint accounting_entries_description_check
    check (char_length(btrim(description)) between 1 and 500),

  constraint accounting_entries_external_reference_check
    check (external_reference is null or char_length(btrim(external_reference)) between 1 and 120),

  constraint accounting_entries_source_type_check
    check (source_type in ('manual', 'system', 'import')),

  constraint accounting_entries_source_reference_check
    check (source_reference is null or char_length(btrim(source_reference)) between 1 and 180),

  constraint accounting_entries_status_check
    check (status = 'draft'),

  constraint accounting_entries_entry_number_check
    check (entry_number is null or char_length(btrim(entry_number)) between 1 and 40)
);

create table public.accounting_entry_lines (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_entity_id uuid not null,
  accounting_entry_id uuid not null,
  line_number integer not null,
  account_id uuid not null,
  description text,
  debit_amount numeric(20,6) not null default 0,
  credit_amount numeric(20,6) not null default 0,
  created_at timestamptz not null default now(),

  constraint accounting_entry_lines_entry_scope_fkey
    foreign key (accounting_entry_id, workspace_id, business_entity_id)
    references public.accounting_entries (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint accounting_entry_lines_account_scope_fkey
    foreign key (account_id, workspace_id, business_entity_id)
    references public.chart_of_accounts (id, workspace_id, business_entity_id)
    on update restrict on delete restrict,

  constraint accounting_entry_lines_number_check
    check (line_number > 0),

  constraint accounting_entry_lines_description_check
    check (description is null or char_length(btrim(description)) between 1 and 500),

  constraint accounting_entry_lines_debit_nonnegative_check
    check (debit_amount >= 0),

  constraint accounting_entry_lines_credit_nonnegative_check
    check (credit_amount >= 0),

  constraint accounting_entry_lines_one_sided_amount_check
    check (
      (debit_amount > 0 and credit_amount = 0)
      or (credit_amount > 0 and debit_amount = 0)
    ),

  constraint accounting_entry_lines_entry_line_unique
    unique (accounting_entry_id, line_number)
);

create index accounting_entries_workspace_entity_date_idx
  on public.accounting_entries (workspace_id, business_entity_id, entry_date desc);

create index accounting_entries_period_status_idx
  on public.accounting_entries (accounting_period_id, status);

create index accounting_entries_journal_idx
  on public.accounting_entries (accounting_journal_id);

create index accounting_entries_created_by_idx
  on public.accounting_entries (created_by);

create index accounting_entries_updated_by_idx
  on public.accounting_entries (updated_by);

create index accounting_entry_lines_entry_scope_idx
  on public.accounting_entry_lines (accounting_entry_id, workspace_id, business_entity_id);

create index accounting_entry_lines_account_scope_idx
  on public.accounting_entry_lines (account_id, workspace_id, business_entity_id);

create index accounting_entry_lines_workspace_entity_idx
  on public.accounting_entry_lines (workspace_id, business_entity_id);

create trigger accounting_entries_set_updated_at
  before update on public.accounting_entries
  for each row execute function public.set_updated_at();

alter table public.accounting_entries enable row level security;
alter table public.accounting_entries force row level security;
alter table public.accounting_entry_lines enable row level security;
alter table public.accounting_entry_lines force row level security;

create policy accounting_entries_select_member
  on public.accounting_entries for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy accounting_entries_insert_editor
  on public.accounting_entries for insert to authenticated
  with check (
    (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
    and status = 'draft'
    and created_by = (select auth.uid())
    and updated_by = (select auth.uid())
    and exists (
      select 1
      from public.accounting_periods p
      where p.id = accounting_period_id
        and p.workspace_id = accounting_entries.workspace_id
        and p.business_entity_id = accounting_entries.business_entity_id
        and p.status = 'open'
        and accounting_entries.entry_date between p.start_date and p.end_date
    )
    and exists (
      select 1
      from public.accounting_journals j
      where j.id = accounting_journal_id
        and j.workspace_id = accounting_entries.workspace_id
        and j.business_entity_id = accounting_entries.business_entity_id
        and j.is_active
    )
  );

create policy accounting_entries_update_editor
  on public.accounting_entries for update to authenticated
  using (
    status = 'draft'
    and (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
  )
  with check (
    status = 'draft'
    and updated_by = (select auth.uid())
    and (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
    and exists (
      select 1
      from public.accounting_periods p
      where p.id = accounting_period_id
        and p.workspace_id = accounting_entries.workspace_id
        and p.business_entity_id = accounting_entries.business_entity_id
        and p.status = 'open'
        and accounting_entries.entry_date between p.start_date and p.end_date
    )
    and exists (
      select 1
      from public.accounting_journals j
      where j.id = accounting_journal_id
        and j.workspace_id = accounting_entries.workspace_id
        and j.business_entity_id = accounting_entries.business_entity_id
        and j.is_active
    )
  );

create policy accounting_entry_lines_select_member
  on public.accounting_entry_lines for select to authenticated
  using ((select private.is_workspace_member(workspace_id)));

create policy accounting_entry_lines_insert_editor
  on public.accounting_entry_lines for insert to authenticated
  with check (
    (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
    and exists (
      select 1
      from public.accounting_entries e
      join public.accounting_periods p
        on p.id = e.accounting_period_id
       and p.workspace_id = e.workspace_id
       and p.business_entity_id = e.business_entity_id
      join public.chart_of_accounts a
        on a.id = accounting_entry_lines.account_id
       and a.workspace_id = accounting_entry_lines.workspace_id
       and a.business_entity_id = accounting_entry_lines.business_entity_id
      where e.id = accounting_entry_lines.accounting_entry_id
        and e.workspace_id = accounting_entry_lines.workspace_id
        and e.business_entity_id = accounting_entry_lines.business_entity_id
        and e.status = 'draft'
        and p.status = 'open'
        and a.is_active
        and not a.is_group
        and a.allow_manual_entries
    )
  );

create policy accounting_entry_lines_update_editor
  on public.accounting_entry_lines for update to authenticated
  using (
    (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
    and exists (
      select 1
      from public.accounting_entries e
      join public.accounting_periods p
        on p.id = e.accounting_period_id
       and p.workspace_id = e.workspace_id
       and p.business_entity_id = e.business_entity_id
      where e.id = accounting_entry_lines.accounting_entry_id
        and e.workspace_id = accounting_entry_lines.workspace_id
        and e.business_entity_id = accounting_entry_lines.business_entity_id
        and e.status = 'draft'
        and p.status = 'open'
    )
  )
  with check (
    (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
    and exists (
      select 1
      from public.accounting_entries e
      join public.accounting_periods p
        on p.id = e.accounting_period_id
       and p.workspace_id = e.workspace_id
       and p.business_entity_id = e.business_entity_id
      join public.chart_of_accounts a
        on a.id = accounting_entry_lines.account_id
       and a.workspace_id = accounting_entry_lines.workspace_id
       and a.business_entity_id = accounting_entry_lines.business_entity_id
      where e.id = accounting_entry_lines.accounting_entry_id
        and e.workspace_id = accounting_entry_lines.workspace_id
        and e.business_entity_id = accounting_entry_lines.business_entity_id
        and e.status = 'draft'
        and p.status = 'open'
        and a.is_active
        and not a.is_group
        and a.allow_manual_entries
    )
  );

create policy accounting_entry_lines_delete_editor
  on public.accounting_entry_lines for delete to authenticated
  using (
    (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
    and exists (
      select 1
      from public.accounting_entries e
      join public.accounting_periods p
        on p.id = e.accounting_period_id
       and p.workspace_id = e.workspace_id
       and p.business_entity_id = e.business_entity_id
      where e.id = accounting_entry_lines.accounting_entry_id
        and e.workspace_id = accounting_entry_lines.workspace_id
        and e.business_entity_id = accounting_entry_lines.business_entity_id
        and e.status = 'draft'
        and p.status = 'open'
    )
  );

revoke all on public.accounting_entries from anon, authenticated;
revoke all on public.accounting_entry_lines from anon, authenticated;

grant select on public.accounting_entries to authenticated;
grant insert (
  workspace_id, business_entity_id, accounting_period_id, accounting_journal_id,
  entry_date, description, external_reference, source_type, source_reference
) on public.accounting_entries to authenticated;
grant update (
  accounting_period_id, accounting_journal_id, entry_date, description,
  external_reference, source_type, source_reference, updated_by
) on public.accounting_entries to authenticated;

grant select on public.accounting_entry_lines to authenticated;
grant insert (
  workspace_id, business_entity_id, accounting_entry_id, line_number,
  account_id, description, debit_amount, credit_amount
) on public.accounting_entry_lines to authenticated;
grant update (
  line_number, account_id, description, debit_amount, credit_amount
) on public.accounting_entry_lines to authenticated;
grant delete on public.accounting_entry_lines to authenticated;

grant all on public.accounting_entries to service_role;
grant all on public.accounting_entry_lines to service_role;

commit;
