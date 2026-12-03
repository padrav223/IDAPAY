# IDAPay Cryptographic Security Architecture

## Objective
Build verifiable integrity, attribution, replay resistance, and tamper evidence into the IDAPay sandbox. No design is described as unbreakable. Cryptography complements authorization, secure operations, code review, monitoring, and incident response.

IDAPay simulates payments only. Cryptographic proofs in this project prove events inside the sandbox; they do not prove that a real Mobile Money transfer occurred.

## Current implementation status

The repository currently contains:
- `security/crypto.js`: Node.js cryptographic helpers for canonical JSON, SHA-256, secure nonces, HMAC-SHA-256, and Ed25519.
- `security/crypto.test.js`: automated tests for those helpers.
- `security/audit-chain.js` and `security/audit-chain.test.js`: an in-process tamper-evident audit-chain primitive and tests.
- `migrations/001_security.sql`: PostgreSQL tables for API keys, idempotency, webhook nonces, and audit records/checkpoints.
- `migrations/002_atomic_replay.sql`: database-side atomic idempotency claim/completion and webhook nonce consumption.
- `migrations/003_security_retention.sql`: explicit cleanup of expired replay/idempotency records.
- `.github/workflows/security-tests.yml`: Node test automation for cryptographic and audit-chain unit tests.

**These are security building blocks, not a completed security implementation.** They are not yet integrated into a verified HTTP API or transaction engine. The PostgreSQL migrations have not yet been exercised against a live PostgreSQL instance in this workflow. Database integration tests, runtime role grants, key management, and external audit checkpoint anchoring remain outstanding.

## Cryptographic baseline

- TLS 1.2 minimum, TLS 1.3 preferred, for every network connection.
- SHA-256 for content digests and HMAC-SHA-256 for webhook signatures.
- Ed25519 for asymmetric event signing where independently verifiable signatures are required.
- Cryptographically secure random generation for API secrets, nonces, and identifiers.
- Constant-time comparison for MACs and secret-derived values.
- Versioned algorithms and key identifiers so keys can rotate without invalidating historical verification.
- Do not invent cryptographic algorithms or home-grown encryption formats.

## Signed webhook envelope

Each webhook should include:
- event_id: globally unique random identifier;
- event_type and schema_version;
- created_at: UTC timestamp;
- delivery_attempt;
- key_id;
- nonce;
- payload;
- signature.

The signature must cover the exact transmitted bytes of a canonical envelope, including the event identifier, timestamp, nonce, and payload digest. Receivers must verify the signature before trusting the event.

For HMAC mode, calculate HMAC-SHA-256 with a per-endpoint secret. Compare signatures in constant time. Prefix the signature with an explicit version, for example `v1=`. Keep secrets server-side only.

For asymmetric verification, sign with an Ed25519 private key held outside the application database. Publish only the corresponding public key to verifiers. Never expose private signing keys to browser code.

## Replay protection

- Reject timestamps outside a short configurable tolerance.
- Store event_id and nonce with a unique database constraint.
- Reject duplicate event identifiers and previously consumed nonces.
- Make transaction mutations idempotent using a unique idempotency key scoped to the API credential.
- Do not rely only on timestamps: enforce uniqueness in persistent storage.

## Tamper-evident audit trail

Record security-relevant actions: authentication outcomes, key creation/rotation/revocation, transaction state changes, webhook creation/delivery/retry, administrative approvals, and permission changes.

Each audit record should contain a sequence number, UTC timestamp, actor ID, action, resource ID, outcome, request correlation ID, and a digest of the previous record. Compute a chain digest over a canonical representation of the current record and previous digest.

Important: a hash chain alone does not prevent an administrator with database write access from rewriting the entire chain. Periodically anchor signed checkpoints in a separate, access-controlled storage account or independently retained log. Restrict audit-log write permissions and alert on gaps or invalid chains. Never log passwords, API secrets, private keys, or full sensitive payment payloads.

## Key management

- Generate secrets with a cryptographically secure random generator.
- Store production secrets in a managed secret store or dedicated KMS/HSM where available.
- Keep key material separate from transaction data.
- Use distinct keys per environment and purpose.
- Support key rotation, revocation, key IDs, and a documented recovery process.
- Do not commit secrets, private keys, or real credentials to Git.
- Do not put server secrets in frontend environment variables or browser bundles.
- Back up encrypted data and test restoration; key backups must be separately protected.

## Authorization and application defenses

Cryptography is not a substitute for access control. Enforce server-side role checks, least privilege, tenant isolation, rate limits, request size limits, strict input validation, CSRF protection where cookie sessions are used, secure session handling, and safe webhook destination validation including DNS resolution and redirect handling.

## Verification and testing

Before public launch, add automated tests for:
- altered payload, timestamp, event ID, nonce, and signature;
- wrong key and revoked key;
- expired timestamp and duplicate event;
- duplicate idempotency key with same and different request bodies;
- key rotation and old-key verification policy;
- audit-chain tampering, deletion, reordering, and checkpoint mismatch;
- authorization bypass and cross-tenant access;
- webhook DNS rebinding, private IPs, redirects, and timeouts.

## Release rule

Do not claim cryptographic security is implemented until code, tests, key handling, persistent replay storage, and operational procedures are present and independently reviewed. This document is the target design, not evidence that the current application already implements it.
