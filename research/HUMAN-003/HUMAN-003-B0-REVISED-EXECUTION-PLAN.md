# HUMAN-003 B0 Revised Execution Plan (CPU-First → Conditional `$2.00` RunPod GPU)

**Experiment ID:** `EXP-HUMAN-003-B0-001`  
**Status:** **`CONDITIONAL GO — HOLD SPEND`** (Authorized Spend: **`$0.00`**; Proposed Cap: **`$2.00`**)  
**Primary Solver:** `warp_implicit_damped_fem_snh` (secondary diagnostic: `warp_xpbd_snh`)  
**Thresholds Preserved:** `nan_count == 0`, `min det(F) > 0.0`, `energy_excess <= 1%`, `work_error < 25%`, `relaxation_error < 10%`, `medium→fine delta < 5%`, `billed_cost <= $2.00`.

---

## Stage 0 — Local CPU Verification Gate (`$0.00`, Required Before Any Rental)

1. Apply the 3 minimal fixes from `research/HUMAN-003/HUMAN-003-SOLVER-DIAGNOSIS.md` into a **new** candidate revision (`candidate-r6`; never overwrite `candidate-r5`):
   - Exact finite-ramp SLS reference (`Tr = 0.25 s`, `g_inf = 0.70`, `tau = 0.12 s`).
   - Equilibrium internal-force contact reaction `Σ f_el,z` for **both** FEM and XPBD, with midpoint work quadrature.
   - Nonlinear residual norm `||r|| / ||f_ext||` logging + refined grid level `[20, 20, 10]` (keeping `[6, 6, 3]` archived and labeled coarse-discretization).
2. Run `python3 research/HUMAN-003/HUMAN-003-VERIFICATION-TESTS.py` → require **all V1–V9 PASS**.
3. Run `candidate-r6` on local CPU (1× baseline + 1× determinism repeat):
   - Confirm FEM energy excess `<= 1%`, ramp relaxation error `< 10%`, work error `< 25%` on resolving meshes (`[10,10,5]+`), and check `[16,16,8] → [20,20,10]` delta `< 5%`.
   - Record immutable SHA-256 of the reviewed `candidate-r6` script (`H3_REVIEWED_SHA256`).
4. Build Docker image locally from `preflight-r1/build-context/Containerfile` (`docker build -f Containerfile -t h3-b0:local .`) and record immutable image digest. Confirm NVIDIA driver compatibility target (**R580+**, Turing+ `sm_75 / sm_86 / sm_89`).

> **Why GPU Still Adds Value:** CPU `candidate-r5` took `7.06–7.38 s` per `[16,16,8]` FEM case (`9.8–10.2` outer steps/s) and `[20,20,10]+` (and future anatomical meshes) will scale superlinearly. A single `< $2` GPU pod measures true CUDA kernel throughput, peak VRAM headroom, and `float32/float64` GPU parity against CPU traces.

---

## Stage 1 — Pre-Launch Hard Guards (Must All Be Verified Live)

Before provisioning **one** RunPod pod:
1. Obtain **explicit owner approval** tied to `EXP-HUMAN-003-B0-001`.
2. Obtain **live all-in hourly quote** (compute + storage + network = `$0.00` extras; conservative max `$6.00/hr` reserves `1,200 s`).
3. Confirm **external provider-side termination within `900 s`** of pod creation (remember: an in-container watchdog does NOT stop provider billing!).
4. Disable persistent volumes/network storage fees and pass **zero** cloud/API credentials into the worker.
5. Set all required `LAUNCH.md` guard environment variables:
   - `H3_OWNER_APPROVAL=EXP-HUMAN-003-B0-001`
   - `H3_REVIEWED_SHA256=<sha256 of candidate-r6>`
   - `H3_POD_CREATED_EPOCH=<unix epoch>`
   - `H3_AUTO_TERMINATE_EPOCH=<pod_created + <= 900>`
   - `H3_EXTERNAL_TERMINATION_CONFIRMED=true`
   - `H3_SINGLE_GPU=true`
   - `H3_MAX_HOURLY_USD=<live verified quote <= 6.00>`
   - `H3_MAX_EXTRAS_USD=0.00`

---

## Stage 2 — Bounded Single Run (`<= 480 s` Watchdog, `<= 600 s` Shell Timeout, No Auto-Retry)

- **Case matrix:** `[10,10,5]`, `[16,16,8]`, `[20,20,10]` (homogeneous + layered) at `120 Hz` & `240 Hz` for primary `warp_implicit_damped_fem_snh` plus matched `120 Hz` diagnostic for `warp_xpbd_snh` (total run capped strictly by the `480 s` solver watchdog).
- **Per-case atomic checkpoints** under `/workspace/h3-b0`: CSV traces, `h3_b0_report.json`, sampled GPU-wide `MiB` VRAM, wall time, outer steps/s, nonlinear residual norm, and `actual_billed_rate_and_duration_log.json` stub.
- **No automatic retry and no Stage 2 expansion.** If any case hits `NaN`, `det(F) <= 0`, watchdog timeout, or GPU OOM, flush checkpoint, download partial artifacts, and terminate immediately.

---

## Stage 3 — Teardown, Reconciliation & Pass/Abort Gates

1. Export `/workspace/h3-b0` immediately; external `900 s` kill switch always takes priority over downloads.
2. **Terminate** (not merely stop!) the RunPod pod and verify terminated status in provider console.
3. Reconcile actual provider invoice (`rate`, `duration`, `fees`, `total USD`) into `actual_billed_rate_and_duration_log.json`.
4. Accept **only** if:
   - `nan_count == 0`, `min det(F) > 0.0`
   - `energy_excess_fraction <= 0.01` (`FEM` primary)
   - `work_rel_error < 0.25` (contact-resolving meshes)
   - `relaxation_max_rel_error < 0.10` (exact finite-ramp SLS)
   - `mesh_delta_medium_to_fine < 0.05`
   - GPU-vs-CPU peak-force agreement documented with zero unexplained divergence
   - `actual_billed_cost_usd <= 2.00`
