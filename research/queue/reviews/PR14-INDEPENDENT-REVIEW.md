# PR #14 Independent Review — HUMAN-005 Runtime Validation

**Date:** 2026-12-29 | **Target:** Draft PR #14 (`f46bccbfe68cf5b680763ffb9d0157ed7972f961`, branch `evidence/human005-passive-ab-20261230`)  
**Evidence Integrity:** **121/121** files retrieved locally; **120/120** `SHA256-MANIFEST.json` entries verified (`0` mismatches)  
**Cloud Spend:** `$0.00` | **Frozen Playable Baseline & Original Thresholds:** Preserved untouched  
**Overall Verdict:** **`HOLD_PROMOTION — DIAGNOSED (NO THRESHOLD CHANGES, NO NEW FEATURES)`**

---

## Executive Verdict

PR #14's runtime A/B evidence is authentic, SHA-256 verified, and achieves **near-exact numerical parity** between offline Python, Unity Editor (`6000.7.1f1`), and hardware Chrome WebGL (`159.0.8154.113`, ANGLE D3D11, AMD Radeon 860M). It also **correctly identified an error in our own earlier `HUMAN-005` exported `de Leva (1996)` Table 4 radii of gyration**.

However, **neither the failed `T6` energy accounting nor the failed `T4` pendulum settling test is caused by a single flaw**. Our independent raw-trace audit and standalone reproduction (`research/HUMAN-005/diagnose_pr14_energy_pendulum.py`) separate every failure into four distinct root-cause categories:

1. **Measurement / Accounting:** `T6` damped energy check (`max(E_{n+1} - E_n) <= 1e-9 J`) omits viscous, `angularDamping`, and `135°` joint-stop dissipation ledgers. As a result, at `480 Hz`, viscous damping (`-b v² dt`) **masks a `+0.0951 J` unphysical explicit-torque work-injection spike** at `t = 0.0708 s`, leaving only `1.30e-5 J` visible at `t = 6.94 s`. Meanwhile, `T4` `zeta_estimate` uses `peaks[0]` clipped at the `135°` flexion stop, and `Fixtures.cs` compares `link.linearVelocity`-derived energy against ideal `(q, v)` energy.
2. **Numerical Integration Error:**
   - **85–89%** of the `0.645%–0.770%` undamped `480 Hz` small-angle drift (`0.544%–0.682%` in `idealEnergy`) matches the **exact analytical `±0.5 ω₀ dt` symplectic Euler shadow-Hamiltonian oscillation** of PhysX's first-order integrator (`0.5390%–0.6776%` theory; `8.4e-9%–3.3e-8%` in Python RK4 at the exact same `480 Hz`).
   - **~94%** (`+1.099 J` analytical vs `+1.101 J` `dIdeal`, `+1.169 J` `dE`) of the `B knee release, no viscous term @ 120 Hz` energy spike comes from **explicit-lagged torque application** (`Fixtures.cs:256,264` evaluates `ElasticMoment` once at step start and holds it constant while `τ` drops `36.11 → 14.22 Nm` in `8.33 ms`).
3. **Unity Constraint Solver Behavior (`ArticulationBody`):**
   - **6–29 J** of unledgered energy vanishes in **one inelastic `135°` flexion-stop collision** (`A`: `~6.0 J`, `B no-visc`: `~29.2 J`, `B b=1.0`: `~8.9–9.1 J`).
   - The remaining **`0.086%–0.102%`** small-angle energy excess (`Unity energy` vs `idealEnergy`) reflects a minor step-phase/readout difference in `ArticulationBody` Cartesian velocity/COM vs reduced-coordinate `(q, v)`.
   - `ArticulationBody.angularDamping = 0.09` damps COM inertia rather than pivot inertia (`I_cm / I_pivot` ≈ `0.253` for A, `0.223` for B), explaining why measured `ζ(1→2)` is `0.00198` (A) and `0.00175` (B no-visc) vs `0.0076` pivot-damped prediction (`0.0076 × 0.253 = 0.00192`).
   - **Undocumented finding:** `fullBodyMappingObserved.x = 0.0` (hip probe) in **both** Editor and WebGL (`Fixtures.cs:95–138` `ProbeAxes`), while isolated `ProbeIsolatedAxes` gave `+2.478°` on all three axes.
