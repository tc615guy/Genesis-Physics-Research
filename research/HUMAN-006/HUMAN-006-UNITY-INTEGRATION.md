# HUMAN-006 — Isolated Unity WebGL Integration Specification

**Target Scene:** `Assets/HUMAN-006/Scenes/Human006ActiveLab.unity` *(strictly isolated from archived `HUMAN-004` / `HUMAN-005-FINAL` playable scenes)*  
**Target Hardware:** Hardware Chrome (`ANGLE D3D11`, AMD Radeon 860M baseline from PR #17 `playable-r3`)  
**Target Frame Rate:** **`~60 FPS`** (`p95 ≤ 18.5 ms`; PR #17 achieved `59.91 FPS`, `16.8 ms` p95)

---

## 1. Mandatory Startup Solver Assertions
Because PR #17 revealed `ProjectSettings/DynamicsManager.asset` still defaults to `m_SolverType: 1` (TGS) and `m_DefaultMaxDepenetrationVelocity: 10`, `Human006Bootstrap.cs` **must** enforce and assert at startup before the first physics tick:
- `Physics.solverType = SolverType.ProjectedGaussSeidel` (`0`)
- `Time.fixedDeltaTime = 1f / 120f` (`120 Hz`)
- `Physics.defaultSolverIterations = 24`
- `Physics.defaultSolverVelocityIterations = 12`
- Per-link `ArticulationBody.maxDepenetrationVelocity = 1.0f` across all 16 bodies
- Collision detection: `Discrete`
- Self-contact: **enabled**
- Grab integrator: backward-Euler implicit (`kp = 3600 N/m`, `kd = 155 N·s/m`, `cap = 1500 N`)
- Optional `H3Lab.SpringPatch`: wrap `Advance()` with defensive strain clamp to prevent PR #17's `InvalidOperationException` under extreme impacts.

---

## 2. User-Facing Interactive Controls (Clean UI, Zero Clutter)
1. **Body Mode Selector:** `PASSIVE` | `RELAXED` | `ACTIVE` (calls state-preserving mode transition; never resets pose).
2. **Global Muscle Activation Slider:** `0.00 → 1.00` scaling descending excitation authority / baseline tone smoothly through Thelen `(10 ms / 40 ms)` dynamics.
3. **Mouse / Touch Implicit Grab:** Pointer-down raycast onto articulated segment, backward-Euler drag spring, crisp release. Optional hover highlight to reduce PR #17's `2/9` adjacent-link pick ambiguity (`forearm_L` vs `hand_L`, `upper_trunk` vs `middle_trunk`).
4. **Transport Controls:** `Pause / Resume`, `Reset` (fresh neutral standing spawn), `Slow-Mo (0.25× / 0.5× / 1.0×)`, `Replay` (last 10 s ring-buffer pose/contact playback).
5. **Side-by-Side Comparison Toggle:** Optional split-view or instant ghost overlay comparing `PASSIVE (HUMAN-005-FINAL)` vs `ACTIVE (HUMAN-006)` from identical initial state / perturbation impulse.
6. **Optional Collapsible Scientific Telemetry Overlay** *(collapsed by default for clean user UX)*:
   - Floor-only GRF vectors (L/R), COP dot inside BoS polygon, CoM & XcoM projections, live `MoS (m)`
   - Active vs. passive torque bars (hip/knee/ankle/trunk) and muscle activation bars
   - `E16`, `unassigned_solver_work_J`, `maxAdditionTick`, `postStepPenetration_mm`, `FPS / frame ms`

---

## 3. Compute & Memory Budget (AMD Radeon 860M WebGL Reference)

| Resource | PR #17 Measured (`PASSIVE`) | `HUMAN-006` Target Ceiling (`ACTIVE`) | Notes |
|---|---|---|---|
| **Mean FPS** | `59.91 FPS` | `≥ 55 FPS` (`60` nominal) | 2 physics ticks (`120 Hz`) per `60 Hz` render frame |
| **p95 Frame Time** | `16.8 ms` | `≤ 18.5 ms` | Controller C# budget: `≤ 0.35 ms/tick` (zero GC allocs) |
| **Draw Calls** | `11` | `≤ 25` | Keep optional telemetry Gizmos/UI batched |
| **Unity Allocated / Reserved** | `27.3 MB / 74.3 MB` | `≤ 45 MB / ≤ 120 MB` | Pre-allocate 18-tick sensory ring buffer & 10 s replay buffer |
| **JS Heap** | `47.5 MB` | `≤ 80 MB` | Zero per-tick string formatting when overlay closed |
| **Hold Feedback Latency** | `17.5 ms` | `≤ 25 ms` | Implicit grab runs in `FixedUpdate` |
| **Reset Latency** | `82.0 ms` | `≤ 120 ms` | Zero scene reload |
| **Console Errors** | `0` | `0` | Hard gate (`H6-015`) |

---

## 4. C# Module Layout (Isolated Folder)
- `Assets/HUMAN-006/Scripts/Human006Bootstrap.cs` — solver lock assertions & baseline validation (`H6-001`)
- `Assets/HUMAN-006/Scripts/FloorContactSensor.cs` — floor-only collider filter, 4-corner sole clearance, GRF, COP, separate self-contact log (`H6-005`)
- `Assets/HUMAN-006/Scripts/MuscleActuatorBank.cs` — Thelen (2003) exponential integration, Hill F–V, XML torque caps, antagonist pairs (`H6-002..004`)
- `Assets/HUMAN-006/Scripts/DelayedSensoryBuffer.cs` — zero-alloc 18-tick (`150 ms`) ring buffer for proprioception/vestibular/GRF/COP
- `Assets/HUMAN-006/Scripts/PosturalBalanceController.cs` — `CoM / XcoM / MoS`, ankle/hip/step state machine, mode transitions (`H6-006..012`)
- `Assets/HUMAN-006/Scripts/Human006TelemetryRecorder.cs` — fixed-size ring buffer, replay, `maxAdditionTick` + `unassigned_solver_work_J` audit (`H6-011`)
- `Assets/HUMAN-006/Scripts/Human006UI.cs` — mode buttons, activation slider, slow-mo/pause/reset/replay, optional collapsed telemetry drawer

---

## 5. Rollback & Preservation Guarantee
- Archived `HUMAN-004` and `HUMAN-005-FINAL` scenes, `Human005Profile.json`, and builds are **read-only**.
- `HUMAN-006` ships as a separate scene/route until `H6-001` through `H6-015` pass and independent review approves promotion.
