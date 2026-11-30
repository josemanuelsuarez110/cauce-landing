-- set_updated_at is trigger-only; callers do not need direct EXECUTE permission.
revoke execute on function public.set_updated_at() from public, anon, authenticated;
