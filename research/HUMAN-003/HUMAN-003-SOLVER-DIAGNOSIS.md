# HUMAN-003 Deformable-Body Solver Diagnosis & Minimal Patch Plan

**Target Script:** `Source/Tools/HUMAN-003/warp_candidate.py`  
**SHA-256:** `4c9bc90dd866112f1b7608a1a882c619c013b44fc54e42ce113f5eb3a32ef152`  
**Verification Suite:** `research/HUMAN-003/HUMAN-003-VERIFICATION-TESTS.py` (**V1–V9 all PASS**, pure stdlib Python 3, `$0.00`)  
**Principle:** Preserve original acceptance thresholds (`1%`, `25%`, `10%`, `5%`). Fix faulty reference math and broken instrumentation — do **not** weaken gates or rewrite working constitutive code.

---

## 1. Root-Cause Classification Matrix

| Observed Failure | Affected Runs | Root-Cause Category | Verdict on Math |
| --- | --- | --- | --- |
| **SNH elastic model suspect?** | None | Verified Correct | **NOT a bug** (`V1a–V1d` PASS, max FD rel err `9.10e-8`, finite at `J=0`) |
| **Relaxation error `16.67%–19.21%` vs `< 10%`** | All 4 checked hom runs (`FEM` & `XPBD`) | **Cat. 5 — Inappropriate Reference Comparison** | Wrong reference (`step` SLS vs `Tr=0.25 s` ramp SLS). Exact ramp SLS passes all 4 at **`1.34%–2.34%`** |
| **XPBD energy excess `302.81%`, work err `66.51%`, `minJ=0.4405`** | All 8 XPBD runs (`59%–303%` excess) | **Cat. 4 — Incorrect Measurement Instrumentation** + **Cat. 3 — Inadequate Solver Convergence** | `warp_candidate.py:135` measures contact via `-corr[2]/(im*dt²)` over 8 under-converged Jacobi iters (`ω ≈ 0.17`), under-reporting reaction ~3–4× |
| **XPBD mesh drift `19.18%` / `13.07%` & `240→480 Hz` drift `11.55%` / `12.02%`** | All XPBD runs | **Cat. 3 — Inadequate Solver Convergence** | Fixed 8 Jacobi iterations cannot propagate internal stress as `h` shrinks |
| **FEM `6×6×3` work error `71.70%`** | `FEM 6×6×3 hom 120 Hz` only | **Cat. 3/5 — Coarse Discretization** | `10 mm` hex spacing exceeds `R = 8 mm` sphere radius; `10×10×5` (`0.84%`) and `16×16×8` (`4.30%`) easily pass `< 25%` |
| **FEM medium→fine delta `6.88%` hom / `7.97%` lay vs `< 5%`** | `10×10×5 → 16×16×8` | **Cat. 3 — Spatial Resolution** | `10×10×5` (`6 mm` spacing) slightly under-resolves the `R = 8 mm` contact patch; `240→480 Hz` is already `0.049%` hom / `0.358%` lay |

---

## 2. Mathematical Proofs Verified Against Raw Traces

### 2.1 Stable Neo-Hookean Split (`warp_candidate.py:37, 44–53, 72`)
The implemented energy density matches the exact Stable Neo-Hookean form:
$$\Psi(F) = \frac{\mu}{2}\left(\|F\|_F^2 - 3\right) - \mu(J - 1) + \frac{\lambda}{2}(J - 1)^2$$
Split into shear term `sqrt(vol * mu) * (||F||_F - ...)` and bulk term `sqrt(vol * (lam - mu)) * (J - 1)`.
- Rest-state stress `P(I) = 0`, finite at `J = 0`, valid for `λ > μ` (Poisson ratio `ν > 0.25`; soft tissue uses `ν = 0.45–0.49`).
- **Action:** Leave constitutive math untouched.

### 2.2 Finite-Ramp vs Instantaneous-Step SLS Reference (`warp_candidate.py:241`)
During a linear ramp from `0` to `T_r = 0.25 s` followed by a constant hold to `t_hold = 0.35 s` (`g_inf = 0.70`, `τ = 0.12 s`), the exact Standard Linear Solid relaxation ratio is:
$$\frac{F(t)}{F(T_r)} = \frac{g_\infty T_r + (1-g_\infty)\tau\left(1 - e^{-T_r/\tau}\right)e^{-(t-T_r)/\tau}}{g_\infty T_r + (1-g_\infty)\tau\left(1 - e^{-T_r/\tau}\right)}$$
At `t = 0.35 s`, this gives **`0.8556`** vs the instantaneous-step formula **`0.7162`** (**`+19.46%` systematic bias**).

