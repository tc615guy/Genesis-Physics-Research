# HUMAN-007 Independent Stepping & Stability Audit (Mission 1)

**Date:** 2026-12-31 | **Implementation Repo:** `tc615guy/ragdolls-lol-unity` *(read-only GET audit; zero branches modified)*  
**Branches Audited:** `grok-bot` @ `f034850bef` *(current dev)* | `main` @ `531a9c304b` *(validated `HUMAN-006` baseline)*  
**Key Commits Verified:** `beddca00c6` (`H6-010`), `aa0878dd22` (hardening), `3da4a6b` (reverted exps), `16624f77d9` (`HUMAN-007` root cause + `H7-STEP-DIR`), `f034850bef` (character integration)  
**Cloud Spend:** `$0.00` | **Unity Execution Here:** None *(source, prefab, CSV, and JSON audit + independent Python analytical recomputation)*

---

## 1. Verification Status Summary

| Area / Claim | Classification | Evidence Basis |
|---|---|---|
| Backward 1-tick/7-tick premature swing cut-off caused by `airTilt = +0.16 rad` (toes down) | **`INDEPENDENTLY_VERIFIED`** | Confirmed in `CaptureStep.cs:482` + `all13-foot-clearance.csv` (`Backward30`: `T_R = 3.5 mm`, `early_contact = true` @ 7 t; `BackwardLeft30/Right30`: `0.5 / 0.4 mm`, `1 t`) + corner-drop math (`-28.7 mm` toe drop @ `+9.17°`). |
| Lateral & diagonal foot-roll droop (`±10–16°`) causes edge catches & `180–197 N` toe stabs | **`INDEPENDENTLY_VERIFIED`** | Confirmed in `CaptureStep.cs:491`: backward/lateral ankle roll capped at **`±10 N·m`** (`-12*rollTilt - 0.8*rate`, only 10% of cap). `8/13` trials exceeded `|swRoll| > 10°`; `Left45/Right45` hit `tdFy = 180.3 / 197.1 N`. |
| Dual-owner DOF conflict & inverted stance-hip pitch damping sign | **`INDEPENDENTLY_VERIFIED`** | `CaptureStep.cs:453,486,492` lerps over `PostureDemand` instead of exclusive ownership; `CaptureStep.cs:535` uses `-0.15*pitchRate` for backward/lateral vs `+0.38*pitchRate` for forward. |
| `Backward30` `RC2` `-29.0 cm` displacement is a moving-target undershoot, not overshoot | **`INDEPENDENTLY_VERIFIED`** | Recomputed all 12 rows of `bwd-rc-summary.csv`: `disp_ratio_pct` matches within `0.2%` (`-29.01 / -48.95 = 59.3%`). |
| Capture-point growth explains why slow swings (267–350 ms) lose margin | **`INDEPENDENTLY_VERIFIED`** | With `ω₀ = 3.1549 rad/s`, `30 N·s` (`dv = 0.40 m/s`) grows `XCoM` from `0.207 m` (`155 ms` human) → `0.294 m` (`267 ms`, **`+42%`**) → `0.382 m` (`350 ms`, **`+85%`**). |
| `H6-011` ledger identity (`unassignedWork`) matches recomputed columns | **`INDEPENDENTLY_VERIFIED`** | `energy_recomputation_traced_runs.csv`: 15 rows, max `ledger_identity_max_abs_err = 2.09 × 10⁻⁷ J`. |
| `H7-STEP-DIR` current pass state (`3/10` passed, `2` recovered, `5` plausible falls, `3` aborts) | **`PARTIALLY_SUPPORTED`** | Reported in `CHARACTER_INTEGRATION.md`, no raw `H7-STEP-DIR-editor.json` checked into `grok-bot@f034850`; and `DirectionalStepChecks.cs` contains 3 threshold loopholes (Section 4). |
| Uncommitted/reverted `RC1`/`RC2` ablations fix Step 1 swing (`4.7×–66×` gain) | **`PARTIALLY_SUPPORTED`** | CSV/SVG summaries present and internally consistent; ablation hooks were reverted after measurement, so behavior is not active on `grok-bot@f034850`. |
| Hardware Chrome `60 FPS` after MPFB character integration | **`UNVERIFIED`** | `PERF.md` ran headless Playwright SwiftShader (`13.92 FPS`, `71.85 ms` mean, `54.14 MiB` uncompressed). |
| Multi-step recovery, crossover primitive, and tangential friction logging | **`UNVERIFIED`** | Crossover primitive is design-only; `FloorContactSensor` logs normal impulse only (no tangential shear/slip). |
| Claim that `Left45/Right45` / `Backward30` `win > 15 J` means controller energy blow-up | **`CONTRADICTS_INTERPRETATION`** | Negative braking work (`u = -8.3 to -14.3 J`, `peakPositiveWindowJ ≤ 1.54 J`) tripped the **unsigned** pre-fall watchdog before a fall was flagged (`DirectionalStepChecks.cs:202`). Still: keep the original `15 J` threshold intact and add separate signed positive-work & braking-work metrics rather than loosening the gate! |

