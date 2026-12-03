-- Persist simulated payment results and make retries atomic.
-- Store only fingerprints of API keys and phone numbers, never raw credentials or phone numbers.

CREATE TABLE IF NOT EXISTS public.idapay_payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id TEXT NOT NULL UNIQUE,
  api_key_fingerprint BYTEA NOT NULL CHECK (octet_length(api_key_fingerprint) = 32),
  reference TEXT,
  amount BIGINT NOT NULL CHECK (amount BETWEEN 100 AND 10000000),
  currency TEXT NOT NULL CHECK (currency = 'XOF'),
  provider TEXT NOT NULL CHECK (provider IN ('orange_money','moov_money','wave','card')),
  phone_fingerprint BYTEA NOT NULL CHECK (octet_length(phone_fingerprint) = 32),
  status TEXT NOT NULL CHECK (status IN ('succeeded','failed','pending','timeout')),
  scenario TEXT NOT NULL CHECK (scenario IN ('success','failed','pending','timeout')),
  sandbox BOOLEAN NOT NULL DEFAULT TRUE CHECK (sandbox = TRUE),
  simulated BOOLEAN NOT NULL DEFAULT TRUE CHECK (simulated = TRUE),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idapay_payment_transactions_key_created_idx
 ON public.idapay_payment_transactions (api_key_fingerprint, created_at DESC);
CREATE INDEX IF NOT EXISTS idapay_payment_transactions_reference_idx
 ON public.idapay_payment_transactions (reference) WHERE reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.idapay_request_idempotency (
  api_key_fingerprint BYTEA NOT NULL CHECK (octet_length(api_key_fingerprint) = 32),
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 1 AND 128),
  request_hash BYTEA NOT NULL CHECK (octet_length(request_hash) = 32),
  transaction_id UUID REFERENCES public.idapay_payment_transactions(id),
  response_status INTEGER,
  response_body JSONB,
  state TEXT NOT NULL DEFAULT 'processing' CHECK (state IN ('processing','completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (api_key_fingerprint, idempotency_key),
  CHECK ((state = 'processing' AND response_status IS NULL AND response_body IS NULL)
      OR (state = 'completed' AND response_status BETWEEN 100 AND 599 AND response_body IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idapay_request_idempotency_expiry_idx
 ON public.idapay_request_idempotency (expires_at);

ALTER TABLE public.idapay_payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idapay_request_idempotency ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.idapay_payment_transactions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.idapay_request_idempotency FROM PUBLIC, anon, authenticated;
