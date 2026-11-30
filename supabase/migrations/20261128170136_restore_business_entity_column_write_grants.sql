begin;

grant insert (workspace_id, legal_name, commercial_name, entity_type, legal_form, country_code, status)
on table public.business_entities
to authenticated;

grant update (legal_name, commercial_name, entity_type, legal_form, country_code, status)
on table public.business_entities
to authenticated;

grant insert (business_entity_id, workspace_id, tax_id_type, tax_id, email, phone, address_line_1, address_line_2, city, province, postal_code)
on table public.business_entity_private_details
to authenticated;

grant update (tax_id_type, tax_id, email, phone, address_line_1, address_line_2, city, province, postal_code)
on table public.business_entity_private_details
to authenticated;

commit;
