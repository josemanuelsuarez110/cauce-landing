begin;

revoke insert, update on table public.chart_of_accounts from authenticated;
revoke insert, update on table public.accounting_periods from authenticated;
revoke insert, update on table public.accounting_journals from authenticated;
revoke insert, update on table public.accounting_entries from authenticated;
revoke insert, update on table public.accounting_entry_lines from authenticated;
revoke insert, update on table public.workspace_currency_settings from authenticated;

grant insert (
  workspace_id, business_entity_id, parent_account_id, account_code,
  account_name, description, account_type, normal_balance,
  is_group, is_active, allow_manual_entries
) on table public.chart_of_accounts to authenticated;

grant update (
  parent_account_id, account_code, account_name, description,
  account_type, normal_balance, is_group, is_active, allow_manual_entries
) on table public.chart_of_accounts to authenticated;

grant insert (
  workspace_id, business_entity_id, period_code, period_name, start_date, end_date
) on table public.accounting_periods to authenticated;

grant update (
  period_code, period_name, start_date, end_date
) on table public.accounting_periods to authenticated;

grant insert (
  workspace_id, business_entity_id, journal_code, journal_name,
  journal_type, description, is_active
) on table public.accounting_journals to authenticated;

grant update (
  journal_code, journal_name, journal_type, description, is_active
) on table public.accounting_journals to authenticated;

grant insert (
  workspace_id, business_entity_id, accounting_period_id, accounting_journal_id,
  entry_date, description, external_reference, source_type, source_reference
) on table public.accounting_entries to authenticated;

grant update (
  accounting_period_id, accounting_journal_id, entry_date, description,
  external_reference, source_type, source_reference, updated_by
) on table public.accounting_entries to authenticated;

grant insert (
  workspace_id, business_entity_id, accounting_entry_id, line_number,
  account_id, description, debit_amount, credit_amount
) on table public.accounting_entry_lines to authenticated;

grant update (
  line_number, account_id, description, debit_amount, credit_amount
) on table public.accounting_entry_lines to authenticated;

grant insert (
  workspace_id, default_currency_code, presentation_currency_code, updated_by
) on table public.workspace_currency_settings to authenticated;

grant update (
  default_currency_code, presentation_currency_code, updated_by
) on table public.workspace_currency_settings to authenticated;

commit;
