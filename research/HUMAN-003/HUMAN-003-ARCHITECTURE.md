# HUMAN-003 — GPU-Accelerated Deformable Human Architecture & Solver Study

**Program:** PROJECT HUMAN-003 | **Version:** 0.1.0 | **Date:** 2026-12-29  
**Upstream Baselines (Preserved Untouched):**
- Anatomical specification: `research/HUMAN-001/HUMAN-001-SPEC.v0.2.json` (`75.00 kg`, `1.75 m`, de Leva 1996 Table 4 Male, ISB right-handed SI frame, `g = 9.80665 m/s²`)
- Mechanical skeleton & locomotion baseline: `HUMAN-002` / `HUMAN-002D` **`20261229-phase4-v5`** (voluntary stepping `PASS 2/2`, `minPelvis = 1.0246–1.0248 m`; corrective `25 N·s` unsolved and decoupled into `HUMAN-002E` — **does not block HUMAN-003**)
- **Cloud Spend Authorized / Spent:** `$0.00` (RunPod balance: `$24.00` untouched; Replicate: `$0.00` spent)

---

## 1. Objective & Scope Boundary

Build a physically interactive, deformable human body that responds naturally to **benign contact, pressure, skeletal motion, and environmental interaction** (e.g., fingertip indentation, palm press, seating compression, leaning against a wall/prop, gentle jiggle/inertia during stepping) — without tissue failure/injury modeling and without letting unresolved bipedal push-recovery block deformable-body progress.

- **Offline / GPU reference tier (RunPod):** High-fidelity 3D layered continuum mechanics (FEM & XPBD) for convergence verification, inverse material calibration, and reduced-order basis extraction.
- **Real-time browser tier (Unity WebGL):** Reduced-order deformation driven strictly by the authoritative `ArticulationBody` skeleton (and bounded contact impulses in Phase 2), targeting `>= 30–60 FPS` without exceeding WASM memory/CPU budgets.

---

## 2. Layered Skin, Adipose, and Muscle Representations

To avoid over-parameterized uncalibrated meshes while remaining anatomically faithful, HUMAN-003 uses a **3-layer deformable soft-tissue stack** bonded over rigid bone/periosteum cores matching the 16 canonical `HUMAN-001` segments:

| Layer | Anatomical Role | Reference Thickness Range (limb/trunk) | Density (kg/m³) | Apparent Modulus `E` (kPa) | Poisson Ratio `ν` | Constitutive Status |
|---|---|---:|---:|---:|---:|---|
| **L1 — Skin (Epidermis + Dermis)** | High-tension outer membrane; resists lateral stretch, local indentation wrinkling, smooth normal transfer | `1.5–4.0 mm` (regional; thinner on forearm, thicker on palm/sole) | `1050–1100` *(est.)* | `5–100` *(from HUMAN-001 v0.2)*; effective macro skin-composite typically higher under tension | `0.45–0.49` | Literature range; nonlinear Ogden/Mooney-Rivlin constants **pending H3-W1/W2 calibration** |
| **L2 — Adipose / Hypodermis** | Compliant cushioning & shear-sliding layer; absorbs benign pressure, enables skin glide over fascia | `3–25 mm` (highly regional: shin ~3 mm, forearm ~5–8 mm, thigh/abdomen ~12–25 mm) | `900–920` *(HUMAN-001 v0.2: 920)* | `1–10` *(order-of-magnitude proxy)* | `0.48–0.495` (near-incompressible) | Placeholder range; calibrate via H3-B0 → H3-W2 |
| **L3 — Skeletal Muscle + Deep Fascia** | Bulk inertia & shape; transversely isotropic (stiffer along fiber axis); active stiffening during joint torque / contraction | `15–65 mm` (segment-dependent) | `1040–1060` *(HUMAN-001 v0.2: 1000–1060)* | Passive transverse `5–30`; fiber/active `30–300+` *(functional range)* | `0.47–0.49` | Passive isotropic baseline in H3-B0; transversely isotropic + activation coupling in H3-W2 |
| **Core — Bone / Periosteum** | Rigid Dirichlet boundary (`u = 0` in segment frame) & authoritative inertial carrier | Anatomical core (`ArticulationBody` proxy) | `1900` *(cortical ref, HUMAN-001 v0.2)* | Rigid relative to soft tissue (`>10 GPa`) | N/A | Authoritative in Unity & RunPod coupling |

