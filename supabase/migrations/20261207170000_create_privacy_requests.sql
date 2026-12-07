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

revoke all on table public.privacy_requests from public, anon, authenticated, service_role;
grant usage on schema public to service_role;
grant insert, select, update on table public.privacy_requests to service_role;

comment on table public.privacy_requests is
  'Private intake of privacy-rights requests. Identity verification and fulfillment are manual; no data is deleted automatically.';


-- Durable consent evidence is stored separately from user-editable auth metadata.
create table if not exists public.user_privacy_consents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  privacy_notice_version text not null check (char_length(privacy_notice_version) between 1 and 32),
  privacy_consent_at timestamptz not null,
  marketing_consent boolean not null default false,
  marketing_consent_at timestamptz null,
  marketing_withdrawn_at timestamptz null,
  updated_at timestamptz not null default now(),
  check (marketing_consent = false or marketing_consent_at is not null)
);

alter table public.user_privacy_consents enable row level security;
alter table public.user_privacy_consents force row level security;
revoke all on table public.user_privacy_consents from public, anon, authenticated, service_role;
grant select, insert, update on table public.user_privacy_consents to service_role;

create or replace function public.capture_user_privacy_consent()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  consent_time timestamptz;
  marketing_allowed boolean;
begin
  if new.raw_user_meta_data ? 'privacy_consent_at'
     and new.raw_user_meta_data ? 'privacy_notice_version' then
    consent_time := coalesce(
      nullif(new.raw_user_meta_data ->> 'privacy_consent_at', '')::timestamptz,
      now()
    );
    marketing_allowed := coalesce(
      (new.raw_user_meta_data ->> 'marketing_consent')::boolean,
      false
    );

    insert into public.user_privacy_consents (
      user_id,
      privacy_notice_version,
      privacy_consent_at,
      marketing_consent,
      marketing_consent_at
    )
    values (
      new.id,
      left(new.raw_user_meta_data ->> 'privacy_notice_version', 32),
      consent_time,
      marketing_allowed,
      case when marketing_allowed then consent_time else null end
    )
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.capture_user_privacy_consent() from public, anon, authenticated;
grant execute on function public.capture_user_privacy_consent() to service_role;

drop trigger if exists capture_user_privacy_consent_after_signup on auth.users;
create trigger capture_user_privacy_consent_after_signup
after insert on auth.users
for each row execute function public.capture_user_privacy_consent();

comment on table public.user_privacy_consents is
  'Server-captured signup privacy and optional marketing consent evidence; not directly accessible to client roles.';
