create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

do $$
begin
  if to_regprocedure('public.is_workspace_member(uuid)') is not null then
    alter function public.is_workspace_member(uuid) set schema private;
  end if;
  if to_regprocedure('public.has_workspace_role(uuid,text[])') is not null then
    alter function public.has_workspace_role(uuid,text[]) set schema private;
  end if;
  if to_regprocedure('private.is_workspace_member(uuid)') is null
     or to_regprocedure('private.has_workspace_role(uuid,text[])') is null then
    raise exception 'Workspace authorization helpers are missing';
  end if;
end;
$$;

revoke all on function private.is_workspace_member(uuid) from public, anon;
revoke all on function private.has_workspace_role(uuid,text[]) from public, anon;
grant execute on function private.is_workspace_member(uuid) to authenticated;
grant execute on function private.has_workspace_role(uuid,text[]) to authenticated;
