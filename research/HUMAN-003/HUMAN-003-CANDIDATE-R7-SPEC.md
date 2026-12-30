# HUMAN-003 `candidate-r7` Minimal Specification (CPU Convergence Gate)

**Purpose:** Resolve the 3 open numerical defects measured in PR #11 (`candidate-r6`) on **local CPU (`$0.00`)** before authorizing any `$2.00` RunPod `H3-B0` rental.  
**Evidence Basis:** `research/HUMAN-003/HUMAN-003-CONVERGENCE-EXPERIMENTS.py` (`C1a–C5` all PASS).  
**Thresholds Preserved:** `nan_count == 0`, `min det(F) > 0.0`, `|excess_J|/peak_work <= 1.0%`, `work_rel_error < 25.0%`, `relaxation_max_rel_error < 10.0%` (exact finite-ramp SLS), `mesh_delta < 5.0%`, `peak/loaded relative residual < 1e-4`.

---

## Minimal Changes from `candidate-r6` → `candidate-r7`

1. **Replace fixed 24-iter damped Jacobi with Jacobi-PCG (or adaptive damped Newton-PCG) inside each BDF1 step** (`warp_implicit_damped_fem_snh`):
   - Stopping criterion: **`||r||_2 / max(||f_ext||_2, ||f_internal||_2, 1e-3 N) < 1e-4`** (report both contact-onset unscaled residual and loaded relative residual so `t = 0.002 s` onset noise does not masquerade as steady-state non-convergence).
   - Keep `max_iters = 200` guard and log `min/median/max` iteration counts per substep.
2. **Scale skin-layer Z-subdivision proportionally (`n_skin >= 2`)**:
   - Replace `{5:(3,1), 8:(5,2), 10:(6,3)}` (which pinned `n_skin = 1` across every grid!) with:
     - `nz = 10` (`20×20×10`): **`(6, 2, 2)`** → `n_skin = 2` (`dz_skin = 1.25 mm`)
     - `nz = 12` (`24×24×12`): **`(7, 3, 2)`** → `n_skin = 2` (`dz_skin = 1.25 mm`)
     - `nz = 16` (`32×32×16`): **`(9, 4, 3)`** → `n_skin = 3` (`dz_skin = 0.83 mm`)
   - Exact layer thicknesses (`2.5 / 6.5 / 16.0 mm`) remain invariant (`np.allclose(..., [2.5, 6.5, 16])`).
3. **Add `24×24×12` (and optional `32×32×16` hom) to eliminate contact-ring aliasing**:
   - Discrete sphere-cap volume check (`C3b`) converges from `467.2 → 520.5 mm³` (`16→20`) down to **`486.4 → 495.6 mm³`** (`24→32`, exact `497.4 mm³`).
   - Require `|peak(24) / peak(32) - 1| < 5.0%` (or `|peak(20) / peak(24) - 1| < 5.0%` once `n_skin >= 2` and PCG clears `< 1e-4`).
4. **Two-Sided Energy Balance Guard (`C4` fix)**:
   - Replace one-sided `max(0, U + K + D - W) / peak_work` with **both** `max_positive_excess_fraction` **and** `max_abs_balance_fraction = max |U + K + D - W| / peak_work`.
   - Flag any solver where `|load_N / projection_load_N - 1| > 0.05` (immediately catches unconverged XPBD reaction over-reporting like `2.5097 N` vs `1.0976 N`!).
5. **Do NOT waste CPU on `XPBD` sweep until FEM passes**: run FEM primary first (1× baseline + 1× byte-identical repeat).

## Unblock Gate for `EXP-HUMAN-003-B0-001` (`$2.00` RunPod Pod)
Only lift the `NO-GO` hold on RunPod when:
- `candidate-r7` clears **all 5 FEM gates** on local CPU (`|excess|/W <= 1%`, `work_err < 25%`, `ramp_relax_err < 10%`, `mesh_delta < 5%`, `loaded_rel_residual < 1e-4`) with byte-identical repeat traces.
- Local Docker image builds and yields an immutable SHA-256 digest.
- Live RunPod quote (`<= $6/hr`, `$0` extras), external `900 s` auto-terminate, and explicit owner approval are verified.
