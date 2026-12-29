# PR #4 Independent Review — HUMAN-002C Evidence Package

**Date:** 2026-12-29  
**Reviewed PR:** `https://github.com/tc615guy/Genesis-Physics-Research/pull/4`  
**Evidence Commit:** `c4f64f46f819b3e12f992f0737ed79131f867073`  
**Evidence Path:** `evidence/HUMAN-002C/20261229-editor-three-repeats-v1`  
**Reviewer Status:** **`COMPLETE — LOCAL REVIEW ONLY`** *(no GitHub push credentials/token in this container; review not posted directly to GitHub PR #4)*  
**Existing Results Preserved:** Yes (`HUMAN-001/`, `HUMAN-002/`, `HUMAN-002C/`, and downloaded `evidence/` untouched) | **Cloud Spend:** `$0.00`

---

## Executive Verdict

- **Manifest Integrity:** **`PASS` (`33/33` SHA-256 verified, `0` missing, `0` mismatches)**
- **Instrumentation Purity:** **`PASS`** (exact unified diff of `Human002Balance.original.cs.txt` vs `Human002Balance.cs` shows only `3` modified lines: `partial` keyword, `H2CReset();`, and `H2CObserve();`; zero gains, forces, thresholds, or timing altered)
- **Baseline Equivalence & Repeatability:** **`PASS`** (`r1`, `r2`, and `r3` are **byte-for-byte identical** across JSON, CSV, and `controller-summary.json`, and match `Baseline/human002-editor.json` `Corrective step` exactly)
- **Does `A_BEFORE_SWING_LIFTOFF` survive scrutiny?** **`NO`**

**Core Finding:** The pinned analyzer's consensus label **`A_BEFORE_SWING_LIFTOFF`** is an **artifact of three interacting measurement/physics confounds**, not a pure failure before unloading:

1. **Unfiltered self-contact (`foot_L` ↔ `foot_R`):** `Human002CFootProbe` (`Human002CTraceRecorder.cs:154–176`) accumulates every collision without filtering out self-contact or non-floor normals, and `Human002Balance.cs:66` only calls `Physics.IgnoreCollision` on direct parent/child pairs — **so `foot_L` ↔ `foot_R` collides directly**.
2. **Speculative contact (`m_DefaultContactOffset = 0.01 m`):** Even after `foot_L` vertical impulse drops to `0.00 N·s` (`step=285–293`) and the entire 8-corner foot box clears the floor (`lMinY = +0.0018 m` → `+0.0108 m`), `rawContact` remains `true` (`lCnt = 4`, `lImp = (0,0,0)`), consistent with Unity's `0.01 m` contact offset in `DynamicsManager.asset:11` (plus `Human002Sole`'s `2.1`-step retention window in `Human002Balance.cs:118`).
3. **Foot-center clearance masking pitch-up toe-pivoting:** The controller does **not** disable stance ankle torque on the swing foot (`Human002Balance.cs:98`). `foot_L:0` drives to **`+55.00°`**, pitching the foot onto its toes (`lEul.x = +49.8°`). Reported foot-center clearance reads **`0.083 m`** (`lfY = 0.118 m`) while the **toes remain planted at `0.0000 m`** pushing upward with **`7.10–8.41 N·s`** (`~852–1009 N` instantaneous vertical force!).

**Revised Classification:** **`MIXED_TOE_PIVOT_UNLOADING_SELF_COLLISION_AND_SPECULATIVE_CONTACT`** (not simple "failure before liftoff" and **not** a hip/knee/trunk torque-saturation failure).

---

## 1. Integrity, Repeatability & Baseline Equivalence

### SHA-256 Verification (`SHA256-MANIFEST.json`)
- **Verified:** `33 / 33` entries match (`0` missing, `0` mismatches).
- **Repeatability (`r1` == `r2` == `r3`, byte-for-byte identical):**
  - `human002c_step_trace.json`: `6f07660de2008d3a340566d1440b2e7caf063b72499d77c57d863002bb1d42ce` *(UTF-8 BOM `efbbbf7b`, cleanly documented in `PROVENANCE.json`)*
  - `human002c_step_trace.csv`: `b43e86c9b17b986d90749c971b12c079c43ba57b2cf35a88bb70501ab9c10ee5`
  - `controller-summary.json`: `b128290a688b3eb43f22dfb5fa25d89aeff1c1c056f95ae59329ddf1bff6d17a`

