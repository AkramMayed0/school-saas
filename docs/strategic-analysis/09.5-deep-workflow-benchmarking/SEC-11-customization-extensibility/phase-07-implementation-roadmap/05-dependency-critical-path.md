# 05 — رسم الاعتماديات والمسار الحرج (`Dependency Graph & Critical Path`)

## 1. رسم الاعتماديات والمسار الحرج (`Critical Path`)

```mermaid
flowchart LR
    T1["TSK-11-001/002: CI & Standards (Ready)"] --> P1["PoC-01/02/03 + DEC-11 Gates"]
    T3["TSK-11-003: GAP-004 (Ready)"] --> R1A["TSK-11-007/008: Manifest + Deny-by-default"]
    T4["TSK-11-004: GAP-006 (Ready)"] --> R1B["TSK-11-010/011: Typed Config + Resolver"]
    P1 --> R1A
    P1 --> R1B
    R1A --> R2["R2: SEC-08 Foundation Handoff (TSK-11-014..018)"]
    R1B --> R2
    R2 --> PilotA["Pilot A Readiness (All R0 Gates Closed)"]
    R1B --> R3["R3: Core Customization (TSK-11-019..023)"]
    R3 --> R4["R4: Advanced Customization (TSK-11-024..026)"]
    R1A --> R5["R5: Developer SDK (TSK-11-027..028)"]
```

---

## 2. تحليل المسار الحرج ونقاط التجميد (`Contract Freezes`)
- **المسار الحرج (`Critical Path`):** `TSK-11-003/004` + حسم `DEC-11-01/04/08` و`PoC-01/02/03` ← `R1 Foundation` (`TSK-11-007..013`) ← `R2 SEC-08 Enablement` (`TSK-11-014..018`) ← إغلاق بوابات الأمان `R0` ← **`Pilot A`**.
- **تجميد العقود المطلوب (`Contract Freeze`):** يجب تثبيت واجهات `@school-saas/shared` (`SectorManifest`, `ConfigurationDefinition`, `EffectiveConfig`) في نهاية `R1` قبل بدء عمل المطورين بالتوازي في `R2` و`R3` لتقليل تعارضات الدمج (`Merge Conflicts`).
