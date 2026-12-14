## Task & Summary
- **Task ID:** `TSK-XX-XXX` (e.g., `TSK-11-002`)
- **Issue:** <!-- e.g., Refs #24 or Closes #24 -->
- **Summary:** <!-- Briefly describe what this PR changes and why -->

## Changed Files
<!-- List the key files added/modified/deleted -->
- 

## Affected Apps
- [ ] `apps/api` (NestJS / Prisma)
- [ ] `apps/admin-web` (Next.js Dashboard)
- [ ] `apps/app` (Expo Mobile/Web)
- [ ] `packages/shared`
- [ ] `.github/` / `docs/`

## Database Changes
- [ ] No Prisma schema changes
- [ ] Added a new Prisma migration (`pnpm db:migrate:dev`) — approved in task scope

## Test Results (Actual Command Output)
<!-- Paste exact command outputs (e.g., pnpm typecheck, pnpm --filter @school-saas/admin-web lint, pnpm --filter @school-saas/api test) -->
```text
```

## Security & Tenant Isolation Check
- [ ] Endpoints enforce `@RequirePermission(...)` with active guard execution (no bypass)
- [ ] All queries/mutations enforce `schoolId` isolation from verified session context (never from untrusted body/query)
- [ ] DTOs use strict validation (`ValidationPipe` with `whitelist: true`) and prevent mass assignment
- [ ] Audit logs redact sensitive keys/secrets/tokens (or N/A — no audit-logged paths touched)

## Scope Boundary Confirmation
- [ ] Changes are strictly within the assigned task scope (no unapproved expansion)
- [ ] No unapproved changes to `prisma/schema.prisma` or `packages/shared`
- [ ] Tested locally without `.env` secrets committed
- [ ] Updated `.env.example` if new environment variables were added
- [ ] Typecheck passes (`pnpm typecheck`)
- [ ] CI `verify` passes on the exact candidate SHA and PR is ready for `@AkramMayed0` review (`OD-003`)
