-- Remove implicit Data API access for unauthenticated clients on existing public tables.
revoke all privileges on all tables in schema public from anon;

-- Replace broad inherited/default table grants with the minimum needed by the current RLS policies.
revoke all privileges on table
  public.profiles,
  public.workspace_invitations,
  public.workspace_members,
  public.workspace_settings,
  public.workspaces
from anon, authenticated;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update on table public.workspace_invitations to authenticated;
grant select on table public.workspace_members to authenticated;
grant select, insert, update, delete on table public.workspace_settings to authenticated;
grant select, insert, update on table public.workspaces to authenticated;

-- Restore grants required by existing admin/member RLS policies.
grant select, insert, update on table public.business_entity_private_details to authenticated;
grant select, insert, update on table public.workspace_currency_settings to authenticated;