---

## 2. Detailed Technical Audit Across All 9 Required Dimensions

1. **Backward, Lateral, Diagonal, & Crossover Stepping:**
   - **Backward:** Blocked on `grok-bot@f034850` by `airTilt = +0.16 rad` (`CaptureStep.cs:482`), backward `Unloading` forward-flexion kick (`-0.442 rad` IK goal), and slow `30–48 tick` (`250–400 ms`) swing driven by overdamped `d = 1.6*sqrt(k*I)` and `0.75*Cap` hip limit (`CaptureStep.cs:438–440`).
   - **Lateral (`Left45`/`Right45`):** Step 1 reaches `x ≈ -0.359 m` but stabs outer toe edge (`tdFy = 180–197 N`, `-2.0 to -2.4 mm` corner depth). Follow-up Step 2 failed in all 3 reverted experiments (`lat5`/`lat6`/`lat7`), drifting backward/under-reaching (`x ≈ -0.12 to -0.26 m` vs `-0.82 m` target).
   - **Diagonals (`ForwardLeft30`/`ForwardRight30`/`BackwardLeft30`/`BackwardRight30`):** High roll droop (`±11–16°`) + `1-tick` swing freeze on backward diagonals (`BackwardLeft30/Right30`, `dir=None`) and `242–248 tick` (`2.0 s`) delayed misdirected triggers on forward diagonals in `H6-011`.
   - **Crossover:** Still design-only (`MULTIDIRECTIONAL_STEPPING_ARCHITECTURE.md`). Requires explicit sagittal clearance arc (`+0.20 m` / `-0.18 m`), shin-to-shin self-contact avoidance (keeping self-contact physics ON), and mandatory un-cross Step 2.
2. **Capture-Point Prediction & Feasible Landing Regions:**
   - `XCoM` sign/axis is correct (`BACKWARD_STEP_ROOT_CAUSE.md` H6 refuted). **Critical gap:** `CaptureStep` reads **undelayed** state (`1-tick` = `8.3 ms` trigger latency in `8/11` `H6-011` trials), violating the `150 ms` sensorimotor loop used by postural balance (`Peterka 2002`). Introduce an explicit human-plausible reactive step latency model (`~80–150 ms` vested/proprioceptive trigger) or explicitly separate `Simulation` (delayed) vs `Arcade` (fast) profiles.
   - Because `PlannedZ` updates every tick during swing, slow swings chase a moving target that drifts exponentially (`×exp(ω₀·Δt)`). Report **both** `dispRatio_vs_initialPlan` and `dispRatio_vs_touchdownPlan`.
