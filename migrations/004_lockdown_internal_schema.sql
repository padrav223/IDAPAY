-- Internal IDAPay security objects: no direct Supabase Data API access.
-- The trusted server connects with a database role and performs authorization.
ALTER TABLE public.idapay_api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idapay_idempotency ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idapay_webhook_nonces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idapay_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idapay_audit_checkpoints ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.idapay_api_keys,
  public.idapay_idempotency,
  public.idapay_webhook_nonces,
  public.idapay_audit_log,
  public.idapay_audit_checkpoints
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.idapay_claim_idempotency(UUID,TEXT,BYTEA,TIMESTAMPTZ)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.idapay_consume_webhook_nonce(UUID,BYTEA,TEXT,TIMESTAMPTZ,TIMESTAMPTZ)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.idapay_complete_idempotency(UUID,TEXT,BYTEA,INTEGER,JSONB,TEXT)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.idapay_purge_expired_security_records()
  FROM PUBLIC, anon, authenticated;
