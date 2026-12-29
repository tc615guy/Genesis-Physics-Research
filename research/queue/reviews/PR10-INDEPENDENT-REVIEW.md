# PR #10 Independent Review — HUMAN-003 Implementation & Execution Readiness

**Date:** 2026-12-29 | **Reviewer:** GENESIS BRAIN Ω  
**Repository:** `https://github.com/tc615guy/Genesis-Physics-Research`  
**Pull Request:** `#10` (`https://github.com/tc615guy/Genesis-Physics-Research/pull/10`)  
**Pinned Evidence Commit:** `973bd500d05e2d4fd1aeda984707b280aaaf765f`  
**Cloud Spend:** `$0.00` (no RunPod or Replicate API calls executed)  
**GitHub Write Access:** Unavailable in this container — all review outputs, specs, and queue updates are exported locally under `research/`.  
**Locomotion Baseline Preserved:** `20261229-phase4-v5` (Phase 5 remains NOT promoted).

---

## 1. Evidence Retrieval & SHA-256 Verification Summary

Retrieved and verified directly against `evidence/HUMAN-003/20261229-integration-v1/SHA256-MANIFEST.json` (282 entries):

| Evidence Package | Files Retrieved | SHA-256 OK | Mismatches | Unmatched |
| --- | ---: | ---: | ---: | --- |
| `evidence/HUMAN-003/20261229-integration-v1/` | 32 | 31 | 0 | `SHA256-MANIFEST.json` (self) |
| `evidence/EXP-HUMAN-003-B0-001/20261229-local-v1/` | 58 | 58 | 0 | none |
| `evidence/EXP-HUMAN-002E-STUDY-001/20261229-local-v1/` | 5 | 5 | 0 | none |
| **Total Verified** | **95** | **94** | **0** | **1 (manifest itself)** |

Key artifacts audited line-by-line from raw bytes:
- `EXECUTION.md`, `LAUNCH.md`, `HUMAN-002E.md`, `SHA256-MANIFEST.json`
- `Source/Tools/HUMAN-003/warp_candidate.py` (SHA-256 `4c9bc90dd866112f1b7608a1a882c619c013b44fc54e42ce113f5eb3a32ef152`)
- `Source/Assets/HUMAN-003/SurfaceModel.cs`
- `Source/Tools/ContentPipeline/asset_jobs.json`
- `candidate-r5/h3_b0_report.json` + raw CSV traces (`warp_implicit_damped_fem_snh-*`, `warp_xpbd_snh-*`)
- `refinement-480/refinement.json`
- `validation-r2/lab-validation.json`
- `e0-r1/human001.xml` + `e0-r1/feasibility.json` (model SHA-256 `ead92f1705fee0dd6352ec49199c54bc53118aee4849efd1cc56841bb3382aca`)

> **Verification Boundary:** Only 94 of the 282 manifest entries were downloaded into this workspace; the remaining 188 entries (mostly extra Blender/repeat CSV artifacts) were not retrieved here. This container has stdlib Python 3 only (no `numpy`, `scipy`, `warp`, `torch`, Unity, Blender, or Docker). All numerical claims below are checked directly against the raw downloaded JSON/CSV files and pure-stdlib analytical tests (`research/HUMAN-003/HUMAN-003-VERIFICATION-TESTS.py`, V1–V9 all PASS).

---

## 2. Independent Verification of Reported Solver Observations (`candidate-r5` + `refinement-480`)

Every reported metric in the prompt matches the raw `candidate-r5/h3_b0_report.json` and `refinement-480/refinement.json` byte-for-byte:

