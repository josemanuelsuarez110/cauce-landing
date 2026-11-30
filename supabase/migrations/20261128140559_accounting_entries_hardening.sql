begin;

create index accounting_entries_entity_workspace_fkey_idx
  on public.accounting_entries (business_entity_id, workspace_id);

create index accounting_entries_journal_scope_fkey_idx
  on public.accounting_entries (accounting_journal_id, workspace_id, business_entity_id);

create index accounting_entries_period_scope_fkey_idx
  on public.accounting_entries (accounting_period_id, workspace_id, business_entity_id);

drop policy accounting_entries_insert_editor on public.accounting_entries;
create policy accounting_entries_insert_editor
  on public.accounting_entries for insert to authenticated
  with check (
    (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
    and status = 'draft'
    and source_type = 'manual'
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

drop policy accounting_entries_update_editor on public.accounting_entries;
create policy accounting_entries_update_editor
  on public.accounting_entries for update to authenticated
  using (
    status = 'draft'
    and (select private.has_workspace_role(workspace_id, array['owner','admin','member']::text[]))
  )
  with check (
    status = 'draft'
    and source_type = 'manual'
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

commit;
