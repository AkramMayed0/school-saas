# TSK-11-006 (Issue #30) — Blocking Architecture PoCs Evidence Report

> **Delivery Classification (`OD-05`):** Isolated **Evidence-Only** PoC branch (`poc/tsk-11-006-blocking-pocs`). **DO NOT MERGE into `main`.**
> **Decision Gate Notice:** Meeting hypothesis thresholds below does **not** automatically approve `DEC-11-01/05/06/08` or `ADR-11-01/04/05/08`. Each architectural decision requires separate review and explicit owner approval by `@AkramMayed0`.

---

## 1. Execution Environment & Baseline
- **Task ID:** `TSK-11-006` | **GitHub Issue:** `#30`
- **Baseline `main` SHA:** `7162bf9`
- **Isolated Branch:** `poc/tsk-11-006-blocking-pocs`
- **Executed At:** `2026-12-15T20:01:20.290Z`
- **Runtime:** Node `v26.4.0` on `darwin-x64`
- **Reproducible Command:**
  ```bash
  pnpm --filter @school-saas/api exec tsx --tsconfig ../../pocs/tsk-11-006/tsconfig.json ../../pocs/tsk-11-006/run-all-pocs.ts
  ```
- **Production Impact Check (`AC-006-02`):** Zero modifications to `apps/api/src/**`, `apps/api/prisma/schema.prisma`, `packages/shared/**`, `apps/admin-web/**`, `apps/app/**`, `package.json`, or `pnpm-lock.yaml`.

---

## 2. Experiment Completion vs Hypothesis Results (`AC-006-01..03` vs `HYP-01..03`)

| Experiment | Completion (`AC-006`) | Hypothesis (`HYP`) | Threshold | Measured Result | Hypothesis Threshold Met? | Target Decision Gate (Requires Separate Owner Approval) |
| :--- | :---: | :---: | :--- | :--- | :---: | :--- |
| **`PoC-01`** (`SectorManifest & DAG`) | Complete & Reproducible | `HYP-01` | Cycle, duplicate, & missing dep detection = 100%; DAG validation `< 100ms` | DAG validation: **`0.1955 ms`**; full 3-sector NestJS boot: **`13.894 ms`**; cycle/duplicate/missing dep: **100% rejected** | **Yes** | `DEC-11-01`, `ADR-11-01` |
| **`PoC-02`** (`Configuration Resolver`) | Complete & Reproducible | `HYP-02` | `0` value errors & `0` source errors across 20 keys (`false/0`, `Locked/Bounded`, invalid types) | **`20 / 20`** keys accurate (`0` value errors, `0` source errors); `false`, `0`, `""` preserved; `Locked`, `Bounded`, `UserOverrideForbidden`, & `InvalidType` all rejected | **Yes** | `DEC-11-05/06`, `ADR-11-04/05` |
| **`PoC-03`** (`Multi-Instance Auth Consistency`) | Complete & Reproducible *(see caveat below)* | `HYP-03` | `0` stale-auth operations across 2 nodes; denial `< 1000ms`; strict `Fail-closed` on outage | **`0`** stale-auth ops; Scenario 1 (normal Pub/Sub): **`6.313 ms`** (`403`); Scenario 2 (dropped Pub/Sub): **`4.215 ms`** (`403` via `AuthorizationVersion`); Scenario 3 (outage): **`503` / `503`** (`0` fail-open) | **Yes** *(in isolated harness)* | `ADR-11-08`, `TSK-11-011/017` |

---

## 3. Detailed Measurements & Reproducible Output

```json
{
  "taskId": "TSK-11-006",
  "issue": "#30",
  "executedAt": "2026-12-15T20:01:20.290Z",
  "nodeVersion": "v26.4.0",
  "platform": "darwin-x64",
  "note": "Evidence-only PoC execution (OD-05). Hypothesis pass/fail does NOT auto-approve DEC-11-* or ADR-11-*.",
  "results": {
    "poc01": {
      "poc": "PoC-01",
      "hypothesis": "HYP-01",
      "thresholdMs": 100,
      "valid3SectorBootMs": 13.894,
      "dagValidationMs": 0.1955,
      "validLoadOrder": ["SEC-04", "SEC-05", "SEC-08"],
      "cycleDetected": true,
      "duplicateDetected": true,
      "missingDependencyDetected": true,
      "hypothesisPassed": true
    },
    "poc02": {
      "poc": "PoC-02",
      "hypothesis": "HYP-02",
      "totalKeysTested": 20,
      "valueErrors": 0,
      "sourceErrors": 0,
      "falsyPreservationVerified": true,
      "lockedBoundedVerified": true,
      "invalidTypeRejected": true,
      "hypothesisPassed": true
    },
    "poc03": {
      "poc": "PoC-03",
      "hypothesis": "HYP-03",
      "ports": [3101, 3102],
      "scenario1NormalRevocation": {
        "statusBefore": 200,
        "statusAfterOnB": 403,
        "propagationMs": 6.313,
        "staleSuccessCount": 0
      },
      "scenario2DroppedPubSub": {
        "statusBefore": 200,
        "pubsubDelivered": false,
        "statusAfterOnB": 403,
        "denialMs": 4.215,
        "staleSuccessCount": 0
      },
      "scenario3SourceOutageFailClosed": {
        "statusOnA": 503,
        "statusOnB": 503,
        "failOpenCount": 0
      },
      "totalStaleAuthOperations": 0,
      "hypothesisPassed": true
    }
  },
  "allHypothesesMetThresholds": true
}
```

---

## 4. Transparent Caveats & Environment Notes
1. **`PoC-03` Transport Harness:** To remain 100% isolated with zero external infrastructure or production `Redis` dependency (per `OD-04`/`OD-05`), `PoC-03` ran two real local HTTP server instances (`127.0.0.1:3101` and `127.0.0.1:3102`) backed by an in-process authoritative `AuthorizationVersion` store and a fault-injectable `Pub/Sub` bus. This validates the protocol semantics (`AuthorizationVersion` safety net on dropped `Pub/Sub` + strict `Fail-closed` `503` on outage), while real network/Redis TCP latency should still be benchmarked against a dedicated Redis container before multi-instance production rollout.
2. **Cleanup Verification (`AC-006-02`):** Both ephemeral HTTP servers (`3101`, `3102`) shut down inside a `finally` block; no test containers, database rows, or production artifacts remain on disk.
3. **No Implicit Approvals (`AC-006-03`):** All `DEC-11-*` and `ADR-11-*` records remain `Proposed` pending separate review and sign-off by `@AkramMayed0`.
