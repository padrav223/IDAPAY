-- Explicit retention cleanup for transient replay/idempotency records.
-- Schedule this function with the deployment's trusted job runner.
-- Keep the retention window aligned with webhook provider retry policies.

CREATE OR REPLACE FUNCTION idapay_purge_expired_security_records()
RETURNS TABLE (idempotency_rows BIGINT, webhook_nonce_rows BIGINT)
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM idapay_idempotency
   WHERE expires_at <= clock_timestamp();
  GET DIAGNOSTICS idempotency_rows = ROW_COUNT;

  DELETE FROM idapay_webhook_nonces
   WHERE expires_at <= clock_timestamp();
  GET DIAGNOSTICS webhook_nonce_rows = ROW_COUNT;

  RETURN NEXT;
END;
$$;

-- Do not grant execution to public application clients. Grant only to the
-- deployment's maintenance role after reviewing retention requirements.