| Metric | Raw Measured Value | Gate | Verdict | Root-Cause Category |
| --- | --- | --- | --- | --- |
| Minimum `det(F)` | `0.440498` (`XPBD 16×16×8 hom 120 Hz`) | `> 0.0` | **PASS** (marginal under-converged surface squash) | Cat. 3 (`INADEQUATE_SOLVER_CONVERGENCE`) |
| Worst energy excess vs peak work | **`302.81%`** (`XPBD 16×16×8 hom 120 Hz`); **all 8 FEM runs = `0.00%`** | `<= 1.0%` | **FAIL (XPBD only)** / **PASS (FEM 8/8)** | Cat. 4 + Cat. 3 (`INCORRECT_MEASUREMENT_INSTRUMENTATION` + `INADEQUATE_SOLVER_CONVERGENCE`) |
| Worst homogeneous work error | **`71.70%`** (`FEM 6×6×3 hom 120 Hz`); `XPBD 16×16×8 = 66.51%`; `FEM 10×10×5 = 0.84% (120 Hz) / 0.71% (240 Hz)`; `FEM 16×16×8 = 4.30%` | `< 25.0%` | **FAIL** (coarse FEM & under-converged XPBD) | Cat. 3/5 (coarse `10 mm` spacing > `8 mm` sphere radius for FEM) & Cat. 4/3 (XPBD) |
| Worst normalized relaxation error | **`19.21%`** (`XPBD 6×6×3 hom`); `16.67%–19.01%` across all runs | `< 10.0%` | **FAIL vs step SLS** / **PASS (`1.34%–2.34%`) vs exact finite-ramp SLS** | Cat. 5 (`INAPPROPRIATE_REFERENCE_COMPARISON`) |
| FEM medium→fine peak-force delta | `6.88%` hom (`1.4981 → 1.6089 N`), `7.97%` lay (`0.7463 → 0.6912 N`) | `< 5.0%` | **FAIL** (marginal; monotone layered) | Cat. 3 (`10×10×5` `6 mm` cell under-resolves `R=8 mm` indenter) |
| XPBD medium→fine peak-force delta | `19.18%` hom (`0.5997 → 0.5032 N`), `13.07%` lay (`0.2844 → 0.2515 N`) | `< 5.0%` | **FAIL** (softens under refinement) | Cat. 3 (`8` Jacobi iterations, `ω ≈ 0.17`, insufficient propagation) |
| FEM `240 → 480 Hz` sensitivity | **`0.049%`** hom (`1.4965 → 1.4958 N`), **`0.358%`** lay (`0.7417 → 0.7391 N`) | Diagnostic | **STRONG PASS** | None |
| XPBD `240 → 480 Hz` sensitivity | **`11.553%`** hom (`0.8245 → 0.9322 N`), **`12.022%`** lay (`0.4020 → 0.4570 N`) | Diagnostic | **FAIL (strong dt drift)** | Cat. 3 (`INADEQUATE_SOLVER_CONVERGENCE`) |

