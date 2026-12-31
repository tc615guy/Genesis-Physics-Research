# HUMAN-006 — Modular Control Architecture

## 1. Architectural Principles (Zero Hidden Forces)
Every force moving the character must come from exactly one of four physically accounted sources:
1. **Gravity** (`9.80665 m/s²` uniform world field).
2. **Passive anatomical mechanics** (always-on `HUMAN-005-FINAL` joints, limits, `Silder 2007` elastic curves, joint damping).
3. **Bounded active muscle torques** (integrated through `Thelen 2003` activation dynamics, Hill F–V scaling, and XML/anatomical torque caps, applied as equal-and-opposite internal joint torques obeying Newton's third law).
4. **Real environmental or user interaction contacts** (floor contact solver, self-contact, or backward-Euler implicit grab force capped at `1500 N`).

**Explicitly Prohibited:**
- Invisible world-space spring tethers or upright pinning torques.
- Direct root teleportation or per-frame transform rotation overrides.
- Applying net external torques to the pelvis to fake balance.
- Disabling self-contact to mask solver instability.
- Allowing self-contact hits to trigger floor support, GRF, or COP calculations.

---

## 2. Six-Layer Control Stack

```
┌──────────────────────────────────────────────────────────────────────┐
│ L6: Voluntary Task & Interaction Arbitration                         │
│     • Body Mode FSM: PASSIVE | RELAXED | ACTIVE                      │
│     • Grab yield / post-release recovery detection (implicit force)  │
│     • High-level posture targets (quiet stand, shift, step, reach)   │
└─────────────────────────────────┬────────────────────────────────────┘
                                  │ desired posture / mode / target CoM
┌─────────────────────────────────▼────────────────────────────────────┐
│ L5: Postural Balance & Weight-Transfer Controller                    │
│     • CoM, XcoM = x + v/ω₀, MoS = min(BoS_max-XcoM, XcoM-BoS_min)    │
│     • Ankle strategy (MoS > 0), Hip strategy, Step trigger (MoS ≤ 0) │
│     • Delayed neural PD commands mapped to agonist/antagonist bias   │
└─────────────────────────────────┬────────────────────────────────────┘
                                  │ descending neural commands u_cmd
┌─────────────────────────────────▼────────────────────────────────────┐
│ L4: Spinal Reflex & Co-activation Layer                              │
│     • Mode-scaled baseline co-activation u_base                      │
│     • Local velocity/stretch damping & load-sharing bias             │
│     • Command clamping u ∈ [0, 1]                                    │
└─────────────────────────────────┬────────────────────────────────────┘
                                  │ excitations u_ag, u_ant ∈ [0, 1]
┌─────────────────────────────────▼────────────────────────────────────┐
│ L2: Muscle Actuation & Activation Dynamics                           │
│     • Exact exponential Thelen (2003) integration (10 ms / 40 ms)    │
│     • Hill force-velocity multiplier (eccentric ≤ 1.4×, a_f = 0.25)  │
│     • τ_act = clamp(τ_max · (a_ag·f_V_ag - a_ant·f_V_ant), ±τ_max)   │
└─────────────────────────────────┬────────────────────────────────────┘
                                  │ equal-and-opposite internal torques
┌─────────────────────────────────▼────────────────────────────────────┐
│ L1: Passive Biomechanics Foundation (HUMAN-005-FINAL, Always-On)     │
│     • 16 segments, 37 rotational coords, 75 kg, 1.750 m              │
│     • Silder (2007) passive curves, anatomical limits, self-contact  │
│     • Unity 6 ArticulationBody PGS @ 120 Hz, 24/12 iters, 1 m/s cap  │
└─────────────────────────────────┬────────────────────────────────────┘
                                  │ world states & isolated contacts
┌─────────────────────────────────▼────────────────────────────────────┐
│ L3: Sensory Feedback & State Estimation (150 ms Delay Ring Buffer)   │
│     • Proprioception: joint angles q, velocities q̇                   │
│     • Vestibular: head/trunk pitch, roll, angular rates              │
│     • Floor-only filter: 4-corner sole clearance, GRF, COP (no self) │
└──────────────────────────────────────────────────────────────────────┘
```

*(Layer numbering preserves functional separation: L1 foundation, L2 muscle actuation, L3 delayed sensing, L4 local reflexes, L5 balance/weight transfer, L6 mode & voluntary task arbitration.)*

---

## 3. Body Modes & State-Preserving Transitions

| Property | `PASSIVE` | `RELAXED` | `ACTIVE` |
|---|---|---|---|
| **Baseline Excitation `u_base`** | `0.00` | `0.05` | `0.12` |
| **Postural Gain `k_p`** | `0.00 · mgh` | `0.90 · mgh` *(note below)* | `1.45 · mgh` |
| **Postural Damping `k_d`** | `0.00 · mgh` | `0.25 · mgh` | `0.42 · mgh` |
| **Passive Layer (L1)** | ON (100%) | ON (100%) | ON (100%) |
| **User Grab Response** | Pure limp ragdoll | Soft yield, lazy drift | Actively resists, then yields/steps if pushed past `MoS ≤ 0` |
| **Unsupported Standing** | Falls under gravity (`1.35 s` in 1D screen) | Compliant high sway (retune below `1.0·mgh` if slump desired) | Stable quiet standing (`60 s+` in 1D screen, `MoS = +0.0473 m`) |

*Important 1D screen finding:* Because `k_p = 0.90·mgh` is summed in parallel with `k_int = 0.15·mgh`, total static stiffness in `RELAXED` equals `1.05·mgh`, which is marginally supra-critical in noise-free 1D standing. During Unity 37-DOF calibration (`H6-006`/`H6-008`), evaluate reducing `RELAXED` `k_p` to `~0.50–0.70·mgh` if a clearly compliant slump-under-push feel is desired.

### Transition Invariants (`PASSIVE ↔ RELAXED ↔ ACTIVE`)
1. **Zero State Discontinuity:** Positions `q`, velocities `q̇`, contact states, and current muscle activations `a` are preserved verbatim when switching modes.
2. **Smooth Calcium Decay / Ramp:** Switching `ACTIVE → PASSIVE` sets descending excitations `u_ag = u_ant = 0.0`, **not** `τ_act = 0.0`. Activation decays naturally through `τ_deact = 40 ms` (verified in `H6-012`: `a = 0.01455` at `+0.15 s` after switch; falls cleanly at `5.25 s` with `energy_residual_J = 0.0`).
3. **No Mode-Switch Reset:** Toggling modes never invokes a pose reset or solver sleep/wake cheat.
4. **Grab Transition Discipline:** While grabbed via implicit backward-Euler spring, voluntary standing targets do **not** teleport or snap back; upon release, recovery is decided solely from live `(CoM, XcoM, MoS)` and floor-only foot contacts.

---

## 4. Floor-Only Contact Isolation (PR #4 Lesson)
To prevent self-contact from ever corrupting balance metrics:
- **Explicit Collider Filter:** Only contacts where `otherCollider == floorCollider` (verified by instance ID + upward surface normal `contact.normal.y > cos(maxSlopeAngle = 25°)`) contribute to:
  - `footGrounded_L` / `footGrounded_R`
  - `soleCornerClearance[4]` per foot (heel-medial, heel-lateral, toe-medial, toe-lateral in world space)
  - `floorGRF_L` / `floorGRF_R` (summed contact impulse divided by `Δt`)
  - `floorCOP` (force-weighted average of floor contact points only)
- **Self-Contact Handling:** Foot-to-foot, foot-to-shin, hand-to-torso, and arm-to-thigh contacts remain **physically active** in PhysX (`self_contact_enabled = true`) and are logged in a **separate** `selfContactEvents` channel for energy/collision diagnostics, never touching support polygons.

---

## 5. Unity PGS Runtime Safety Guards (PR #17 Blocker Resolution)
1. **Startup Solver Assertion:** Active build/runtime initialization explicitly sets and asserts `Physics.solverType == SolverType.ProjectedGaussSeidel` (`0`), `Time.fixedDeltaTime == 1f/120f`, `defaultSolverIterations == 24`, `defaultSolverVelocityIterations == 12`, and per-link `maxDepenetrationVelocity == 1.0f` — overriding the global `DynamicsManager.asset` default (`TGS / 10 m/s`).
2. **Continuous Energy & Penetration Watchdog:** Every tick logs `E16`, `W_act`, `W_pass_diss`, `W_ext`, `unassigned_solver_work_J`, `maxAdditionTick`, `maxPostReleaseStep(dK)`, and `postStepPenetration_mm`. Any run exceeding pre-registered energy or penetration limits triggers an abort/flag without masking the failure.
3. **Defensive `SpringPatch` Clamp:** Any optional one-way cosmetic deformation patch clamps incoming strain inputs so extreme active impacts cannot reproduce PR #17's `InvalidOperationException`.
4. **Separate Passive Torque Evaluation:** Substep or midpoint-evaluate passive elastic torques during high-angular-velocity active motions to minimize explicit-lag work error flagged in PR #14/#17.
