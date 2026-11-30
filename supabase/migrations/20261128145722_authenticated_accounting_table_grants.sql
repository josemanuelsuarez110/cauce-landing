grant select, insert, update on table public.workspaces to authenticated;
revoke delete on table public.workspaces from authenticated;

revoke insert, update, delete on table public.workspace_members from authenticated;
grant select on table public.workspace_members to authenticated;

grant select, insert, update on table public.business_entities to authenticated;
revoke delete on table public.business_entities from authenticated;

grant select, insert, update on table public.chart_of_accounts to authenticated;
revoke delete on table public.chart_of_accounts from authenticated;

grant select, insert, update on table public.accounting_periods to authenticated;
revoke delete on table public.accounting_periods from authenticated;

grant select, insert, update on table public.accounting_journals to authenticated;
revoke delete on table public.accounting_journals from authenticated;

grant select, insert, update on table public.accounting_entries to authenticated;
revoke delete on table public.accounting_entries from authenticated;

grant select, insert, update, delete on table public.accounting_entry_lines to authenticated;
