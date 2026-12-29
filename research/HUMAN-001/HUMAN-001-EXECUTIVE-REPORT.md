# GENESIS BRAIN Ω — HUMAN-001-EXECUTIVE-REPORT.md
**Program:** PROJECT HUMAN-001 — Ragdolls Computational Human Biomechanics  
**Date:** 2026-12-28 | **Spec Version:** `0.1.0`  
**Artifact Directory:** `/research/HUMAN-001/` (11 files written to disk; **no RunPod/Replicate credits spent; existing Unity project untouched**)

---

## FINAL READINESS VERDICT: **CONDITIONAL GO**

- **RunPod GPU Experiment Plan ($24 cap):** **CONDITIONAL GO** — Proceed **only** with the **$1–$2 Benchmark `B0`** *after* reconciling the primary `de Leva (1996)` Table 4 PDF and completing one aligned human skeleton + simplified torso/rib/organ test mesh in Blender. Do **not** launch large parameter sweeps yet.
- **Replicate Asset Plan ($18 cap):** **CONDITIONAL GO** — Proceed **only** on the **single canonical neutral adult male exterior mesh + skin PBR textures** (small initial run under `$7` cap) with **zero** budget spent on decorative props/environments until the automated Blender QA gate passes.

---

## 1. Strongest Verified Scientific Foundations
1. **Standardized Joint Frames & SI Units (`Wu et al. 2002/2005`):** Exact right-handed ISB coordinate definition established with explicit Unity left-handed import boundary.
2. **Reference Organ Mass Budget (`ICRP Publication 89`, 2002):** Verified 6 major organs (`5.07 kg` total) and mass-subtraction rule (`ORGAN-001` PASS) so total body mass stays `75.0 kg`.
3. **Realized Principal Inertia Tensors (`INERT-001` PASS):** All 8 segment groups generate strictly positive, triangle-inequality-valid inertia tensors (`trunk I_sag = 0.882 kg·m²`, `thigh I_sag = 0.204 kg·m²`).
4. **Analytic & Numerical Verification (`HUMAN-001-VALIDATION.py`):** **14 executed checks — 13 PASS, 0 FAIL, 1 WARNING_UNRESOLVED** (`ANTH-001`). Verified:
   - Hertz 5 mm poke force (`R=8 mm, nu=0.48`): **0.274 N – 5.479 N** across 5–100 kPa skin range (work integral rel. error `3.1e-7`).
   - Hof XCoM ankle-only tipping threshold: **23.97 N·s** (`119.85 N` avg over 200 ms).
   - Kroell-style impact momentum conservation error `1.42e-14 N·s`; free-fall semi-implicit 240 Hz velocity `-4.413 m/s` vs exact `-4.429 m/s`.
   - Adversarial guards (`CE-001` through `CE-004`) explicitly proved: explicit/semi-implicit Euler explodes on stiff joints (`dt*omega_n > 2`), `e=1.25` creates `+56.25%` spontaneous energy, and 10 m/s strikes tunnel **333.3 mm/step at 30 Hz** / **41.7 mm/step at 240 Hz** without CCD.
   - Explicit 1D Pennes FTCS bioheat limit (`THERM-001`): `dt_max = 15.22 s` at 2 mm mesh (blows up at 30 s).

## 2. Five Most Important Unresolved Problems
1. **Primary `de Leva (1996)` Table 4 trunk/neck mass reconciliation (`ANTH-001`):** Retrieved secondary summary sums to `99.56%` (`+0.44%` residual). Must pull exact Table 4 values before locking masses.
2. **Joint passive stiffness, damping, and ROM curves (`DEP-JOINT-MECH`):** Exact human moment-angle curves for all 9 major joints are not yet retrieved.
3. **Separated layered soft-tissue hyperelastic constants (`DEP-SKIN-MAT`):** Apparent modulus range (`5–100 kPa`) is known, but separated dermis/fat/muscle Ogden or Mooney-Rivlin + SLS relaxation constants must be calibrated on RunPod.
4. **Internal organ ligament/fascia tether stiffness (`DEP-ORGAN-TETHER`):** Unresolved blocker for realistic coupled internal organ lag during impacts/drops inside the Live Anatomy View.
5. **PMHS-to-living muscle tone gap (`DEP-PMHS-TONE`):** Classic Kroell (1971/1974) thorax impact corridors are cadaveric; living intercostal/abdominal tone and turgor alter stiffness (Kent et al. caution).

