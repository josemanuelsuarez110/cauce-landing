begin;

revoke insert, update
on table public.business_entities
from authenticated;

revoke insert, update
on table public.business_entity_private_details
from authenticated;

commit;
