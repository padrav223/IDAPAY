-- Pin search_path for all IDAPay database functions to avoid object shadowing.
ALTER FUNCTION public.idapay_claim_idempotency(UUID,TEXT,BYTEA,TIMESTAMPTZ)
  SET search_path = pg_catalog, public;
ALTER FUNCTION public.idapay_consume_webhook_nonce(UUID,BYTEA,TEXT,TIMESTAMPTZ,TIMESTAMPTZ)
  SET search_path = pg_catalog, public;
ALTER FUNCTION public.idapay_complete_idempotency(UUID,TEXT,BYTEA,INTEGER,JSONB,TEXT)
  SET search_path = pg_catalog, public;
ALTER FUNCTION public.idapay_purge_expired_security_records()
  SET search_path = pg_catalog, public;