### Baseline Equivalence (`Baseline/human002-editor.json` vs `r1/controller-summary.json`)
| Metric | Archived Baseline | PR #4 `r1` (`= r2 = r3`) | Exact Match? |
|---|---:|---:|:---:|
| `status` | `FAIL` | `FAIL` | `True` |
| `attemptedSteps` | `1` | `1` | `True` |
| `landedSteps` | `0` | `0` | `True` |
| `minimumPelvisHeight` | `0.12242026627063751` | `0.12242026627063751` | `True` |
| `maxSwingClearance` | `0.10945045948028564` | `0.10945045948028564` | `True` |
| `positiveWorkJ` | `853.4323120117188` | `853.4323120117188` | `True` |
| `maxTorqueNm` | `220.0` | `220.0` | `True` |
| `contactFraction` | `0.9988109469413757` | `0.9988109469413757` | `True` |

### Physics Configuration & Measurement Distinction
| Parameter | Source / Value | Category |
|---|---|---|
| Unity version | `6000.7.1f1 (d6f3d73be958)`, `WindowsEditor` | Configured |
| `TimeManager.asset` | `Fixed Timestep: 0.01666667` (overridden at runtime to `1/120 = 0.008333334 s` in `Human002Balance.cs:41`) | Configured / Runtime |
| `DynamicsManager.asset` | `m_SolverType: 1` (TGS), `m_DefaultContactOffset: 0.01 m`, `m_Gravity: -9.81`, `m_DefaultSolverIterations: 16/8` | Configured |
| Runtime global Physics | `fixedDeltaTime: 0.008333334 s`, `gravity: -9.80665 m/s²`, `defaultSolverIterations: 12/4` | Measured (trace header) |
| Per-`ArticulationBody` | `solverIterations = 24`, `solverVelocityIterations = 12` (`Human002Balance.cs:58`) | Configured |
| Foot box collider | `ftSize = (0.10, 0.070, 0.250) m` (`Human001WebGLBenchmark.cs:268`) | Configured |
| Vertical impulse conservation | Rest avg weight `[100..199]` = `734.44 N` (`~74.89 kg`). Over `step=240..331` (`0.7667 s`), recorded `impulse.y` sum = **`562.51 N·s`** (`avg 733.71 N`) vs `m·g·T` = **`563.07 N·s`** (`-0.10%` diff) | Measured vs Derived |
| Joint actuator torque | `estimatedTorqueNm` is clamped-PD estimate, **not** direct PhysX internal solver torque | Derived / Unavailable |
| Sub-contact identity | `Human002CFootProbe` sums all colliders together; per-contact collider ID, normal, and impulse are **not** exported | Unavailable |

---

## 2. Exact C# Source Audit

- **Unified Diff (`Human002Balance.original.cs.txt` → `Source/Assets/HUMAN-001/Runtime/Human002Balance.cs`):**
  1. Line 8: `public class Human002Balance` → `public partial class Human002Balance`
  2. Line 67: appended `H2CReset();`
  3. Line 104: appended `H2CObserve();`
- **No gain, stiffness, damping, `forceLimit`, threshold, or timing changes.**
- **Controller logic defects confirmed directly in source:**
  - `Human002Balance.cs:66`: Only ignores direct parent/child collisions (`a.transform.parent == b.transform || b.transform.parent == a.transform`). **`foot_L` ↔ `foot_R` self-collision is enabled.**
  - `Human002Balance.cs:89`: Picks `swing = capturePoint.x < 0 ? 0 : 1` from noisy lateral capture point on a pure `+Z` push, and computes `stepTarget` **once** at trigger (never re-planned mid-swing).
  - `Human002Balance.cs:98`: Applies stance ankle torque drive unconditionally to **both** feet — swing foot ankle is never neutralized or leveled.
  - `Human002Balance.cs:118,120`: `Human002Sole` correctly ignores self-contact (`c.collider.transform.root == transform.root`), **but** admits zero-impulse speculative contacts with `normal.y > 0.65` and retains `Supported` for `2.1` fixed steps (`17.5 ms`).
- **Observational recorder defects confirmed directly in source:**
  - `Human002CTraceRecorder.cs:170–175`: `Human002CFootProbe.Accumulate` has **no** floor/self-collision filter and **no** normal-direction check.
  - `Human002CObservation.cs:25`: Never resets `observedSwing = -1` when `swing < 0`, causing `STEP_ENDED` to emit **480 times** (`t = 3.0167..7.0083 s`).

---

## 3. Forensic Timeline (`r1` = `r2` = `r3`, Exact 8-Corner `ftSize = 0.10 × 0.070 × 0.250 m`)

