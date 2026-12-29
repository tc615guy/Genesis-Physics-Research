# PR #6 Independent Review — HUMAN-002D Phased Stepping & Phase-5 Regression

**Date:** 2026-12-29  
**Reviewed PR:** `https://github.com/tc615guy/Genesis-Physics-Research/pull/6` *(open draft)*  
**Head Commit:** `85fed111f22e46c19b6991fbe2930e424405589f`  
**Evidence Path:** `evidence/HUMAN-002D/20261229-phased-editor-webgl-v1`  
**Reviewer Status:** **`COMPLETE — LOCAL REVIEW ONLY`** *(no GitHub write credentials in this container; review saved locally, not posted to PR #6)*  
**Existing Results Preserved:** Yes (`HUMAN-001/`, `HUMAN-002/`, `HUMAN-002C/`, `evidence/HUMAN-002C/` untouched) | **Cloud Spend:** `$0.00`

---

## Executive Verdict

- **Do NOT merge or promote Phase 5.** **Preserve `20261229-phase4-v5` as the leading experimental locomotion baseline pending validation** (voluntary recovery `PASS` `2/2` on both legs, `minPelvis = 1.0246–1.0248 m`; corrective recovery remains `FAIL` at `minPelvis = 0.1461 m` despite `2/2` landings).
- **Manifest & Raw Trace Integrity:** **`PASS` on verified subset** (`20/20` downloaded files match `SHA256-MANIFEST.json`, `0` mismatches; `3/3` decompressed raw 120 Hz JSON traces match `RAW-TRACE-SHA256.json`; `phase5-v2-r1..r3` `summary.json` are byte-for-byte identical).
- **No hidden forces, pelvis pinning, or blind gain/torque-cap increases:** **`PASS`** (caps preserved at `ankle = 100 Nm`, `leg = 220 Nm`, `torso = 150 Nm`).
- **Root Cause of Phase-5 Regression (`phase4-v5` → `phase5-v2-r1..r3` & `webgl-phase5`):** **Verified directly in raw 120 Hz traces** — late-swing stance-knee flexion (`DAbsorb` line 106: `shR = +12°`, `thigh_R = -6°`) drops the pelvis to `0.973 m`, saturates `foot_R:0` at `+100.0 Nm`, and delays touchdown past the `1.0 s` step timeout (`t = 3.3417 s`, **while `foot_L` is still `21.4 mm` airborne**). The timeout clears `swing = -1`, **bypassing `DLanding()` / `DAbsorb()` landing absorption entirely**, snapping `shank_L:0` target from **`+74.11° → 0.00°` (`-220.0 Nm` saturation)**, slamming the foot down (`14.94 N·s` spike at `t = 3.400 s`), and catapulting the body airborne (`pelY = 1.162 m`, zero contact at `t = 3.567 s`).

---

## 1. Key Measured Comparison (Editor & Chrome WebGL)

| Run | Scenario | Original Gate | Ordered Step Gate | Attempts / Landed | Min Pelvis (m) | Max Clr (m) | Max Est. Torque (Nm) | Pos. Work (J) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `20261229-phase4-v5` | Level stance | `PASS` | `PASS` | `0 / 0` | `1.0470` | `0.0000` | `44.9` | `4.8` |
| `20261229-phase4-v5` | **Voluntary left** | **`PASS`** | **`PASS`** | `2 / 2` | **`1.0248`** | `0.0778` | `203.8` | **`234.7`** |
| `20261229-phase4-v5` | **Voluntary right** | **`PASS`** | **`PASS`** | `2 / 2` | **`1.0246`** | `0.0782` | `204.3` | **`272.8`** |
| `20261229-phase4-v5` | Corrective step | `FAIL` | `FAIL` | `2 / 2` | `0.1461` | `0.0486` | `220.0` | `837.4` |
| `20261229-phase5-v2-r1` (`=r2=r3`) | Voluntary left | `FAIL` | `FAIL` | `1 / 0` | `0.1016` | `0.0781` | `220.0` | `1417.3` |
| `20261229-phase5-v2-r1` (`=r2=r3`) | Voluntary right | `FAIL` | `FAIL` | `1 / 0` | `0.1028` | `0.0785` | `220.0` | `1272.7` |
| `20261229-phase5-v2-r1` (`=r2=r3`) | Corrective step | `FAIL` | `FAIL` | `1 / 0` | `0.1270` | `0.0449` | `220.0` | `643.2` |
| `20261229-webgl-phase5` | Voluntary left | `FAIL` | `FAIL` | `1 / 0` | `0.1088` | `0.0784` | `220.0` | `1296.8` |
| `20261229-webgl-phase5` | Voluntary right | `FAIL` | `FAIL` | `1 / 0` | `0.1638` | `0.0780` | `220.0` | `677.5` |
| `20261229-webgl-phase5` | Corrective step | `FAIL` | `FAIL` | `1 / 0` | `0.1250` | `0.0463` | `220.0` | `3053.3` |

*(Confirmed: `20261229-phase5-v2-r1`, `r2`, `r3` `summary.json` share identical SHA-256.)*

---

## 2. Exact Review Findings Across Requested Priorities

### A. Ground-Contact / Sole-Event Validity — **`SUBSTANTIALLY IMPROVED (1 minor event edge case)`**
- `Human002DFoot.Record` (`Human002DPhases.cs:154`) properly checks `c.collider == floor`, `normal.y > 0.65f`, and `(separation <= 0 || impulse.y > 1e-5f)` before setting `support = true`, adding polygon vertices, or summing contact impulse. This resolves PR #4's self-collision and speculative-contact confounds.
- `Human002DFoot.Snapshot` (`line 155`) computes true 4-corner sole-bottom `minimumSoleY`, `toeY`, and `heelY` relative to `floor.bounds.max.y`.
- **Minor edge case observed:** In `Phase 4-v5 Corrective_step`, step #2 emits `STEP_TRIGGER` and `LIFTOFF` at the **same timestamp** (`t = 3.7250 s`) because `foot_L` was already airborne (`lMin > 5 mm`, `!support`) when step #2 triggered. `DObserve()` (`line 116`) should require a grounded-to-airborne transition *within* the active step before logging a fresh physical `LIFTOFF`.

### B. Dynamic Preparation Readiness & Target Reach — **`SOUND GEOMETRY / DISTURBANCE LAG REMAINS`**
- `DPlan()` (`lines 60–79`) enforces lateral separation (`>= 0.16 m`, `0.18 m` if overlapping), circular reach clamp (`maximumStep = 0.24 m`), floor raycast hit, and `OverlapBox` obstacle check.
- `DTrigger()` (`lines 39–52`) gates liftoff on `sf.support && impulse_share > 0.65 && readyGeometry` held for `0.15 s`. On `Voluntary` trials this works well (`PREPARE 2.0083 → TRIGGER 2.3417 → LIFTOFF 2.4417 → TOUCHDOWN 2.7833 s`).
- On `Corrective step` (`25 N·s`), waiting until `|center.x - stance.x| < 0.065 m` delays trigger by `~0.43 s` (`2.0167 → 2.4500 s`), allowing forward velocity/momentum to overrun `maximumStep = 0.24 m` before the first step lands.
- Residual legacy dependency disclosed honestly by executor: the legacy controller hull is still used inside the trigger (`supportMargin < 0.035 m`).

### C. Exact Raw-Trace Proof of Phase-5 Regression (`phase4-v5` vs `phase5-v2-r1`, `Voluntary_left`)
- **`phase4-v5` (`PASS`, `234.7 J`, `minPel = 1.0248 m`):**
  - Clean `0.34 s` swing (`LIFTOFF 2.4417 s` → `TOUCHDOWN 2.7833 s`).
  - Smooth double-support weight sharing post-touchdown (`lImp = 1.88–2.88 N·s`, `rImp = 2.99–3.23 N·s`), `pelY` settles cleanly at `1.049–1.081 m`.
- **`phase5-v2-r1` (`FAIL`, `1417.3 J`, `minPel = 0.1016 m`):**
  - Identical trigger & liftoff (`PREPARE 2.0083` → `TRIGGER 2.3417` → `LIFTOFF 2.4417 s`).
  - `DAbsorb` (`line 106`) injects late-swing stance flexion (`shR_tgt = +12.0°`, `thigh_R = -6.0°`) for `stepTime > 0.2 s`, lowering `pelY` to `0.973 m` and saturating `foot_R:0` at **`+100.0 Nm`**.
  - At **`t = 3.3333 s`**: `lSup = 0`, `lMin = +0.0197 m` (**still airborne**), `shL_tgt = +74.11°`, `shR_tgt = +12.00°`, `ftR_tq = +100.0 Nm`.
  - At **`t = 3.3417 s`**: the **`1.0 s` timeout** (`Human002DBalance.cs:91`) fires *8.3 ms before touchdown* (`lMin = +0.0214 m`), clearing `swing = -1`. **This bypasses `DLanding()` (`line 98`) and `DAbsorb()` (`line 107`)**, snapping **`shL_tgt` from `+74.11° → 0.00°` (`-220.0 Nm` saturation)**!
  - At **`t = 3.3500–3.4000 s`**: `foot_L` slams down (`lImp = 14.94 N·s`), both ankles saturate at `+55.0° / +100.0 Nm`, and the body is launched airborne (`pelY = 1.162 m`, `lImp = rImp = 0.00 N·s` at `t = 3.567 s`).

---

## 3. Baseline Status & Boundary to HUMAN-003 / HUMAN-002E
- **Leading experimental locomotion baseline:** **`20261229-phase4-v5`** (voluntary stepping verified; corrective `25 N·s` stepping remains **unsolved**).
- **Recommended next locomotion step (tracked separately under `HUMAN-002E`, NOT blocking `HUMAN-003`):**
  - Do not merge Phase 5.
  - Separate GPU-trained locomotion feasibility (`HUMAN-002E`) from the rigid-controller stepping iterations; in any future Phase 5b retry, remove late-swing stance flexion from `DAbsorb`, guard against timeout-clearing mid-air knees instantaneously (rate-limit knee extension), and require fresh ground→air transitions for `LIFTOFF` logging.

## 4. Remaining Uncertainties
- Only `20` core/snapshot/raw-trace files of PR #6's full tree were downloaded and hash-checked locally (`20/20` OK, `0` mismatches); `RAW-TRACE-SHA256.json` checks passed on the `3` inspected raw `.json.gz` files (`phase4-v5` `Voluntary_left`, `phase4-v5` `Corrective_step`, `phase5-v2-r1` `Voluntary_left`).
- Chrome WebGL ran on software SwiftShader (not hardware phone/GPU timing).
- Direct PhysX internal actuator torque and metabolic cost remain unavailable (clamped-PD estimates only).
- This review is stored locally under `research/queue/reviews/` because GitHub write credentials are not present in this environment.