4. **Biomechanical Model & Fixture Implementation:**
   - `Fixtures.cs:256` releases `B knee release` at **`hip = +90°, knee = 0°, ankle = 0°`**, which is **`45°` beyond Silder (2007)'s knee measurement envelope** (`hip ∈ [-15°, 0°, 45°]`, max measured knee extension moment `+20.88 Nm`; `+8.07 Nm` at `hip = 45°, knee = 0°`). At `(90°, 0°, 0°)`, hamstring cross-term `term[6]` (`maxStretch = 1.0036 rad` set by `silder2007_hip.csv` at `80°, 15°`) extrapolates `+32.5°` past the envelope and injects **`+60.28 Nm` (`32.57 J` elastic potential; unclamped exp would be `+1,911 Nm`)**, catapulting the shank into the `135°` stop!
   - Even inside Silder (2007), the shared-energy fit overestimates `(hip = 45°, knee = 0°, ankle = 0°)` (`+19.83 Nm` predicted vs `+8.07 Nm` observed, accounting for the exact `11.76 Nm` `max_abs_Nm` in `fit.json`).
   - `kneeDamping = 1.0 N·m·s/rad` (sourced from `Koopman et al. 2016` LOPES robotic perturbation of elderly subjects, not free pendulum drops) produces analytical **`ζ_total = 0.2228`** (`ζ_b = 0.2148`, `ζ_ad = 0.0080`; measured unclipped `ζ(1→2) = 0.2138` @ `120 Hz`, `0.2131` @ `480 Hz`), exceeding the `0.15` ceiling even with zero `angularDamping`.

---

## 1. Root-Cause Matrix (`T6` Energy Accounting & `T4` Pendulum Settling)

| Test / Observation | Primary Root Cause | Measured Magnitude | Independent Reproduction |
|---|---|---|---|
| Small-angle `2°` @ `480 Hz` (`0.645%–0.770%` vs `0.01%`) | **Numerical integration** (PhysX 1st-order symplectic Euler `±0.5 ω₀ dt` shadow energy) + minor **readout** (`0.086–0.102%`) | `idealE`: `0.544%–0.682%`; `E`: `0.645%–0.770%` | Theory `0.539%–0.678%`; pySE `0.542%–0.682%`; pyRK4 **`8.4e-9%–3.3e-8%`** |
| `A knee release @ 120 Hz` (`+0.0173 J` @ `t=0.350s`, `6.0 J` total residual) | **Integration** (`O(ω dt)` gravity step) + **Unity solver** (`135°` inelastic stop at `t=0.475s`) | `max dE = +0.01726 J`; `stop_loss ≈ 6.0 J` | `E_loss 8.62 J − ad_loss 2.61 J ≈ 6.01 J` |
| `B knee release, no viscous @ 120 Hz` (`+1.1690 J` @ `t=0.075s`, `29.2 J` residual) | **Integration** (explicit-lagged elastic torque) + **Model/Fixture** (`+60.28 Nm` extrapolated launch) + **Unity solver** (`135°` stop) | `max dE = +1.1690 J`; `dIdeal = +1.1011 J` | `0.5·(36.11−14.22)·0.1005 = +1.0994 J`; pyRK4 **`+0.00081 J`** |
| `B knee release @ 120 Hz` (`b=1.0`, `+0.2773 J` @ `t=0.075s`) | **Integration** (explicit-lagged torque) + **Accounting** (missing damping ledger) + **Unity solver** (`135°` stop `~8.9 J`) | Raw `+0.2773 J`; **`dE_corr = +1.2497 J`** | pyExplicit `dE_corr = +1.2132 J` @ `0.075s`; pyRK4 `+0.00293 J` |
| `B knee release @ 480 Hz` (`b=1.0`, `+1.30e-5 J` @ `t=6.938s`) | **Accounting masking!** Viscous `-b v² dt` hides `+0.0951 J` explicit-torque spike at `t=0.071s` | Raw `+1.30e-5 J` (**false calm!**); **`dE_corr = +0.0951 J`** | pyExplicit `dE_corr = +0.0965 J` @ `0.071s`; pyRK4 `+0.00009 J` (`0.00 J` @ `2400 Hz`) |
| `T4` `B knee release` (`ζ = 0.200`, `3` peaks vs `0.08–0.15`, `5–8` peaks) | **Model** (`b = 1.0 N·m·s/rad` too high) + **Accounting** (`peaks[0]` clipped at `135°`) | `ζ(0→1) = 0.2001`; unclipped `ζ(1→2) = 0.2138` | Analytical `ζ = 0.2228`; `b ∈ [0.335, 0.661]` (`[0.372, 0.698]` at `ad=0`) yields `ζ ∈ [0.08, 0.15]` |

