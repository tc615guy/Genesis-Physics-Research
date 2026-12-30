# HUMAN-005 — Empirical Passive Human Biomechanics Validation Report

**Date:** 2026-12-29 | **Study ID:** `HUMAN-005` | **Cloud Spend:** `$0.00`  
**Frozen Baseline Preserved:** Yes (`e0-r1/human001.xml` and `Phase4Archive/Human002DBalance.cs` untouched — zero gameplay changes)  
**V&V Framework:** Hicks et al. (2015), *Is My Model Good Enough? Best Practices for Verification and Validation of Musculoskeletal Models and Simulations of Movement* (`PMCID: PMC4321112`)  
**GitHub Write Access:** Unavailable in this container — all datasets, scripts, protocols, results, and queue requests are exported locally under `research/HUMAN-005/` and `research/queue/`.

---

## 1. Executive Conclusion

The frozen playable passive rig (`Human002DBalance.cs:101`, `passive gain = 0` → `k = 0, d = 0`, template `±55°/±30°/±45°` ROMs, solid-box auto-inertia) **matches human segment mass fractions (`0.00%` error)** and passes analytical verification checks, **but does NOT agree with empirically measured passive human biomechanics** on joint resistance, damping/settling, principal inertia tensors, or anatomical ROM.

Importantly, this is a **diagnostic validation study** — the playable V1 baseline remains **frozen** and unmodified. Our isolated, research-only 8-term `Silder et al. (2007)` exponential model (fitted strictly on 2 calibration postures/joint and tested **out-of-sample** on 2 held-out postures/joint) clears all three pre-registered tolerances (`hip 0.79 Nm`, `knee 1.89 Nm`, `ankle 1.41 Nm` RMSE), proving the gap is straightforward to close in a future experimental branch.

---

## 2. Provenance of Real Experimental Data & Methodological Separation

| Source | Artifact Retrieved / Used | Status |
| --- | --- | --- |
| **Silder et al. (2007)** via **Stanford NMBL** (`PassiveMuscleForceCalibration`, Apache-2.0, commit `5244f7d32abb2399d065a741479bbe4323586b45`) | `DigitizedPassiveMoments_Silder2007.mat` (SHA-256 `8e71b6a66c4853e75360713541a435b757906b8fcf6b7258458e9949b2edde8f`) → extracted **`1,072` real points** (`384` hip, `484` knee, `204` ankle) into `external/stanfordnmbl/silder2007_csv/` | **VERIFIED & USED** (cohort-mean curves; no per-subject SD inside `.mat`) |
| **de Leva (1996)** Table 4 Male BSIPs (`1.741 m`, `73.0 kg`) | Segment mass %, COM %, radii of gyration (`r_sag`, `r_fro`, `r_tra` as `% SL`) | **VERIFIED & USED** (population means) |
| **Knee Pendulum Literature** (`Bajd & Vodovnik 1984`, `Stillman & McMeeken 1995`, `Fowler et al. 2000`) | Qualitative + healthy-adult range bands (`ζ ≈ 0.08–0.15`, `5–8` swings) | **RANGE ONLY** (no raw angle-time traces retrieved) |
| **Elbow Pendulum Literature** (`Lin, Ju, Lin 2003`) | Apparatus-dependent model description only | **`UNVALIDATED`** (full-text cohort mean ± SD tables not retrieved) |
| **Hicks et al. (2015)** (`PMC4321112`) | Strict separation of **verification** vs **validation**, **calibration** vs **held-out validation**, pre-registered tolerances | **APPLIED** |

**Pre-registered tolerances** (`HUMAN-005-VV-PROTOCOL.json`, written **before** running `run_human005_validation.py`):
- **T1:** `|Δmass%| <= 2.0%`, `|Δr_gyr| <= 5.0% SL`
- **T2:** Passive moment RMSE `<= 2×` upper bound of published Silder (2007) RMS fit errors (`hip 2.5±0.5 → <= 6.0 Nm`, `knee 1.4±0.3 → <= 3.4 Nm`, `ankle 0.7±0.2 → <= 1.8 Nm`)
- **T3:** Analytical small-angle period error `<= 0.5%`
- **T4:** Healthy knee pendulum `ζ ∈ [0.08, 0.15]`, visible swings `∈ [5, 8]`
- **T5:** Anatomical ROM limit error `<= ±10°`
- **T6:** Undamped RK4 relative energy drift `<= 1e-4`; damped step energy excess `<= 1e-9 J`
- **T7:** RK4 temporal convergence `120 → 480 Hz <= 1e-3 rad`

---

## 3. Complete Validation Matrix (Tests 1–7)

### A. Empirical Human Validation (Did we build the right system?)

