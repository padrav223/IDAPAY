-- IDAPay atomic replay and idempotency primitives (PostgreSQL 14+)
-- These functions are database-side building blocks. The HTTP/API layer must
-- still authenticate the API key, validate inputs, and wrap business writes
-- plus idempotency completion in the same transaction.

CREATE OR REPLACE FUNCTION idapay_claim_idempotency(
  p_api_key_id UUID,
  p_idempotency_key TEXT,
  p_request_hash BYTEA,
  p_expires_at TIMESTAMPTZ
)
RETURNS TABLE (
  claimed BOOLEAN,
  stored_request_hash BYTEA,
  stored_state TEXT,
  stored_response_status INTEGER,
  stored_response_body JSONB
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_id BIGINT;
  v_row idapay_idempotency%ROWTYPE;
BEGIN
  IF p_api_key_id IS NULL
     OR p_idempotency_key IS NULL
     OR length(p_idempotency_key) < 8
     OR length(p_idempotency_key) > 255
     OR p_request_hash IS NULL
     OR octet_length(p_request_hash) <> 32
     OR p_expires_at IS NULL
     OR p_expires_at <= clock_timestamp() THEN
    RAISE EXCEPTION 'invalid idempotency claim parameters'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO idapay_idempotency (
    api_key_id, idempotency_key, request_hash, state, expires_at
  )
  VALUES (
    p_api_key_id, p_idempotency_key, p_request_hash, 'processing', p_expires_at
  )
  ON CONFLICT (api_key_id, idempotency_key) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NOT NULL THEN
    RETURN QUERY SELECT TRUE, p_request_hash, 'processing'::TEXT,
                        NULL::INTEGER, NULL::JSONB;
    RETURN;
  END IF;

  SELECT * INTO v_row
  FROM idapay_idempotency i
  WHERE i.api_key_id = p_api_key_id
    AND i.idempotency_key = p_idempotency_key
  FOR UPDATE;

  -- Expired keys may be safely reused, but only after acquiring the row lock.
  IF v_row.expires_at <= clock_timestamp() THEN
    UPDATE idapay_idempotency i
       SET request_hash = p_request_hash,
           response_status = NULL,
           response_body = NULL,
           state = 'processing',
           created_at = clock_timestamp(),
           expires_at = p_expires_at
     WHERE i.id = v_row.id;

    RETURN QUERY SELECT TRUE, p_request_hash, 'processing'::TEXT,
                        NULL::INTEGER, NULL::JSONB;
    RETURN;
  END IF;

  RETURN QUERY SELECT FALSE, v_row.request_hash, v_row.state,
                      v_row.response_status, v_row.response_body;
END;
$$;

CREATE OR REPLACE FUNCTION idapay_consume_webhook_nonce(
  p_endpoint_id UUID,
  p_nonce_hash BYTEA,
  p_event_id TEXT,
  p_signed_at TIMESTAMPTZ,
  p_expires_at TIMESTAMPTZ
)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
  v_inserted_id BIGINT;
BEGIN
  IF p_endpoint_id IS NULL
     OR p_nonce_hash IS NULL
     OR octet_length(p_nonce_hash) <> 32
     OR p_event_id IS NULL
     OR length(p_event_id) < 1
     OR length(p_event_id) > 255
     OR p_signed_at IS NULL
     OR p_expires_at IS NULL
     OR p_expires_at <= clock_timestamp()
     OR p_expires_at <= p_signed_at THEN
    RAISE EXCEPTION 'invalid webhook replay parameters'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO idapay_webhook_nonces (
    endpoint_id, nonce_hash, event_id, signed_at, expires_at
  )
  VALUES (
    p_endpoint_id, p_nonce_hash, p_event_id, p_signed_at, p_expires_at
  )
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_inserted_id;

  RETURN v_inserted_id IS NOT NULL;
END;
$$;

-- Complete an idempotency record only while it is still processing.
-- Call this in the same transaction as the business operation's durable write.
CREATE OR REPLACE FUNCTION idapay_complete_idempotency(
  p_api_key_id UUID,
  p_idempotency_key TEXT,
  p_request_hash BYTEA,
  p_response_status INTEGER,
  p_response_body JSONB,
  p_state TEXT DEFAULT 'completed'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
  v_updated INTEGER;
BEGIN
  IF p_api_key_id IS NULL
     OR p_idempotency_key IS NULL
     OR length(p_idempotency_key) < 8
     OR length(p_idempotency_key) > 255
     OR p_request_hash IS NULL
     OR octet_length(p_request_hash) <> 32
     OR p_response_status IS NULL
     OR p_response_status < 100
     OR p_response_status > 599
     OR p_state IS NULL
     OR p_state NOT IN ('completed', 'failed') THEN
    RAISE EXCEPTION 'invalid idempotency completion parameters'
      USING ERRCODE = '22023';
  END IF;

  UPDATE idapay_idempotency
     SET response_status = p_response_status,
         response_body = p_response_body,
         state = p_state
   WHERE api_key_id = p_api_key_id
     AND idempotency_key = p_idempotency_key
     AND request_hash = p_request_hash
     AND state = 'processing'
     AND expires_at > clock_timestamp();

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated = 1;
END;
$$;

-- Retention cleanup is intentionally explicit and should be scheduled by the
-- deployment owner. Never purge audit records as part of this cleanup.