---

## 2. Is the `ζ ∈ [0.08, 0.15]`, `5–8` Swings Acceptance Range Supported by Human Data?

**Verdict: `UNVALIDATED / DATA-BLOCKED` (keep original threshold unchanged; do NOT replace with `Koopman et al. 2016`).**

- **What literature supports:** Classic Wartenberg knee pendulum studies (`Bajd & Vodovnik 1984`, `Stillman & McMeeken 1995`) establish that healthy, relaxed knees undergo **underdamped, multi-swing decay** with Relaxation Index **`R₂ ≥ 1.6`** and low passive viscosity (comparative healthy-control cycle damping values in clinical literature lie around **`0.18–0.31 N·m·s/rad`**, though protocol-dependent).
- **Why `Koopman et al. (2016)` `1.0 N·m·s/rad` does not validate or invalidate `T4`:** That study (*IEEE Trans. Robotics*) estimated multi-joint MIMO impedance using the **LOPES robotic gait trainer** in **elderly subjects** during active/relaxed perturbation tasks — a different population, device, and excitation regime than free gravity-drop Wartenberg knee pendulums in healthy young adults.
- **Why `ζ ∈ [0.08, 0.15]` stays untouched yet marked `UNVALIDATED`:** Neither our earlier protocol nor PR #14 contains raw, open-access healthy-adult Wartenberg pendulum trajectories quantifying the exact population distribution of `ζ` and `peak_count > 2°`. Preserve `[0.08, 0.15]` and `5–8` swings as the preregistered target while marking empirical cohort validation **`UNVALIDATED`** until primary normative trajectory distributions (`R₂`, `F₁/E₁`, `ζ`, swing count) are sourced.

---

## 3. Shared-Energy Model Parity: Offline vs Unity Editor vs Hardware WebGL

| Metric | Offline Python | Unity Editor (`6000.7.1f1`) | Chrome WebGL (Radeon 860M) | Gate | Verdict |
|---|---:|---:|---:|---:|---|
| Silder 2007 held-out Hip RMSE (`n=192`) | `0.574795 Nm` | `0.574795 Nm` | `0.574795 Nm` | `<= 6.0 Nm` | **PASS (exact parity)** |
| Silder 2007 held-out Knee RMSE (`n=242`) | `1.301991 Nm` | `1.301991 Nm` | `1.301991 Nm` | `<= 3.4 Nm` | **PASS (exact parity)** |
| Silder 2007 held-out Ankle RMSE (`n=102`) | `0.476135 Nm` | `0.476135 Nm` | `0.476135 Nm` | `<= 1.8 Nm` | **PASS (exact parity)** |
| Offline profile vs `heldout.csv` max `|Δ|` | `3.55e-15 Nm` | — | — | — | **Machine precision** |
| `T1` Mass error (max) | — | `5.595e-7%` | `5.595e-7%` | `<= 2.0%` | **PASS** |
| `T1` Corrected `de Leva` radii error | — | `2.894e-6% SL` | `2.894e-6% SL` | `<= 5.0% SL` | **PASS** *(axis map verified)* |
| `T5` Configured ROM (A → B) | — | `6/18 → 18/18` | `6/18 → 18/18` | `<= 10°` | **PASS** |
| `T7` `120 → 480 Hz` @ `4 s` | — | `0.000568 rad` | `0.000568 rad` | `<= 0.001 rad` | **PASS (exact parity)** |
| `T3` Small-angle period error (worst) | — | `0.0739%` | `0.0739%` | `<= 0.5%` | **PASS** |
| `fullBodyMappingObserved.x` (hip probe) | — | **`0.0` (FAIL/UNCHECKED)** | **`0.0` (FAIL/UNCHECKED)** | `±1` | **DEFECT TO INVESTIGATE** |

