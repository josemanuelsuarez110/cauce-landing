begin;

lock table public.business_entities in access exclusive mode;

do $$
begin
  if exists (select 1 from public.business_entities) then
    raise exception
      'Cannot add functional_currency_code: business_entities contains rows without an explicitly assigned functional currency';
  end if;
end;
$$;

create table public.currencies (
  code text primary key,
  name text not null,
  symbol text not null,
  decimal_places smallint not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint currencies_code_check
    check (code ~ '^[A-Z]{3}$'),

  constraint currencies_name_check
    check (
      name = btrim(name)
      and char_length(name) > 0
    ),

  constraint currencies_symbol_check
    check (
      symbol = btrim(symbol)
      and char_length(symbol) > 0
    ),

  constraint currencies_decimal_places_check
    check (decimal_places between 0 and 4)
);

create trigger currencies_set_updated_at
before update on public.currencies
for each row
execute function public.set_updated_at();

alter table public.currencies
enable row level security;

alter table public.currencies
force row level security;

create policy currencies_select_authenticated
on public.currencies
for select
to authenticated
using (true);

revoke all on table public.currencies
from public, anon, authenticated;

grant select
on table public.currencies
to authenticated;

grant all
on table public.currencies
to service_role;

insert into public.currencies (code, name, symbol, decimal_places)
values
  ('DOP', 'Dominican Peso', 'RD$', 2),
  ('USD', 'US Dollar', '$', 2)
on conflict (code) do nothing;

create table public.workspace_currency_settings (
  workspace_id uuid primary key,
  default_currency_code text not null default 'DOP',
  presentation_currency_code text not null default 'DOP',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid null default auth.uid(),

  constraint workspace_currency_settings_workspace_id_fkey
    foreign key (workspace_id)
    references public.workspaces(id)
    on delete restrict,

  constraint workspace_currency_settings_default_currency_code_fkey
    foreign key (default_currency_code)
    references public.currencies(code)
    on delete restrict,

  constraint workspace_currency_settings_presentation_currency_code_fkey
    foreign key (presentation_currency_code)
    references public.currencies(code)
    on delete restrict,

  constraint workspace_currency_settings_updated_by_fkey
    foreign key (updated_by)
    references auth.users(id)
    on delete set null
);

create trigger workspace_currency_settings_set_updated_at
before update on public.workspace_currency_settings
for each row
execute function public.set_updated_at();

alter table public.workspace_currency_settings
enable row level security;

alter table public.workspace_currency_settings
force row level security;

create policy workspace_currency_settings_select_member
on public.workspace_currency_settings
for select
to authenticated
using (
  private.is_workspace_member(workspace_id)
);

create policy workspace_currency_settings_insert_admin
on public.workspace_currency_settings
for insert
to authenticated
with check (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
  and updated_by = (select auth.uid())
);

create policy workspace_currency_settings_update_admin
on public.workspace_currency_settings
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
  and updated_by = (select auth.uid())
);

revoke all on table public.workspace_currency_settings
from public, anon, authenticated;

grant select
on table public.workspace_currency_settings
to authenticated;

grant insert (
  workspace_id,
  default_currency_code,
  presentation_currency_code,
  updated_by
)
on table public.workspace_currency_settings
to authenticated;

grant update (
  default_currency_code,
  presentation_currency_code,
  updated_by
)
on table public.workspace_currency_settings
to authenticated;

grant all
on table public.workspace_currency_settings
to service_role;

alter table public.business_entities
add column functional_currency_code text not null;

alter table public.business_entities
add constraint business_entities_functional_currency_code_fkey
foreign key (functional_currency_code)
references public.currencies(code)
on delete restrict;

grant insert (functional_currency_code)
on table public.business_entities
to authenticated;

grant update (functional_currency_code)
on table public.business_entities
to authenticated;

create table public.exchange_rates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_entity_id uuid null,
  base_currency_code text not null,
  quote_currency_code text not null,
  rate numeric(24,12) not null,
  rate_type text not null,
  effective_date date not null,
  source text not null,
  source_reference text null,
  created_by uuid null,
  created_at timestamptz not null default now(),

  constraint exchange_rates_workspace_id_fkey
    foreign key (workspace_id)
    references public.workspaces(id)
    on delete cascade,

  constraint exchange_rates_entity_workspace_fkey
    foreign key (business_entity_id, workspace_id)
    references public.business_entities(id, workspace_id)
    on delete restrict,

  constraint exchange_rates_base_currency_code_fkey
    foreign key (base_currency_code)
    references public.currencies(code)
    on delete restrict,

  constraint exchange_rates_quote_currency_code_fkey
    foreign key (quote_currency_code)
    references public.currencies(code)
    on delete restrict,

  constraint exchange_rates_created_by_fkey
    foreign key (created_by)
    references auth.users(id)
    on delete set null,

  constraint exchange_rates_distinct_currencies_check
    check (base_currency_code <> quote_currency_code),

  constraint exchange_rates_rate_positive_check
    check (rate > 0),

  constraint exchange_rates_rate_type_check
    check (rate_type in ('spot', 'closing', 'average', 'transaction')),

  constraint exchange_rates_source_check
    check (
      source = btrim(source)
      and char_length(source) > 0
    ),

  constraint exchange_rates_source_reference_check
    check (
      source_reference is null
      or (
        source_reference = btrim(source_reference)
        and char_length(source_reference) > 0
      )
    )
);

comment on column public.exchange_rates.rate is
'Una unidad de la moneda base equivale a rate unidades de la moneda cotizada. No invertir automáticamente tasas.';

create index exchange_rates_workspace_effective_date_idx
on public.exchange_rates (workspace_id, effective_date desc);

create index exchange_rates_workspace_currencies_effective_date_idx
on public.exchange_rates (
  workspace_id,
  base_currency_code,
  quote_currency_code,
  effective_date desc
);

create index exchange_rates_business_entity_workspace_idx
on public.exchange_rates (business_entity_id, workspace_id)
where business_entity_id is not null;

create unique index exchange_rates_global_unique_idx
on public.exchange_rates (
  workspace_id,
  base_currency_code,
  quote_currency_code,
  rate_type,
  effective_date,
  source
)
where business_entity_id is null;

create unique index exchange_rates_entity_unique_idx
on public.exchange_rates (
  workspace_id,
  business_entity_id,
  base_currency_code,
  quote_currency_code,
  rate_type,
  effective_date,
  source
)
where business_entity_id is not null;

alter table public.exchange_rates
enable row level security;

alter table public.exchange_rates
force row level security;

create policy exchange_rates_select_member
on public.exchange_rates
for select
to authenticated
using (
  private.is_workspace_member(workspace_id)
);

create policy exchange_rates_insert_admin
on public.exchange_rates
for insert
to authenticated
with check (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
);

revoke all on table public.exchange_rates
from public, anon, authenticated, service_role;

grant select, insert
on table public.exchange_rates
to authenticated;

grant select, insert
on table public.exchange_rates
to service_role;

commit;