3. **Swing-Foot Orientation & Full-Sole Clearance:**
   - Hardcoded `airTilt` fails across directions. Even under the proposed `±4° pitch / ±5° roll` envelope, our independent corner-drop calculation shows the lowest corner still drops **`-16.9 mm`** (`span = 26.1 mm`). Therefore, guaranteeing **`≥ 15 mm` min-corner clearance** requires **`≥ 32 mm` ankle-center vertical lift** mid-swing.
   - `CaptureStep.cs:491` `±10 N·m` ankle roll clamp during backward/lateral swing must be raised to active-authority tracking against the ground normal `n_g` (subject to XML `100 N·m` cap and slew limits).
4. **Premature Contact & False Touchdown Classification:**
   - `Backward30` grazed at `1.4 N` after 7 ticks; `BackwardLeft30/Right30` froze after **1 tick**. **Require:** minimum swing duration (`≥ 8 ticks`), minimum normal load (`≥ 15 N`), AND separate **early-contact graze** event logging so grazing contacts never silently freeze `hipGoal = q`.
5. **Stance-Leg Loading & Weight Transfer:**
   - `Backward30` unloaded cleanly (`395 → 0 N` in 12 ticks). **However**, stance-hip pitch damping sign is inverted for backward/lateral (`-0.15*pitchRate` vs `+0.38*pitchRate`, `CaptureStep.cs:535`), actively fighting pelvis pitch stabilization. Unify via `dot(pelvis.angularVelocity, jointWorldAxis)`.
6. **Exclusive Joint Ownership:**
   - Currently **NOT exclusive**: `CaptureStep` lerps over `PostureDemand` (`ramp`), allowing `PosturalBalanceController` to fire **`-149.2 N·m`** on `middle_trunk_0` during split-stance `Accepted` braking. Enforce a hard per-DOF ownership mask with boundary-only `4-tick` (`33 ms`) torque slew limiting.
7. **Multiple-Step Recovery:**
   - Remains unverified beyond forward `H6-010` (`2` steps). `Left45/Right45` Step 2 consistently stalls behind the stance foot; `land9` (shortening `Accepted` dwell `24 → 8 t`) increased `BackwardLeft30` positive energy `0.13 → 13.64 J`. Implement explicit `SquareUp` / opposite-leg alternation state with capture-point feasibility check.
8. **Physically Plausible Falling:**
   - `Forward60` penetrated `28.86 mm` post-fall (abort, link unnamed!). Reverted arm brace (`arm8`) worsened `BackwardLeft30/Right30` penetration (`3.56 → 5.97 mm`, `1.73 → 2.88 mm`). **Rule:** never treat `fallPlausible == true` as a recovery, and never relax the `25 mm` penetration limit.
9. **Contact Energy, Penetration, & Numerical Stability:**
   - **`PR #17` vs `HUMAN-006` solver-iteration discrepancy** surfaced by PR #19: archived PR #17 captures ran **`12/4`** effective iterations vs **`24/12`** in `HUMAN-006/007`. Keep `24/12` locked and continue exact-window tracking.
   - `ComputePenetration` in `Human006TelemetryRecorder` only checks **contact index 0** of each callback — deeper secondary points rely on `-separation`. Upgrade to check all contacts (or max-depth contact) and **always log the offending link pair**.
   - Separate **tangential friction** logging is missing (`FloorContactSensor` uses normal-only `ContactPoint.impulse`).

---

## 3. Audit of `H7-STEP-DIR` Acceptance Gate (3 Subtle Loopholes Found)

