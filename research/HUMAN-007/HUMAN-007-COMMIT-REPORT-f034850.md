# Commit-Linked Independent Research Report — `grok-bot@f034850` (Mission 5)

**Date:** 2026-12-31 | **Implementation Repo:** `tc615guy/ragdolls-lol-unity` *(strictly read-only GET; zero modifications)*  
**Branches Monitored:** `grok-bot` @ **`f034850bef`** | `main` @ **`531a9c304b`** *(validated `HUMAN-006` baseline)*  
**Prior Milestones Cross-Checked:** `beddca00c6` (`H6-010`), `aa0878dd22` (hardening), `3da4a6b` (reverted exps), `16624f77d9` (`HUMAN-007` root cause + `H7-STEP-DIR`), `6190596` (MPFB v2 refit), `f034850bef` (character integration)  
**Cloud Spend:** `$0.00` | **Private Source Leakage:** None *(ephemeral audit cache `/tmp/h7_audit/` deleted after verification; zero private source copied into `research/`)*

---

## 1. Milestone Verdict Matrix

| Milestone | Commit | Classification | Summary |
|---|---|---|---|
| `HUMAN-006` validated delayed balance baseline | `main@531a9c304b` | **`VERIFIED_BASELINE_REF`** | Preserved untouched; `H6-008/H6-009` reference. |
| `H6-010` forward 2-step recovery (`3/3` seeds) | `beddca00c6` | **`INDEPENDENTLY_VERIFIED` (data/summary)** | `54.4–54.6 mm` clearance, `1.96–2.10 mm` depth, `6.97–7.59 J` window. |
| `H6-011` ledger & directional failure diagnosis | `aa0878dd22` / `592cda4` | **`INDEPENDENTLY_VERIFIED`** | Recomputed ledger identity max err `2.09 × 10⁻⁷ J`; `4/13` recovered, `5` plausible falls, `4` aborts. |
| Backward stepping root cause (`airTilt` + roll droop + dual-owner) | `16624f77d9` | **`INDEPENDENTLY_VERIFIED`** | Verified verbatim in `CaptureStep.cs:482,491,535`, `all13-foot-clearance.csv`, and `bwd-rc-summary.csv` (`disp_ratio` within `0.2%`). |
| `H7-STEP-DIR` acceptance gate (`3/10` reported) | `16624f77d9` / `f034850bef` | **`PARTIALLY_SUPPORTED`** | Raw `H7-STEP-DIR-editor.json` not committed; 3 loopholes found in `DirectionalStepChecks.cs:362,374`. |
| MPFB v2 visual-physical alignment | `f034850bef` | **`CONTRADICTED`** | Unity height is **`1.8596 m`** vs Blender **`1.7515 m`** (`+108.1 mm`) — **6 baked macro/valgus blendshapes left active** (`32.7–100%`) in `H7_Male_Runtime.prefab:1547–1605` and copied by `Exterior.cs:102`; left foot shifted **`-17.05 mm`** laterally (`+20.30 mm` toe overhang); `EXT_MAX_BIND_ERR_M = 2.135716 m`; `LogDrift()` is tautological. |
| MPFB v2 WebGL FPS (`13.92 FPS`) | `f034850bef` | **`UNVERIFIED` (hardware GPU)** | Measured in headless SwiftShader only; hardware Chrome `60 FPS` not yet profiled. |

---

## 2. Ranked Implementation Recommendations (For `grok-bot`)

