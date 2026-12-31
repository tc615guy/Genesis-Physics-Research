# HUMAN-008 — Natural Intentional Locomotion Architecture (Mission 3)

**Status:** `PREREGISTERED_DESIGN_PENDING_HUMAN007_MULTIDIRECTIONAL_PASS`  
**Prerequisite Gate:** Do **not** begin full `HUMAN-008` runtime promotion until `HUMAN-007` closes **`H7-STEP-DIR` (strict tightened criteria)**, exclusive per-DOF ownership, and **`ALIGN-01..05`** non-circular character alignment.  
**Preserved Baseline Constraints:** `1.750 m`, `75.0 kg`, `16` segments, `37` rotational coordinates, `PGS @ 120 Hz` (`24/12` iters, `1.0 m/s` depenetration cap, self-contact ON), `Silder (2007)` passive curves, `Thelen (2003)` activation (`10 ms / 40 ms`), Hill F–V, XML torque caps (`220/220/100/150/35 Nm`), floor-only contact/GRF/COP isolation, **zero hidden forces / pinning / root teleportation**.

---

## 1. Control Strategy Comparison & Selection

| Layer / Approach | Role in `HUMAN-008` | Why Chosen / Deferred |
|---|---|---|
| **Biomechanics-Inspired Core (Primary)** | Inverted-pendulum `XCoM / MoS` foot placement + stance/swing phase machine + Reflex/CPG-like gait oscillators + `Thelen (2003)` muscle actuation bank | Fully interpretable, zero GPU cost, deterministic WebGL runtime (`< 0.35 ms/tick`), preserves Newton's 3rd law and mode switching (`PASSIVE/RELAXED/ACTIVE`). |
| **Lightweight Whole-Body QP / Optimization (Optional Upgrade)** | Contact-consistent wrench allocation (`GRF`, friction cone `|F_t| ≤ μ·F_n`, COP inside sole polygon) during turns, stops, and running flight transitions | Eliminates heuristic tuning conflicts during dual-stance load transfer; prototype offline first and benchmark WASM/IL2CPP GC-free runtime cost before adopting. |
| **Residual Reinforcement Learning (Optional Phase 2+)** | Small bounded excitation residual `Δu ∈ [-0.15, +0.15]` on top of the biomechanics controller trained offline via `MuJoCo MJX` / `Isaac Lab` (ONNX via Unity Sentis) | Improves naturalness of transitions (walk→run, sharp cuts, uneven terrain, get-up) **only** if hand-crafted controllers plateau; never authorized to spend RunPod credits without explicit sign-off and must pass identical Unity `PGS @ 120 Hz` tests. |

---

## 2. Ten-Stage Capability Architecture

Every stage reuses the single-owner per-DOF arbiter (`Watching`, `Unload`, `Swing`, `BrakeAccept`, `SquareUp`, `FallYield`) extended with `StanceLoad`, `PushOff`, `Flight`, `StopSettle`, and `GetUp`.

| # | Capability | Core Physical Mechanism | Key Control Signals |
|---|---|---|---|
| **1** | **Step Initiation from Quiet Balance** | Deliberate **anticipatory postural adjustment (APA)**: shift CoP toward soon-to-be swing leg (`~25–40 mm` lateral + slight posterior shift) to accelerate CoM over stance foot and forward before liftoff. | `targetDir`, `v_des`, `GRF_share`, `XCoM`, floor-only sole clearance |
| **2** | **Continuous Walking** | Alternating stance/swing cycle governed by `XCoM`-based foot placement (`p_foot = XCoM_TD + b_offset(v_des)`), stance push-off ankle plantarflexion, hip extension/flexion synergy, opposite arm swing (counter-angular momentum), and trajectory-aware flat-sole clearance (`≥ 32 mm` ankle lift → `≥ 15 mm` min-corner). | `strideFreq`, `v_des`, `MoS_lat`, `MoS_ap`, `swingPhase s ∈ [0,1]` |
| **3** | **Speed Regulation (`0.4 → 1.8 m/s`)** | Coupled modulation of step length `L_s`, step frequency `f_s`, ankle push-off impulse, and mild forward trunk lean (`2–6°`). Never apply pelvis forward push forces. | `v_err = v_des - v_com`, `dutyFactor` |
| **4** | **Turning & Direction Change** | Heading-frame `XCoM` steering + lateral banking lean (`atan(v·ω/g)`) + yaw rotation applied during stance via friction-limited hip internal/external rotation (`|F_t| ≤ μ·F_n`). | `yawErr`, `turnRate`, `bankAngle`, `μ_est` |
| **5** | **Controlled Stopping** | Place trailing/lead foot **ahead** of `XCoM` (`p_stop = XCoM + Δp_brake`) with eccentric knee/hip absorption (`BrakeAccept`), then square trailing foot within `0.18 m` lateral width and hand off to quiet standing. | `stopCmd`, `|v_xz|`, `MoS`, `peakPositiveWindowJ` |
| **6** | **Backward Walking (`-0.3 → -1.1 m/s`)** | Builds directly on `HUMAN-007` backward primitive: posterior `XCoM` target, dorsiflexed mid-swing (`≥ 32 mm` ankle lift), terminal knee flexion `~30–40°`, controlled forefoot-to-flat landing, anterior trunk counter-lean (`2–6°`). | `-v_des`, `backClearance`, `tdPitch/Roll` |
| **7** | **Walk-to-Run Transition (`> 1.9–2.3 m/s`)** | Duty factor drops smoothly `< 0.50`, introducing a genuine **flight phase** (both feet ungrounded, zero support force, ballistic CoM arc) with spring-like stance leg stiffness (`SLIP`-inspired eccentric compression + concentric rebound) and higher arm pump. | `Froude = v²/(g·l)`, `dutyFactor`, `peakGRF_y / mg` |
| **8** | **Jumping & Landing** | Countermovement crouch (hip/knee/ankle flexion), triple extension within XML torque caps (`220/220/100 Nm`), ballistic flight (preserving angular momentum), and eccentric 3-joint landing absorption with ankle/knee/hip energy dissipation (`peakGRF ≤ 3.5–4.5 mg`). | `jumpCmd`, `takeoffVz`, `flightTime`, `landingAbsorption` |
| **9** | **Mid-Motion Disturbance Recovery** | Phase-aware `XCoM` replanning during walk/run/turn: ankle/hip torque tweak for small pushes, immediate next-foot target shift for medium pushes, emergency double-step or `FallYield` for unrecoverable impulses. | `pushImpulse`, `swingPhase`, `captureReach` |
| **10** | **Get-Up After a Fall** | Contact-driven kinematic waypoint state machine (no teleportation, no root lift force!): `Supine/Prone Detect → Roll/Tuck → Quadruped/Hands-and-Knees → Half-Kneel / Foot Plant → Push-to-Stand` within XML torque caps + friction cone limits. | `trunkUp`, `headY`, `hand/knee/foot` contacts, `comY` |

