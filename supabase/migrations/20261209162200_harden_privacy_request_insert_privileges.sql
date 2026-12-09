-- Harden privacy request creation against forged identity and workflow fields.
-- Users may submit only the request fields; identity must match the active JWT.
revoke insert on table public.privacy_requests from authenticated;
grant insert (user_id, email, request_type, details)
  on table public.privacy_requests to authenticated;

drop policy if exists "privacy_requests_insert_own" on public.privacy_requests;
create policy "privacy_requests_insert_own"
on public.privacy_requests
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and email = ((select auth.jwt()) ->> 'email')
  and status = 'received'
);
