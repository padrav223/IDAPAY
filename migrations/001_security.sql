-- IDAPay security persistence schema (PostgreSQL 14+)
-- Apply through a migration runner. Never store raw API keys or webhook secrets.

CREATE TABLE IF NOT EXISTS idapay_api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash BYTEA NOT NULL UNIQUE,
  label TEXT NOT NULL,
  scopes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  CHECK (octet_length(key_hash) = 32)
);

CREATE INDEX IF NOT EXISTS idapay_api_keys_owner_status_idx
  ON idapay_api_keys (owner_id, status);

CREATE TABLE IF NOT EXISTS idapay_idempotency (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  api_key_id UUID NOT NULL REFERENCES idapay_api_keys(id),
  idempotency_key TEXT NOT NULL,
  request_hash BYTEA NOT NULL,
  response_status INTEGER,
  response_body JSONB,
  state TEXT NOT NULL DEFAULT 'processing'
    CHECK (state IN ('processing', 'completed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  UNIQUE (api_key_id, idempotency_key),
  CHECK (octet_length(request_hash) = 32)
);

CREATE INDEX IF NOT EXISTS idapay_idempotency_expiry_idx
  ON idapay_idempotency (expires_at);

CREATE TABLE IF NOT EXISTS idapay_webhook_nonces (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  endpoint_id UUID NOT NULL,
  nonce_hash BYTEA NOT NULL,
  event_id TEXT NOT NULL,
  signed_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  UNIQUE (endpoint_id, nonce_hash),
  UNIQUE (endpoint_id, event_id),
  CHECK (octet_length(nonce_hash) = 32)
);

CREATE INDEX IF NOT EXISTS idapay_webhook_nonces_expiry_idx
  ON idapay_webhook_nonces (expires_at);

CREATE TABLE IF NOT EXISTS idapay_audit_log (
  sequence BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at TIMESTAMPTZ NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  outcome TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  details_digest BYTEA,
  previous_hash BYTEA NOT NULL,
  record_hash BYTEA NOT NULL UNIQUE,
  CHECK (octet_length(previous_hash) = 32),
  CHECK (octet_length(record_hash) = 32),
  CHECK (details_digest IS NULL OR octet_length(details_digest) = 32)
);

CREATE INDEX IF NOT EXISTS idapay_audit_log_resource_idx
  ON idapay_audit_log (resource_type, resource_id, sequence);

CREATE TABLE IF NOT EXISTS idapay_audit_checkpoints (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  through_sequence BIGINT NOT NULL UNIQUE,
  chain_head BYTEA NOT NULL,
  signature BYTEA NOT NULL,
  signing_key_id TEXT NOT NULL,
  anchored_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  external_reference TEXT,
  CHECK (octet_length(chain_head) = 32),
  CHECK (octet_length(signature) > 0)
);

-- Application role guidance:
-- * Runtime role: INSERT/SELECT on audit log; no UPDATE/DELETE.
-- * Separate migration/admin role for schema changes.
-- * Checkpoint signer key must remain outside PostgreSQL.
-- * Use a transaction + advisory lock or serialized writer when appending
--   audit rows, so concurrent writers cannot fork the hash chain.
-- * Periodically export signed checkpoints to independently controlled storage.