| Raw Trace (`candidate-r5`) | Measured `f_end / f_0` | Error vs Step SLS (Old) | Error vs Exact Ramp SLS | Gate (`< 10%`) |
| --- | ---: | ---: | ---: | --- |
| `warp_implicit_damped_fem_snh-16-120-0.csv` | `0.8356` | `16.67%` (FAIL) | **`2.34%`** | **PASS** |
| `warp_xpbd_snh-16-120-0.csv` | `0.8364` | `16.78%` (FAIL) | **`2.25%`** | **PASS** |
| `warp_implicit_damped_fem_snh-10-120-0.csv` | `0.8401` | `17.29%` (FAIL) | **`1.82%`** | **PASS** |
| `warp_xpbd_snh-10-120-0.csv` | `0.8442` | `17.87%` (FAIL) | **`1.34%`** | **PASS** |

### 2.3 Contact Reaction Reconstruction & Energy Accounting (`warp_candidate.py:135`)
At peak stored energy (`t = 0.2500 s`):
- **`FEM 16×16×8 hom 120 Hz`:** `W_ext = 0.00331 J`, `U = 0.00288 J`, `D = 0.00042 J`, `U + K + D = 0.00330 J`, excess = **`-0.000011 J` (`0.00%`)**.
- **`XPBD 16×16×8 hom 120 Hz`:** `W_reported = 0.00106 J`, `U = 0.00373 J`, `D = 0.00054 J`, `U + K + D = 0.00428 J` (**`4.03×`** larger than `W_reported`!). Compare Hertz analytical work `0.003172 J`.
- **Root cause:** Incremental projection force `-corr[2] / (im * dt²)` only captures the single iteration's residual displacement, not the equilibrium contact normal force supporting the internal elastic stress. For FEM it also divides by the preconditioner `scale` rather than physical compliance.

### 2.4 Prony Internal Variable Stability (`V8`)
Explicit Euler on a stiff Maxwell branch diverges (`q_euler = +28.93`); exact exponential integrator remains unconditionally stable (`q_exact = 3.78e-11`). Keep exact exponential Prony update in all future revisions.

---

## 3. Minimal Recommended Patch Plan (3 Surgical Changes, No Rewrite)

1. **Replace step SLS with exact finite-ramp SLS reference** (`warp_candidate.py:241`):
   - Compute `sls_ramp_ratio(t, T_r=0.25, g_inf=0.70, tau=0.12)` analytically. Keep the `< 10%` error gate unchanged.
2. **Replace `-corr[2] / scale` contact force with equilibrium internal elastic reaction `Σ f_el,z`** on active contact nodes (`warp_candidate.py:135`):
   - Accumulate `f_contact_z = Σ_{i in contact} (f_internal,z[i] + m_i * a_i - m_i * g_z)` after the substep converges (applies to **both** FEM and XPBD). Recompute external work `W_ext = ∫ f_contact_z * v_indenter_z dt` using midpoint/trapezoidal quadrature.
   - Keep incremental multiplier trace separately as a diagnostic only.
3. **Promote `warp_implicit_damped_fem_snh` as primary `H3-B0` solver & add convergence telemetry**:
   - Record true relative nonlinear residual `||r|| / ||f_ext||` (target `< 1e-4`) instead of relying blindly on fixed 24 Jacobi iterations.
   - Add one refined grid level **`[20, 20, 10]`** (cell spacing `3.0 mm` vs `R = 8 mm`) so the `medium → fine` convergence comparison uses `[16, 16, 8] → [20, 20, 10]` (or `[10, 10, 5] → [16, 16, 8] → [20, 20, 10]`). **Preserve** the original `[6, 6, 3]` `71.70%` result in the historical archive as an explicit coarse-discretization note.
   - Retain `warp_xpbd_snh` as a secondary comparison **only** with increased Gauss-Seidel/Chebyshev-accelerated iterations or substeps and report its iteration-convergence curve honestly.

---

## 4. Verification Before Any GPU Rental

Run the patched `candidate-r6` on **local CPU (`$0.00`)** and require:
- `FEM` energy excess `<= 1.0%` across all runs (already `0.00%`).
- `FEM` finite-ramp relaxation error `< 10.0%` (expected `~1.3%–2.4%`).
- `FEM` homogeneous work error `< 25.0%` on contact-resolving meshes (`[10,10,5]`, `[16,16,8]`, `[20,20,10]`).
- `FEM` medium→fine peak-force delta `< 5.0%` (verify whether `[16,16,8] → [20,20,10]` clears `< 5%`).
- `XPBD` re-measured with `Σ f_el,z` shows true work and energy ledger agreement before any GPU speedup comparison.
