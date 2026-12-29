# HUMAN-001-RUNPOD-B0-SPEC.md
**Program:** PROJECT HUMAN-001 | **Phase:** 2 | **Version:** 0.2.0  
**Status:** **PREPARED ONLY — NOT LAUNCHED — $0.00 RUNPOD CREDITS SPENT.**

---

## 1. Objective
Measure real GPU throughput, peak VRAM usage, and mesh-resolution scaling across 3 hex grid densities on a localized `60 × 60 × 25 mm` forearm soft-tissue patch (`EXP-001`, `E = 30 kPa`, `nu = 0.48`, `5 mm` indentation) **before** approving any larger RunPod W1/W2 sweep or spending significant credits.

> **Important Scope Honesty:** In `runpod_b0_warp_fem.py` (v0.2.0), the displacement field prescribes an analytical spherical depression profile with linear depth fade to benchmark Warp memory allocation, host-to-device upload, NaN guards, and work-integral accounting safely. The **full implicit Warp FEM elasticity solve** replaces this step in **W1** once B0 confirms throughput and VRAM headroom.

---

## 2. Pre-Flight Checklist (Complete Before Launching a Pod)
- [ ] Explicit user sign-off to launch a single GPU pod (strict **$1–$2 budget kill-switch** out of the `$24` RunPod balance).
- [ ] Confirm GPU instance hourly rate directly in the RunPod console (do **not** rely on stale pricing estimates).
- [ ] Upload only:
  - `research/HUMAN-001/runpod_b0_warp_fem.py`
  - `research/HUMAN-001/requirements-b0.txt`
- [ ] Set an external pod auto-terminate timer (`10–15 min` max wall time).
- [ ] Verify SHA-256 hash printed by `--dry-run` matches the local file.

---

## 3. Exact Commands on the Pod
```bash
# 1. Verify environment without executing GPU kernels
python3 runpod_b0_warp_fem.py --dry-run

# 2. Install pinned minimum dependencies
pip install -r requirements-b0.txt

# 3. Execute Benchmark B0 with hard 600 s wall-clock kill-switch
timeout 600 python3 runpod_b0_warp_fem.py \
  --device cuda \
  --out b0_benchmark_report.json \
  --max-wall-sec 480

# 4. Download b0_benchmark_report.json locally, then TERMINATE the pod immediately.
```

---

## 4. Expected Output Schema (`b0_benchmark_report.json`)
Atomic checkpoint written after each mesh level:
- `status`: `"COMPLETE"` (or `"ABORTED"` on NaN/Inf)
- `warp_version`, `device`, `script_sha256`
- `levels[]` for `(8,4)` (`256` cells), `(16,8)` (`2,048` cells), `(24,12)` (`6,912` cells):
  - `cells`, `nodes`, `wall_sec`, `avg_step_ms`
  - `peak_force_N`, `work_num_J`, `work_analytic_J`, `work_rel_err`
  - `mempool_delta_bytes`, `nan_count`, `status`

---

## 5. Abort / Pass Criteria
- **PASS:** `status == "COMPLETE"`, `nan_count == 0` at all 3 levels, `work_rel_err < 0.05`, peak `mempool_delta_bytes` comfortably within target GPU VRAM, and actual billed cost `<= $2.00`.
- **ABORT IMMEDIATELY:** Any `NaN`/`Inf`, CUDA OOM, or wall time exceeding `480 s`. Terminate pod and download partial checkpoint JSON.