| Step | Time (s) | Pelvis Y (m) | `lfX` (m) | Reported Clr (m) | True 8-Corner `lMinY` (m) | `lHeel` / `lToe` (m) | `lEul.x` (°) | `lCnt` | `lImp (x, y, z)` (N·s) | `rCnt` | `rImp (x, y, z)` (N·s) | `gapX` (`rMinX - lMaxX`) (m) | `cpZ` (m) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 240 | 2.0083 | 1.049 | -0.101 | 0.000 | -0.0000 | -0.000 / -0.000 | -0.0 | 4 | (+0.00, +1.57, +0.00) | 4 | (+0.00, +1.07, +0.00) | +0.0949 | 0.049 |
| 241 | 2.0167 | 1.049 | -0.101 | 0.000 | -0.0001 | -0.000 / -0.000 | -0.0 | 4 | (+0.00, +2.78, +0.00) | 4 | (+0.00, +4.18, +0.00) | +0.0949 | 0.164 |
| 280 | 2.3417 | 1.084 | -0.101 | **0.083** | **-0.0000** | 0.191 / **-0.0000** | **49.8** | 4 | (+0.00, **+7.10**, +0.00) | 4 | (+0.00, +2.86, +0.00) | +0.0944 | 0.222 |
| 281 | 2.3500 | 1.090 | -0.101 | **0.083** | **-0.0000** | 0.191 / **-0.0000** | **49.8** | 2 | (+0.00, **+8.41**, +0.00) | 4 | (+0.00, +2.54, +0.00) | +0.0944 | 0.219 |
| 285 | 2.3833 | 1.116 | -0.101 | 0.083 | +0.0001 | 0.191 / +0.0001 | 49.9 | 2 | (+0.00, **0.00**, +0.00) | 4 | (+0.00, +2.37, +0.00) | +0.0916 | 0.223 |
| 288 | 2.4083 | — | — | — | **+0.0018** | — | — | — | (+0.00, **0.00**, +0.00) | — | — | — | — |
| 290 | 2.4250 | 1.138 | -0.060 | 0.094 | +0.0049 | 0.207 / +0.0049 | 53.9 | 4 | (+0.00, **0.00**, +0.00) | 4 | (+0.00, +2.56, +0.00) | +0.0474 | 0.233 |
| 291 | 2.4333 | 1.141 | -0.047 | 0.097 | +0.0067 | 0.211 / +0.0067 | 54.6 | 4 | (+0.00, **0.00**, +0.00) | 4 | (+0.00, +2.58, +0.00) | +0.0328 | 0.235 |
| 292 | 2.4417 | 1.144 | -0.033 | 0.101 | +0.0087 | 0.214 / +0.0087 | 55.2 | **11** | (+0.00, **0.00**, +0.00) | **8** | (+0.00, +2.68, +0.00) | +0.0167 | 0.236 |
| 293 | 2.4500 | 1.146 | -0.018 | 0.104 | +0.0108 | 0.218 / +0.0108 | 55.8 | **12** | (+0.00, **0.00**, +0.00) | **8** | (+0.00, +2.77, +0.00) | **-0.0002** | 0.238 |
| 294 | 2.4583 | 1.148 | -0.009 | 0.106 | +0.0141 | 0.223 / +0.0141 | 56.7 | **12** | (**+4.14**, +0.00, -0.03) | **8** | (**+4.14**, +1.38, -0.03) | **-0.0017** | 0.244 |
| 295 | 2.4667 | 1.149 | -0.007 | 0.108 | +0.0161 | 0.227 / +0.0161 | 57.4 | **12** | (**+2.91**, +0.01, -0.02) | **8** | (**+2.91**, +4.60, -0.02) | **-0.0011** | 0.244 |
| 296 | 2.4750 | 1.150 | -0.006 | **0.109** | **+0.0166** | 0.229 / +0.0166 | 58.0 | **12** | (**+1.43**, -0.02, +0.02) | 6 | (**+1.43**, +2.81, +0.02) | **-0.0010** | 0.245 |
| 297 | 2.4833 | 1.151 | -0.006 | 0.109 | +0.0165 | 0.230 / +0.0165 | 58.5 | **10** | (**+0.97**, -0.00, -0.01) | **8** | (**+0.97**, +3.04, -0.01) | **-0.0012** | 0.246 |
| 332 | 2.7750 | **1.139** | -0.011 | 0.096 | -0.0000 | 0.217 / -0.0000 | 60.3 | **12** | (**+1.65**, +2.83, -0.01) | **8** | (**+1.65**, +3.42, -0.01) | **-0.0030** | 0.324 |
| 360 | 3.0083 | 1.137 | -0.021 | 0.101 | +0.0000 | 0.232 / +0.0000 | 67.9 | **12** | (-1.13, +3.83, +0.04) | 9 | (+0.00, +1.91, +0.00) | **-0.0201** | **0.483** |
| 361 | 3.0167 | 1.137 | -0.022 | 0.101 | +0.0000 | 0.232 / +0.0000 | 68.0 | 11 | (-1.43, +4.23, +0.05) | 7 | (+0.00, +1.40, +0.00) | **-0.0212** | 0.489 |