## 3. Proposed Computational Human Architecture
- **Unity WebGL (Real-Time):** `ArticulationBody` (Featherstone reduced coordinates) + CCD (`ContinuousSpeculative`) + XPBD compliant constraints & LUT/PCA soft-tissue deformation proxy (60 Hz) + Live Anatomy cutaway driven by identical state vector + multirate **implicit Backward Euler** compartment bioheat/physiology (1–10 Hz).
- **RunPod (Offline GPU):** **NVIDIA Warp** volumetric tetrahedral FEM for soft-tissue indentation calibration, parameter sweeps, Kroell corridor comparisons, and compressed LUT/PCA surrogate generation.
- **Replicate (Asset Generation):** Neutral human exterior visual mesh, PBR skin/muscle/surface decals — **never** authoritative skeleton or organ placement.

## 4. First Five Experiments & Acceptance Criteria
Pre-registered in `HUMAN-001-EXPERIMENTS.json` (**all numeric tolerances are provisional engineering targets, not clinical standards**):
- **EXP-001 (Poke):** Monotonic loading, zero energy creation, `<= 1.0 mm` Unity-vs-RunPod RMSE.
- **EXP-002 (Push):** Passive ankle tipping within `<= 15%` of `23.97 N·s` XCoM threshold; zero floating.
- **EXP-003 (Strike):** Momentum error `<= 1%`, zero tunneling (CCD mandatory), non-negative dissipation, plotted vs Kroell PMHS corridors with living-tone caveat.
- **EXP-004 (Lift):** Static reaction force within `<= 2%` of `735.5 N`, joint stretch `<= 5.0 mm` at 1 g.
- **EXP-005 (Drop):** Free-fall velocity within `<= 1.5%` of `sqrt(2gh)`, settle `< 0.05 J` within 2 s, penetration `<= 5.0 mm`.

## 5. Exact Data RunPod Must Generate
`b0_benchmark_report.json` (actual GPU/VRAM/throughput/billing), `exp001_soft_tissue_grid.npz/.parquet`, `exp001_calibrated_constitutive_params.json`, `exp003_thorax_corridor_comparison.json`, and `solver_manifest.sha256`.

## 6. Exact Assets Replicate Must Generate
One neutral adult male (`~1.75 m`) exterior base mesh, PBR skin maps (albedo/normal/roughness), and layered surface/cutaway/injury-mask textures — subject to the 8-point automated Blender QA gate. Curated reference geometry + Blender primitives remain authoritative for the skeleton, internal organs, and collision hulls.

## 7. Unity Integration Requirements
Single explicit ISB right-handed → Unity left-handed transform at import; `ArticulationBody` + CCD; mass-subtracted parent shells (`75.0 kg` exact); WebGL-safe memory/LUT budget (`<5 MB` deformation data); isolated `HUMAN-001_BenchmarkLab` test scene exporting telemetry JSON directly into `HUMAN-001-VALIDATION.py`.

## 8. Estimated Resource Requirements & Uncertainties
- **Budget Limits (NOT provider quotes):** `$24` RunPod (start with `$1–$2` B0 benchmark first), `$18` Replicate (start with `<$7` single human + skin first).
- **Major Uncertainties:** Exact live RunPod hourly rates & Warp sparse-solver VRAM/throughput on chosen GPU; Replicate retry counts to pass the Blender manifold/rig QA gate.

## 9. Evidence Supporting the Conditional Go
The math, coordinate spec, mass-subtraction rule, integrator stability bounds, CCD tunneling requirement, and test suite are verified and written on disk (`13/14 PASS, 0 FAIL, 1 honest WARNING_UNRESOLVED`). However, jumping straight into full RunPod sweeps before reconciling `de Leva (1996)` Table 4 and validating one aligned Blender skeleton/organ mesh risks wasting the `$24` compute reserve on throwaway geometry.

## 10. Next Three Concrete Engineering Actions
1. **Reconcile primary data & retrieve missing priors:** Confirm exact `de Leva (1996)` Table 4 trunk/neck mass fractions (closing the 0.44% residual) and pull passive joint torque-angle curves for the 9 major joints + `Reilly & Burstein (1975)` bone values.
2. **Pass the Blender Alignment Gate (`DEP-BONE-ALIGN`):** Generate or import **one** neutral `1.75 m` human exterior mesh, align the ISB-based skeleton and simplified `ICRP 89` organs inside its cavity, and verify all 8 automated QA checks before touching RunPod.
3. **Run Benchmark `B0` ($1–$2 max on RunPod):** Execute a 3-mesh-density NVIDIA Warp FEM forearm indentation test, measure real VRAM/steps-per-sec/billing, and confirm `<5%` convergence before approving the `$8–$9` EXP-001 sweep.
