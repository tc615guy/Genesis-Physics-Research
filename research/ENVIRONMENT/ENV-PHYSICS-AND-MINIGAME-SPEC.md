# Environmental Physics & Minigame Foundations (Mission 4)

**Status:** `PREREGISTERED_DESIGN_AND_ANALYTICAL_BASELINE`  
**Analytical Reference:** Reconciled `1.750 m`, `75.0 kg`, `COM_z = 0.985284 m`, `ω₀ = 3.1549 rad/s` (`HUMAN-007-CPU-CHECKS-RESULTS.json`)  
**First Playable Minigame Target:** **`EXP-ENV-TILT-001` — Tilting-Platform Survival** *(can ship before full `HUMAN-008` running/get-up!)*

---

## 1. Generalized Reference-Frame & Contact Physics

To behave realistically on arbitrary moving surfaces without cheating (zero invisible glue/sticky feet, zero world-velocity locking):

1. **Surface-Local Relative State (`L3 Sensory Layer`):**
   - Let the supporting platform have pose `(p_s, R_s)`, linear velocity `v_s`, angular velocity `ω_s`, and linear/angular accelerations `(a_s, α_s)`.
   - Surface point velocity under foot `i`: `v_surf,i = v_s + ω_s × (p_foot,i - p_s)`.
   - **Relative CoM velocity** used for balance/stepping: `v_rel = v_CoM - v_surf,CoM`.
   - **Apparent Gravity / Effective Vertical (`g_eff`):** `g_eff = g - a_s - α_s × r - ω_s × (ω_s × r) - 2 ω_s × v_rel` (vestibular/gravito-inertial acceleration felt by the human!).
   - **Moving Support Polygon & `XCoM`:** Project grounded 4-corner sole contacts onto the **instantaneous surface plane** `(origin, n_g)` (no hardcoded `Vector3.up`!), replacing the hard `25°` world-vertical filter with `dot(contact.normal, n_g) > cos(25°)` while separately enforcing surface slope tilt limits!
2. **Coulomb Friction Cone Enforcement:**
   - At every floor contact, tangential shear must satisfy `||F_t|| ≤ μ_s · F_n` (static) and `||F_t|| = μ_k · F_n` (kinetic slip).
   - **Mandatory Telemetry Upgrade:** Extend `FloorContactSensor` to record `tangentialImpulse_N_s`, `slipSpeed_m_s = ||v_foot - v_surf||_tangential`, and `frictionUtilization = ||F_t|| / (μ · F_n)`.
3. **Recovery vs. Fall Rules:**
   - **Ankle/Hip lean** aligns trunk toward `-g_eff` (not world `+Y`) on accelerating/tilting surfaces.
   - **Stepping target** leads motion in the **surface-local frame** with trajectory-aware foot orientation aligned to **`n_g`**.
   - Exceeding `μ_s` triggers genuine foot slide (never cancel tangential velocity in code); exceeding capture reach transitions to `FallYield` + platform slide/tumble.

---

## 2. Analytical Stability Bounds (`1.750 m` Human, Zero Active Torque Shift)

Computed independently in `HUMAN-007-CPU-CHECKS.py` (`COM_z = 0.985 m`, stance lateral half-width `0.150 m`, AP toe `+0.180 m` / heel `-0.070 m`):

| Limit Type | Value | Physical Meaning |
|---|---:|---|
| **Static Tip Angle — Lateral (`±0.15 m`)** | **`8.66°`** | Passive BoS limit before stepping/lean is required |
| **Static Tip Angle — Forward (`+0.18 m`)** | **`10.35°`** | Standing on toes limit |
| **Static Tip Angle — Backward (`-0.07 m`)** | **`4.06°`** | Standing on heels limit (explains why backward tilt is hardest!) |
| **Max Sustained Accel Before Tip (`Lat / Fwd / Bwd`)** | **`1.49 / 1.79 / 0.70 m/s²`** | Horizontal platform accel before CoM exits BoS |
| **Static Slip Angle by Friction `μ`** | `μ=0.15 → 8.5°` · `0.30 → 16.7°` · `0.50 → 26.6°` · `0.70 → 35.0°` · `0.90 → 42.0°` | Below `tan(θ) ≤ μ_s`, grip holds; above, shoes slide cleanly |

*(Notice: for `μ ≥ 0.50`, tipping happens long before slipping — whereas on ice `μ = 0.15`, slipping starts at `8.5°`, right near the lateral tipping angle!)*

---

## 3. Environment Suite Specifications (`ENV-001`..`ENV-007`)