### Key Diagnostic Observations
1. **Trigger & Medial Collision Target (`step=241, t=2.0167 s`):**
   - `comPos = (-0.0007, 1.0478, 0.0458)`, `comVel = (-0.0020, 0.0153, +0.3615)`.
   - `LEFT` selected solely from `capturePoint.x = -0.00138 m` noise on a `+Z` push.
   - `stepOrigin = (-0.1008, 0.0350, 0.0552)`, **`stepTarget = (-0.00138, 0.03498, 0.16400)`** — constant across **all 120 swing frames** while `cpZ` ran away from `0.164 m` → `0.483 m`.
   - Target right edge (`+0.04862 m`) overlaps `foot_R` left edge at trigger (`+0.04476 m`, `rf_x = +0.09476 m`) by **`+3.86 mm`**.
2. **Self-Collision Smoking Gun (`step=292–297, t=2.4417–2.4833 s`):**
   - `gapX` crosses zero (`+0.0167 m` → **`-0.0002 m`** → **`-0.0017 m`**).
   - Contact counts jump abruptly (`lCnt: 4 → 11 → 12`, `rCnt: 4 → 8`).
   - **Exact identical lateral impulses on both feet** while `lImpY ≈ 0` and `lMinY = +14.1..+16.6 mm`: **`+4.14 N·s`** (`s=294`), **`+2.91 N·s`** (`s=295`), **`+1.43 N·s`** (`s=296`), **`+0.97 N·s`** (`s=297`) — pinning `foot_L` mid-air against `foot_R` (`lfX` stalls at `-0.006 m`).
