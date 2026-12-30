# Ragdolls V1 Playable Integration Plan (`HUMAN-004`)

**Date:** 2026-12-29 | **Decision:** **`GO` (Local Zero-Spend Build, `$0.00`)**  
**Key Separation Principle:** Ship a crisp, physically honest **Playable V1 Prototype** without blocking on unresolved `25 N·s` corrective stepping, full physiological simulation, or high-fidelity runtime FEM.

---

## 1. Production-Ready V1 Approximations vs Experimental Scientific Tracks

| Capability | Playable Ragdolls V1 (Ship Now) | Experimental Research (Do NOT Block V1) |
| --- | --- | --- |
| **Skeleton & Ragdoll Physics** | Existing **`20261229-phase4-v5`** 16-link `ArticulationBody` (`75.00 kg`, `35/100/150/220 Nm`, primitive colliders only) reconciled to **`1.7500 m`** joint pivots | `HUMAN-002E` GPU-trained RL locomotion (`NO-GO` paid) & `Phase 5` corrective stepping |
| **Soft-Tissue Deformation** | **Strict one-way** 8-region `SpringPatch` (361 nodes/region, normal + Maxwell viscoelastic branch, `120 Hz`, `8` substeps; verified Editor ↔ Chrome diff **`1.65e-7 m`**, residual **`<= 0.007 mm`**) | `HUMAN-003` 3D Warp SNH FEM (`candidate-r7` CPU → conditional `$2` RunPod GPU) & two-way impulse coupling |
| **Exterior Character Mesh** | Free clean `1.750 m` rigged proxy (or single post-QA `EXP-HUMAN-003-MESH-001` `.glb`, `<= 35k` tris, `1` UV atlas, `<= 2K` PBR) | Full multi-layer anatomical tet mesh, internal organs, calibrated patient-specific tissue parameters |
| **WebGL Rendering & Contact** | Primitive capsules/boxes for physics (`0` `MeshCollider`), `<= 4` actual draw calls verified in profiler, vertex-delta fallback or float-tex displacement shader | Full ray-traced/multi-bounce subsurface skinning or runtime tetrahedral FEM in browser |

---

## 2. Minimum Scientifically Defensible V1 Acceptance Criteria

PR #11 already cleared `INT-01`, `INT-02`, `INT-03` (visual stub), `INT-04_geometry`, `INT-05`, `INT-06`, and `INT-07`. To promote from **Lab Stub** to **Playable Ragdolls V1**, close **exactly 4 concrete items** (all local, `$0.00`):

1. **V1-A — Joint-Pivot Reconciliation (`1.7500 m` exact):**
   - Replace the linear `1.75 / 1.877` visual Y squash in `Human004Lab.cs:124` (which left `-118.8 mm` head drift) with the reconciled segment stack from `research/HUMAN-002E/human001_reconciled_1750mm.json` (`foot = 0.000 m`, `head = 1.750 m`, `COM = 0.9853 m = 56.30% H`, `75.0000 kg`, unchanged torque caps).
   - Verify `0.0 mm` visual-vs-joint pivot offset during `90°` hip and knee flexion.
2. **V1-B — Real-Device WebGL Profiling (`INT-04_actual_draw_calls`):**
   - Run Unity Profiler / Chrome DevTools GPU timing on a **physical GPU** (NOT SwiftShader!).
   - Verify: **`<= 4` actual character draw calls**, `<= 35,000` triangles, stable interactive frame time (report actual median/p95 ms honestly — do not round SwiftShader ticks).
3. **V1-C — Interactive User Push / Poke Loop (One-Way):**
   - Connect mouse/pointer drag/poke inputs so users can push the character (`ArticulationBody` impulse clamped safely) and trigger benign local deformation probes on the 8 `h3_region` anchors while maintaining **`INT-02` (`0.0 m / 0.0°` deformation ON vs OFF)** when no external probe force is injected back.
4. **V1-D — Production Visual Skin Slot (Swap-Ready):**
   - Bind clean PBR material slots (`albedo / normal / roughness <= 2048 px`, `1` UV atlas) and optional `Displacement.shader` float-texture path (retaining verified CPU vertex-buffer fallback at `<= 361` active vertices/region).
   - Swap in `EXP-HUMAN-003-MESH-001` only **after** owner approval + Blender `QA-01..QA-08` pass.

---

## 3. Explicit Non-Goals for V1
- Do **not** wait for `25 N·s` active step recovery.
- Do **not** couple deformation forces back into `ArticulationBody`.
- Do **not** spend RunPod or Replicate credits inside the V1 harness milestone.
- Keep GitHub issues `#7`, `#8`, and `#9` open to track the experimental scientific gates separately.
