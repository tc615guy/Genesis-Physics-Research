# HUMAN-006 — Computational Strategy & RunPod GPU Feasibility (Phase 5)

**Current Cloud Spend Authorized:** **`$0.00`** *(NO paid RunPod jobs are launched or authorized by this document)*  
**Decision:** **`CPU_FIRST_UNITY_AND_LOCAL_PROTOTYPING` | `HOLD_PAID_RUNPOD_UNTIL_H6_011_PASSES`**

---

## 1. Comparison of Five Active-Control Strategies (A–E)

| Strategy | Method | Browser Runtime Cost | Physical Transparency | Data / GPU Need | Best Fit in `HUMAN-006` |
|---|---|---|---|---|---|
| **A. Conventional Delayed Feedback** | Peterka (2002) PD + XcoM/MoS ankle/hip/step state machine | Very low (`< 0.1 ms/tick`) | Very high (fully interpretable gains) | CPU only (`$0`) | **Primary Phase 1–3 controller** (`H6-006..012`) |
| **B. Whole-Body Optimization / QP** | Contact-consistent inverse dynamics / QP torque allocation | Moderate–High (`0.5–3 ms/tick` in WebGL WASM) | High (explicit friction & torque constraints) | CPU prototype; hard to hit zero-alloc 120 Hz WebGL early | Optional offline reference & future upgrade for complex weight transfer |
| **C. Reduced-Order Neuromuscular** | Hill-type F–V + Thelen (2003) activation + spinal reflexes + agonist/antagonist pairs | Low (`~0.2 ms/tick`) | Very high (separates passive vs. active physiology) | CPU only (`$0`) | **Primary actuation layer (L2/L4)** paired with Strategy A |
| **D. Reinforcement Learning (RL)** | PPO/SAC trained across thousands of randomized pushes in MJX / Isaac Lab | Low inference (`0.1–0.5 ms` tiny MLP via ONNX/Sentis) | Low–Medium (black-box policy; requires strict physics gating) | **Requires GPU** (RunPod or local RTX) | **Conditional future track** for natural multi-step push recovery & agility |
| **E. Hybrid (Physics + Neuromuscular + Residual Policy)** | Strategy A+C foundation with small bounded RL residual for stepping/recovery | Low (`~0.35 ms/tick`) | High (bounded residual cannot violate torque/activation laws) | CPU first; optional small GPU run later | **Recommended long-term target** if Strategy A+C plateaus on `H6-010` |

---

## 2. CPU-First Execution Plan (`$0.00` Spend)
Execute **all** of the following locally before considering any paid GPU compute:
1. Complete `H6-001`..`H6-005` in Unity Editor (`PGS @ 120 Hz`, floor-only contact/GRF/COP isolation, Thelen + Hill actuation bank).
2. Tune & validate `PASSIVE / RELAXED / ACTIVE` standing, weight transfer, and `12 N·s` ankle-strategy recovery (`H6-006`..`H6-009`).
3. Implement explicit capture-point stepping FSM (`MoS ≤ 0`) and test `H6-010` & `H6-011` (`maxAdditionTick` audit).
4. Verify interactive grabs, slider sweep, and `~60 FPS` hardware Chrome (`H6-012`..`H6-015`).

**Trigger to consider paid RunPod GPU:** *Only* if (a) `H6-001..H6-005` and `H6-011` are green in Unity, **and** (b) hand-crafted ankle/hip/step recovery plateaus below natural multi-directional push recovery (`H6-010`), **and** (c) owner explicitly signs a dollar cap.

---

## 3. Conditional RunPod GPU Feasibility Spec *(NOT AUTHORIZED)*

| Field | Proposed Specification |
|---|---|
| **Framework / Simulator** | `MuJoCo MJX` (JAX) or `NVIDIA Isaac Lab` importing `human001_reconciled_1750mm.xml` (verify XML joint/inertia parity first; `MyoSuite` as muscle-synergy reference) |
| **Hardware Class** | 1× `NVIDIA L40S` or `RTX 4090` (24–48 GB VRAM, on-demand spot/secure pod) |
| **Estimated Duration** | Smoke test: `20–30 min`; full stepping/recovery policy sweep: `2–4 hours` |
| **Estimated Cost (Planning Estimate Only)** | Smoke test: `~$0.30–$0.60`; full sweep: `~$1.50–$4.00` *(verify live RunPod pricing before launching; hard stop cap required)* |
| **Training Objective** | Bounded excitation targets `u ∈ [0, 1]` fed through Thelen `(10 ms / 40 ms)` dynamics; reward upright CoM/head stability, energy efficiency, foot-clearance stepping under random `0–45 N·s` pushes; **zero hidden forces** |
| **Export Pipeline to Unity** | Export trained actor MLP (e.g. `2 × 128` Tanh) to `ONNX`, run via **Unity Sentis / Barracuda** (CPU/WebGL WASM backend) at `60–120 Hz` feeding L2 muscle bank |
| **Sim-to-Unity Validation Gate** | Policy **never** promoted from GPU reward alone — must pass the exact same `H6-005..H6-015` Unity `PGS @ 120 Hz` tests including `unassigned_solver_work_J`, penetration, and Chrome `~60 FPS` |
| **Hard Spend & Termination Caps** | Pre-configured auto-shutdown wall-clock timer (`max 60 min` smoke, `max 4 hr` run); hard billing cap; checkpoint sync every `15 min`; immediate abort on NaN or reward hacking (jumping/sliding/limit abuse) |

*Reminder: Previous RunPod budget holds (`EXP-HUMAN-001-B0-001`, `EXP-HUMAN-003-B0-001`) remain separate and untouched. Total spend on `HUMAN-006` to date is **`$0.00`**.*
