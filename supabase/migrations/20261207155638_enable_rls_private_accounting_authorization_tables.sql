-- Defense in depth for internal accounting authorization tables.
-- These tables are accessed only by narrowly scoped SECURITY DEFINER routines
-- owned by postgres (BYPASSRLS). No client-facing policies are intended.
ALTER TABLE private.accounting_entry_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.accounting_entry_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.accounting_period_transition_authorizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.accounting_posting_authorizations ENABLE ROW LEVEL SECURITY;