**Mass Conservation Rule (Inherited from `HUMAN-001-SPEC.v0.2.json`):** Total segment mass (bone core + muscle + adipose + skin, minus parenchymal organ mass where modeled) **must** sum to the exact `de Leva (1996)` Table 4 segment mass so the whole body stays exactly **`75.00 kg`**. Deformable tissue mass is partitioned out of the parent segment — never double-counted.

---

## 3. Elastic and Viscoelastic Deformation Models

### A. Hyperelastic Base (Large-Strain Safe)
Linear elasticity breaks down under realistic rotations (`>5%` strain) and causes artificial volume growth. HUMAN-003 adopts **stable Neo-Hookean** (Smith et al. 2018) as the default GPU solver energy for both FEM and XPBD comparisons:

$$\Psi_{\text{SNH}}(F) = \frac{\mu}{2}\left(\|F\|_F^2 - 3\right) - \mu(J - 1) + \frac{\lambda}{2}(J - 1)^2, \quad J = \det(F)$$

- **Advantage:** Strictly well-defined at rest ($F = I \Rightarrow P = 0$), tolerates inverted/degenerate elements ($J \le 0$) gracefully during contact transients without `log(J)` NaNs, and shares identical Lamé parameters $(\mu, \lambda)$ with the small-strain linear elastic Hertzian/Boussinesq analytical reference.
- **Volume-locking mitigation:** At $\nu = 0.48\text{–}0.495$, $\lambda / \mu \in [24, 99]$ causes severe locking in naive linear `P1` tetrahedra. Compare three mitigations in **H3-B0**:
  1. **Mixed `u-p` / decoupled hydrostatic-deviatoric XPBD** (separate compliance for volume $C_V = J - 1$ and distortion $C_D = \|F\|_F - \sqrt{3}$),
  2. **$\bar{F}$ / averaged-nodal-pressure tetrahedral elements** in implicit FEM,
  3. **Moderate test Poisson ratio ($\nu = 0.45$ vs $0.48$)** sensitivity check against exact Hertzian indentation $F = \frac{4}{3} \frac{E}{1-\nu^2} \sqrt{R}\,\delta^{3/2}$.

### B. Viscoelasticity (Benign Pressure Relaxation & Natural Damping)
Purely elastic tissue rings unrealistically after a poke or step. HUMAN-003 models viscoelasticity via a **1- to 2-term Prony-series Standard Linear Solid (SLS)** (generalized Maxwell):

$$G(t) = G_\infty + \sum_{k=1}^{N} G_k e^{-t / \tau_k}$$

- **Fast mode (`τ₁ ≈ 0.03–0.15 s`):** Suppresses high-frequency step-impact / poke ringing (matched cleanly to `120–480 Hz` explicit/implicit stepping).
- **Slow mode (`τ₂ ≈ 0.5–3.0 s`):** Produces realistic slow rebound after sustained benign seating/palm pressure.
- **Thermodynamic passivity:** Require $G_\infty > 0$, $G_k \ge 0$, $\tau_k > 0$, and exact exponential recursive history-variable update (no explicit Euler viscoelastic instability!).

---

## 4. Anatomical Attachment Constraints

Unconstrained soft tissue slides absurdly off the skeleton during joint flexion. Define four explicit constraint classes:
1. **Bone-Periosteum Attachment (Hard/Stiff Dirichlet or Penalty):** Inner layer (`L3` deep nodes) welded to the parent `ArticulationBody` local frame (zero slip relative to bone).
2. **Deep-Fascia Septa / Intermuscular Anchors:** Regional compliant springs/attachments tying muscle-adipose interface near bony landmarks (iliac crest, patella, tibial crest, olecranon, clavicle, ankle malleoli) where skin glides `< 2–5 mm`.
3. **Subcutaneous Sliding Interface (Adipose Shear):** Lower effective shear stiffness across `L2` allows natural `5–20 mm` tangential skin glide over belly/thigh/upper arm while preserving normal thickness.
4. **Joint-Bridge Skin Continuity:** Across hinge/spherical joints (elbow, knee, hip, shoulder, ankle), enforce surface continuity without collapsing volume using **Rest-Pose Shape Matching / Dual-Quaternion Skinning (DQS) reference frames** + elastic self-collision margin (minimum `2 mm` pad) to prevent interpenetration at deep flexion.

---

