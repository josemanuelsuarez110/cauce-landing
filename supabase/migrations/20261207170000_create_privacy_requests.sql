-- Privacy-rights request intake. Requests are private and processed manually after identity verification.
create table if not exists public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  name text null check (name is null or char_length(name) <= 100),
  email text not null check (char_length(email) between 3 and 254),
  request_type text not null check (request_type in ('access', 'rectification', 'cancellation', 'opposition', 'unsubscribe')),
  details text null check (details is null or char_length(details) <= 1000),
  status text not null default 'pending_verification'
    check (status in ('pending_verification', 'verified', 'in_progress', 'completed', 'rejected')),
  created_at timestamptz not null default now(),
  verified_at timestamptz null,
  resolved_at timestamptz null,
  resolution_notes text null check (resolution_notes is null or char_length(resolution_notes) <= 2000)
);

create index if not exists privacy_requests_status_created_at_idx
  on public.privacy_requests (status, created_at);

create index if not exists privacy_requests_email_created_at_idx
  on public.privacy_requests (email, created_at);

alter table public.privacy_requests enable row level security;
alter table public.privacy_requests force row level security;

revoke all on table public.privacy_requests from anon, authenticated, service_role;
grant usage on schema public to service_role;
grant insert, select, update on table public.privacy_requests to service_role;

comment on table public.privacy_requests is
  'Private intake of privacy-rights requests. Identity verification and fulfillment are manual; no data is deleted automatically.';
