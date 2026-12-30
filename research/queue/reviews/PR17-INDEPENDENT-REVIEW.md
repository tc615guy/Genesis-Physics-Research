# PR #17 Independent Review — HUMAN-005-FINAL (Phase 0 Gate for HUMAN-006)

**Date:** 2026-12-30 | **Target:** PR #17 (`HUMAN-005-FINAL | Passive Body Stability`, head `a56d4e7a09fe1bf1db4aa80c29b46207762fbab5`, `open`, non-draft)  
**Evidence Integrity:** **190** core files retrieved locally (`research/evidence/HUMAN-005-FINAL/20261230-r1/`); **189/189** entries matched `SHA256-MANIFEST.json` (**`0` mismatches**; `164` large `.json.gz`/`.webm`/`.png`/`.meta` excluded from bulk download).  
**Cloud Spend:** `$0.00` | **Archived Builds & Thresholds:** Preserved untouched  
**Phase 0 Verdict:** **`CONDITIONAL_GO_FOR_HUMAN006_DESIGN_AND_CPU_PROTOTYPING` (NOT FULLY VALIDATED; PGS @ 120 Hz active-impact stability and foot-contact/COP plumbing are mandatory runtime gates)**

---

## 1. Key Findings from Independent Audit of PR #17 Raw Summaries & Source

1. **Selected baseline (`PGS F @ 120 Hz`, discrete contacts, `1 m/s` per-link depenetration cap, backward-Euler implicit grab, `24/12` iterations, self-contact enabled) genuinely resolved the catastrophic TGS throws inside the tested 120 Hz envelope:**
   - Single gestures (`pgs-r2`): `E16 = 0.00–0.68 J`, `unassignedWork_J = -1.04 to -0.48 J`, `restCOM = 0.0010–0.0166 m/s`, `0` console errors (vs TGS baseline `B` up to `7,097.27 J`, `+7,385.94 J` unassigned, `73.3–74.5 mm` head/forearm penetration).
   - 9-grab repeats without reset (`repeats-r2`): `F-ankle-repeat-120` (`E16 = 9.57 J`, `unass = -0.53 J`), `F-torso-repeat-120` (`E16 = 10.12 J`, `unass = -0.39 J`), `F-wrist-repeat-120` (`E16 = 3.96 J`, `unass = -0.39 J`), `0` console errors.
   - Hardware Chrome WebGL (`playable-r3`, Chrome `159`, ANGLE D3D11, AMD Radeon 860M): `59.91 FPS`, `16.8 ms` p95 frame time, `11` draw calls, `27.3 MB` Unity allocated / `74.3 MB` reserved, `47.5 MB` JS heap, `17.5 ms` median hold feedback, `82.0 ms` median reset, `0` console errors.
   - Isolated 1D grab verification (`ISOLATED-GRAB-CHECK.json`): explicit `120 Hz` spiked from `0.72 → 338.12 J` (`maxStepRise = 222.75 J`, `116` saturated steps); implicit backward Euler decayed monotonically (`0.72 → 0.00 J`, `maxStepRise = 0.00 J`, `0` saturated steps).

2. **Remaining numerical energy discrepancies (CRITICAL for HUMAN-006):**
   - **PGS is NOT unconditionally stable at higher rates or impacts:** `PGS F @ 240 Hz` spiked on torso (`unass = +187.37 J`), `PGS F @ 480 Hz` spiked on torso (`unass = +165.01 J` + `SpringPatch` crash) and repeated wrist (`E16 = +456.98 J`, `unass = +399.52 J`). Speculative CCD (`PGS D`) regressed severely at `480 Hz` (`D-ankle-fold-480`: `E16 = 2,039.91 J`, `restCOM = 2.80 m/s`).
   - **Window vs single-step accounting gap in `repeats-r2` @ `120 Hz`:** `F-torso-repeat-120` shows `E16 = 10.12 J` while the max-`dK` tick reports `unass = -0.39 J` — `analyze.py` reports `maxPostReleaseStep` selected by `dK`, not `maxAdditionTick`, so the exact step(s) contributing the `9.57–10.12 J` 16.7 ms rise should be logged separately during HUMAN-006 verification.
   - **PhysX API blind spot:** Unity 6 does not expose per-stop joint-limit impulses or tangential friction work separately, leaving a permanent residual bucket during joint-limit hits.
   - **PR #14 carry-overs:** `DynamicsManager.asset` still carries `m_SolverType: 1` (TGS) and `m_DefaultMaxDepenetrationVelocity: 10` globally (overridden only by build scripts / per-link `PassiveStability.cs`); `kneeDamping = 1.0 N·m·s/rad` remains empirically `UNVALIDATED` against raw healthy-adult Wartenberg pendulum trajectories; explicit-lagged elastic torque still introduces step work during rapid flexion/extension unless substepped/midpoint-evaluated.

