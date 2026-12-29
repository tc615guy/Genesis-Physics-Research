# HUMAN-003 — Two-Stage RunPod GPU Experiment Plan ($24.00 Budget)

**Program:** PROJECT HUMAN-003 | **Version:** 0.1.0 | **Date:** 2026-12-29  
**Execution Status:** **PREPARED ONLY — NOT LAUNCHED — `$0.00` SPENT — AWAITING EXPLICIT USER AUTHORIZATION.**  
**RunPod Remaining Balance:** `$24.00` *(untouched)*

---

## Stage 1 — Benchmark `H3-B0`: Simplified Deformable Test Object (`$1.00–$2.00` Hard Cap)

### Objective
Execute **real** NVIDIA Warp 3D continuum solvers (`warp_xpbd_snh` and `warp_implicit_damped_fem_snh` in `runpod_h3_b0_deformable_bench.py`) on a simplified **`60 × 60 × 25 mm`** soft-tissue block (both **homogeneous** and **3-layer skin/adipose/muscle**) under non-injurious `R = 8 mm` rigid spherical indentation (`0.5–5.0 mm`) plus hold/relaxation — **before** expanding to anatomical geometry or authorizing any larger spend.

### Test Matrix
- **Solvers:** `warp_xpbd_snh` (Stable Neo-Hookean Jacobi XPBD) vs `warp_implicit_damped_fem_snh` (matrix-free damped BDF1/Newton-style residual).
- **Meshes (5 tets/hex with alternating parity):**
  - `coarse`: `6 × 6 × 3` (`108` hex / `540` tets / `196` nodes)
  - `medium`: `10 × 10 × 5` (`500` hex / `2,500` tets / `726` nodes)
  - `fine`: `16 × 16 × 8` (`2,048` hex / `10,240` tets / `2,601` nodes)
- **Timesteps:** `dt = 1/120 s` (all levels) + `dt = 1/240 s` refinement on `medium`.
- **Wall-clock kill-switch:** `480 s` inside Python + `timeout 600` shell + external pod auto-stop at `15 min`.

### Cost Sensitivity (Verify Live Prices in RunPod Console First!)
*(Do NOT rely on stale quotes — check live rate before launching!)*

| Example Live GPU Hourly Rate | Pod + Setup + 10 min Run (~0.30 hr) | Worst-Case 20 min Cap (~0.33 hr) | Fits `$1–$2` Cap? |
|---:|---:|---:|:---:|
| `$0.35 / hr` (e.g. RTX 3090/4000-class) | `$0.11` | `$0.12` | Yes (with margin for retry) |
| `$0.69 / hr` (e.g. L4 / RTX 4090-class) | `$0.21` | `$0.23` | Yes |
| `$1.50 / hr` (higher-tier GPU) | `$0.45` | `$0.50` | Yes |

### Exact Commands on Pod (Run ONLY After Approval)
```bash
# 1. Verify environment & SHA-256 without invoking GPU ($0 kernels)
python3 runpod_h3_b0_deformable_bench.py --dry-run
python3 runpod_h3_b0_deformable_bench.py --reference-only --out h3_b0_ref.json

# 2. Install pinned dependencies
pip install -r requirements-h3-b0.txt

# 3. Execute Stage 1 H3-B0 with hard 600 s shell + 480 s script kill-switch
timeout 600 python3 runpod_h3_b0_deformable_bench.py \
  --device cuda \
  --out h3_b0_report.json \
  --max-wall-sec 480

# 4. Download h3_b0_report.json locally, then TERMINATE the pod immediately.
```

### Mandatory `H3-B0` Pass / Abort Gates
- **PASS (required to unlock Stage 2):**
  - `nan_count == 0` and `min_det_F > 0.0` on every run.
  - Monotone or `< 5%` mesh-to-mesh force delta from `medium` → `fine` (confirming grid convergence).
  - Homogeneous indentation work within `< 25%` of half-space Hertz (stiffer sign matching finite-thickness backing factor `kappa > 1`) and viscoelastic relaxation error `< 10%` vs analytical SLS curve.
  - Total energy excess `<= +1%` of peak external work.
  - Actual billed cost `<= $2.00`.
- **ABORT IMMEDIATELY:** Any `NaN/Inf`, `det(F) <= 0`, CUDA OOM, or wall time `> 480 s`. Download partial atomic checkpoint JSON and terminate pod immediately.

---

## Stage 2 — Conditional Expansion Plan (Remaining `$22.00` Budget)

Each phase requires **explicit prior-phase PASS** AND **fresh user spend authorization**:

| Phase | Cap (USD) | Gate | Scope | Expected Output |
|---|---:|---|---|---|
| **`H3-W1`** | `$5.00` | `H3-B0 PASS` | Layered anatomical forearm/thigh cylinder (curved bone core + 3-layer tets, ~15k–40k tets); compare `XPBD`, `damped FEM`, and optional `VBD` + exact Fredholm/refined thin-layer reference | Solver winner, throughput scaling curve, volume-locking mitigation report |
| **`H3-W2`** | `$9.00` | `H3-W1 PASS` | Differentiable Warp (`wp.Tape`) inverse fitting of layered Ogden/Prony constants against literature indentation targets + **Phase B coupled wrench stability test** against `phase4-v5` hip/knee/ankle torque profile | Calibrated material JSON + momentum/energy coupling stability report |
| **`H3-W3`** | `$6.00` | `H3-W2 PASS` | RunPod contact-pose sampling → **POD/PCA reduced-order modal basis** extraction (`16–48` modes/segment) + compact binary export for Unity WebGL Tier 2 | `.json` / `.bin` modal basis + reconstruction RMS error (`< 1 mm` target) |
| **Reserve** | `$2.00` | Explicit approval | Unallocated safety buffer (never pre-spent) | Zero unplanned overrun |
| **TOTAL** | **`$24.00`** | *(incl. `$2.00` H3-B0)* | Strict hard ceiling matching remaining RunPod balance | Complete audited evidence trail |

---

## Relationship to Earlier `HUMAN-001` `runpod_b0_warp_fem.py`
`HUMAN-001/runpod_b0_warp_fem.py` (v0.2.0) is **preserved untouched** as historical provenance. Note that v0.2.0 prescribed an analytical spherical depression field to smoke-test Warp allocation; **`HUMAN-003/runpod_h3_b0_deformable_bench.py` supersedes it operationally** by running real Neo-Hookean XPBD and damped FEM kernels with SDF sphere contact, `det(F)` tracking, and relaxation curves.
