# Security Policy

IDAPay is an educational payment-integration sandbox. It must never be used to collect, store, route, or transfer real customer funds.

## Reporting
Report vulnerabilities privately to the repository maintainer before publishing details. Include the affected endpoint or file, reproducible steps, and impact. Do not include real credentials, personal data, or live financial information.

## Release status
The project is under active development and is not production-ready. Do not expose an instance publicly until authentication, persistence, webhook delivery, rate limits, and deployment configuration have been reviewed and tested.

## Minimum safeguards
- Use unique, high-entropy API keys and webhook secrets.
- Keep secrets in the hosting provider secret manager; never commit .env files.
- Use HTTPS and restrict CORS to trusted origins.
- Disable development and diagnostic routes in public environments.
- Validate webhook destinations after DNS resolution; block private, loopback, link-local, and reserved addresses.
- Apply request-size limits, rate limits, timeouts, and audit logging.
- Never log secrets or sensitive payloads.
- Use persistent storage with least-privilege credentials and tested backups.

This policy covers this repository and official deployments maintained by the project. It does not authorize testing third-party systems.
