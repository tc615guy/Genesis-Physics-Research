# PR #11 Independent Review — HUMAN-004 One-Way Integration & Candidate-r6 CPU Evidence

**Date:** 2026-12-29 | **Reviewer:** GENESIS BRAIN Ω  
**Repository:** `https://github.com/tc615guy/Genesis-Physics-Research`  
**Pull Request:** `#11` (`draft: true`, `state: open`)  
**Head Commit:** `452b4f1a4719daedeac8331a6d8b05ccd3d6c056` | **Base:** `ac15370e2ba1b703d6ccf40cd0c17ce1b79ac431`  
**Cloud Spend:** `$0.00` (no RunPod or Replicate API calls executed)  
**GitHub Write Access:** Unavailable in this container (`git` present, no `gh` CLI, no `GITHUB_TOKEN`) — all artifacts are exported locally under `research/`.  
**Preserved Baseline & Thresholds:** `20261229-phase4-v5` unchanged (`Phase 5` NOT promoted). Original acceptance gates (`1%`, `25%`, `10%`, `5%`, residual `< 1e-4`) preserved untouched.

---

## 1. Evidence Retrieval & Integrity Verification

Downloaded **76/76** files from PR #11 (`452b4f1a4719daedeac8331a6d8b05ccd3d6c056`) into `research/evidence/HUMAN-004/20261229-local-continuation/`:
- **SHA-256 Manifest Check:** **`75/75` matched, `0` mismatches** (`SHA256-MANIFEST.json` itself is the only non-self-listed file).
- **Repeat Determinism:** **`18/18` CPU CSV traces byte-identical** between `candidate-r6-cpu` (`307.33 s`) and `candidate-r6-repeat` (`362.08 s`).
- **Source Provenance Verified:** `warp_candidate_r6.py` SHA-256 `4b891d29d49887d1cd769108297b39f18358bccbe355abdb8e3048adf45148f5`, frozen base script SHA-256 `b0c062c8a3b5c79d048fa4d9bdfe6785c4fd76b46083d026a4bf9131d30b8417`.
- **Unity `Phase4Archive` verified byte-identical** (except namespace wrapper) against archived `20261229-phase4-v5`.

---

## 2. Objective 1 — `candidate-r6` FEM Nonlinear Residual & Spatial Convergence Audit

### Verified Measurements (`candidate-r6-cpu`, 18 cases)

| Metric | FEM (12 runs) | XPBD (6 runs, 40 iters) | Gate | Verdict |
| --- | ---: | ---: | --- | --- |
| Min `det(F)` | `0.74750` | `0.59275` | `> 0.0` | **PASS** |
| Max positive energy excess | **`0.00%`** | `0.00%`* | `<= 1.0%` | **PASS (FEM)** / **FALSE-PASS (XPBD)\*** |
| Max hom work error | **`4.30%`** | **`62.89%`** | `< 25.0%` | **PASS (FEM)** / **FAIL (XPBD)** |
| Max hom finite-ramp relaxation error | **`2.72%`** | **`2.48%`** | `< 10.0%` | **PASS** |
| `16→20` hom peak-force delta (`120 Hz`) | **`6.07%`** (`1.6089 → 1.5169 N`) | `7.17%` (`2.3298 → 2.5097 N`) | `< 5.0%` | **FAIL** |
| `16→20` lay peak-force delta (`120 Hz`) | **`6.25%`** (`0.6912 → 0.6506 N`) | `10.77%` (`0.9615 → 1.0775 N`) | `< 5.0%` | **FAIL** |
| Max loaded relative nonlinear residual | **`0.25255`** | `0.72324` | `< 1e-4` | **FAIL** |
| FEM `120 → 240 Hz` peak-force delta | **`0.05%–0.61%`** | — | Diagnostic | **STRONG PASS** |

### Four Exact Root Causes Proven by Executable Experiments (`HUMAN-003-CONVERGENCE-EXPERIMENTS.py`, all `C1a–C5` PASS)

1. **`C1` — Why FEM `relative_residual = 0.25255` AND why it still misses `1e-4`:**
   - The worst value (`0.25255`, `16×16×8 lay`) occurs at **`t = 0.0021 s`**, where contact just starts (`F = 0.0097 N`, `rxn_L2 = 0.00971 N`, `res_L2 = 0.00245 N`).
   - At peak load (`t = 0.2500 s`), FEM `20×20×10 hom` drops to **`0.001107`** — still **`11.1×` above `1e-4`** because **24 fixed damped-Jacobi iterations (`ω = 0.44`)** stall on stiff implicit systems. Our 1D proxy (`C1c`) confirms Jacobi(24) stalls at `3.49e-1`, while **Jacobi-PCG clears `< 1e-10` in `<= 20` iterations** (actual: `1.03e-15`).