### `P0` — Fix Immediately (Small, High-Impact, Blocks Valid Gates)
1. **Zero the 6 already-baked MPFB macro/valgus blendshapes on `Human_h7` in `H7_Male_Runtime.prefab`** (`lines 1548–1605`) and re-run `H7CharacterAudit`. Expected to collapse the **`+108.1 mm` stature jump (`1.8596 → ~1.752 m`)** and likely eliminate much of the **`-17.05 mm` left-foot lateral shift**. Add an assertion forbidding non-ARKit morphs > `0` at runtime.
2. **Fix `Exterior.cs:69–82,143–145`:** remove unused `originOffset` / world-rotation-into-local copy (`vb.localRotation = srcBone.rotation`), mirror-verify `hand_R` (`(270,90,0)` vs `L (0,180,180)`), and replace `EXT_MAX_BIND_ERR_M` with the exact GPU skinning rest identity test (`≤ 0.5 mm`).
3. **Replace tautological `H7CharacterAudit.LogDrift()`** with the non-circular `ALIGN-01..08` checks (`BakeMesh` vertices vs XML landmarks, **both** `foot_L` and `foot_R`, floor gap/penetration, full-ROM edge stretch, normal flips, suit poke-through).
4. **Close the 3 `H7-STEP-DIR` loopholes in `DirectionalStepChecks.cs`** (without relaxing any thresholds!): tighten cardinal/diagonal sector check (`line 362`), remove `stepCount <= 1` escape hatch on Step-1 `landingMarginNextTickM` (`line 374`), and report `dispRatio_initialPlan` alongside `dispRatio_finalPlan`. Commit raw `H7-STEP-DIR-editor.json`!

### `P1` — Core `HUMAN-007` Multidirectional Recovery Increments
5. **Single-owner per-DOF arbiter + 4-tick torque slew limiter** (`Watching`/`Unload`/`Swing`/`BrakeAccept`/`SquareUp`/`FallYield`), eliminating `MiddleTrunk -149.2 N·m` conflict during split-stance braking.
6. **Unify stance-hip pitch damping sign** (`CaptureStep.cs:535`: replace backward `-0.15*pitchRate` with verified `dot(pelvis.angularVelocity, jointWorldAxis)` sign convention).
7. **Trajectory-aware `n_g`-aligned foot-orientation controller** (`CaptureStep.cs:482,491`): replace hardcoded `airTilt = +0.16 rad`, lift the `±10 N·m` backward/lateral ankle roll cap to full active authority, and target **`≥ 32 mm` ankle lift** mid-swing to guarantee **`≥ 15 mm` min-corner clearance** even at `±4°/±5°`.
8. **Backward landing absorption + faster swing (`155–200 ms`) + `SquareUp` Step 2** + lateral follow-up/crossover primitives (with explicit sagittal clearance arc and un-cross Step 2).

### `P2` — Telemetry, Reproducibility & Hardware Profiling
9. **Upgrade `FloorContactSensor` & `Human006TelemetryRecorder`:** add tangential impulse, slip speed, `frictionUtilization`, **all-contact** `ComputePenetration` (with offending link pair names!), and per-tick DOF owner ID.
10. **Run hardware Chrome GPU profiling** on `Builds/HUMAN006Stepping` (non-headless Radeon 860M) — close `ALIGN-08` (`≥ 55 FPS`, `p95 ≤ 18.5 ms`).
11. **Implement `H7-STEP-RAND`** (24-azimuth sweep, impulse ramp `I_50`, delayed-trigger ablation `0/83/150 ms`, pre-unloaded stance, double-pulse, low-friction `μ`).

### `P3` — Next Phase Foundations (Do Not Block `P0–P1`)
12. **Build `EXP-ENV-TILT-001` (Tilting-Platform Survival)** immediately after `P1` lands — showcases genuine physics survival before full `HUMAN-008` running/get-up.
13. **Stage `HUMAN-008` (`H8-001..H8-012`)** starting with APA step initiation (`H8-001`) and steady walking (`H8-002`).
14. **Separate non-blocking polish:** fitted sneakers matching `0.250 m` foot box, clavicle/collar shoulder blendshape, primary PDF table verification for `Prieto (1996)` / `Anderson (2007)` / `Danneskiold-Samsøe (2009)`.

---

## 3. Next Continuous Research Task (No Idling)
While `grok-bot` executes `P0–P1` in Unity, next queued CPU-only research task is **`EXP-ENV-TILT-001-CPU`**: a pure-Python reduced-order simulation of the `1.750 m` human standing on the `±6° → ±14°` tilting platform (`ENV-001`) across `μ ∈ [0.15, 0.80]`, pre-calibrating tilt-wave timing and verifying `g_eff` feedforward lean before Unity implementation (`$0.00` spend).
