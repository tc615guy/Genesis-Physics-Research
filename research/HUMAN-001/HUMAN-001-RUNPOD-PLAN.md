# GENESIS BRAIN Ω — HUMAN-001-RUNPOD-PLAN.md
**Program:** PROJECT HUMAN-001 | **Credit Budget Cap:** $24.00 USD (HARD CAP — DO NOT SPEND YET)  
**Pricing Disclaimer:** No RunPod provider prices or GPU throughput figures are invented in this document. Verify live RunPod pod/serverless hourly rates before launching any instance, and record **measured** runtime/cost separately from budget limits.

---

## 1. Pre-Spend Entry Gate (Mandatory)
Do **NOT** spin up any GPU pod until:
1. `DEP-ANTH`: de Leva (1996) primary Table 4 PDF reconciled (closing the 0.44% residual).
2. `DEP-BONE-ALIGN`: One master human mesh + standardized skeleton + simplified rib/organ proxy aligned in Blender (prevents generating physics data for a body you replace).
3. `DEP-SKIN-MAT`: Target indentation validation curve selected (e.g., Pailler-Mattei 2008 / Li & Lu 2024 target range).

---

## 2. Software Stack & Hardware Requirements
- **Core Solver:** **NVIDIA Warp** (`pip install warp-lang`, official repo `github.com/NVIDIA/warp`, docs `nvidia.github.io/warp/`).
  - Requires **Python 3.11+**, NVIDIA GPU architecture **Turing (`sm_75`) or newer** (e.g., T4, RTX 30/40 series, A100/L4), and CUDA-compatible driver (**R580+** for latest CUDA 13.4 wheels, or CUDA 12 GitHub release wheels).
  - Built-in GPU **FEM toolkit** (3D hyperelastic volumetric deformation, stress/strain, sparse solvers) + **XPBD** primitives + zero-copy NumPy/PyTorch DLPack interop.
- **Supporting Python Packages:** `numpy`, `scipy`, `meshio` / `trimesh`, `pyvista` (headless export verification), `h5py` or `parquet` (checkpointed simulation datasets), `pytest`.
- **VRAM Estimate (order-of-magnitude engineering sizing, must be measured in Benchmark B0):**
  - Local forearm/chest patch FEM (5k–25k tetrahedral elements): typically well under **4 GB VRAM**.
  - Full-torso coupled skin + ribcage + simplified organ FEM (50k–150k tets): plan for **8–16 GB VRAM** single consumer/mid-tier GPU (`16–24 GB VRAM` gives comfortable safety margin for sparse solvers & autodiff).
- **Storage:** Persistent RunPod network volume or immediate compressed artifact sync (S3/R2/local download) — budget ~5–10 GB for intermediate tetrahedral meshes, checkpoints, and HDF5/JSON output tables.

---

## 3. Staged Spending Allocation (Total Limit: $24.00)

| Stage | Budget Limit | Purpose | Go/No-Go Gate |
|---|---|---|---|
| **B0: Low-Cost Throughput & Accuracy Benchmark** | **$1.00 – $2.00** | Run 1 single patch FEM indentation (EXP-001) at 3 mesh densities (2k, 8k, 20k tets) + 3 substeps. Measure actual steps/sec, VRAM peak, energy conservation error, and actual $/hr bill. | Proceed ONLY if mesh convergence <5% force delta, zero NaN/Inf, energy created <= 0, and projected sweep fits remaining budget. |
| **W1: Soft-Tissue Calibration & Indentation Sweep (EXP-001)** | **$8.00 – $9.00** | Inverse-fit Ogden/Neo-Hookean + SLS constants across 5–100 kPa apparent stiffness envelope; sweep radius, depth, rate across 4 sites (forearm, abdomen, thigh, chest). Export LUT/PCA modes. | Energy dissipation >= 0 across 100% of grid; Unity surrogate RMSE <= 1.0 mm (provisional). |
| **W2: Joint Limit & Thorax Impact Calibration (EXP-002 / EXP-003)** | **$5.00** | Batch rigid/XPBD joint stiffness-damping sweep against XCoM tipping curve + simplified ribcage/organ deflection sweep vs Kroell (1971/1974) corridors (labelled PMHS-only caveat). | Zero tunneling, momentum error <1%, clear documentation of PMHS-to-living uncertainty. |
| **W3: Thermal / Bioheat Reference Verification** | **$3.00 – $5.00** | Verify implicit multi-node Pennes/Stolwijk solver across extreme heat/cold ambient sweeps against analytic 1D conduction & steady-state core temp bounds. (CPU-cheap; consider running locally first!) | Save RunPod budget if local Python/SciPy runs this in seconds. |
| **R0: Reserve & Reproducibility Re-runs** | **$4.00** | Retries, failure recovery, independent seed replication, final validation sweep after parameter edits. | Never burn reserve on exploratory visual demos. |

---

## 4. Exact Outputs RunPod Must Produce
1. `b0_benchmark_report.json` — actual GPU model, CUDA/Warp version, driver, peak VRAM (MB), wall-clock sec/frame, actual RunPod billed cost, mesh convergence errors.
2. `exp001_soft_tissue_grid.npz` / `.parquet` — force-displacement-time curves, loading/unloading work, dissipation, vertex displacement PCA modes (compressed for Unity C#).
3. `exp001_calibrated_constitutive_params.json` — fitted Ogden/Neo-Hookean + SLS values with residual RMSE and valid strain range.
4. `exp003_thorax_corridor_comparison.json` — simulated force-deflection and VC vs Kroell 4.3 / 6.7 m/s PMHS corridors (clearly stamped `PMHS_reference_caveat`).
5. `solver_manifest.sha256` — exact Git commit, script hash, RNG seed, dependency lock (`pip freeze`), input mesh SHA-256.

---

## 5. Checkpointing, Failure Recovery & Reproducibility
- Save per-configuration checkpoint files immediately after each parameter point completes (atomic write `.tmp` -> rename).
- Write a `completed_runs.jsonl` ledger so interrupted/spot-preempted pods resume without recomputing finished grid cells.
- Enforce **hard runtime watchdog** (`timeout`) and **auto-stop / self-terminate** upon completion or fatal NaN/divergence so an idle pod never drains credits.
- Set deterministic RNG seeds and float64 accumulation for energy/momentum audit diagnostics even if solver steps run in float32.