2. **`C2` — Why FEM Layered Softens Monotonically (`0.7463 → 0.6912 → 0.6506 N`, `6.25%`):**
   - `warp_candidate_r6.py:182` sets `n1, n2 = {5:(3,1), 8:(5,2), 10:(6,3)}[nz]` → **`n_skin = nz - n1 - n2 = 1` at ALL three grids!** With a `10:1` stiffness contrast (`40 kPa` skin / `4 kPa` fat), a single-layer linear-tet skin bends more easily as `h_xy` shrinks (`h_xy / dz_skin = 2.4 → 1.5 → 1.2`). Require **`n_skin >= 2`** (`dz_skin <= 1.25 mm`) in `candidate-r7`.
3. **`C3` — Why FEM Homogeneous Jumps Non-Monotonically (`1.4982 → 1.6089 → 1.5169 N`, `6.07%`):**
   - Discrete node-ring sampling of the `R = 8 mm` sphere cap (Hertz radius `a = 6.325 mm`) fluctuates against exact cap volume `497.4 mm³`: `10×10 = 510.0`, `16×16 = 467.2`, `20×20 = 520.5`, **`24×24 = 486.4`**, **`32×32 = 495.6 mm³`**. Adding `24×24×12` / `32×32×16` resolves contact-ring aliasing.
4. **`C4` — Critical XPBD False-Pass Catch (\*):**
   - For FEM, `load_N` matches `projection_load_N` to **`0.0001 N`** (`1.5169` vs `1.5169 N`) — momentum reaction is trustworthy when residual is small.
   - For **XPBD `20×20×10`**, `rel = 0.4906` dumps massive unconverged internal-force error directly into `measure_reaction`, pushing **`load_N = 2.5097 N` (`2.29×` projection `1.0976 N`)** and **`W = 0.005167 J` vs `U+D = 0.003579 J` (`excess = -0.001588 J`)**. That **flips XPBD from `-66.5%` under-reported (`r5`) to `+62.9%` over-reported (`r6`)** while falsely showing **`0.00%` positive energy excess**! Always report **`|excess_J| / peak_work`** (two-sided energy balance), never one-sided `max(0, balance)` alone.

---

## 3. Objective 2 — Reconciling `1.877 m` Physical Skeleton vs `1.750 m` Anatomical Reference

- **Root Cause Verified (`e0-r1/human001.xml`):** End-to-end non-overlapping stacking of `de Leva (1996)` segment boxes gives `foot(0.070) + shank(0.432) + thigh(0.422) + pelvis(0.252) + mid_trunk(0.216) + upper_trunk(0.242) + head_neck(0.243) = 1.8770 m` (**`+127.0 mm`** above `1.7500 m`).
- **PR #11 Visual Proxy Limitation:** `Human004Lab.cs:124` linearly scales box Y by `1.75 / 1.877`, leaving **`localVisualCenters` shifted up to `-118.8 mm` (`head_neck`)** relative to true articulation pivots. Acceptable only for the static-stance lab stub, **not** production rigging or `HUMAN-002E` RL training.
- **Executable Correction Generated (`research/HUMAN-002E/reconcile_human001_stature.py`):**
  - Emits `research/HUMAN-002E/human001_reconciled_1750mm.xml` and `.json` (leaving archived `e0-r1/human001.xml` untouched):
    - **Mass preserved:** `75.0000 kg` exact (all 16 segment masses identical).
    - **Stature:** **`1.7500 m` exact** (`foot_bottom_z = 0.0000 m`, `head_top_z = 1.7500 m`, `hip_z = 0.9120 m`, `pelvis_z = 0.9920 m`).
    - **Whole-body COM:** **`0.9853 m = 56.30% H`** (vs `1.0510 m` in `e0-r1`).
    - **All 37 DOF actuator caps preserved:** `35 / 100 / 150 / 220 Nm`.
    - **Inertia delta documented per segment** (solid-box principal moments recomputed for every adjusted length).
  - Specifies 5 mandatory regression tests (`REG-01`..`REG-05`) before any `HUMAN-002E` paid `E1` RL spend.

---

## 4. Objective 3 — Finalized Replicate Single-Human Mesh Request (`EXP-HUMAN-003-MESH-001`)

