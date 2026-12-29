# HUMAN-002E — GPU-Trained Locomotion Feasibility Study (Non-Blocking Track)

**Program:** PROJECT HUMAN-002E | **Version:** 0.1.0 | **Date:** 2026-12-29  
**Status:** **FEASIBILITY STUDY ONLY — DEFERRED / NON-BLOCKING TO `HUMAN-003` — `$0.00` SPENT.**  
**Leading Hand-Crafted Baseline Preserved:** `HUMAN-002D` **`20261229-phase4-v5`** (Voluntary `PASS 2/2` on both legs, `minPelvis = 1.0246–1.0248 m`; Corrective `25 N·s` `FAIL` at `minPelvis = 0.1461 m` despite `2/2` landings).

---

## 1. Why Separate This Into `HUMAN-002E`
PR #4 and PR #6 demonstrated that **hand-tuned PD stepping** on a 75 kg, torque-capped (`100 / 220 / 150 Nm`) `ArticulationBody` humanoid can achieve voluntary double-support stepping (`phase4-v5`), **yet** breaks down under `25 N·s` thorax impulses due to:
1. Trigger/preparation latency (`0.43 s` waiting for `|center.x - stance.x| < 0.065 m`),
2. Fragile discrete state switches (e.g., Phase 5 timeout snapping `shank_L:0` from `+74.11° → 0.00°` at `-220 Nm`), and
3. Coupled multi-joint dynamics requiring predictive angular-momentum + ankle/hip/step coordination.

**Key Project Decision:** Unresolved corrective walking **must NOT block `HUMAN-003`**. GPU-trained reinforcement learning (PPO / AMP) is the scientifically appropriate way to test whether the exact `HUMAN-001` torque-capped humanoid *can* recover from `25 N·s` pushes and walk continuously.

---

## 2. GPU Simulation & Training Framework Evaluation

| Framework | Physics Engine / GPU | Parallel Envs (1× RTX 4090-class) | Pros for `HUMAN-002E` | Cons / Risks | Recommendation |
|---|---|---|---|---|---|
| **MuJoCo MJX** (`mujoco_mjx` + JAX/Brax PPO) | Generalized-coordinate contact solver on GPU/TPU | `2,048–8,192` | Ultra-clean MJCF import directly from `HUMAN-001-SPEC.v0.2.json`; fast PPO compile; Apache-2.0; minimal container footprint | Contact tuning differs slightly from Unity PhysX TGS (`m_DefaultContactOffset = 0.01 m`) | **PRIMARY recommendation** (lowest setup friction & cost) |
| **Isaac Lab** (Isaac Sim + PhysX 5 TGS GPU) | **Same PhysX TGS solver family as Unity 6!** | `2,048–4,096` | Closest solver physics parity to Unity `ArticulationBody` (TGS, reduced coordinates); mature AMP/humanoid PPO recipes | Heavy container (`>10 GB`), slower cold boot (eats into small RunPod budget), strict NVIDIA EULA/driver needs | **SECONDARY** (best sim-to-Unity parity if budget allows) |
| **NVIDIA Warp / Newton** | Python → CUDA | `1,024–4,096` | Shares dependency stack with `HUMAN-003` | Smaller off-the-shelf humanoid RL zoo than MJX / Isaac Lab | Watch/evaluate after `H3-B0` |

---

## 3. Exact Parity Constraints (Preventing "Cheating" Policies)
Any trained policy **must** enforce exact `HUMAN-001` / `HUMAN-002` parity:
- **Exact masses & segment lengths:** `75.00 kg`, `1.75 m` (`de Leva 1996` Table 4 Male, `16` segments).
- **Exact joint torque caps:** `ankle <= 100 Nm`, `leg (hip/knee) <= 220 Nm`, `torso <= 150 Nm` (NO hidden pelvis forces, NO virtual upright torques, NO pinning, NO teleportation!).
- **Exact control rate:** `60–120 Hz` policy/PD action output (`dt = 1/120 s` physics).
- **Observation space:** Exportable to Unity C# cleanly (`pelvis` orientation & angular velocity, joint angles & velocities, `2` floor-only foot contact flags + normal loads, desired velocity/command — **no privileged omniscient cheating at eval time**).

---

## 4. Sim-to-Unity-WebGL Deployment Pipeline
Browser WebGL cannot run PyTorch/JAX — **but a trained MLP policy (`~256–256–128` hidden units, `< 500 KB` FP32 weights!) runs in `< 0.1 ms/step` in pure C# inside Unity WebGL!**
1. Train PPO policy with domain randomization (floor friction `0.5–1.0`, mass `±5%`, latency `0–16 ms`, `±10%` joint damping, push impulses `0–40 N·s` randomized azimuth).
2. Export weights to flat `.json`/`.bytes` (zero Sentis/ONNX runtime bloat needed for classic WebGL!).
3. Evaluate zero-shot inside **Unity Editor (`HUMAN-002D` harness)** across all 8 original scenarios (`Level stance`, `Weight shift`, `Gentle push`, `Corrective step 25 N·s`, `Voluntary left/right`, `Unrecoverable shove 110 N·s`, `Passive transition`) **plus** Chrome WebGL, preserving every original acceptance criterion untouched.

---

## 5. Feasibility Budget Estimate (Separate — NOT Pre-Allocated From `$24` `HUMAN-003` Pool!)
- **Stage E0 (Local CPU MJCF Parity Test, `$0.00`):** Build `human001.xml` MJCF directly from `HUMAN-001-SPEC.v0.2.json`, verify `75.00 kg` exact mass, torque caps, passive collapse (`H2-PASSIVE`), and quiet stand.
- **Stage E1 (Single GPU PPO Pilot — *only if separately authorized*, est. `~$2–$5`):** Train standing + push-recovery (`0–35 N·s`) in MJX (`4,096` parallel envs, `50M–100M` env steps) and evaluate on **`25 N·s` corrective step**.
- **Hard Go/No-Go:** Only invest in Stage E2 (full continuous walking / AMP) if Stage E1 achieves `>= 80%` push-recovery success at `25 N·s` **after zero-shot transfer into Unity 6 `ArticulationBody` with `100 / 220 / 150 Nm` caps**.

---

## 6. Note on Phase 5b (Optional Rigid-Controller Fix)
If the local Unity agent wishes to close out the PR #6 regression on the rigid controller independently (no cloud spend):
1. Remove late-swing stance flexion from `DAbsorb` (`Human002DPhases.cs:106`).
2. Rate-limit knee extension when timeout fires (`Human002DBalance.cs:91`) so `shank_L:0` never snaps `+74.11° → 0.00°` instantaneously.
3. Require a grounded-to-airborne transition *inside* the active step before emitting `LIFTOFF` (`Human002DPhases.cs:116`).
