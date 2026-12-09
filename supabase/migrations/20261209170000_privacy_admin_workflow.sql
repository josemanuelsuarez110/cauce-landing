-- Privacy request administration with least-privilege RLS.
-- The administrator is seeded by verified account email; no service key is exposed to the app.

create table if not exists public.privacy_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.privacy_admins enable row level security;
alter table public.privacy_admins force row level security;

revoke all on table public.privacy_admins from anon;
revoke all on table public.privacy_admins from authenticated;
grant select on table public.privacy_admins to authenticated;

drop policy if exists privacy_admins_select_self on public.privacy_admins;
create policy privacy_admins_select_self
on public.privacy_admins
for select
to authenticated
using (user_id = (select auth.uid()));

insert into public.privacy_admins (user_id)
select id
from auth.users
where lower(email) = lower('josemanuelsuarez110@gmail.com')
  and email_confirmed_at is not null
on conflict (user_id) do nothing;

alter table public.privacy_requests
  add column if not exists updated_by uuid references auth.users(id) on delete set null;

alter table public.privacy_requests
  drop constraint if exists privacy_requests_status_check;

alter table public.privacy_requests
  add constraint privacy_requests_status_check
  check (status in ('received', 'in_review', 'responded', 'closed'));

revoke update on table public.privacy_requests from authenticated;
grant update (status, updated_at, updated_by)
  on table public.privacy_requests to authenticated;

drop policy if exists privacy_requests_admin_select on public.privacy_requests;
create policy privacy_requests_admin_select
on public.privacy_requests
for select
to authenticated
using (
  exists (
    select 1
    from public.privacy_admins a
    where a.user_id = (select auth.uid())
  )
);

drop policy if exists privacy_requests_admin_update on public.privacy_requests;
create policy privacy_requests_admin_update
on public.privacy_requests
for update
to authenticated
using (
  exists (
    select 1
    from public.privacy_admins a
    where a.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.privacy_admins a
    where a.user_id = (select auth.uid())
  )
);