PR #11 read-only API checks + live public verification:
- **`firtoz/trellis` (RECOMMENDED conditional candidate):** Verified active version **`e8f6c45206993f297372f5436b90350817bd9b4a0d52d2a76df50c1c8afa2b3c`**, A100 80GB (`~$0.038–$0.046/run` public estimate, **not a live invoice**), **image-to-3D only** (requires a clean, rights-cleared neutral symmetrical A-pose input image). **License check:** Microsoft TRELLIS core is **MIT**, but verify third-party components in the deployed wrapper (**DINOv2** Apache 2.0 vs **DINOv3** Meta restrictions/attribution, and **`nvdiffrast`/`nvdiffrec`** non-commercial cautions).
- **`tencent/hunyuan-3d-3.6` (SECONDARY / HOLD):** Metadata version `e317a3f2209d39e7f0d6298d67c53dbc7ecc78421aeede890da2438499e1d48a`, **HTTP 404 on versions list** (moving official endpoint — cannot version-pin cleanly), `min face_count = 40,000` (must retopo to `<= 35,000` tris), public estimate `~$0.50–$0.90/run`, **unresolved territory/redistribution terms** (open Hunyuan3D-2 excludes EU/UK/South Korea; does not prove hosted 3.6 commercial terms).
- **Explicitly excluded:** `uthana/create-character-v1` (chargeable auto-rigging). Rigging stays local in Blender.
- **Single `$5.00`-cap job, `$0.00` authorized** pending owner sign-off, live input image decision, license verification, and local Blender `QA-01..QA-08`.

---

## 5. Objective 4 — Playable Ragdolls V1 Readiness (`INT-01`–`INT-07`)

Verified directly from PR #11 `validation.json` (fresh Editor + Chrome `159.0.8154.113` SwiftShader, `0` JS errors):
- **PASS:** `INT-01` (16 links, `75.00 kg`, original caps), `INT-02` (**`0.0 m` / `0.0°` ON vs OFF diff** across all 480 frames in both Editor & Chrome!), `INT-03` (`1.7500 m` visual stub), `INT-04_geometry` (`17,472` tris, `2` renderers), `INT-05` (max Editor/Chrome regional peak diff **`1.648e-7 m <= 1e-6 m`**), `INT-06` (max end residual **`0.00701 mm <= 0.1 mm`**), `INT-07` (`0` `MeshCollider`).
- **STILL OPEN FOR V1:** Physical-device WebGL FPS timing (SwiftShader cannot certify 60 FPS), actual draw-call profiler count (`INT-04_actual_draw_calls = null`), production PBR materials/continuous skin, and reconciled `1.750 m` joint-pivot alignment (replacing the linear visual Y squash).
- **Clear Boundary:** Playable V1 **does NOT wait** for perfect `25 N·s` corrective stepping, full physiological simulation, or high-fidelity runtime FEM. See `research/HUMAN-004/RAGDOLLS-V1-READINESS-PLAN.md`.

---

## 6. Explicit Execution Decisions (`A`–`E`)

| Track | Decision | Authorized Spend | Summary & Gate |
| --- | --- | ---: | --- |
| **A. HUMAN-003 `candidate-r7` CPU solver** | **`GO` (local CPU)** | `$0.00` | Implement PCG/Newton (`< 1e-4` peak residual + two-sided `|excess|/work`), `n_skin >= 2`, and `24×24×12` / `32×32×16` grid check per `HUMAN-003-CANDIDATE-R7-SPEC.md`. |
| **B. RunPod `H3-B0` GPU benchmark (`$2` cap)** | **`NO-GO` / HOLD** | `$0.00` | Blocked on `candidate-r7` passing `< 5%` spatial & `< 1e-4` residual on CPU, Docker daemon digest, live RunPod quote, external `900 s` auto-terminate, and owner approval. |
| **C. Replicate single-human pilot (`$5` cap)** | **`CONDITIONAL GO` (hold spend)** | `$0.00` | Finalized request favors pinned `firtoz/trellis` (`e8f6c452...`) once neutral A-pose input image, third-party wrapper license check (DINO/`nvdiffrast`), live quote, and owner approval are completed. |
| **D. Playable Ragdolls V1 (`HUMAN-004`)** | **`GO` (local V1 build)** | `$0.00` | Build playable V1 now using `phase4-v5` + strict one-way 8-region `SpringPatch` + reconciled `1.750 m` rig pivots + real GPU-browser profiling. Do **not** block on stepping/FEM. |
| **E. `HUMAN-002E` locomotion RL training** | **`NO-GO` (paid training blocked)** | `$0.00` | Run `REG-01`..`REG-05` locally on `human001_reconciled_1750mm.xml` first before any paid `E1` spend. |

Keep GitHub issues `#7`, `#8`, and `#9` open.
