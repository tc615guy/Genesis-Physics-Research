# HUMAN-002C executor diagnostic note — Issue #1

Pinned analyzer v0.2.0 result: **A_BEFORE_SWING_LIFTOFF**. All three runs match archived baseline: **True**.

Actual local Unity Editor traces; no synthetic fixtures or paid compute. Each run includes 841 frames at configured 1/120 s. All controller behavior statements are identical after removing observational hooks; no gains, force inputs, initial conditions, solver settings or acceptance criteria modified.

## Timeline from unchanged analyzer

| Run | Trigger s | Liftoff s | Touchdown s | Balance loss s | Classification |
|---|---|---|---|---|---|
| human002c_run1.json | 2.01666522026062 | None | None | 2.7750086784362793 | A_BEFORE_SWING_LIFTOFF |
| human002c_run2.json | 2.01666522026062 | None | None | 2.7750086784362793 | A_BEFORE_SWING_LIFTOFF |
| human002c_run3.json | 2.01666522026062 | None | None | 2.7750086784362793 | A_BEFORE_SWING_LIFTOFF |

## Observation timing, limitations and review boundaries

Frame state is sampled after controller computations/drive writes but before the next PhysX simulation step. COM, XCoM and hull are the values used by that controller tick; body transforms/velocities are pre-solve; drive parameters are newly commanded. Foot probes read collision callbacks from the immediately preceding simulation window and are cleared at the end of the observation call, following the kit. Event times are observation times, not continuous contact times.

The pinned probe reports all contacts on the foot body, not floor-only contact. No per-contact surface identities or per-contact force distribution are available. First analyzer phase should be independently checked against raw foot positions, impulses and polygon, not treated as a clinical/scientific cause proof. Analyzer derives its ordering from frames rather than adapter event names.

STEP_ENDED marks controller completion/timeout without a dedicated TIMEOUT label; reason is not inferred as a new measurement. Repeated raw contact edges after falling can appear in adapter events; use the first ordered frame events reported by the original analyzer. Controller FALL annotation uses true world-up tilt; pinned analyzer uses the original Euler-angle convention. Both are observational labels; thresholds unchanged.

Recorder maxSwingClearance includes the persisted selected foot after step completion, while baseline controller tracks clearance during active swing only. Here all three observed maxima match baseline; this is documented rather than silently changing the kit schema. Foot-center height is not minimum sole-ground clearance.

Direct solver actuator torque, metabolic cost, per-subcontact load, stance-leg world pose and exact substep contact times remain unavailable. All joint axes are exported as name:axis entries; torque and saturation are clamped-PD estimates from the frozen kit.

Raw JSON/CSV are unchanged (including UTF-8 BOM from the original recorder). The pinned analyzer utf-8 reader rejects BOM; a separate analysis-only BOM-stripped duplicate was used. Recreate that duplicate with Python read_text(encoding="utf-8-sig") / write_text(encoding="utf-8"). PROVENANCE.json records both hashes. No raw trace modification or threshold change.

No Chrome rerun: protocol requests it only for Editor divergence or a necessary platform comparison. Editor equivalence holds in all three repeats; archived WebGL data remains in the separate archive PR. Keep Issue #1 open for independent GENESIS review.

Baseline equivalence supports this instrumentation run under the registered summary tolerances; it does not establish equality of every trajectory sample or eliminate all instrumentation effects. Scientific outcome and queue submission status are separate.