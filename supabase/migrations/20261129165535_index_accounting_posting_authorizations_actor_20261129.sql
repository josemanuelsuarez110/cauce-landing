BEGIN;

CREATE INDEX IF NOT EXISTS accounting_posting_authorizations_actor_id_idx
ON private.accounting_posting_authorizations (actor_id);

COMMIT;
