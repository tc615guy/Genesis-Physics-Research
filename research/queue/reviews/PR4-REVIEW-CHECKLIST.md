# PR #4 Independent Review Checklist & Status
**Date:** 2026-12-29 | **Review Status:** **`UNVERIFIED / BLOCKED`** *(PR #4 diff, raw traces, and GitHub access are not present in this container)*  
**Existing Results Preserved:** Yes (`HUMAN-001/`, `HUMAN-002/`, `HUMAN-002C/` untouched) | **Cloud Spend:** `$0.00`

> **Verification Boundary:** This container has no `.git` repository, no `gh` CLI, no GitHub credentials, and no synced `evidence/` or PR #4 files. No PR #4 code or runtime behavior has been inspected, and no `PASS`/`FAIL` verdict is issued here.

---

## Objective Review Criteria for the 5 Focus Areas (Apply Once PR #4 Is Supplied)

1. **Distinguishing Ground Contact from Self-Contact**
   - Require explicit collider/layer/body filtering (`collision.collider == floorCollider`, tag/layer check, or `ArticulationBody` root identity check) inside `OnCollisionEnter`/`OnCollisionStay`.
   - Confirm self-collisions (foot-to-foot, foot-to-shin) do **not** increment `rawContact`, trigger `TOUCHDOWN`, inflate `contactFraction`, or inject spurious entries into the support polygon.
   - Verify normal direction check (`contact.normal.y > cos(maxSlopeAngle)`) so side scrapes against the floor aren't misclassified as flat support.

2. **Verifying Actual Sole Clearance**
   - Reject foot-center vertical delta (`maxSwingClearance`) as sole clearance when foot pitch/roll changes.
   - Require minimum world `Y` across all **4 sole-bottom collider corners** (or heel + toe + medial/lateral border points) minus floor height `y = 0`, in meters.
   - Check that swing-foot toes do not clip/drag below `0.0 m` prior to planned touchdown.

3. **Dynamic Foot-Placement Targets**
   - Verify `stepTarget` updates continuously (or re-plans cleanly mid-swing within bounded rate limits) from instantaneous `XCoM = p_CoM + v_CoM / sqrt(g / max(0.25, COM_y))`, **not** a stale trigger-time constant or fixed forward offset.
   - Confirm swing-side selection does **not** depend solely on noisy `capturePoint.x` sign during a `+Z` perturbation — must verify stance-leg feasibility and load readiness.
   - Verify reachable leg-length clamping so the target never commands full-knee hyperextension/singularity.

4. **Weight Transfer Onto the Supporting Leg**
   - Require a measurable pre-liftoff load-transfer phase shifting the CoM reference above the **stance foot** (not global `(shift, 0, 0.01)`!).
   - Require verified stance-foot vertical normal impulse/force dominance (and finite margin inside the single-foot support polygon) **before** unlocking swing-foot lift.
   - Reject fixes that rely on blindly cranking hip/knee/ankle `stiffness` or `forceLimit` above existing caps (`100 / 220 / 150 Nm`) to overpower falling momentum without demonstrating load transfer.

5. **Contact-Aware Landing and Stabilization**
   - Confirm transition from `SWING` → `WEIGHT_ACCEPTANCE` triggers **immediately** on verified **ground-only** touchdown after ordered `LIFTOFF` (never on trial-wide max clearance).
   - Check for bounce suppression (`bounciness == 0` / low vertical landing velocity / compliant damped knee acceptance rather than rigid snap).
   - Verify smooth CoM reference transfer back to the **new double-support midpoint** with damping ratio check, zero hidden support forces/pinning, and **comparison against archived `HUMAN-002` baseline + `HUMAN-002C` runs** across `3` repeats.

---

## What to Paste / Sync to Complete This Review
- PR #4 `git diff` (or summary + changed C# files)
- `evidence/<experiment-id>/<run-id>/` raw JSON/CSV traces, `result.json`, and SHA-256 manifest
- Exact Unity version, solver settings (`fixedDeltaTime`, iterations), and confirmation that joint `stiffness` / `forceLimit` values were not blindly increased