---

## 3. Pre-Registered Acceptance Experiments (`H8-001`..`H8-012`)

*All trials run at `PGS @ 120 Hz` (`24/12` iters), self-contact ON, floor-only contact/GRF/COP isolation, zero watchdog aborts (`win ≤ 15 J` or tracked signed `posE ≤ 3.0 J`, `maxDepthM ≤ 15 mm` standing/walking / `≤ 25 mm` jump landing).*

| ID | Capability | Protocol | Pass Criteria |
|---|---|---|---|
| `H8-001` | Step Initiation (APA) | Quiet stand → `v_des = 0.8 m/s` forward (3 seeds) | Genuine APA CoP shift prior to liftoff; clean Step 1 clearance `≥ 15 mm`; zero fall or self-contact touchdown. |
| `H8-002` | Steady Walking | `v_des = 1.0 m/s` for `20 s` (3 seeds) | `|mean_vx - 1.0| ≤ 0.15 m/s`, `0` falls, alternating L/R floor contacts, `min_corner_clr ≥ 15 mm`, `|tdOrient| ≤ ±15°`, `maxDepthM ≤ 15 mm`. |
| `H8-003` | Speed Regulation | Ramp `0.5 → 1.0 → 1.5 → 0.8 m/s` (`5 s` each) | Tracks each target within `±0.20 m/s` in `≤ 2.5 s`; smooth step-length/frequency scaling; zero watchdog aborts. |
| `H8-004` | Turning & Cuts | Walk `1.0 m/s`, turn `±45°`, `±90°`, `180°` | Completes heading change within `±10°` over `≤ 3.5 s` without foot slip explosion or crossover self-lock. |
| `H8-005` | Controlled Stop | Walk `1.2 m/s` → stop command (3 seeds) | Reaches `|v_xz| < 0.08 m/s`, `MoS > 0.02 m`, bilateral stance in `≤ 2.0 s` (`≤ 2` braking steps), `posE ≤ 3.0 J`. |
| `H8-006` | Backward Walking | `v_des = -0.7 m/s` for `10 s` (3 seeds) | `|mean_v - (-0.7)| ≤ 0.15 m/s`, `0` falls, `clr ≥ 15 mm`, zero early toe-drag freezes. |
| `H8-007` | Walk-to-Run | Ramp `1.2 → 2.6 m/s` | True flight phase (`GRF_L == GRF_R == 0` for `≥ 4 ticks`) emerges naturally; duty factor `< 0.50`; `maxDepthM ≤ 20 mm`; `posE ≤ 5.0 J`. |
| `H8-008` | Jump & Landing | Standing vertical jump + forward hop (3 seeds) | `flightTime ≥ 0.25 s`, `peakGRF ≤ 4.5 mg`, lands upright (`MoS > 0` within `2.0 s`), `0` limit-blowout spikes, `maxDepthM ≤ 20 mm`. |
| `H8-009` | Mid-Gait Push Recovery | `25–35 N·s` pushes during mid-stance & mid-swing (`F/B/L/R`) | Recovers to steady gait within `3` steps for `25 N·s`; `35 N·s` either recovers or enters plausible `FallYield` (reported separately!). |
| `H8-010` | Fall-to-Stand Get-Up | Recover from supine, prone, and side-lying (`3` seeds each) | Reaches quiet standing (`comY > 0.90 m`, `MoS > 0`, `|v| < 0.08 m/s`) purely via real floor/limb contact forces within `8 s`; zero hidden lifting forces. |
| `H8-011` | `PASSIVE/RELAXED` Interrupt | Switch mode mid-stride (`walk → PASSIVE`) | Preserves state, decays via Thelen `40 ms`, falls naturally with `0` pose pop and `maxDepthM ≤ 25 mm`. |
| `H8-012` | Hardware Chrome WebGL | Full `HUMAN-008` interactive build (Radeon 860M) | `≥ 55 FPS` mean (`p95 ≤ 18.5 ms`), `≤ 120 MB` reserved, `0` console errors, controller CPU `≤ 0.5 ms/tick`. |