**Key Diagnostic Proof (Zero Constitutive Bug):**
- Stable Neo-Hookean (`SNH`) energy & stress split in `warp_candidate.py` is **mathematically exact** (verified in test `V1a–V1d`: `P(I)=0`, split sum matches reference SNH to machine precision, finite-difference check max rel error `9.10e-8`, finite at `J=0`).
- **Relaxation `16.67%–19.21%` failure** is a **reference-equation mismatch**, NOT a tissue-model defect: `warp_candidate.py:241` compares a **`Tr = 0.25 s` finite-ramp hold** against the **instantaneous-step SLS curve**. Exact finite-ramp SLS yields `0.8556` vs step `0.7162` (`+19.46%` gap). Against the exact finite-ramp SLS reference, **all 4 tested traces pass `< 10%` immediately** (`1.34%–2.34%`, keeping the original `10%` gate unchanged!).
- **XPBD `302.81%` energy excess** is caused by `warp_candidate.py:135` summing `-corr[2] / (im * dt²)` across 8 under-converged Jacobi iterations, under-reporting contact reaction force ~3–4× (`0.5032 N` vs FEM's `1.6089 N`). That produces `W_reported = 0.00106 J` while actual stored+dissipated energy is `0.00428 J` (`4.03×` larger than `W_reported`!).
- **Full mathematical diagnosis & minimal 3-point patch:** see `research/HUMAN-003/HUMAN-003-SOLVER-DIAGNOSIS.md`.

**Thresholds Preserved:** No scientific acceptance threshold (`1%`, `25%`, `10%`, `5%`) has been weakened.

---

## 3. Unity Deformation Lab Patch (`SurfaceModel.cs`, `validation-r2/lab-validation.json`)

- **Model scope:** 361-node (`19×19`) **normal-only** damped spring sheet with a Maxwell viscoelastic branch, 120 Hz fixed step, 8 substeps, penalty contact, strictly **one-way** `LinkMount` coupling (reads rigid link pose & velocity; applies zero reaction force to the articulated skeleton).
- **Verified Editor ↔ Chrome WebGL parity (`r1` & `r2` identical):**
  - Soft (`12 N/m`): Editor peak `4.583576 mm` vs Chrome `4.583575 mm` (`max_compression_diff = 2.67e-9 m`), peak force `0.510702 N`, end residual `0.000080 mm`.
  - Firm (`30 N/m`): Editor peak `4.234185 mm` vs Chrome `4.234183 mm` (`max_compression_diff = 3.73e-9 m`), peak force `0.974241 N`, end residual `0.000060 mm`.
  - Link motion matched within `1.0e-6 deg` (`-4.972845°` to `+4.972845°`).
- **Timing caveat:** Chrome ran under SwiftShader with `455–457 / 480` ticks quantized to `0 ms` (`solver_ms_mean ≈ 0.048–0.052 ms`); Editor averaged `0.421–0.434 ms/tick`. **No hardware WebGL FPS claim is justified.**
- **Gaps remaining:** No tangential shear/stretch, no rotational inertia, no 3D volumetric FEM or volume preservation, single isolated patch rather than multi-region anatomical coverage. Keep one-way coupling until 3D GPU solver validation passes.

---

## 4. Replicate Single-Human Mesh Readiness (`EXP-HUMAN-003-MESH-001`)

- **Local QA readiness:** Blender `4.5.4 LTS` QA harness (`QA-01..QA-08`) passed **15/15 synthetic fixtures**, but **no real human asset has been generated, inspected, or accepted**.
- **Critical findings in `Source/Tools/ContentPipeline/asset_jobs.json` & public documentation:**
  1. **Exclude `uthana/create-character-v1`:** Chargeable auto-rigging job must be removed from the pilot; rigging stays local in Blender on the canonical 16-bone `de Leva (1996)` rig.
  2. **`tencent/hunyuan-3d-3.6` (Replicate official partner API):** `face_count` minimum is **`40,000`** (must retopologize in Blender to `<= 35,000` tris for WebGL). Separate fees apply for `enable_pbr` and custom `face_count` (public indicator `~$0.90` at review, **NOT a verified live invoice quote**). **License risk:** Tencent Hunyuan3D community licenses explicitly exclude **EU, UK, and South Korea** — hosted Replicate API commercial/redistribution terms MUST be verified before any submission.
  3. **Alternative open-weight candidate (`firtoz/trellis`):** Microsoft TRELLIS (MIT code license without the blanket EU/UK/SK clause) runs on A100 80GB (`$0.00140/s`, est. `~$0.038–$0.043/run` for `27–31 s`), **image-to-3D only** (requires a clean neutral symmetrical A-pose input image).
- **Remaining launch blockers:** Absent `REPLICATE_API_TOKEN`, unverified live pricing/invoice cap, official moving-endpoint vs pinned-version hash support, redistribution/territory license attestation, and explicit owner spend approval.

---

## 5. `HUMAN-002E` Stature Discrepancy (`1.877 m` vs `1.750 m`)

Mathematically verified directly from `e0-r1/human001.xml` (and independently asserted in test `V9`):
- `foot_ankle_to_sole (0.070) + shank (0.432) + thigh (0.422) + pelvis (0.252) + middle_trunk (0.216) + upper_trunk (0.242) + head_neck (0.243) = 1.8770 m` (**`+127.0 mm`** above `1.750 m` reference).
- Exact model bounding heights: foot bottom `z = +0.0020 m`, pelvis center `z = 1.052 m`, head top `z = 1.8790 m` → exact `1.8770 m` span.
- **Root cause:** End-to-end non-overlapping stacking of `de Leva (1996)` segment lengths (inherited from `Human001WebGLBenchmark.cs`), specifically the 3-segment trunk (`0.710 m`) + `head_neck` (`0.243 m`) = `0.953 m` pelvis-bottom-to-vertex (vs `~0.826 m` anatomical height for a `1.75 m` adult male).
- **Additional `e0` findings:** `e0-r1` explicit PD had 46 non-monotonic time steps (`0.100 s`); `e0-r2` implicit velocity feedback ran `7 s` cleanly without blowing up but fell to `0.08765 m` without active balance (`passive 0.5°` fell to `0.24804 m`). **Do NOT start paid RL training (`E1`) until stature stack and active quiet-stand parity vs `20261229-phase4-v5` are verified locally.**

---

## 6. Explicit Execution Decisions (`A`–`E`)

| Track | Decision | Authorized Spend | Rationale & Gate |
| --- | --- | ---: | --- |
| **A. HUMAN-003 numerical solver continuation** | **`GO` (local CPU/Python)** | `$0.00` | Fix finite-ramp SLS reference + internal-force contact reaction `Σ f_el,z`, promote `warp_implicit_damped_fem_snh` as primary solver, add `20×20×10` refinement level & Newton/PCG residual norm locally before renting GPU. |
| **B. RunPod H3-B0 GPU benchmark (`$2` cap)** | **`CONDITIONAL GO` (hold spend)** | `$0.00` | GPU throughput/VRAM *will* add real value once Track A's 2 instrumentation/reference fixes pass locally, Docker image is built & digest-recorded, live RunPod quote + external `900 s` auto-terminate are confirmed, and owner explicitly approves `$2.00`. |
| **C. Replicate single-human pilot (`$5` cap)** | **`CONDITIONAL GO` (hold spend)** | `$0.00` | Single exterior `.glb` job only (exclude `uthana` auto-rigging). Hold until `REPLICATE_API_TOKEN`, live quote, pinned version hash, territory/redistribution license (`tencent/hunyuan-3d-3.6` EU/UK/SK check vs `firtoz/trellis` + A-pose ref image), and explicit owner approval are complete. |
| **D. HUMAN-004 visual & mechanical integration** | **`GO` (design & stub integration)** | `$0.00` | Do **not** block visual/deformable character integration on unresolved `25 N·s` corrective stepping. Preserve `20261229-phase4-v5` and strict **one-way** coupling (`ArticulationBody` → skin + regional deformation patches). |
| **E. HUMAN-002E locomotion training** | **`NO-GO` (paid training blocked)** | `$0.00` | Reconcile `1.877 m` vs `1.750 m` joint-center stack and demonstrate quiet-PD active stand parity vs `phase4-v5` on local CPU MJCF before considering any paid `E1` run. |

---

## 7. Deliverables Produced

1. `research/queue/reviews/PR10-INDEPENDENT-REVIEW.md` (this report)
2. `research/queue/reviews/PR10-INDEPENDENT-REVIEW.json`
3. `research/HUMAN-003/HUMAN-003-SOLVER-DIAGNOSIS.md`
4. `research/HUMAN-003/HUMAN-003-VERIFICATION-TESTS.py` (**V1–V9 all PASS**, `$0.00` spend)
5. `research/HUMAN-003/HUMAN-003-B0-REVISED-EXECUTION-PLAN.md`
6. `research/HUMAN-004/HUMAN-004-INTEGRATION-SPEC.json`
7. `research/HUMAN-004/HUMAN-004-INTEGRATION-PLAN.md`
8. Updated queue entries: `EXP-HUMAN-003-B0-001.json`, `EXP-HUMAN-003-MESH-001.json`, `EXP-HUMAN-002E-STUDY-001.json`, new `EXP-HUMAN-004-INT-001.json`, and `EXPERIMENT-QUEUE.json`.
