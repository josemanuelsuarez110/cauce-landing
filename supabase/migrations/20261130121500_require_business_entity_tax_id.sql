begin;

create or replace function public.create_business_entity_with_tax_id(
  p_workspace_id uuid, p_legal_name text, p_commercial_name text,
  p_entity_type text, p_legal_form text, p_country_code text,
  p_functional_currency_code text, p_tax_id_type text, p_tax_id text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_entity_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_workspace_id is null then
    raise exception 'Workspace ID is required' using errcode = '22023';
  end if;

  if not private.has_workspace_role(p_workspace_id, array['owner','admin']) then
    raise exception 'Workspace permission denied' using errcode = '42501';
  end if;

  if p_legal_name is null
     or char_length(btrim(p_legal_name)) not between 2 and 180
     or p_entity_type is null
     or p_entity_type not in ('individual','legal_entity','nonprofit','public_entity','other')
     or p_country_code is null
     or p_country_code !~ '^[A-Z]{2}$'
     or p_functional_currency_code is null
     or p_functional_currency_code not in ('DOP','USD')
     or p_tax_id_type is null
     or p_tax_id is null then
    raise exception 'Invalid business entity data' using errcode = '22023';
  end if;

  if p_country_code = 'DO' then
    if p_entity_type = 'individual' then
      if p_tax_id_type is distinct from 'cedula' or (p_tax_id is null or p_tax_id !~ '^[0-9]{11}$') then
        raise exception 'A valid 11-digit Dominican ID is required' using errcode = '22023';
      end if;
    else
      if p_tax_id_type is distinct from 'rnc' or (p_tax_id is null or p_tax_id !~ '^[0-9]{9}$') then
        raise exception 'A valid 9-digit RNC is required' using errcode = '22023';
      end if;
    end if;
  elsif p_tax_id_type is distinct from 'foreign_id'
     or (p_tax_id is null or p_tax_id !~ '^[A-Za-z0-9]{3,32}$') then
    raise exception 'A valid foreign tax identifier is required' using errcode = '22023';
  end if;

  insert into public.business_entities (
    workspace_id, legal_name, commercial_name, entity_type,
    legal_form, country_code, functional_currency_code, status
  )
  values (
    p_workspace_id, btrim(p_legal_name),
    nullif(btrim(coalesce(p_commercial_name,'')), ''),
    p_entity_type, nullif(btrim(coalesce(p_legal_form,'')), ''),
    p_country_code, p_functional_currency_code, 'active'
  )
  returning id into v_entity_id;

  insert into public.business_entity_private_details (
    business_entity_id, workspace_id, tax_id_type, tax_id
  )
  values (v_entity_id, p_workspace_id, p_tax_id_type, p_tax_id);

  return v_entity_id;
end;
$$;

create or replace function public.update_business_entity_tax_id(
  p_workspace_id uuid, p_business_entity_id uuid, p_tax_id text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_country_code text;
  v_entity_type text;
  v_tax_id_type text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_workspace_id is null or p_business_entity_id is null then
    raise exception 'Workspace and business entity IDs are required'
      using errcode = '22023';
  end if;

  if not private.has_workspace_role(p_workspace_id, array['owner','admin']) then
    raise exception 'Workspace permission denied' using errcode = '42501';
  end if;

  select country_code, entity_type
    into v_country_code, v_entity_type
  from public.business_entities
  where id = p_business_entity_id and workspace_id = p_workspace_id;

  if not found then
    raise exception 'Business entity not found' using errcode = 'P0002';
  end if;

  if v_country_code is null or v_entity_type is null or p_tax_id is null then
    raise exception 'Entity tax information is incomplete'
      using errcode = '22023';
  end if;

  if v_country_code = 'DO' then
    if v_entity_type = 'individual' then
      v_tax_id_type := 'cedula';
      if p_tax_id !~ '^[0-9]{11}$' then
        raise exception 'A valid 11-digit Dominican ID is required' using errcode = '22023';
      end if;
    else
      v_tax_id_type := 'rnc';
      if p_tax_id !~ '^[0-9]{9}$' then
        raise exception 'A valid 9-digit RNC is required' using errcode = '22023';
      end if;
    end if;
  else
    v_tax_id_type := 'foreign_id';
    if p_tax_id !~ '^[A-Za-z0-9]{3,32}$' then
      raise exception 'A valid foreign tax identifier is required' using errcode = '22023';
    end if;
  end if;

  insert into public.business_entity_private_details (
    business_entity_id, workspace_id, tax_id_type, tax_id
  )
  values (p_business_entity_id, p_workspace_id, v_tax_id_type, p_tax_id)
  on conflict (business_entity_id, workspace_id)
  do update set tax_id_type = excluded.tax_id_type, tax_id = excluded.tax_id;
end;
$$;

revoke all on function public.create_business_entity_with_tax_id(
  uuid,text,text,text,text,text,text,text,text
) from public, anon, authenticated;
grant execute on function public.create_business_entity_with_tax_id(
  uuid,text,text,text,text,text,text,text,text
) to authenticated;

revoke all on function public.update_business_entity_tax_id(uuid,uuid,text)
from public, anon, authenticated;
grant execute on function public.update_business_entity_tax_id(uuid,uuid,text)
to authenticated;

revoke insert (
  workspace_id, legal_name, commercial_name, entity_type,
  legal_form, country_code, status, functional_currency_code
) on public.business_entities from authenticated;

revoke insert (
  business_entity_id, workspace_id, tax_id_type, tax_id,
  email, phone, address_line_1, address_line_2, city, province, postal_code
) on public.business_entity_private_details from authenticated;

commit;
