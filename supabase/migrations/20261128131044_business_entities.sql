begin;

create table public.business_entities (
  id uuid primary key default gen_random_uuid(),

  workspace_id uuid not null,

  legal_name text not null,
  commercial_name text,

  entity_type text not null default 'legal_entity',
  legal_form text,

  country_code text not null default 'DO',

  status text not null default 'active',

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint business_entities_workspace_id_fkey
    foreign key (workspace_id)
    references public.workspaces(id)
    on delete restrict,

  constraint business_entities_id_workspace_unique
    unique (id, workspace_id),

  constraint business_entities_legal_name_check
    check (
      legal_name = btrim(legal_name)
      and char_length(legal_name) between 2 and 180
    ),

  constraint business_entities_commercial_name_check
    check (
      commercial_name is null
      or (
        commercial_name = btrim(commercial_name)
        and char_length(commercial_name) between 1 and 180
      )
    ),

  constraint business_entities_entity_type_check
    check (
      entity_type in (
        'individual',
        'legal_entity',
        'nonprofit',
        'public_entity',
        'other'
      )
    ),

  constraint business_entities_legal_form_check
    check (
      legal_form is null
      or (
        legal_form = btrim(legal_form)
        and char_length(legal_form) between 1 and 80
      )
    ),

  constraint business_entities_country_code_check
    check (country_code ~ '^[A-Z]{2}$'),

  constraint business_entities_status_check
    check (
      status in ('active', 'inactive', 'archived')
    )
);

create index business_entities_workspace_status_idx
on public.business_entities (workspace_id, status);

create trigger business_entities_set_updated_at
before update on public.business_entities
for each row
execute function public.set_updated_at();

create table public.business_entity_private_details (
  business_entity_id uuid not null,
  workspace_id uuid not null,

  tax_id_type text,
  tax_id text,

  email text,
  phone text,

  address_line_1 text,
  address_line_2 text,
  city text,
  province text,
  postal_code text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint business_entity_private_details_pkey
    primary key (business_entity_id, workspace_id),

  constraint business_entity_private_details_entity_workspace_fkey
    foreign key (business_entity_id, workspace_id)
    references public.business_entities(id, workspace_id)
    on delete restrict,

  constraint business_entity_private_details_tax_id_type_check
    check (
      tax_id_type is null
      or tax_id_type in ('rnc', 'cedula', 'foreign_id')
    ),

  constraint business_entity_private_details_tax_id_pair_check
    check (
      (tax_id is null and tax_id_type is null)
      or (
        tax_id is not null
        and tax_id_type is not null
        and tax_id = btrim(tax_id)
        and char_length(tax_id) between 3 and 32
      )
    ),

  constraint business_entity_private_details_email_check
    check (
      email is null
      or (
        email = btrim(email)
        and char_length(email) between 3 and 254
      )
    ),

  constraint business_entity_private_details_phone_check
    check (
      phone is null
      or (
        phone = btrim(phone)
        and char_length(phone) between 1 and 32
      )
    )
);

create index business_entity_private_details_workspace_idx
on public.business_entity_private_details (workspace_id);

create unique index business_entity_private_details_workspace_tax_id_uidx
on public.business_entity_private_details (
  workspace_id,
  tax_id_type,
  tax_id
)
where tax_id is not null;

create trigger business_entity_private_details_set_updated_at
before update on public.business_entity_private_details
for each row
execute function public.set_updated_at();

alter table public.business_entities
enable row level security;

alter table public.business_entities
force row level security;

alter table public.business_entity_private_details
enable row level security;

alter table public.business_entity_private_details
force row level security;

create policy business_entities_select_member
on public.business_entities
for select
to authenticated
using (
  private.is_workspace_member(workspace_id)
);

create policy business_entities_insert_admin
on public.business_entities
for insert
to authenticated
with check (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
);

create policy business_entities_update_admin
on public.business_entities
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

create policy business_entity_private_details_select_admin
on public.business_entity_private_details
for select
to authenticated
using (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
);

create policy business_entity_private_details_insert_admin
on public.business_entity_private_details
for insert
to authenticated
with check (
  private.has_workspace_role(
    workspace_id,
    array['owner','admin']
  )
);

create policy business_entity_private_details_update_admin
on public.business_entity_private_details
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

revoke all on table public.business_entities
from public, anon, authenticated;

revoke all on table public.business_entity_private_details
from public, anon, authenticated;

grant select
on table public.business_entities
to authenticated;

grant insert (
  workspace_id,
  legal_name,
  commercial_name,
  entity_type,
  legal_form,
  country_code,
  status
)
on table public.business_entities
to authenticated;

grant update (
  legal_name,
  commercial_name,
  entity_type,
  legal_form,
  country_code,
  status
)
on table public.business_entities
to authenticated;

grant select
on table public.business_entity_private_details
to authenticated;

grant insert (
  business_entity_id,
  workspace_id,
  tax_id_type,
  tax_id,
  email,
  phone,
  address_line_1,
  address_line_2,
  city,
  province,
  postal_code
)
on table public.business_entity_private_details
to authenticated;

grant update (
  tax_id_type,
  tax_id,
  email,
  phone,
  address_line_1,
  address_line_2,
  city,
  province,
  postal_code
)
on table public.business_entity_private_details
to authenticated;

grant all
on table public.business_entities
to service_role;

grant all
on table public.business_entity_private_details
to service_role;

commit;
