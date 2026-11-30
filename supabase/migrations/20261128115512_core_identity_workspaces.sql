begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_length check (
    display_name is null or char_length(display_name) between 1 and 120
  )
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  workspace_type text not null default 'personal',
  status text not null default 'active',
  created_by uuid not null references auth.users(id) on delete restrict default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspaces_name_length check (char_length(trim(name)) between 2 and 120),
  constraint workspaces_type_check check (workspace_type in ('personal','family','business')),
  constraint workspaces_status_check check (status in ('active','suspended','archived'))
);

create table public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member',
  status text not null default 'active',
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint workspace_members_role_check check (role in ('owner','admin','member','viewer')),
  constraint workspace_members_status_check check (status in ('active','suspended','left')),
  constraint workspace_members_workspace_user_unique unique (workspace_id,user_id),
  constraint workspace_members_id_workspace_unique unique (id,workspace_id)
);

create table public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  role text not null default 'member',
  token_hash text not null unique,
  status text not null default 'pending',
  invited_by uuid not null references auth.users(id) on delete restrict,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint workspace_invitations_email_length check (char_length(trim(email)) between 3 and 254),
  constraint workspace_invitations_role_check check (role in ('admin','member','viewer')),
  constraint workspace_invitations_status_check check (status in ('pending','accepted','revoked','expired')),
  constraint workspace_invitations_token_hash_length check (char_length(token_hash) between 32 and 256)
);

create unique index workspace_invitations_pending_email_uidx
  on public.workspace_invitations (workspace_id, lower(email))
  where status = 'pending';

create index workspace_members_user_id_idx on public.workspace_members(user_id);
create index workspace_invitations_workspace_status_idx
  on public.workspace_invitations(workspace_id,status,expires_at);

create table public.workspace_settings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  setting_key text not null,
  setting_value jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspace_settings_key_length check (char_length(setting_key) between 1 and 100),
  constraint workspace_settings_workspace_key_unique unique (workspace_id,setting_key)
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger workspaces_set_updated_at
before update on public.workspaces
for each row execute function public.set_updated_at();

create trigger workspace_settings_set_updated_at
before update on public.workspace_settings
for each row execute function public.set_updated_at();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.profiles (id,display_name,avatar_url)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'),''),
      nullif(trim(new.raw_user_meta_data ->> 'name'),'')
    ),
    nullif(trim(new.raw_user_meta_data ->> 'avatar_url'),'')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

insert into public.profiles (id,display_name,avatar_url)
select
  u.id,
  coalesce(
    nullif(trim(u.raw_user_meta_data ->> 'full_name'),''),
    nullif(trim(u.raw_user_meta_data ->> 'name'),'')
  ),
  nullif(trim(u.raw_user_meta_data ->> 'avatar_url'),'')
from auth.users u
on conflict (id) do nothing;

create or replace function public.create_workspace_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.workspace_members (workspace_id,user_id,role,status)
  values (new.id,new.created_by,'owner','active');
  return new;
end;
$$;

revoke all on function public.create_workspace_owner_membership() from public, anon, authenticated;

create trigger on_workspace_created_add_owner
after insert on public.workspaces
for each row execute function public.create_workspace_owner_membership();

create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = (select auth.uid())
      and wm.status = 'active'
  );
$$;

create or replace function public.has_workspace_role(p_workspace_id uuid,p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = (select auth.uid())
      and wm.status = 'active'
      and wm.role = any(p_roles)
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public, anon;
revoke all on function public.has_workspace_role(uuid,text[]) from public, anon;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid,text[]) to authenticated;

alter table public.profiles enable row level security;
alter table public.profiles force row level security;
alter table public.workspaces enable row level security;
alter table public.workspaces force row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_members force row level security;
alter table public.workspace_invitations enable row level security;
alter table public.workspace_invitations force row level security;
alter table public.workspace_settings enable row level security;
alter table public.workspace_settings force row level security;

create policy profiles_select_self
on public.profiles for select to authenticated
using (id = (select auth.uid()));

create policy profiles_insert_self
on public.profiles for insert to authenticated
with check (id = (select auth.uid()));

create policy profiles_update_self
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy workspaces_select_member
on public.workspaces for select to authenticated
using (public.is_workspace_member(id));

create policy workspaces_insert_creator
on public.workspaces for insert to authenticated
with check (created_by = (select auth.uid()));

create policy workspaces_update_admin
on public.workspaces for update to authenticated
using (public.has_workspace_role(id,array['owner','admin']))
with check (public.has_workspace_role(id,array['owner','admin']));

create policy workspace_members_select_member
on public.workspace_members for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy workspace_invitations_select_admin
on public.workspace_invitations for select to authenticated
using (public.has_workspace_role(workspace_id,array['owner','admin']));

create policy workspace_invitations_insert_admin
on public.workspace_invitations for insert to authenticated
with check (
  public.has_workspace_role(workspace_id,array['owner','admin'])
  and invited_by = (select auth.uid())
);

create policy workspace_invitations_update_admin
on public.workspace_invitations for update to authenticated
using (public.has_workspace_role(workspace_id,array['owner','admin']))
with check (public.has_workspace_role(workspace_id,array['owner','admin']));

create policy workspace_settings_select_member
on public.workspace_settings for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy workspace_settings_insert_admin
on public.workspace_settings for insert to authenticated
with check (
  public.has_workspace_role(workspace_id,array['owner','admin'])
  and (updated_by is null or updated_by = (select auth.uid()))
);

create policy workspace_settings_update_admin
on public.workspace_settings for update to authenticated
using (public.has_workspace_role(workspace_id,array['owner','admin']))
with check (
  public.has_workspace_role(workspace_id,array['owner','admin'])
  and (updated_by is null or updated_by = (select auth.uid()))
);

create policy workspace_settings_delete_admin
on public.workspace_settings for delete to authenticated
using (public.has_workspace_role(workspace_id,array['owner','admin']));

grant select,insert,update on public.profiles to authenticated;
grant select,insert,update on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select,insert,update on public.workspace_invitations to authenticated;
grant select,insert,update,delete on public.workspace_settings to authenticated;

commit;
