# HUMAN-006 — Active Musculoskeletal Control: Research Synthesis

**Program:** `HUMAN-006` (Project: Ragdolls.lol)  
**Repository:** `https://github.com/tc615guy/Genesis-Physics-Research`  
**Baseline:** `HUMAN-005-FINAL` (PR #17, pinned commit `a56d4e7a09fe1bf1db4aa80c29b46207762fbab5`)  
**Date:** 2026-12-30 | **Cloud Spend:** `$0.00`  
**Phase 0 Verdict:** `CONDITIONAL_GO_FOR_HUMAN006_DESIGN_AND_CPU_PROTOTYPING`

> **Scientific Status Boundary:** `HUMAN-005-FINAL` is the leading experimental passive physical foundation (`189/189` core manifest entries SHA-256 verified, `0` mismatches), **not** a fully validated human model. The CPU pre-screening suite (`HUMAN-006-VALIDATION.py`) is reduced-order (1D sagittal inverted pendulum, pure stdlib Python) and does **not** substitute for full 16-segment, 37-DOF Unity `PGS @ 120 Hz` runtime validation.

---

## 1. Phase 0 Summary — Independent Review of PR #17 (`HUMAN-005-FINAL`)

Full audit recorded in `research/queue/reviews/PR17-INDEPENDENT-REVIEW.{md,json}`.

- **Evidence Integrity:** `190` core files downloaded from PR #17 head `a56d4e7a09fe1bf1db4aa80c29b46207762fbab5`; **`189/189`** entries matched `SHA256-MANIFEST.json` (`0` mismatches; `164` `.json.gz`/`.webm`/`.png`/`.meta` files excluded from bulk download).
- **Verified Baseline (`PGS F @ 120 Hz`, discrete contacts, `1.0 m/s` per-link depenetration cap, backward-Euler implicit grab, `24/12` solver iterations, self-contact ON):**
  - Single gestures (`pgs-r2`): `E16 = 0.00–0.68 J`, `unassignedWork_J = -1.04 to -0.48 J`, `restCOM = 0.0010–0.0166 m/s`, `0` errors (vs TGS `B` up to `7,097.27 J`, `+7,385.94 J` unassigned, `73.3–74.5 mm` penetration).
  - 9-grab repeats without reset (`repeats-r2`): `F-ankle-repeat-120` (`E16 = 9.57 J`, `unass = -0.53 J`), `F-torso-repeat-120` (`E16 = 10.12 J`, `unass = -0.39 J`), `F-wrist-repeat-120` (`E16 = 3.96 J`, `unass = -0.39 J`), `0` errors.
  - Chrome 159 / ANGLE D3D11 / AMD Radeon 860M (`playable-r3`): `59.91 FPS`, `16.8 ms` p95 frame time, `11` draw calls, `27.3 MB` Unity allocated / `74.3 MB` reserved, `47.5 MB` JS heap, `17.5 ms` median hold feedback, `82.0 ms` median reset, `0` console errors.
  - Isolated 1D grab verification (`ISOLATED-GRAB-CHECK.json`): explicit `120 Hz` spiked `0.72 → 338.12 J` (`116` saturated steps); backward-Euler implicit decayed `0.72 → 0.00 J` (`0` saturated steps).
- **Exact Reconciled Geometry (`human001_reconciled_1750mm.xml`):** `16` articulated segments, `37` rotational coordinates, `37` motors, `75.0000 kg` total mass, `1.7500 m` stature, `COM_z = 0.98528 m`, `I_ankle = 84.817 kg·m²`, `mgh = 724.675 N·m/rad`, sagittal foot BoS `[-0.070, +0.180] m` (`0.25 m` foot length centered `+0.055 m` ahead of ankle), motor `ctrlrange` caps: hip/knee `±220 Nm`, ankle `±100 Nm` (`200 Nm` bilateral), trunk `±150 Nm`, arm/hand/head-neck `±35 Nm`.
- **Blocking Gates for HUMAN-006 Runtime Promotion:**
  1. **Active-impact `PGS @ 120 Hz` stability envelope:** `PGS` is **not** unconditionally stable — higher rates regressed severely (`F-torso-240`: `unass = +187.37 J`; `F-torso-480`: `+165.01 J` + `SpringPatch` error; `F-wrist-repeat-480`: `E16 = +456.98 J`, `unass = +399.52 J`; `PGS D CCD 480 Hz`: `E16 = 2,039.91 J`).
  2. **Floor-only contact, 4-corner sole clearance, GRF, and COP sensors** separated from self-contact (lesson from PR #4). Self-contact **must remain enabled** because disabling it worsened `240 Hz` ankle (`1,367 → 5,130 J`, `vMax = 48.03 m/s`).
  3. **Explicit `PGS` solver assertion (`m_SolverType = 0`) and `1.0 m/s` per-link depenetration cap** in the active Unity build script, because `DynamicsManager.asset` still defaults globally to `TGS (1)` and `10 m/s`.
- **Conditional Instrumentation:** Log `maxAdditionTick` separately from `maxPostReleaseStep(dK)` to resolve the `9.57–10.12 J` `repeats-r2` window gap; substep/midpoint-evaluate passive elastic torques during rapid active joint motion.
- **Non-Blocking Separate Tracks:** Full-body wrist suspension (unverified at `120 Hz`), `H3Lab.SpringPatch` range exception under extreme throws (clamp defensively), raycast pick ambiguity (`2/9` repeats picked adjacent links), `kneeDamping = 1.0 N·m·s/rad` empirical cohort validation & `Silder 2007` extrapolation beyond `hip = 45°` (PR #14 finding), and Unity 6 omission of per-stop joint-limit impulse APIs.

---

## 2. Phase 1 — Neuromuscular Biomechanics Research

### 2.1 Active Muscle Mechanics & Activation Dynamics
- **Hill-Type Contraction Model (Zajac 1989; Thelen 2003):** Normalized active force is expressed as `F_act = a · F_max · f_L(l_norm) · f_V(v_norm)`, in parallel with passive elastic force `F_pass(l_norm)` and in series with a tendon element (rigid-tendon approximation used in real-time Unity joint-level torque mode; full Hill-type MTU reserved for offline validation or selected lower-limb muscles).
- **Asymmetric Activation/Deactivation (Thelen 2003):** First-order calcium dynamics `da/dt = (u - a) / τ(a, u)`, where:
  - Activating (`u > a`): `τ = τ_act · (0.5 + 1.5·a)`, nominal adult `τ_act = 10 ms`.
  - Deactivating (`u ≤ a`): `τ = τ_deact / (0.5 + 1.5·a)`, nominal adult `τ_deact = 40 ms`.
  - Exponential integration `a_{k+1} = u + (a_k - u) · exp(-Δt / τ)` guarantees unconditional boundedness `a ∈ [0, 1]` at `120 Hz` (`Δt = 8.33 ms`).
  - Measured in `HUMAN-006-VALIDATION.py`: rise `0 → 90% = 0.0250 s`, fall `100 → 10% = 0.0917 s`, asymmetry ratio `3.667×`.
- **Force–Velocity Envelope (Zajac 1989 / Thelen 2003):** Eccentric lengthening (`v_norm ≥ 0`) saturates at `~1.4×` isometric force; concentric shortening (`v_norm < 0`) drops hyperbolically (`a_f = 0.25`) to `0` at `v_norm = -1.0`.
- **Antagonistic Coordination & Co-activation:** Opposing agonist (`u_ag, a_ag`) and antagonist (`u_ant, a_ant`) channels are driven independently so net torque equals `τ_max · (a_ag · f_V_ag - a_ant · f_V_ant)`, while simultaneous co-activation increases effective joint stiffness (`∝ a_ag + a_ant`) and damping without creating hidden external forces.

### 2.2 Passive vs. Active Separation
- **Passive Baseline (`HUMAN-005-FINAL`):** Structural ligaments, capsule, and relaxed muscle-tendon elasticity (`Silder et al. 2007` lower-extremity passive moments, `Human005Profile.json`, joint-limit stops) remain always-on regardless of body mode.
- **Active Layer (`HUMAN-006`):** Adds neural excitation `u`, activation state `a`, Hill F–V/F–L scaling, and voluntary/reflex torque strictly **in parallel** with passive mechanics, never overwriting passive constants or hiding damping inside arbitrary solver stabilization.

### 2.3 Proprioception, Sensory Delay & Postural Control
- **Sensorimotor Feedback Delay (Peterka 2002; Maurer & Peterka 2005):** Healthy standing integrates vestibular, visual, and proprioceptive (joint angle/velocity + sole pressure) cues with a loop delay of `~100–150 ms` (`150 ms` nominal = `18` physics ticks at `120 Hz`).
- **Intrinsic Ankle Stiffness Debate:**
  - `Peterka (2002)` neural-feedback identification reports a small passive stiffness contribution (`~15% mgh`), leaving the majority of upright stabilization to delayed neural feedback (`k_p ≈ 1.45·mgh`, `k_d ≈ 0.42·mgh`).
  - `Loram & Lakie (2002)` directly measured short-range intrinsic ankle stiffness at `91 ± 23%` of `mgh` (mean close to, but still insufficient alone for, quiet standing against gravity).
  - **Design Decision:** Use the conservative `0.15·mgh` intrinsic term in the reduced-order `HUMAN-006` validation screen so active delayed feedback bears primary stabilization load; track `0.68–1.14·mgh` short-range intrinsic tendon stiffness as a sensitivity check during 37-DOF calibration rather than double-counting passive torque on top of `Silder (2007)`.

### 2.4 Balance, Weight Transfer, and Recovery Criteria
- **Extrapolated Center of Mass & Margin of Stability (Hof et al. 2005):**
  - `ω₀ = sqrt(g / l_eff)`, `XcoM = p_CoM + v_CoM / ω₀`.
  - `MoS = min(BoS_max - XcoM, XcoM - BoS_min)`.
  - `MoS > 0` indicates static/dynamic recoverability via ankle/hip strategy; `MoS ≤ 0` signals that the capture point has left the Base of Support (BoS), requiring a corrective step (`Pratt et al. 2006`).
- **Hierarchical Recovery Strategies:**
  1. **Ankle Strategy:** Small perturbations with `MoS > 0` (`12 N·s` in CPU screen: `min MoS = +0.0333 m`, `max τ = 73.57 Nm` bilateral).
  2. **Hip Strategy:** Moderate perturbations causing trunk counter-rotation without stepping.
  3. **Stepping Strategy (Capture Point):** Larger perturbations with `MoS ≤ 0` (`30 N·s` in CPU screen: `min MoS = -0.0200 m`, `max τ = 176.84 Nm`), flagging mandatory step initiation in the 37-DOF controller.
- **Quiet-Standing COP Benchmarks (`Winter 1995/1998`; `Prieto et al. 1996`):** Healthy young adults exhibit quiet-standing COP mean velocity on the order of `~6–8 mm/s` in retrieved secondary summaries. Exact primary Table I/II cells were not directly retrieved in this session and are tagged **`EMPIRICAL_RANGE_UNPINNED`** pending primary PDF verification before hard statistical gating.

---

## 3. Biomechanical & RL Ecosystem Comparison

| Platform | Primary Strength | Weakness for Ragdolls.lol WebGL | Role in `HUMAN-006` |
|---|---|---|---|
| **OpenSim** (`Delp et al. 2007`) | Gold-standard anatomical Hill-type MTUs, inverse dynamics, empirical V&V (`PMC4321112`). | CPU-only, far too slow for 60 FPS browser runtime. | Offline anatomical & passive/active torque reference. |
| **MuJoCo** | Fast articulated contact dynamics, tendon routing, clean XML import (`human001_reconciled_1750mm.xml`). | Native C++ engine not embedded in Unity WebGL. | Primary offline CPU prototyping & reference physics cross-check. |
| **MyoSuite** (`Caggiano et al. 2022`) | MuJoCo-based physiologically realistic musculoskeletal RL benchmarks & contact-rich tasks. | High action dimensionality slows convergence; requires training infrastructure. | Future offline reference for antagonistic muscle synergies / policy transfer. |
| **Isaac Lab / MJX** | Thousands of parallel GPU envs; fast RL policy discovery for stepping & recovery. | Requires paid GPU or dedicated NVIDIA workstation; sim-to-Unity gap requires explicit transfer validation. | **Conditional future track** (Phase 5 RunPod feasibility; `$0.00` spent now). |
| **Unity 6 `ArticulationBody` (PGS @ 120 Hz)** | Already demonstrated **`59.91 FPS`** in hardware Chrome WebGL with zero native plugins. | Solver not unconditionally stable above `120 Hz`; lacks native Hill MTU & per-stop impulse API. | **Target real-time playable runtime** with layered C# neuromuscular controller. |

---

## 4. Evidence Classification Matrix

| Element | Classification | Notes |
|---|---|---|
| `1.750 m`, `75 kg`, `16` segments, `37` coords, `de Leva (1996)` inertias | **Verified Baseline Geometry (PR #17)** | Reconciled XML SHA-256 verified; matches `HUMAN-005-FINAL`. |
| `Thelen (2003)` `τ_act = 10 ms`, `τ_deact = 40 ms`, eccentric `1.4×`, `a_f = 0.25` | **Peer-Reviewed Literature** | Implemented with exact exponential integration. |
| `Peterka (2002)` `150 ms` loop delay & `0.15·mgh` intrinsic fit | **Peer-Reviewed Literature** | Used in `HUMAN-006-VALIDATION.py`. |
| `Loram & Lakie (2002)` `91 ± 23% mgh` intrinsic short-range stiffness | **Peer-Reviewed Literature** | Tracked as sensitivity check vs double-counting `Silder (2007)`. |
| `Hof et al. (2005)` `XcoM / MoS` & `Pratt et al. (2006)` capture point | **Peer-Reviewed Literature** | Implemented directly in validation screen. |
| Motor `ctrlrange` caps (`220/220/100/150/35 Nm`) | **`ENGINEERING_BOUND_XML`** | From reconciled XML; **not** verified against raw `Anderson (2007)` / `Danneskiold-Samsøe (2009)` Table 2 MVIC cells yet. |
| `Prieto (1996)` exact young-adult COP RMS & mean velocity table bounds | **`EMPIRICAL_RANGE_UNPINNED`** | Verify exact Table I/II cells from primary PDF before hard pass/fail gating. |
| `b_int = 12.0 N·m·s/rad` bilateral ankle viscosity; `RELAXED` mode gains | **`ENGINEERING_APPROXIMATION_PROPOSED`** | Note: in 1D screen, `RELAXED` (`k_p=0.90 mgh + k_int=0.15 mgh = 1.05 mgh`) stayed marginally supra-critical statically; retune during 37-DOF calibration if slumping under zero push is desired. |
| Full-body 37-DOF balance, walking, stair climbing, wrist suspension | **`UNVALIDATED`** | Not yet tested in Unity `PGS @ 120 Hz` runtime. |
