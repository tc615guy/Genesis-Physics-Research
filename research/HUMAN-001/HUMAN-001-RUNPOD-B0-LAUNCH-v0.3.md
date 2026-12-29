# HUMAN-001 Phase 3 — RunPod Benchmark B0 Final Launch Procedure
**Program:** PROJECT HUMAN-001 | **Version:** 0.3.0 | **Date:** 2026-12-28  
**Execution Status:** **NOT LAUNCHED — $0.00 CREDITS SPENT — AWAITING EXPLICIT USER AUTHORIZATION.**

---

## 1. Environment & Access Audit (Verified This Session)
- **NVIDIA GPU / CUDA in this container:** **NO** (`nvidia-smi: NOT_FOUND`).
- **Python packages installed locally:** `numpy: False`, `warp: False`.
- **RunPod credentials in environment:** **NO** (`RUNPOD_*` env vars absent).
- **Script verified locally:** `research/HUMAN-001/runpod_b0_warp_fem.py` (`py_compile: OK`, `--dry-run: OK`, SHA-256 `e21e954d8d80d81b0bba7cc1814d794cbc9e67f7c66a7a18042385ee52d4c125`).
- **Scope clarification:** Benchmark B0 runs a **synthetic `60 × 60 × 25 mm` forearm soft-tissue patch** and loads **NO `.blend` character mesh**, so it does **not** depend on Replicate generation or Blender QA passing first (even though W1 full-body sweeps do).

---

## 2. Dependency & GPU Compatibility Verification
- Minimum dependencies (`research/HUMAN-001/requirements-b0.txt`):
  - `warp-lang>=1.4.0`
  - `numpy>=1.26.0`
- Required GPU hardware on RunPod:
  - Any single NVIDIA GPU with **Turing (`sm_75`) or newer** (e.g., L4, T4, RTX 3090, RTX 4090, A4000/A5000).
  - Minimum **8 GB VRAM** (comfortably exceeds expected `B0` patch footprint).
  - Python **3.11+**, CUDA runtime compatible with installed `warp-lang` wheel.
- **Known Warp API note in v0.2.0 script:** `runpod_b0_warp_fem.py` calls `wp.get_mempool_used(device)` inside a `try/except Exception` block. If your installed `warp-lang` version renamed this helper (e.g., `get_mempool_used_mem_current`), `mempool_delta_bytes` falls back cleanly to `0` without crashing — also capture `nvidia-smi` peak memory before/after in the pod shell as an independent ground-truth measurement!

---

## 3. Billing Safeguards & Hard Runtime Limits
1. **Budget Cap:** **`$1.00–$2.00` hard cap** out of the `$24.00` RunPod balance. Verify live hourly rate inside the RunPod UI before clicking Deploy (do **not** rely on memory or estimates).
2. **Pod Type:** Single **On-Demand** (or Community) GPU pod; **no** persistent network volume needed for B0 (`< 10 MB` output).
3. **Hard Watchdogs:**
   - Outer shell `timeout 600` (10-minute hard kill).
   - Script internal `--max-wall-sec 480` (8-minute soft stop between mesh levels).
   - Set a **15-minute manual timer** on your phone/desktop to verify the pod is **Terminated** (not just Stopped, so storage/billing ends cleanly).
4. **Immediate Fail-Fast:** Any `NaN`/`Inf` in `disp_np` aborts immediately with exit code `2` and writes an atomic checkpoint JSON (`status: "ABORTED"`).

---

## 4. Exact Pod Commands (Run Only After Explicit Approval)
```bash
# 0. Capture host GPU, driver, Python, and script SHA-256 provenance
nvidia-smi --query-gpu=name,driver_version,memory.total,memory.used --format=csv > b0_gpu_info.csv
python3 --version
sha256sum runpod_b0_warp_fem.py   # Must equal e21e954d8d80d81b0bba7cc1814d794cbc9e67f7c66a7a18042385ee52d4c125

# 1. Dry run (0 GPU kernels)
python3 runpod_b0_warp_fem.py --dry-run

# 2. Install pinned dependencies and lock exact versions
pip install -r requirements-b0.txt
pip freeze > b0_pip_freeze.txt

# 3. Execute Benchmark B0 under hard 600 s watchdog
timeout 600 python3 runpod_b0_warp_fem.py \
  --device cuda \
  --out b0_benchmark_report.json \
  --max-wall-sec 480

# 4. Capture post-run GPU memory snapshot
nvidia-smi --query-gpu=name,memory.used,utilization.gpu --format=csv >> b0_gpu_info.csv
```

Download `b0_benchmark_report.json`, `b0_gpu_info.csv`, and `b0_pip_freeze.txt`, then **TERMINATE the RunPod pod immediately** and record actual billed USD from RunPod Billing.

---

## 5. Local Output Schema & Acceptance Validator
After downloading `b0_benchmark_report.json`, run:
```bash
python3 research/HUMAN-001/validate_b0_report.py \
  --input research/HUMAN-001/evidence/b0_benchmark_report.json \
  --billed-usd <ACTUAL_USD_FROM_RUNPOD_CONSOLE>
```
**Pass criteria:** `status == "COMPLETE"`, all 3 mesh levels `(8,4)`, `(16,8)`, `(24,12)` present, `nan_count == 0`, `work_rel_err < 0.05`, and actual billed cost `<= $2.00`.
