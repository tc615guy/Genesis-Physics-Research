# HUMAN-002 — User-Reported Milestone & Corrective Stepping Diagnosis
**Date:** 2026-12-29 | **Source:** User-reported local run (Unity Editor + Chrome WebGL)  
**HUMAN-001 Status:** **Preserved untouched** in `research/HUMAN-001/` | **Cloud Credits Spent:** **$0.00**

> **Verification Boundary:** I cannot open `C:/Users/joshl/Desktop/ragdolls-lol-unity/Tools/HUMAN-001/Reports/HUMAN002-EXECUTION.md` or reach `http://localhost:8082` from this cloud container. All HUMAN-002 pass/fail items are recorded in `HUMAN-002-STATUS.json` strictly as `USER_REPORTED_PASS` / `FAILED` until the report numbers are pasted here for independent review.

---

## 1. Recorded HUMAN-002 Results
- **Standing balance (finite joint drives, no pinning/hidden forces):** `USER_REPORTED_PASS`
- **Weight shifts:** `USER_REPORTED_PASS`
- **Gentle-push recovery:** `USER_REPORTED_PASS`
- **Excessive shove → natural fall:** `USER_REPORTED_PASS`
- **Disabled drives → passive collapse:** `USER_REPORTED_PASS`
- **Corrective stepping:** **`FAILED`** (swing foot lifts, but landing and recovery fail)
- **Firefox / Safari WebGL:** `UNVERIFIED`

---

## 2. Why Corrective Stepping Fails at Landing & Recovery (Priority Check Order)
When a finite-drive articulated body lifts the swing foot cleanly but collapses on touchdown, the root cause is usually one of five concrete failure modes (ordered highest probability first):

1. **Foot Lands Behind the Capture Point (XCoM Overshoot)**
   - Under `Hof et al. (2005)`, the swing foot must land *ahead* of the instantaneous extrapolated center of mass:
     `p_land >= XCoM + margin`, where `XCoM = p_CoM + v_CoM / sqrt(g / l)`.
   - If the step target uses only `p_CoM` (ignoring `v_CoM`), or a fixed forward offset, the body's momentum carries it straight past the newly planted foot.
2. **Insufficient Stance-Leg Frontal/Sagittal Support During Single-Leg Flight**
   - Once the swing foot leaves the floor, the stance hip abductor (`frontal plane`) and knee extensor must carry `100%` of body weight while the pelvis tips toward the swing side.
   - If the stance hip doesn't shift/bias laterally before liftoff (or hits its finite `forceLimit`), the pelvis drops downward too fast, causing the swing foot to stub the ground early or land sideways.
3. **Missing Touchdown → Double-Support Braking Transition**
   - Swing-phase drives are compliant/forward-oriented. If the controller stays in swing pose for even `50–100 ms` past contact (instead of switching immediately on vertical GRF / foot contact), the landing knee buckles or the ankle bounces off the floor before braking torque engages.
4. **Swing-Foot Pitch / Heel-Toe Orientation & Bounce**
   - Landing toe-down or heel-heavy with non-zero floor restitution injects an instantaneous destabilizing pitch moment that finite ankle drives cannot arrest. Check landing foot pitch relative to world horizontal (`~0°` flat-foot target for first stable baseline) and `bounciness = 0`.
5. **No Post-Touchdown CoM Braking / Weight-Transfer Target**
   - After contact, if the controller snaps straight back to symmetric neutral standing targets while `v_CoM` is still large, the rear leg pushes off improperly or the new front knee fails to absorb kinetic energy (needs a brief damped **weight-acceptance** phase with slightly bent knee stiffness + gradual CoM target transfer to the midpoint of the new support polygon).

---

## 3. Data Needed to Diagnose Your Exact Failure
Paste `HUMAN002-EXECUTION.md` (or just the stepping trial section) and include if available:
- Push impulse (`N·s` or force × duration) that triggers stepping
- `CoM` position & velocity (`x, z`) at step trigger, liftoff, and touchdown
- Target landing foot position vs actual touchdown position (relative to `XCoM`)
- Swing duration, foot clearance peak, and whether failure happens **before**, **at**, or **after** touchdown
- Unity `fixedDeltaTime`, `solverIterations`, and hip/knee/ankle `forceLimit` values