| ID | Environment | Motion / Surface Law | Primary Physics Challenges | Acceptance Criteria |
|---|---|---|---|---|
| `ENV-001` | **Tilting Platform** *(Priority #1)* | Pitch/roll `±5° → ±20°`, freq `0.1–0.6 Hz`, optional step-tilt | `n_g`-aligned foot orientation, backward `4.06°` heel vulnerability, lateral step on slopes | Upright through `±8°` (`0.25 Hz`) in `ACTIVE` (vs `PASSIVE` slides/falls); honest slip/fall past friction/reach limits; `maxDepthM ≤ 15 mm`, `posE ≤ 3.0 J`. |
| `ENV-002` | **Accelerating / Rotating Floor** | Linear pulse `±1.0..±3.0 m/s²`; turntable `0.2–1.2 rad/s` | Apparent gravity `-a_s`, Coriolis & centrifugal forces, rotating `v_surf` | Relative-velocity tracking keeps quiet stand upright `≤ 1.2 m/s²`; `≥ 2.0 m/s²` triggers real corrective step into acceleration; `0` sticky-foot glue. |
| `ENV-003` | **Moving Vehicle** | Start/stop ramps, cornering yaw, speed bumps | Coupled translation + yaw + vertical jolt; occupant bracing & step-catch | Handles `1.5 m/s²` stop/go + `0.3 rad/s` turn via stance lean/steps; falls naturally on emergency brake (`5 m/s²`). |
| `ENV-004` | **Uneven Terrain** | Ramps `5–15°`, `3–12 cm` step curbs, sinusoidal bumps | Local `n_g` sampling per foot corner, variable step height clearance | Zero ankle-snap clipping; swing clears curb `+20 mm`; accurate 4-corner contact per terrain height. |
| `ENV-005` | **Low-Friction Surfaces** | Ice/oil patches `μ = 0.08–0.20` (smooth & transition borders) | Tangential slip recovery, lowered push-off shear, rapid wide-stance bracing | Measurable `slipSpeed > 0` during push; zero solver jitter/NaN at dry→ice seam; wide stance lowers lateral shear demand. |
| `ENV-006` | **Floating / Buoyant Platform** | Coupled 6-DOF spring-damper platform reacting to human GRF & COP | **Two-way coupling!** Foot push tilts platform underneath character | Total system momentum/energy conserved within solver tolerance; no platform oscillation blow-up from PGS feedback loop (`f_plat << 120 Hz`). |
| `ENV-007` | **Changing Contact Properties** | Runtime `μ` toggle (`0.8 ↔ 0.15`), stiffness/bounciness shifts, wet zones | Sudden loss of shear mid-stance/mid-push, material state sync | Clean transition without teleporting contact impulses or exceeding `posE ≤ 3.0 J`; logged `μ(t)` matches actual PhysX `PhysicsMaterial`. |

---

## 4. Priority Minigame Spec: `EXP-ENV-TILT-001` (Tilting-Platform Survival)

- **Concept:** A single-platform physics survival arena (`4 m × 4 m` raised disk, kinematic `ArticulationBody` / `Rigidbody` tilt actuator with exact `MoveRotation` in `FixedUpdate` at `120 Hz`) where players watch — or interactively grab/nudge — the `HUMAN-007/008` character fighting to stay upright as tilt waves escalate and friction shifts.
- **Why Build First:** Requires **only** `HUMAN-007` standing + multidirectional stepping + `n_g`-aligned foot orientation (no running, jumping, or complex props needed!), immediately showcases genuine emerging physics, and directly tests `H7-STEP-DIR` under real dynamic disturbances.
- **Difficulty Progression (Deterministic Seeded Waves):**
  1. **Stage 1 — Gentle Swell (`0–15 s`):** `±6°` pitch/roll @ `0.20 Hz`, `μ = 0.80` *(ankle/hip balance zone)*.
  2. **Stage 2 — Active Waves (`15–35 s`):** `±11°` combined pitch+roll @ `0.30 Hz`, `μ = 0.65` *(requires multidirectional steps, especially backward!)*.
  3. **Stage 3 — Sudden Lurch (`35–55 s`):** Random `±14°` step-tilts + brief low-friction wet zones (`μ = 0.25`) *(mix of slip, recovery steps, and dramatic tumbles)*.
  4. **Stage 4 — Survival Escalation (`55 s+`):** Increasing tilt rate & random `0.8 ↔ 0.15` surface tiles until character exits platform edge or `FallYield` triggers end-of-round.
- **Player Modes:**
  - *Watch / Balance Survival* (`ACTIVE` vs `RELAXED` vs `PASSIVE` comparison).
  - *Interactive Nudge / Grab* (existing backward-Euler implicit grab, capped `1500 N`) + optional manual tilt sliders / tilt-control mode.
- **Win / Fail & Anti-Cheat Invariants:**
  - Timer stops on verified fall (`comY < 0.60 m` or `tilt > 60°` relative to world vertical, or `foot` leaves platform deck).
  - **Zero** hidden upright springs, **zero** sticky friction hacks, **zero** `MovePosition` teleporting of the human.
  - **Performance Gate:** `≥ 55 FPS` hardware Chrome (`120 Hz` PGS, `24/12` iters, `0` console errors, `maxDepthM ≤ 15 mm` standing / `≤ 25 mm` fall).
- **Required Telemetry per Trial:** `platformPitch/Roll(t)`, `g_eff(t)`, `μ(t)`, `CoM_rel`, `XCoM_surf`, `MoS_surf`, `GRF_n / GRF_t`, `slipSpeed`, `stepCount / direction`, `survivalTime_s`, `endCause (TIP / SLIP / EDGE / WATCHDOG)`, `maxDepthM`, `posE`.
