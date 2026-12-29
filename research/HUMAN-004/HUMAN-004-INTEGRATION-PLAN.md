# HUMAN-004 Integration Plan — Realistic Interactive Deformable Human (Unity WebGL)

**Date:** 2026-12-29 | **Decision:** **`GO` (Design & One-Way Stub Integration, `$0.00`)**  
**Baseline Preserved:** `20261229-phase4-v5` (do **not** block visual/deformable integration on unresolved `25 N·s` corrective stepping)  
**Spec Reference:** `research/HUMAN-004/HUMAN-004-INTEGRATION-SPEC.json`

---

## 1. Guiding Constraints

1. **Strict One-Way Coupling:** `ArticulationBody` owns physics pose and velocity. Visual skinning and regional deformation patches read transforms/velocities only and inject **zero** forces back into the rigid skeleton (`INT-02` enforces `<= 1e-6 deg` difference ON vs OFF).
2. **No Asset Lock-In:** Build and validate the entire multi-region runtime pipeline against a free parametric 16-bone proxy **now**. Swap in the Replicate mesh (`EXP-HUMAN-003-MESH-001`) only after it passes Blender `QA-01..QA-08` and licensing verification.
3. **Single Source of Truth for Stature:** Reconcile the `1.877 m` vs `1.750 m` discrepancy found in `HUMAN-002E` (`e0-r1/human001.xml`) before binding any production exterior mesh.
4. **Honest WebGL Budgets:** `<= 35,000` triangles, `1` UV atlas, PBR `<= 2048 px`, `<= 4` character draw calls, primitive capsule/box colliders only (no runtime `MeshCollider`). Note: SwiftShader browser tests cannot certify hardware FPS; require a physical GPU browser timing pass before claiming 60 FPS.

---

## 2. Phased Integration Milestones

### Phase M1 — Canonical Rig & One-Way Skinning Harness (`$0.00`, Local)
- Bind a clean procedural 16-bone proxy to `phase4-v5` **without modifying any controller, joint cap (`100/220/150 Nm`), or mass (`75.00 kg`)**.
- Implement `INT-01` (baseline preservation), `INT-02` (ON vs OFF pose parity `<= 1e-6 deg`), `INT-03` (stature check), `INT-04` (budget check), and `INT-07` (primitive colliders only).

### Phase M2 — Multi-Region Surface Deformation (`$0.00`, Local)
- Generalize the verified single 361-node `SurfaceModel.cs` patch (`Editor ↔ Chrome diff <= 3.73e-9 m`) into an attachable `RegionDeformer` component mapped to 8 `h3_region` anchors:
  - Priority 1: `forearm_anterior_L`
  - Priority 2: `thigh_anterior_L`, `thigh_anterior_R`
  - Priority 3: `abdomen_anterior`
  - Priority 4: `calf_posterior_L`, `calf_posterior_R`
  - Priority 5: `deltoid_L`, `deltoid_R`
- Support `Displacement.shader` normal-displacement sampling plus a CPU vertex-delta fallback (`<= 512` vertices/region) if a WebGL client lacks float texture support.
- Verify `INT-05` (Editor vs Chrome parity `<= 1e-6 m`) and `INT-06` (release recovery residual `<= 0.1 mm`) across simultaneous benign multi-region contact probes.

### Phase M3 — Production Exterior Mesh Swap-In (`Conditional on EXP-HUMAN-003-MESH-001`)
- Wait for single owner-approved Replicate exterior `.glb` (no `uthana` auto-rigging), local Blender retopology (`<= 35,000` tris), 16-bone binding, and `mesh_qa.py` **`QA-01..QA-08` PASS**.
- Swap proxy mesh with validated `.glb` keeping identical bone names, `h3_region` world-space anchors, and collider proxies. Re-run `INT-01..INT-07`.

### Phase M4 — Offline FEM-Calibrated Reduced-Order Upgrade (`Conditional on H3-B0 & Stage 2 GPU`)
- Replace placeholder spring/Maxwell parameters in the 8 `RegionDeformer` anchors with calibrated viscoelastic parameters (or reduced-order PCA/modal deformation basis) derived from validated `warp_implicit_damped_fem_snh` runs.
- Keep one-way coupling until two-way impulse stability is explicitly tested and approved.

---

## 3. Non-Goals in HUMAN-004
- Do **not** alter `phase4-v5` balance logic or promote Phase 5.
- Do **not** run paid RL locomotion training (`HUMAN-002E` remains `NO-GO` until stature & active quiet-stand parity pass).
- Do **not** introduce runtime tetrahedral FEM in Unity WebGL.
