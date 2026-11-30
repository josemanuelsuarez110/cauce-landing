begin;

create index business_entities_functional_currency_code_idx
on public.business_entities (functional_currency_code);

create index exchange_rates_base_currency_code_idx
on public.exchange_rates (base_currency_code);

create index exchange_rates_quote_currency_code_idx
on public.exchange_rates (quote_currency_code);

create index exchange_rates_created_by_idx
on public.exchange_rates (created_by)
where created_by is not null;

create index workspace_currency_settings_default_currency_code_idx
on public.workspace_currency_settings (default_currency_code);

create index workspace_currency_settings_presentation_currency_code_idx
on public.workspace_currency_settings (presentation_currency_code);

create index workspace_currency_settings_updated_by_idx
on public.workspace_currency_settings (updated_by)
where updated_by is not null;

commit;