3. **Not a Torque-Saturation or Knee-Collapse Failure:**
   - During the entire critical window **`step=240..335` (`t = 2.008..2.800 s`)**, the **only** saturated joints are **`foot_R:0` (`5` frames)** and **`head_neck:0` (`1` frame)** — **zero** hip, knee, or trunk saturation! (The analyzer's `380` / `379` saturated frames are `upper_arm_L:0` / `upper_arm_R:0` later in the trial.)
   - `FALL` fires at `step=332 (t=2.7750 s)` when **pelvis tilt crosses `25.06°`** (`pelEuler = (24.35°, 357.67°, 353.87°)`) while **`pelY` is still `1.1393 m`** — an upright-leg forward topple on tiptoes, not a knee collapse.
4. **Support-Hull Anomaly:**
   - At `step=291`, `hull_minX = -0.1067` (while `lf_minX = -0.1052`, `lMinY = +6.7 mm`, `lImpY = 0.00 N·s`).
   - At `step=294`, `hull_minX = -0.0602` (while `lf_minX = -0.0660`, `lMinY = +14.1 mm`, `lImpY = 0.0006 N·s`).
   - This is consistent with zero-impulse `m_DefaultContactOffset = 0.01 m` speculative contacts or `Human002Sole`'s `2.1`-step (`17.5 ms`) retention window polluting `supportPolygonXZ`.

---

## 4. `PR4-REVIEW-CHECKLIST.md` Evaluation (5 Focus Areas)

| # | Checklist Area | Verdict | Evidence |
|---:|---|:---:|---|
| 1 | **Distinguishing Ground Contact from Self-Contact** | **`FAIL`** | `Human002CFootProbe` has zero collider/normal filtering. `foot_L` ↔ `foot_R` collides with `lCnt = 12`, `rCnt = 8`, matching `+4.14 N·s` lateral impulses. `Human002Sole` filters self-contact but admits zero-impulse `0.01 m` speculative contacts with `2.1`-step retention. |
| 2 | **Verifying Actual Sole Clearance** | **`FAIL`** | Reported `0.1095 m` is foot-center delta. Exact 8-corner `lMinY` stayed `0.0000 m` until `t = 2.4083 s` (`+1.8 mm`) and peaked at only **`+16.6 mm`** (`step=296, t=2.4750 s`) — never clearing `25 mm`. |
| 3 | **Dynamic Foot-Placement Targets** | **`FAIL`** | `stepTarget` is frozen at `(-0.00138, 0.16400)` across all 120 swing frames while `cpZ` grows to `0.483 m`. `LEFT` selected from `-0.00138 m` noise on a `+Z` push, directing `foot_L` medially into `foot_R` (`+3.86 mm` overlap). |
| 4 | **Weight Transfer Onto the Supporting Leg** | **`FAIL`** | No pre-liftoff lateral CoM recentering onto `foot_R`. At `t = 2.3417–2.3500 s`, `foot_L` carried **`7.10–8.41 N·s`** vs `foot_R`'s **`2.54–2.86 N·s`**. Joint torque caps are **not** the bottleneck (only `foot_R:0` saturated `5` frames in `t=2.0–2.8 s`). |
| 5 | **Contact-Aware Landing and Stabilization** | **`FAIL / NOT REACHED`** | Swing ankle stayed in stance-torque mode (`foot_L:0` target = `+55.00°`, actual angle `+51.13°` at peak clearance), `foot_L` pinned laterally against `foot_R`, and step ended by `1.0 s` timeout (`step=360 → 361`), never landing. |

---

## 5. Remaining Uncertainties

1. **No per-subcontact collider identity / normal / impulse:** `Human002CFootProbe` aggregates all contacts into one sum (`contactPointCount`, `contactImpulseNs`). Although `gapX = -0.0017 m`, `lCnt: 4 → 12` / `rCnt: 4 → 8`, and exact equal `+4.14 N·s` lateral impulses strongly establish `foot_L` ↔ `foot_R` collision, direct collider tagging is needed to partition the `12` contact points cleanly between floor and opposing foot.
2. **Possible minor `shank_R` ↔ `foot_L` contact:** Not evaluated directly alongside `foot_L` ↔ `foot_R`.
3. **Single platform (`WindowsEditor`):** All 3 repeats are deterministic and match baseline; WebGL was not rerun.
4. **Runtime vs asset solver settings:** `DynamicsManager.asset` lists `m_DefaultSolverIterations = 16/8` and `m_Gravity = -9.81`, while trace metadata logs `12/4` and `-9.80665` (with per-body `24/12` in `Human002Balance.cs:58`). Source of the global `16/8 → 12/4` override was not isolated here.
5. **Minor recorder bug:** `Human002CObservation.cs:25` emitted `STEP_ENDED` `480` times (does not alter physics or analyzer event ordering).

---

## 6. Recommended Minimal Next Steps (No Blind Stiffness Increases)

Do **not** increase hip/knee/ankle stiffness or `forceLimit` caps (`100 / 220 / 150 Nm`). Apply changes in this order, re-verifying against the archived baseline and `3` repeats:

1. **Fix measurement & contact hygiene first (diagnostic PR):**
   - Filter `Human002CFootProbe` and `Human002Sole` by **floor collider identity**, `normal.y > 0.65`, and **real normal contact** (`separation <= 0` and/or `impulse.y > eps`), removing the `2.1`-step retention masking.
   - Log 4-corner sole-bottom min-Y (and toe/heel Y) instead of foot-center delta.
   - Reset `observedSwing = -1` in `Human002CObservation.cs:25`.
   - Record per-contact collider name/type separately for floor vs self-contact.
2. **Prevent foot-to-foot collision & noisy side selection:**
   - Enforce minimum lateral foot clearance (`|stepTarget.x - stanceFoot.x| >= 0.14 m`) and/or ignore `foot_L` ↔ `foot_R` collisions while explicitly tracking self-collision distance.
   - Select swing side from stance-leg load/feasibility rather than `-0.0014 m` `capturePoint.x` noise on a `+Z` push.
3. **Separate swing ankle control from stance ankle torque:**
   - Keep the swing ankle in level/dorsiflexed orientation control (~`0°` relative to floor) instead of driving `foot_L:0` to `+55°` under the stance-torque law.
4. **Add pre-liftoff weight transfer + dynamic `XCoM` target replanning:**
   - Shift the CoM reference over the **stance foot** and confirm stance load dominance before unlocking swing-foot lift.
   - Re-plan `stepTarget` continuously (rate-limited and leg-length clamped) from instantaneous `XCoM`.
5. **Contact-aware touchdown → damped weight acceptance:**
   - Trigger `SWING → WEIGHT_ACCEPTANCE` immediately on verified **ground-only** touchdown after true sole-clearance liftoff, with compliant knee damping and smooth CoM transfer back to the new double-support midpoint.
