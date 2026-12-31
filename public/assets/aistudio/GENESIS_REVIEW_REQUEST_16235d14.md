# Independent Review Request for Genesis — Paired Forward30 Traces (`inc1c` vs `inc3`)

## Context
We are developing an omnidirectional, torque-bounded, physically simulated human capture-step controller (`HUMAN-006` / `HUMAN-007`, 75 kg articulated human, PGS solver, `dt = 1/120 s`, zero external root forces, strict energy/penetration watchdogs). While isolating individual controller fixes on top of the frozen baseline (`h7-stepdir-baseline-1of10`), we observed a counterintuitive paired result on `Forward30` (`seed = 70100`, `30 N·s` forward push): fixing an inverted swing-foot roll sign (`inc1c → inc3`, `tdRoll: -19.17° → -0.30°`) caused a recovering 2-step trial to become a 4-step fall.

## Specific Questions for Independent Review
1. **Primary Causal Mechanism:** Does the per-tick joint/CoM/XCoM/GRF evidence confirm that the `+66.7 ms` longer swing duration (from removing the `-19.17°` lateral-edge premature touchdown) and resulting `(+55.8 mm lateral, +69.8 mm forward)` over-stride + `1773 N` GRF spike is the primary cause of the `inc3` fall, or is there a secondary torque/impulse discontinuity in `inc3`'s ankle roll controller (`kR = 0.60 * Cap`) during `Unloading`/`Swing` that perturbs the pelvis before `t = 330`?
2. **Lateral CoM Drift During Pure Forward Step:** In both `inc1c` and `inc3`, a pure `+Z` (`0°`) push produces `-75 mm` to `-107 mm` of lateral CoM drift (`Lx = -0.235 m` to `-0.291 m`) before Step 1 touchdown. To what extent is this caused by omitting reduced-coordinate gravity compensation on `hips[stance]` roll under the single-owner arbiter vs. natural single-support inverted-pendulum roll?
3. **Target Formulation & Descent Timing:** Should Step 1 capture placement freeze `PlannedZ` / `swingTargetX` after mid-swing (or cap stride length relative to hip height), and should descent target `+0.002 m` rather than `-0.020 m` below the floor to avoid `>1700 N` touchdown spikes?

## Hypotheses to Confirm or Refute
- **H1 (Premature Edge-Catch Masking):** `inc1c`'s recovery on `Forward30` depended on premature lateral-edge floor contact at `t = 330` (`tdRoll = -19.17°`), which truncated swing 8 ticks early and prevented Step 1 over-stride.
- **H2 (Uncompensated Stance-Hip Roll Gravity):** Removing `PosturalBalanceController`'s gravity force term on `hips[stance]` roll in `inc1c`/`inc3` accelerated lateral CoM drift toward the swing side during single support, making recovery hypersensitive to swing duration.
- **H3 (Ankle Roll Gain Coupling):** The `inc3` ankle roll gain (`kR = 0.60 * Cap`) did **not** inject significant angular momentum prior to `t = 330` (i.e., `CoM`, `tilt`, and `Rfy` trajectories are nearly identical through `t = 325`).

## Acceptance Criteria (`H7-STEP-DIR` & Regression Gates)
Any adopted fix must satisfy **all** of the following with reproducible results across 2 consecutive runs:
- **`H7-STEP-DIR` (10 trials, seeds `70100..70109`):**
  - Initiation `<= 250 ms`, 8-sector direction match, `dispRatio >= 0.55`, no early contact (`step1SwingTicks >= 8`), `|tdPitch| <= 15°` and `|tdRoll| <= 15°`, `maxClearance >= 15 mm`, `0` watchdog aborts, post-push positive energy window `<= 3.0 J`, penetration `<= 15 mm`;
  - Recovery trials: recovered within `3.5 s` and `landingMarginNextTickM >= -0.06 m`;
  - Unrecoverable `65 N·s` trials: recovered or plausible fall.
- **Zero Regressions:** `H6-008` (Balance) PASS, `H6-009` (Push) PASS, `H6-010` (Step) PASS, and `H6-011` (Directional) watchdog aborts `<= 4` (baseline).


## Additional Independent Review Questions — Split by Hypothesis (`H-A` & `H-B`)
4. **H-A (Direction Selection — `ForwardLeft30`):** Per `directional-pipeline-baseline.csv` and `DIRECTIONAL_DIVERGENCE_ANALYSIS.md`, `ForwardLeft30` unloads the contralateral `Right` leg (`0.9 N` vs `342.0 N` on `Left`) at `t = 277`, causing Stage 4/5 to steer `+7.11°` (`Forward`) on a `-45°` push. Under frozen gains, yanking the `99.7%`-loaded ipsilateral `Left` leg aborts (`Corr 3`), while steering the contralateral `Right` leg medially hits hip-adduction/thigh-collision limits or Step 2 instability (`Corr 2, 4, 5`). What is the cleanest physically grounded strategy (active ipsilateral unloading, stance-hip yaw heading rotation, or delayed trigger) to step cleanly into `ForwardLeft` without violating torque or energy watchdogs?
5. **H-B (Landing Stability — `Forward30`):** `Forward30` lands in the exact `Forward` sector (`-20.03°`) and recovers in 2 steps, failing only due to a single-tick (`8.33 ms`) touchdown contact rebound at `t = 334` (`Lfy: 36.3 N → 0.0 N → 367.3 N`, `margin: +0.0634 → -0.2839 → +0.0616`). What is the cleanest physically grounded touchdown compliance or descent-velocity profile to eliminate the 1-tick contact bounce without altering standing/H6-008..010 gains?
