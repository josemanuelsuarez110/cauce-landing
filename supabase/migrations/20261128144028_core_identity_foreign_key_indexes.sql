begin;

-- Indices para las claves foraneas de usuarios del espacio de trabajo.
create index workspace_invitations_invited_by_idx
  on public.workspace_invitations (invited_by);

create index workspace_settings_updated_by_idx
  on public.workspace_settings (updated_by);

create index workspaces_created_by_idx
  on public.workspaces (created_by);

commit;
