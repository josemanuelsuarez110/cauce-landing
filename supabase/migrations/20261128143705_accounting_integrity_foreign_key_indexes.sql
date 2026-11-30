begin;

-- Indices para las claves foraneas de auditoria contable.
create index accounting_entry_audit_actor_idx
  on private.accounting_entry_audit (actor_id);

create index accounting_entry_audit_entry_scope_fkey_idx
  on private.accounting_entry_audit (
    accounting_entry_id,
    workspace_id,
    business_entity_id
  );

-- Indices para las claves foraneas de secuencias contables.
create index accounting_entry_sequences_journal_scope_fkey_idx
  on private.accounting_entry_sequences (
    accounting_journal_id,
    workspace_id,
    business_entity_id
  );

create index accounting_entry_sequences_period_scope_fkey_idx
  on private.accounting_entry_sequences (
    accounting_period_id,
    workspace_id,
    business_entity_id
  );

-- Indice para el usuario que contabilizo el asiento.
create index accounting_entries_posted_by_idx
  on public.accounting_entries (posted_by);

commit;
