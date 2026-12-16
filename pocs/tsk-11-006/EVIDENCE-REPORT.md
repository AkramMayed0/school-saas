# TSK-11-006 (Issue #30) — Blocking Architecture PoCs Evidence Report

> **Delivery Classification (`OD-05`):** Isolated **Evidence-Only** PoC branch (`poc/tsk-11-006-blocking-pocs`). **DO NOT MERGE into `main`.**
> **Decision Gate Notice:** Meeting hypothesis thresholds below does **not** automatically approve `DEC-11-01/05/06/08` or `ADR-11-01/04/05/08`. Each architectural decision requires separate review and explicit owner approval by `@AkramMayed0`.

---

## 1. Execution Environment & Baseline
- **Task ID:** `TSK-11-006` | **GitHub Issue:** `#30`
- **Baseline `main` SHA:** `7162bf9`
- **Isolated Branch:** `poc/tsk-11-006-blocking-pocs`
- **Runtime:** Node `v26.4.0` on `darwin-x64` (`redis-server` installed locally; PostgreSQL **not** installed locally on this Intel Mac)
- **Production Impact Check (`AC-006-02`):** Zero modifications to `apps/api/src/**`, `apps/api/prisma/schema.prisma`, `packages/shared/**`, `apps/admin-web/**`, `apps/app/**`, `package.json`, or `pnpm-lock.yaml`.

---

## 2. Experiment Completion vs Hypothesis Results (`AC-006-01..03` vs `HYP-01..03`)

| Experiment | Status on Local Machine | Hypothesis (`HYP`) | Threshold | Measured Result | Target Decision Gate (Requires Separate Owner Sign-Off) |
| :--- | :---: | :---: | :--- | :--- | :--- |
| **`PoC-01`** (`SectorManifest & DAG`) | **Executed Live** | `HYP-01` | Cycle, duplicate, & missing dep detection = 100%; DAG validation `< 100ms` | DAG validation: **`0.2454 ms`**; 3-sector NestJS boot: **`16.318 ms`**; cycle/duplicate/missing dep: **100% rejected**. Official names: `SEC-04` (Academic Management), `SEC-05` (Students & Admissions), `SEC-08` (Communication & Groups). *(`dependsOn` edges are synthetic test topology only, not approved production deps.)* | `DEC-11-01`, `ADR-11-01` |
| **`PoC-02`** (`Configuration Resolver`) | **Executed Live** | `HYP-02` | `0` errors across 20 keys (`false/0`, `Locked/Bounded`, Platform bounds, invalid defaults, duplicate keys, invalid security config fail-closed) | **`20 / 20`** keys accurate (`0` value errors, `0` source errors); `false`/`0`/`""` preserved; `BOUNDED` enforced at **Platform, School, and User** layers; duplicate keys, invalid defaults, and invalid `securitySensitive` config all fail closed (`ConfigRegistryError`). | `DEC-11-05/06`, `ADR-11-04/05` |
| **`PoC-03`** (`Multi-Instance Auth Consistency`) | **Typechecked & Ready; Live Run Blocked Locally (No Local PostgreSQL)** | `HYP-03` | 2 separate OS processes + real PostgreSQL + real Redis; `0` stale-auth ops across Normal Revocation, Dropped Pub/Sub, Concurrent Burst, & Redis/DB Outage (`Fail-closed` `503`) | Scripted with 2 independent OS processes (`poc-03-api-node.ts` on `3101`/`3102`), real `redis-server` (`16379` via `node:net` RESP2), and real PostgreSQL (`PrismaClient` on `school_saas_test`). Typecheck passes (`tsc --noEmit` exit 0). **Not executed live on this machine because PostgreSQL is not installed locally (`psql` missing).** | `ADR-11-08`, `TSK-11-011/017` |

---

## 3. Reproducible Commands & Live Outputs (`PoC-01` & `PoC-02`)

```bash
# Typecheck all PoC scripts (exit code 0)
pnpm --filter @school-saas/api exec tsc --noEmit -p ../../pocs/tsk-11-006/tsconfig.json

# Run PoC-01 & PoC-02 live
pnpm --filter @school-saas/api exec tsx --tsconfig ../../pocs/tsk-11-006/tsconfig.json ../../pocs/tsk-11-006/poc-01-sector-manifest-dag.ts
pnpm --filter @school-saas/api exec tsx --tsconfig ../../pocs/tsk-11-006/tsconfig.json ../../pocs/tsk-11-006/poc-02-config-resolver.ts

# Run PoC-03 (requires local PostgreSQL `school_saas_test` migrated + `redis-server` in PATH)
pnpm --filter @school-saas/api exec tsx --tsconfig ../../pocs/tsk-11-006/tsconfig.json ../../pocs/tsk-11-006/poc-03-multi-instance-auth.ts
```

### Live `PoC-01` Output
```json
{
  "poc": "PoC-01",
  "hypothesis": "HYP-01",
  "thresholdMs": 100,
  "valid3SectorBootMs": 16.318,
  "dagValidationMs": 0.2454,
  "validLoadOrder": ["SEC-04", "SEC-05", "SEC-08"],
  "cycleDetected": true,
  "duplicateDetected": true,
  "missingDependencyDetected": true,
  "experimentalTopologyNote": "Experimental dependsOn edges (SEC-05->SEC-04, SEC-08->[SEC-04,SEC-05]) are synthetic test topology only, not approved production sector dependencies.",
  "hypothesisPassed": true
}
```

### Live `PoC-02` Output
```json
{
  "poc": "PoC-02",
  "hypothesis": "HYP-02",
  "totalKeysTested": 20,
  "valueErrors": 0,
  "sourceErrors": 0,
  "falsyPreservationVerified": true,
  "lockedBoundedAllLayersVerified": true,
  "duplicateKeysRejected": true,
  "invalidDefaultsRejected": true,
  "invalidSecurityConfigFailClosed": true,
  "hypothesisPassed": true
}
```

---

## 4. `PoC-03` Cleanup & Isolation Guarantees (`AC-006-02`)
`poc-03-multi-instance-auth.ts` executes all cleanup inside a `finally` block:
1. Terminates all spawned API node processes (`Instance-A` `3101`, `Instance-B` `3102`, `Instance-DB-Outage` `3103`) via `SIGTERM`.
2. Stops the isolated `redis-server` (`16379`) and deletes its temporary `--dir` directory.
3. Deletes all seeded `PoC03` `School` and `User` rows (cascading memberships/roles) from PostgreSQL `school_saas_test`.
4. Zero `DEC-11-*` or `ADR-11-*` decisions are marked accepted.
