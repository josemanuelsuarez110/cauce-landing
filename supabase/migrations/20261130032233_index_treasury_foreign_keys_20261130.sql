-- Synchronization of migration already applied remotely.
-- Remote version: 20261130032233
-- Project: cauce-development
-- This file records the existing remote migration locally.
-- Do not reapply it to the remote database.

CREATE INDEX IF NOT EXISTS treasury_accounts_chart_scope_fkey_idx
ON public.treasury_accounts (chart_account_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_accounts_currency_fkey_idx
ON public.treasury_accounts (currency_code);

CREATE INDEX IF NOT EXISTS treasury_movements_account_scope_fkey_idx
ON public.treasury_movements (treasury_account_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_movements_counterpart_scope_fkey_idx
ON public.treasury_movements (counterpart_account_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_movements_entry_scope_fkey_idx
ON public.treasury_movements (accounting_entry_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_movements_journal_scope_fkey_idx
ON public.treasury_movements (accounting_journal_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_movements_period_scope_fkey_idx
ON public.treasury_movements (accounting_period_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_movements_transfer_scope_fkey_idx
ON public.treasury_movements (transfer_id, workspace_id, business_entity_id)
WHERE transfer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS treasury_reconciliation_items_movement_scope_fkey_idx
ON public.treasury_reconciliation_items (treasury_movement_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_reconciliation_items_reconciliation_scope_fkey_idx
ON public.treasury_reconciliation_items (reconciliation_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_reconciliations_account_scope_fkey_idx
ON public.treasury_reconciliations (treasury_account_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_transfers_destination_scope_fkey_idx
ON public.treasury_transfers (destination_account_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_transfers_incoming_scope_fkey_idx
ON public.treasury_transfers (incoming_movement_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_transfers_journal_scope_fkey_idx
ON public.treasury_transfers (accounting_journal_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_transfers_outgoing_scope_fkey_idx
ON public.treasury_transfers (outgoing_movement_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_transfers_period_scope_fkey_idx
ON public.treasury_transfers (accounting_period_id, workspace_id, business_entity_id);

CREATE INDEX IF NOT EXISTS treasury_transfers_source_scope_fkey_idx
ON public.treasury_transfers (source_account_id, workspace_id, business_entity_id);