## 5. Coupling Deformable Geometry to Articulated Skeletal Motion

Use a **strictly staged coupling hierarchy** so stability regressions are isolated cleanly:

1. **Phase A — One-Way Coupling (Default Initial Target for Unity WebGL):**
   - Authoritative `ArticulationBody` skeleton (`120 Hz`, `phase4-v5` baseline) drives bone-core node positions & velocities.
   - Deformable tissue tracks skeletal motion via inertia + benign external contact fields. Zero reaction forces fed back into `ArticulationBody` — **cannot destabilize standing/stepping balance**.
2. **Phase B — Filtered Force/Inertia Feedback (Offline RunPod H3-W2 Gate):**
   - Soft-tissue contact pressure integrated over patch area produces a **low-pass filtered, force-clamped** wrench applied to the parent rigid segment (matching the exact contact impulse budget of the rigid collider proxy so total momentum/weight stays conserved).
   - **Promote to Unity only if:** momentum conservation error `< 1%`, energy drift passive, and `HUMAN-002D phase4-v5` voluntary stepping retains `PASS 2/2`.
3. **Self-Contact & Environment Contact:**
   - Rigid-to-soft (floor, sphere indenter, bench, wall) via signed-distance fields (SDFs) with Coulomb friction and zero bounce (`e = 0`).
   - Soft-to-soft (thigh-to-thigh, arm-to-torso) handled via spatial-hash vertex/proxy SDFs with conservative `m_ContactOffset` margins (learning directly from PR #4's `0.01 m` speculative-contact lesson — log `separation` and `impulse` explicitly!).

---

## 6. Solver Evaluation: NVIDIA Warp & Alternatives

| Solver / Framework | Language / GPU | Primary Method | Strengths for HUMAN-003 | Key Limitations | Role in HUMAN-003 |
|---|---|---|---|---|---|
| **NVIDIA Warp (`warp.fem` + custom kernels)** | Python → CUDA / CPU JIT | Matrix-free Neo-Hookean FEM, XPBD, SDF contact, differentiable (`wp.Tape`) | Already wired in `HUMAN-001`; ultra-fast custom CUDA kernels; differentiable for H3-W2 inverse fitting; Apache-2.0 | No built-in turnkey humanoid GUI; sparse/implicit preconditioning must be written cleanly | **PRIMARY RunPod GPU solver** (`H3-B0` & `H3-W1..W3`) |
| **XPBD (custom Warp kernel)** | Python → CUDA | Extended Position-Based Dynamics (Macklin et al. 2016) | Unconditionally stable for benign contact & large steps; trivial parallel graph coloring; maps directly to Unity WebGL/Compute | Slow convergence for high stiffness / high $\nu$ volume locking; sensitive to iteration count & coloring | **PRIMARY real-time candidate & H3-B0 baseline** |
| **Vertex Block Descent (VBD)** | CUDA / C++ / Compute | Gauss-Seidel vertex-level block Newton (Chen et al. 2024) | Better convergence than XPBD on stiff/layered materials; naturally handles contact without global matrix assembly | More complex Hessian assembly; newer ecosystem | **Stretch comparator in H3-W1** |
| **Projective Dynamics (PD)** | CUDA / C++ | Pre-factored global linear solve + local nonlinear projections | Blazing fast for fixed rest topology & moderate stiffness; great basis for reduced-order modes | Hard to handle large stiffness changes / dynamic self-contact cleanly | **Strong reduced-order / H3-W3 candidate** |
| **Taichi / Newton** | Python → CUDA/Vulkan/Metal | MPM / FEM / XPBD | Good cross-backend shaders; Newton adds robotics integration | Duplicate stack vs existing Warp tooling; MPM struggles with crisp thin skin layers (`2 mm`) | **Secondary benchmark only (not primary)** |
| **SOFA / FEBio** | C++ CPU (limited GPU) | Classical biomedical implicit FEM | Gold-standard biomechanics validation (viscoelastic, anisotropic) | Heavy build/setup; slow for GPU parameter sweeps | **Optional offline cross-check for H3-W2** |
| **MuJoCo / MJX** | C++ / JAX GPU | Articulated rigid-body + limited flexcomp soft bodies | Outstanding for **`HUMAN-002E` RL locomotion** | Soft-tissue layered hyperelasticity much weaker than Warp FEM | **PRIMARY candidate for `HUMAN-002E` only** |

---

## 7. Numerical Stability, Energy Conservation & Volume Integrity

Every `H3-B0` and `H3-W1` run **must** monitor and record:
1. **Energy Ledger (Passivity):**
   $$E_{\text{mech}}(t) = K(t) + U_{\text{el}}(t) + U_{\text{grav}}(t) + D_{\text{visc}}(t) - W_{\text{ext}}(t)$$
   Require **no unphysical energy growth** ($\Delta E_{\text{mech}} - W_{\text{ext}} \le +1\%$ of peak $W_{\text{ext}}$ in elastic/damped trials).
2. **Volume Preservation / Inversion Check:** Track `min(det(F))`, `mean(det(F))`, and `max(det(F))` every step. Hard abort on `det(F) <= 0` without recovery (in FEM) or `NaN/Inf`.
3. **Symplectic/Implicit Time Integration:** Compare **Implicit Backward Euler (BDF1)** (energy-damping, ultra-stable) vs **XPBD** (`substeps = 4–8`, `iters = 4–8`) across `dt = 1/120, 1/240, 1/480 s`.
4. **Work-Integral Match:** Compare numerical indentation work $W_{\text{num}} = \int F_z\,d\delta$ against exact analytical Hertzian reference $W_{\text{Hertz}} = \frac{2}{5} F_{\max} \delta_{\max}$ (plus Boussinesq finite-thickness correction check!) and SLS relaxation curve $F(t) = F_\infty + (F_0 - F_\infty) e^{-t/\tau}$.

---

## 8. Reduced-Order Models & Real-Time Rendering for Unity WebGL

Browser WebGL (classic single-threaded WASM unless `COOP`/`COEP` headers enable WASM threads) **cannot** run full `50k`-tet implicit 3D FEM in real time. HUMAN-003 targets a **tiered reduced-order pipeline**:

| WebGL Tier | Method | Estimated Vertex / DOF Budget | Target Cost (ms/frame) | Use Case |
|---|---|---:|---:|---|
| **Tier 0 (Baseline Visual)** | DQS / LBS + analytical local indentation shader (Hertzian dome + ring bulge + normal perturbation) | `~15k–35k` skin tris, `0` extra solver DOFs | `< 0.5 ms` GPU vertex shader | Immediate interactive benign contact in WebGL without CPU stall |
| **Tier 1 (Targeted Realtime)** | **Regional XPBD cage** (e.g., `150–400` particles per contacted limb/trunk patch) + barycentric skin embedding | `~1k–2k` active soft nodes (slept when idle) | `1–3 ms` CPU/WASM (Burst-ready / WebGL SIMD) | True jiggle, leaning compression, viscoelastic rebound |
| **Tier 2 (High-Fidelity Reduced)** | **Offline POD/PCA Linear + Nonlinear Modal Basis** (trained/extracted from RunPod Warp FEM `H3-W1/W3`) | `16–48` modal coordinates per segment (`q ∈ ℝ^k`) | `< 1 ms` CPU + vertex buffer/texture upload | Fast, physically grounded multi-layer skin/fat/muscle bulge & relaxation |

**Real-Time Rendering Pipeline (Unity WebGL):**
- Keep `<= 35,000` skin triangles (`HUMAN-001` `QA-02-TOPOLOGY`), `max 2K` PBR maps (albedo, normal, roughness/smoothness).
- Recompute smooth normals via lightweight tangent-space analytical bump (or GPU vertex-shader differential) to preserve realistic **micro-wrinkling and compression-zone darkening/blanching** (subtle benign skin-color cue only, non-clinical).
- **Avoid** `MeshCollider` updates every frame (`HUMAN-001-SPEC.v0.2.json`: primitive colliders only for CCD in WebGL!). Keep authoritative colliders primitive; drive contact indentation queries against fast capsule/sphere/SDF proxies.

---

## 9. Preserved Evidence & Non-Blocking Separation

- `HUMAN-001/`, `HUMAN-002/`, `HUMAN-002C/`, `evidence/HUMAN-002C/`, `evidence/HUMAN-002D/` (`PR #6` review) are preserved byte-for-byte untouched.
- `20261229-phase4-v5` remains the leading experimental locomotion baseline.
- `HUMAN-002E` (GPU-trained locomotion feasibility) runs on an independent track and **never blocks** `HUMAN-003` Stage 1 (`H3-B0`).