**Acknowledged correction to prior `HUMAN-005` export:** Independent primary verification confirms PR #14 is **correct** that our earlier exported `DE_LEVA_MALE` Table 4 radii of gyration contained transcription discrepancies — notably `pelvis` (`[61.5, 55.1, 58.7]` confirmed vs earlier `[39, 37, 29]`), `middle_trunk` (`[48.2, 38.3, 46.8]`), `upper_trunk` (`[50.5, 32.0, 46.5]`), `head_neck` (`[30.3, 31.5, 26.1]`), `hand` (`[62.8, 51.3, 40.1]`), `forearm` (`[27.6, 26.5, 12.1]`), and `shank` (`[25.1, 24.6, 10.2]`). Archived `HUMAN-005-RESULTS.json` is preserved untouched; future exports should adopt the verified `de Leva (1996)` Table 4 values.

**Hardware WebGL runtime (`browser-final.json`):** `172/173` drawn samples, median/p95 `16.7 / 16.9 ms` (A) and `16.7 / 17.2 ms` (B), `11` draw commands, `27.0 MB` Unity allocated / `74.3 MB` reserved, `0` browser errors.

---

## 4. Smallest Experimentally Justified Corrections (Zero New Features, `$0.00`)

1. **Separate energy ledger & stop exclusion (`Fixtures.cs` + `summarize.py`):** Report `dE_corr = ΔE + W_visc + W_angDamp + W_ext` and explicitly tag/log `135°` joint-stop collision steps instead of letting viscous damping mask `+0.095 J` explicit-torque work injection. Add `idealEnergy` alongside Unity Cartesian `energy` so the `0.09%` readout gap stays visible.
2. **Keep `T6` `0.01%` / `1e-9 J` gates intact; evaluate symplectic vs higher-order integrators honestly:** Run `T6` strict conservation (`0.01%`, `1e-9 J`) on the **analytic/RK4 reference solver** (already proven: `8.4e-9%` @ `480 Hz`), and separately report **Unity PhysX `480 Hz` runtime energy-drift expectation** (`O(ω₀ dt / 2) ≈ 0.54%–0.68%`). Do **not** weaken `0.01%` to make PhysX pass.
3. **Eliminate explicit-lagged torque work spike inside the knee release fixture:** Either apply the conservative elastic moment via midpoint/substepped evaluation (`4×–8×` substeps or implicit linearized spring stiffness `k_eff` across `dt`) so `dE_corr` drops from `+1.25 J → ~0.001 J` without changing biomechanics.
4. **Fix the knee-release fixture posture & unclipped `ζ` measurement:** Test an **in-envelope posture** inside Silder (2007) (e.g., `hip = 20°` or `hip = 45°, q₀ = 45°`, no `+60.28 Nm` extrapolation and no `135°` stop slam) in addition to preserving the original `hip = 90°, q₀ = 0°` archived run. Compute `ζ` from **unclipped consecutive peaks** (`peaks[1]/peaks[2]` when `peaks[0]` hits a joint stop) and report Wartenberg Relaxation Index `R₂ = A₁ / A₀` as a secondary clinical comparison metric.
5. **Investigate `fullBodyMappingObserved.x = 0.0` before trusting full-body hip passive torque:** Run a minimal diagnostic print inside `Fixtures.cs:ProbeAxes` (`delta`, `before`, `after`, `joint.xDrive`, `pelvis.immovable`) to confirm whether `thigh_L` moved too little, hit a sign cancellation, or hit a probe defect.
6. **Correct `DE_LEVA_MALE` Table 4 radii in future `HUMAN-005` scripts** (while preserving archived `HUMAN-005-RESULTS.json` verbatim) and keep `kneeDamping` flagged as **`UNVALIDATED`** pending normative healthy-human pendulum trajectories (do **not** tune `b` purely to hit `[0.08, 0.15]`, and do **not** treat `Koopman 2016` `1.0 N·m·s/rad` as a validated pendulum target).
7. **Note out-of-sample knee error (`11.76 Nm` at `hip=45°, knee=0°`):** In any follow-up calibration (only after the above measurement fixes), report error specifically on the boundary posture `(hip=45°, knee=0°)` and do not extrapolate `term[6]` past Silder's measured `knee` dataset without flagging the posture as extrapolated.
