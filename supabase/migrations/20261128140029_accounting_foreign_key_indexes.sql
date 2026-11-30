begin;

create index chart_of_accounts_parent_scope_fkey_idx
on public.chart_of_accounts (parent_account_id, workspace_id, business_entity_id);

create index accounting_periods_closed_by_fkey_idx
on public.accounting_periods (closed_by);

commit;
