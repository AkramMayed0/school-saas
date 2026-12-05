# 05 — Remaining Production Blockers & Infrastructure Readiness (`Phase 1.1`)

The following requirements are **infrastructure/operations controls** outside application source code and **have NOT been verified or implemented** in this repository. They remain mandatory blockers before any production deployment with real student data:

| Area | Requirement | Current Verified State | Blocker for Real Student Data? |
| :--- | :--- | :--- | :---: |
| **HTTPS & Database TLS** | Enforce TLS 1.2+ at reverse proxy/load balancer for all API/Web traffic and require TLS (`sslmode=REQUIRED` / CA cert) in `DATABASE_URL`. | Not configured or verified in repo (`main.ts` listens on plain HTTP; `cors` has `origin: true`). | **YES (P0)** |
| **Encryption at Rest** | Enable volume/storage encryption (e.g., encrypted EBS/RDS/Cloud SQL) for MySQL data files and logs. | Not verified (local dev MySQL only). | **YES (P0)** |
| **Encrypted Backups & Restore Drills** | Automated encrypted daily MySQL backups with a documented and **tested** restore drill prior to cutover. | Procedure documented in `phase-1/03-database-migration-report.md`, not executed/verified in production. | **YES (P0)** |
| **Secret Management** | Inject strong, randomly generated `JWT_SECRET` and `DATABASE_URL` via a secrets manager; remove/reject fallback dev secret `'dev-school-saas-super-secret-key'` in production. | `auth.module.ts` and `jwt.strategy.ts` still contain a dev fallback string if `JWT_SECRET` is unset. | **YES (P0)** |
| **Legacy Credential Rotation** | Nullify all historical `User.initialPassword` and `StudentProfile.initialPassword` rows, set `mustChangePassword = TRUE`, and increment `tokenVersion` for pre-Phase 1 accounts. | Verified on synthetic upgrade test (`OLD_PLAIN_PASS` remains in DB until cutover SQL is run); not yet run on production. | **YES (P0)** |
| **Data Retention & Deletion** | Automated retention/purge policy for `AuditLog` and archived/graduated student PII per local privacy regulations. | Not implemented. | **YES (P1/Compliance)** |
| **CORS Origin Restriction** | Restrict `app.enableCors({ origin: ... })` in `apps/api/src/main.ts` to explicit production admin-web origins instead of `origin: true`. | Currently `origin: true`. | **YES (P0)** |
| **GitHub Branch Protection** | Enforce required `CI / verify` status checks on `main`. | Blocked by Free private repo plan (`HTTP 403`). | **Ops Governance** |
