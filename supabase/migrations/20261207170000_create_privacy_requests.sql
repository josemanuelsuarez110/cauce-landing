-- Solicitudes autenticadas de privacidad. No ejecutan borrados automáticamente.
create table if not exists public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email text not null check (char_length(email) between 3 and 254),
  request_type text not null check (request_type in ('access', 'rectification', 'deletion', 'communications_unsubscribe')),
  details text null check (details is null or char_length(details) <= 1000),
  status text not null default 'received' check (status in ('received', 'in_review', 'completed', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.privacy_requests enable row level security;
alter table public.privacy_requests force row level security;

revoke all on table public.privacy_requests from anon, authenticated;
grant insert, select on table public.privacy_requests to authenticated;

create policy "privacy_requests_insert_own"
on public.privacy_requests
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "privacy_requests_select_own"
on public.privacy_requests
for select
to authenticated
using ((select auth.uid()) = user_id);

comment on table public.privacy_requests is
'Authenticated privacy requests for manual review; no automatic account or accounting-data deletion.';