| Test | Frozen Passive Rig (`k=0, d=0`) | Reconciled `1.750 m` / Research Prototype | Pre-Registered Gate | Verdict |
| --- | --- | --- | --- | --- |
| **T1a. Segment Mass (`de Leva 1996`)** | **`0.00%`** max error (16/16) | **`0.00%`** max error (16/16) | `<= 2.0%` | **PASS** |
| **T1b. Principal Inertia (`r_sag`, `r_tra`)** | Box auto-inertia fails **`5/16` `r_sag`** & **`7/16` `r_tra`** | Same box limitation (`pelvis +36.05%`, `mid_trunk +32.10%`, `upper_trunk +28.27%`, `hand -22.06% r_sag`, `foot +18.69% r_tra`) | `<= 5.0% SL` | **FAIL** |
| **T2. Hip Passive Moment (`Silder 2007`, 384 pts)** | **`14.00 Nm`** RMSE (`M = 0` inside ROM) | Proto cal `0.21 Nm` (`k=15°,90°`) → **held-out `0.79 Nm`** (`k=60°,110°`) | `<= 6.0 Nm` | **Frozen FAIL / Proto PASS** |
| **T2. Knee Passive Moment (`Silder 2007`, 484 pts)** | **`7.97 Nm`** RMSE (`M = 0` inside ROM) | Proto cal `2.16 Nm` → **held-out `1.89 Nm`** | `<= 3.4 Nm` | **Frozen FAIL / Proto PASS** |
| **T2. Ankle Passive Moment (`Silder 2007`, 204 pts)** | **`8.26 Nm`** RMSE (`M = 0` inside ROM) | Proto cal `0.18 Nm` (`k=0°,60°`) → **held-out `1.41 Nm`** (`k=15°,110°`) | `<= 1.8 Nm` | **Frozen FAIL / Proto PASS** |
| **T4. Knee Pendulum Damping & Settling** | **`ζ = 0.000`** (never settles) | Ref damped `ζ = 0.1134`, `5` swings | `ζ ∈ [0.08,0.15]`, `5–8` swings | **Frozen FAIL** (range-only; raw trace `UNVALIDATED`) |
| **T5. Anatomical ROM (9 key DOFs)** | **`6/9` FAIL** (e.g. hip `[-55,55]` vs `[-30,120]`, ankle `[-55,55]` vs `[-50,20]`, shoulder `[-55,55]` vs `[-60,180]`) | Unchanged in `e0-r1` template | `±10°` | **FAIL** |

> **Key `T1` Insight:** Solid boxes physically inflate transverse inertia of wide trunks/pelvis (`r_tra` up to `+36.05% SL`) and underestimate hand sagittal radius (`-22.06% SL`). Future physics builds should assign **explicit `de Leva (1996)` principal inertia tensors**, not auto-computed box inertia!

### B. Analytical Verification (Did we solve the equations right?)

| Test | Measured Result | Pre-Registered Gate | Verdict |
| --- | --- | --- | --- |
| **T3. Compound Pendulum Period (RK4 vs $2\pi\sqrt{I_O/mgd}$)** | Knee recon **`0.8261 Hz`** (frozen `0.8217 Hz`), elbow **`1.0347 Hz`**, period rel err **`7.36e-5`** | `<= 5.0e-3` | **PASS** |
| **T6. Energy Conservation & Dissipation** | Undamped RK4 drift **`6.39e-11`**, damped max step excess **`-1.88e-10 J`** | `<= 1e-4` / `<= 1e-9 J` | **PASS** |
| **T7. Temporal Convergence & Hard-Stop Behavior** | RK4 `120→480 Hz` diff **`8.30e-8 rad`**; undamped hard wall hits once at `0°` and zeroes 100% KE | `<= 1e-3 rad` | **PASS** (hard stop unphysiological) |

---

## 4. Explicitly `UNVALIDATED` Behaviors (No Fabricated Data)

The following remain **`UNVALIDATED`** until real primary datasets are acquired:
1. Healthy-human **elbow pendulum** exact cohort mean ± SD damping, stiffness, and frequency (`Lin et al. 2003` full-text tables not retrieved).
2. **Inter-subject SD envelopes** for `Silder et al. (2007)` passive moment curves (only digitized cohort-mean curves are inside `DigitizedPassiveMoments_Silder2007.mat`).
3. **Raw healthy knee pendulum angle-time traces** (`T4` checked against published healthy range bands only).
4. **Frontal / transverse passive stiffness** for hip, shoulder, ankle, spine, and neck (not covered by Silder 2007 sagittal dataset).
5. **Viscoelastic hysteresis loops** during cyclic passive mobilization and **soft-tissue wobbling mass** coupling during impact.

---

## 5. Recommended Next Steps (Non-Blocking for Playable V1)

1. **Preserve frozen playable V1 rig** (`20261229-phase4-v5`) as-is for V1 playability.
2. **Open isolated experimental branch (`EXP-HUMAN-005-001`, `$0.00` local):**
   - Replace box auto-inertia with explicit `de Leva (1996)` principal inertia tensors.
   - Replace template `±55°/±30°/±45°` ROMs with anatomical limits (`hip [-30,120]`, `ankle [-50,20]`, `shoulder [-60,180]`, `elbow [-145,0]`).
   - Add an **optional** passive-mode viscoelastic layer implementing the calibrated 8-term `Silder (2007)` sagittal exponential moments + light physiological damping (`ζ ≈ 0.11`) so released limbs settle naturally in `5–8` swings with realistic end-range cushioning.
3. Acquire open-access healthy **elbow & knee pendulum raw time-series** datasets before attempting full empirical upper-limb validation.

---

## 6. Deliverables & Reproduction
- Protocol & pre-registered tolerances: `research/HUMAN-005/HUMAN-005-VV-PROTOCOL.json`
- Real Stanford NMBL Silder (2007) source & provenance: `research/HUMAN-005/external/stanfordnmbl/` (`PROVENANCE.json` + extracted CSVs)
- Reproducible validation harness: `python3 research/HUMAN-005/run_human005_validation.py`
- Measured JSON results: `research/HUMAN-005/HUMAN-005-RESULTS.json`