Inspecting `DirectionalStepChecks.cs:357–380` revealed three ways `H7-STEP-DIR` could **falsely pass** without true multidirectional mastery:
1. **Permissive sector matching (`line 362`):** `sp.expectedDir.Contains("Forward") && trial.stepDirection.Contains("Forward")` lets a pure `Forward30` push pass as `ForwardLeft`, and a `BackwardLeft30` push pass as pure `Backward` (no lateral component checked!). Tighten pure cardinal trials (`Forward/Backward/Left/Right`) to **±22.5° exact sector** (or `±30°` explicit angular error), and require **both** correct sign components on diagonals.
2. **Step-count escape hatch on `landingMarginNextTickM` (`line 374`):** `if (trial.landingMarginNextTickM < -0.06f && trial.stepCount <= 1)` **skips** the Step-1 landing-margin check as soon as the controller takes 2 steps. Log and gate `Step1_landingMarginNextTickM` separately from `FinalStep_landingMarginNextTickM`!
3. **Moving-target `dispRatio` denominator (`CaptureStep`):** Because `PlannedZ` drifts continuously, report `dispRatio_initialPlan` AND `dispRatio_finalPlan`, and require **both** `≥ 0.55` (eliminating cases where shrinking/growing targets flatter a poor step).
4. **Missing strict separation:** Verify `recoveredCount` is reported explicitly and **never** summed with `plausibleFallCount` as a combined "recovery" score.

*(Do NOT relax any existing threshold: keep `clr >= 15 mm`, `tdOrient <= ±15°`, `depth <= 15 mm` for `H7-STEP-DIR` / `25 mm` watchdog, `posE <= 3.0 J`, `tStable <= 3.5 s`, `init <= 250 ms`.)*

---

## 4. Proposed Additional Randomized Test Cases (`H7-STEP-RAND`)

| Suite | Design | Key Checks |
|---|---|---|
| **R1: Continuous Azimuth Sweep** | 24 pushes at `15°` increments (`0°..345°`), `30 N·s`, 3 seeds each (`72` trials) | Exposes sector-boundary hysteresis chatter (`35°`, `65°`, `115°`, `145°`). |
| **R2: Impulse Ramp Across Recovery Boundary** | `20, 25, 30, 35, 40, 45, 50, 60 N·s` in `Forward`, `Backward`, `Left`, `Right` (`32` trials) | Maps empirical 50% recovery threshold (`I_50`) per direction (must NOT silently label falls as recoveries). |
| **R3: Mid-Sway Phase-Randomized Timing** | Push tick randomized across full quiet-standing sway cycle (`±20 mm` COP, `±0.05 m/s` CoM velocity, `5` seeds × `8` dirs) | Catches pre-unloaded-foot traps like `BackwardLeft30/Right30` (`swFy = 12–17 N` at trigger). |
| **R4: Delayed-Trigger Ablation** | Same `8 × 30 N·s` suite at `0 ms`, `83 ms` (`10 t`), and `150 ms` (`18 t`) step-trigger latency | Quantifies true reactive margin vs unfair `8.3 ms` undelayed trigger. |
| **R5: Asymmetric Stance / Weight-Transfer Start** | Pre-load `L/R = 70/30` then push laterally toward loaded vs unloaded foot | Forces **both** abduction side-step AND true crossover step + un-cross Step 2. |
| **R6: Double-Pulse Perturbation** | `25 N·s` push + `20 N·s` secondary push `400 ms` later (same dir, opposite dir, orthogonal) | Stress-tests multi-step arbitration, ownership hand-off, and PGS stability. |
| **R7: Slippery / Reduced-Friction Floor** | `μ = 0.8, 0.5, 0.35, 0.2` under `20 & 30 N·s` pushes | Exposes missing tangential friction telemetry before `HUMAN-008` / minigames. |

---

## 5. Missing Telemetry & Reproducibility Risks
1. **No raw `H7-STEP-DIR-editor.json` committed** at `grok-bot@f034850` (only summary text in `CHARACTER_INTEGRATION.md`).
2. **Offending link pair omitted** in non-abort `maxDepthM` and in `Forward60`'s `28.86 mm` abort detail.
3. **No tangential contact impulse / slip velocity** in `FloorContactSensor`.
4. **No per-tick DOF owner ID** logged (`Standing` vs `Step` vs `Stance` vs `Trunk` vs `FallYield`) to verify exclusive ownership.
5. **No hardware GPU Chrome profile** for the MPFB character (`PERF.md` is SwiftShader only).
6. **Reverted `RC1`/`RC2` code** lives only in docs/CSVs, not behind a reproducible tagged branch/flag.
