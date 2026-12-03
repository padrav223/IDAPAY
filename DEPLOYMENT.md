# Deployment status and requirements

## Status: development only

The repository is not yet ready for a public deployment. A successful Vercel build alone would not make it safe or functionally complete.

IDAPay is a developer simulator. It does not connect to real Mobile Money rails and must not accept real funds or real customer payment credentials.

## Required architecture before public launch

1. **Vercel application layer:** use serverless route handlers rather than depending on a long-running Express process.
2. **Persistent PostgreSQL:** store transactions, idempotency records, webhook attempts, API-key metadata, and audit events. Do not rely on process memory for state.
3. **Secrets:** configure credentials in the hosting provider secret manager. Never commit secrets.
4. **Webhook delivery:** implement bounded retries, timeouts, delivery logs, and safe destination validation. Do not follow redirects to untrusted destinations.
5. **Abuse controls:** enforce authentication, rate limits, request-size limits, CORS allowlists, and test-only boundaries.
6. **Observability:** provide health checks and structured logs with secrets and sensitive payloads redacted.

## Release gates

- [ ] Complete application source is committed to this repository.
- [ ] API runs in the target Vercel runtime.
- [ ] Transaction state survives separate requests and cold starts.
- [ ] API keys are validated against securely stored credentials.
- [ ] Webhook URL validation resists DNS rebinding, private-address access, and redirect bypasses.
- [ ] Idempotency and duplicate-event behavior are tested.
- [ ] Automated tests run in CI.
- [ ] CORS, security headers, rate limits, and request limits are verified.
- [ ] A clean deployment has been tested from this repository.
- [ ] Documentation states clearly that all transactions are simulated.

## Current known limitation

The original source archive was reviewed outside this repository, but its application files have not yet been committed here. The repository currently contains the README and these release-safety documents. This is not a completed deployment.