3. **Contact stability & self-contact:**
   - Disabling self-contact reduced TGS wrist spikes (`7,097 → 595 J`) **but worsened `240 Hz` ankle (`1,367 → 5,130 J`, `vMax = 48.03 m/s`)** with floor contact alone. Therefore, **self-contact must remain enabled**, and floor contact impulses alone can still excite constraint-solver spikes if impact velocities grow high under active control.
   - **Non-blocking cosmetic crash:** `H3Lab.SpringPatch.Advance` threw `InvalidOperationException: Patch outside the valid deformation range` in extreme high-velocity runs (`F-torso-480`, `B-wrist-fold-120`, etc.; `0` occurrences in `PGS F @ 120 Hz`). Must be defensively clamped before active-control demos.

4. **Full-body wrist suspension & pointer selection:**
   - Consistent full-body floor clearance via wrist lift at `120 Hz` remains **unverified** (torso lifts achieved `1.23–1.84 m`, ankle lifts `1.15 cm`).
   - Repeated grabs picked adjacent segments on 2 of 9 trials (`forearm_L` instead of `hand_L`, `upper_trunk` instead of `middle_trunk`) — raycast occlusion ergonomics, not a physics defect.

5. **Anatomical model status:**
   - Reconciled baseline confirmed: `1.750 m` stature, `75.0 kg` mass, `16` segments, `37` rotational coordinates (`human001_reconciled_1750mm.xml`), corrected `de Leva (1996)` Table 4 inertia tensors, and Silder (2007)-calibrated passive curve (`Human005Profile.json`). Still **experimental, not fully validated** (especially `kneeDamping` and extrapolated postures such as `hip = 90°, knee = 0°`).

---

## 2. Blocker vs Non-Blocking Classification for HUMAN-006

| Finding | Status for HUMAN-006 | Rationale |
|---|---|---|
| High-impulse `PGS @ 120 Hz` energy-residual envelope (`240/480 Hz` regressions) | **BLOCKING GATE (runtime promotion)** | Active muscle torques (`100–220 Nm`) and foot impacts exceed passive drop energies; require continuous `unassignedWork_J`, `postStepPenetration`, and `unexplainedImpulse` logging in H6-001..H6-015. |
| Verified floor-only foot contact, sole corners, GRF, and COP sensors | **BLOCKING GATE (balance/stepping)** | Required before H6-005..H6-011 so self-contact never contaminates support polygons (PR #4 lesson). |
| Explicit `PGS` solver lock in active build scene (`m_SolverType: 0`) | **BLOCKING GATE (Unity scene)** | `DynamicsManager.asset` defaults to TGS (`1`); active scene build script must assert PGS (`0`). |
| Explicit-lagged passive elastic work spike & `repeats-r2` `maxAdditionTick` audit | **CONDITIONAL (instrument & verify)** | Non-blocking for CPU prototyping; fix/audit before claiming closed energy budgets in H6-002..H6-012. |
| `kneeDamping = 1.0 N·m·s/rad` empirical validation & `Silder 2007` extrapolation beyond `hip = 45°` | **NON-BLOCKING (separate track)** | Active control can separate passive vs active torque; flag posture extrapolation rather than tuning `b` blindly. |
| Full-body wrist suspension | **NON-BLOCKING (separate track)** | Ergonomics/geometry issue; does not block standing, balance, or stepping. |
| `H3Lab.SpringPatch` range exception under extreme throws | **NON-BLOCKING (defensive clamp)** | One-way cosmetic mesh only; clamp strain input before WebGL active-control release. |
| Raycast pick ambiguity (`forearm_L`/`upper_trunk`) | **NON-BLOCKING (UI polish)** | Relevant only to H6-013 repeatable grip UX. |
| Unity 6 native per-stop impulse API omission | **NON-BLOCKING (documented limitation)** | Keep residual bucket explicitly labeled `unassigned_solver_work_J`. |
