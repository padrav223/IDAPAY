# PostgreSQL idempotency and webhook replay protection

The SQL migrations in this folder provide database primitives; they are not yet wired to an HTTP server.

## Apply order

1. `001_security.sql` — security tables.
2. `002_atomic_replay.sql` — atomic claim/complete functions.
3. `003_security_retention.sql` — explicit expiry cleanup.

Target: PostgreSQL 14+. Apply migrations using a privileged migration role. The application runtime should receive only the minimum table/function grants it needs.

## Idempotent API requests

For each authenticated request that changes state:

1. Authenticate the API key and resolve its internal `api_key_id`.
2. Require a client-generated idempotency key (8–255 characters).
3. Hash the canonical request payload with SHA-256. Do not hash secrets or volatile transport headers.
4. Begin a database transaction and call `idapay_claim_idempotency(...)`.
5. If `claimed = false`:
   - Compare `stored_request_hash` with the current request hash using a constant-time comparison in application code.
   - If they differ, reject the reuse of the same idempotency key with a conflict response.
   - If state is `completed` or `failed`, return the stored status/body.
   - If state is `processing`, return a retryable conflict/in-progress response. Do not execute the business operation twice.
6. If `claimed = true`, execute the business write in the same transaction, then call `idapay_complete_idempotency(...)` before commit.
7. If the transaction fails, roll back both the business write and the idempotency claim.

The claim function locks an existing row and only recycles it after expiry. The unique constraint and row lock are essential; an application-level read-then-insert check is not safe under concurrency.

## Webhook replay protection

After validating the signature and timestamp window, hash the nonce with SHA-256 and call `idapay_consume_webhook_nonce(...)` in the same transaction as the webhook's durable processing. A `false` result means the nonce or event ID has already been consumed; reject it as a replay/duplicate.

Use a fresh cryptographically random nonce for each delivery attempt. Set expiry to cover the provider's maximum retry and clock-skew window. Keep provider event IDs and nonce retention long enough to prevent duplicate business effects.

## Retention

Call `idapay_purge_expired_security_records()` from a trusted scheduled maintenance job. Do not expose it to public clients. Choose retention windows based on provider retry behavior and operational/legal requirements. The function deliberately does not touch the append-only audit log.

## Important integration requirements

- These functions do not authenticate API keys, validate HMAC signatures, authorize scopes, or execute payment simulation logic.
- The HTTP layer must check request-hash equality and handle stored responses correctly.
- Business writes and idempotency completion must commit atomically in one transaction.
- Webhook processing must be transactionally coupled to nonce consumption.
- Use separate least-privilege database roles; never expose database credentials to browser code.
- Add PostgreSQL integration tests against the exact supported PostgreSQL version before production.
- The current IDAPay project remains a sandbox prototype; these migrations alone do not make it production-ready.
