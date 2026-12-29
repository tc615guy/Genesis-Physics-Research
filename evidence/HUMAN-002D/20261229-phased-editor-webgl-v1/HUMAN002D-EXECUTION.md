# HUMAN-002D phased execution and independent review request

**Experimental; corrective recovery is not solved. No promotion or merge requested without independent review.**

## Scientific history preserved

GENESIS overturned the old A_BEFORE_SWING_LIFTOFF label. The two original completed review files are included byte-for-byte from research commit 853759192e64769fbbdb0db9e98635d815fc5237. HUMAN-001/002/002C and all original acceptance criteria/results remain unchanged. The prior analyzer output is not rewritten. New measurements and proposed controller corrections are separate experiments.

## Measured comparisons

| Run | Scenario | Original gate | Ordered step/recovery annotation | Attempts/landings | Min pelvis m |
|---|---|---|---|---|---|
| 20261229-phase1-v4 | Corrective step | FAIL | FAIL | 1/0 | 0.1224 |
| 20261229-phase1-v4 | Gentle push | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase1-v4 | Level stance | PASS | PASS | 0/0 | 1.0470 |
| 20261229-phase1-v4 | Passive transition | PASS | PASS | 0/0 | 0.2069 |
| 20261229-phase1-v4 | Unrecoverable shove | PASS | PASS | 1/0 | 0.1233 |
| 20261229-phase1-v4 | Weight shift | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase2-v2 | Corrective step | FAIL | FAIL | 1/0 | 0.1049 |
| 20261229-phase2-v2 | Gentle push | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase2-v2 | Level stance | PASS | PASS | 0/0 | 1.0470 |
| 20261229-phase2-v2 | Passive transition | PASS | PASS | 0/0 | 0.2069 |
| 20261229-phase2-v2 | Unrecoverable shove | PASS | PASS | 1/0 | 0.1171 |
| 20261229-phase2-v2 | Voluntary left | PASS | FAIL | 1/0 | 1.0370 |
| 20261229-phase2-v2 | Voluntary right | PASS | FAIL | 1/0 | 1.0364 |
| 20261229-phase2-v2 | Weight shift | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase3-v1 | Corrective step | FAIL | FAIL | 1/0 | 0.1012 |
| 20261229-phase3-v1 | Gentle push | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase3-v1 | Level stance | PASS | PASS | 0/0 | 1.0470 |
| 20261229-phase3-v1 | Passive transition | PASS | PASS | 0/0 | 0.2069 |
| 20261229-phase3-v1 | Unrecoverable shove | PASS | PASS | 1/1 | 0.1329 |
| 20261229-phase3-v1 | Voluntary left | FAIL | FAIL | 2/2 | 0.1640 |
| 20261229-phase3-v1 | Voluntary right | FAIL | FAIL | 2/2 | 0.1298 |
| 20261229-phase3-v1 | Weight shift | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase4-v5 | Corrective step | FAIL | FAIL | 2/2 | 0.1461 |
| 20261229-phase4-v5 | Gentle push | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase4-v5 | Level stance | PASS | PASS | 0/0 | 1.0470 |
| 20261229-phase4-v5 | Passive transition | PASS | PASS | 0/0 | 0.2069 |
| 20261229-phase4-v5 | Unrecoverable shove | PASS | PASS | 0/0 | 0.1169 |
| 20261229-phase4-v5 | Voluntary left | PASS | PASS | 2/2 | 1.0248 |
| 20261229-phase4-v5 | Voluntary right | PASS | PASS | 2/2 | 1.0246 |
| 20261229-phase4-v5 | Weight shift | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase5-r1 | Corrective step | FAIL | FAIL | 1/1 | 0.1112 |
| 20261229-phase5-r1 | Gentle push | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase5-r1 | Level stance | PASS | PASS | 0/0 | 1.0470 |
| 20261229-phase5-r1 | Passive transition | PASS | PASS | 0/0 | 0.2069 |
| 20261229-phase5-r1 | Unrecoverable shove | PASS | PASS | 0/0 | 0.1169 |
| 20261229-phase5-r1 | Voluntary left | FAIL | FAIL | 1/1 | 0.1261 |
| 20261229-phase5-r1 | Voluntary right | FAIL | FAIL | 1/1 | 0.1672 |
| 20261229-phase5-r1 | Weight shift | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase5-v2-r1 | Corrective step | FAIL | FAIL | 1/0 | 0.1270 |
| 20261229-phase5-v2-r1 | Gentle push | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase5-v2-r1 | Level stance | PASS | PASS | 0/0 | 1.0470 |
| 20261229-phase5-v2-r1 | Passive transition | PASS | PASS | 0/0 | 0.2069 |
| 20261229-phase5-v2-r1 | Unrecoverable shove | PASS | PASS | 0/0 | 0.1169 |
| 20261229-phase5-v2-r1 | Voluntary left | FAIL | FAIL | 1/0 | 0.1016 |
| 20261229-phase5-v2-r1 | Voluntary right | FAIL | FAIL | 1/0 | 0.1028 |
| 20261229-phase5-v2-r1 | Weight shift | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase5-v2-r2 | Corrective step | FAIL | FAIL | 1/0 | 0.1270 |
| 20261229-phase5-v2-r2 | Gentle push | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase5-v2-r2 | Level stance | PASS | PASS | 0/0 | 1.0470 |
| 20261229-phase5-v2-r2 | Passive transition | PASS | PASS | 0/0 | 0.2069 |
| 20261229-phase5-v2-r2 | Unrecoverable shove | PASS | PASS | 0/0 | 0.1169 |
| 20261229-phase5-v2-r2 | Voluntary left | FAIL | FAIL | 1/0 | 0.1016 |
| 20261229-phase5-v2-r2 | Voluntary right | FAIL | FAIL | 1/0 | 0.1028 |
| 20261229-phase5-v2-r2 | Weight shift | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase5-v2-r3 | Corrective step | FAIL | FAIL | 1/0 | 0.1270 |
| 20261229-phase5-v2-r3 | Gentle push | PASS | PASS | 0/0 | 1.0469 |
| 20261229-phase5-v2-r3 | Level stance | PASS | PASS | 0/0 | 1.0470 |
| 20261229-phase5-v2-r3 | Passive transition | PASS | PASS | 0/0 | 0.2069 |
| 20261229-phase5-v2-r3 | Unrecoverable shove | PASS | PASS | 0/0 | 0.1169 |
| 20261229-phase5-v2-r3 | Voluntary left | FAIL | FAIL | 1/0 | 0.1016 |
| 20261229-phase5-v2-r3 | Voluntary right | FAIL | FAIL | 1/0 | 0.1028 |
| 20261229-phase5-v2-r3 | Weight shift | PASS | PASS | 0/0 | 1.0469 |
| 20261229-webgl-phase5 | Corrective step | FAIL | FAIL | 1/0 | 0.1250 |
| 20261229-webgl-phase5 | Gentle push | PASS | PASS | 0/0 | 1.0469 |
| 20261229-webgl-phase5 | Level stance | PASS | PASS | 0/0 | 1.0470 |
| 20261229-webgl-phase5 | Passive transition | PASS | PASS | 0/0 | 0.2044 |
| 20261229-webgl-phase5 | Unrecoverable shove | PASS | PASS | 0/0 | 0.1214 |
| 20261229-webgl-phase5 | Voluntary left | FAIL | FAIL | 1/0 | 0.1088 |
| 20261229-webgl-phase5 | Voluntary right | FAIL | FAIL | 1/0 | 0.1638 |
| 20261229-webgl-phase5 | Weight shift | PASS | PASS | 0/0 | 1.0469 |

All successful and failed superseded runs are in REGRESSION-RESULTS.json and Runs/, not omitted from the evidence. Raw traces include every joint-axis drive, measured pose/velocity, per-contact collider/body identity, normal/separation/impulse, foot sole/toe/heel geometry, planned targets, controller state, COM/XCoM, original support hull and work estimates. Contacts reflect the previous PhysX callback window; drive values are the new commands before the next solve.

## Interpretation and unresolved limitations

Phase 1 reproduces the original failure summary exactly. Finalized measurement records liftoff at ~2.433 s, floor touchdown at ~2.683 s, then balance loss at ~2.775 s. Floor manifolds alone do not establish load. Per-contact impulse/separation partitions speculative contact and self-collision. Both nominal sole-bottom corners and an independently derived whole eight-corner foot minimum are available.

Phase 2 separates targets geometrically without disabling foot collision, but does not recover stepping. Phase 3 separates swing ankle commands and obtains physical landings, but sustained recovery still fails. Phase 4 versions preserve improvements and regressions: v1/v5 support measured voluntary stepping/recovery; preparation under the 25 Ns disturbance remained difficult. v4/v5 introduce a separately documented dynamic-support readiness policy while keeping the 65% load criterion and original outcome gates unchanged. Phase 5 introduces genuine-floor touchdown, finite landing flexion, load sharing and weight acceptance; measured regressions are retained. Do not interpret source completion or a landing counter as successful sustained recovery.

Read Methods/PHASE-PROTOCOL.md and per-run snapshots to distinguish changes. Original upright-only PASS labels in voluntary trials can be false positives for stepping; the new ordered-event annotation is a separate stricter diagnostic, not a rewrite of archived acceptance criteria. No stiffness/torque cap increase, frozen body, pelvis pin or hidden stabilizing force is introduced. Controlled external thorax impulses remain explicit test inputs.

The original legacy controller hull is still recorded and used in its trigger; new accepted floor contacts are recorded individually and can reconstruct a filtered hull. This residual input is disclosed. Direct actuator torque, metabolic work and physiological validity are unavailable; torque/work are clamped-PD estimates. LIFTOFF is an observed clearance/contact criterion at fixed-step resolution, not an exact continuous-time departure. If a foot is already airborne when a new step is requested, inspect the raw previous frames rather than assuming the new label is a fresh physical liftoff.

The build and final browser evidence are included only as measured files, never inferred from compilation. Chrome uses software SwiftShader; no phone/hardware-performance claim. Large WebGL binaries are excluded from GitHub; the local build and command remain available for execution.

## Reproducibility, integrity and source

Each run is selected by explicit -h2dPhase and a unique -h2dRun. Snapshots are captured before execution. Run command: powershell -File Tools/HUMAN-002D/run_phase.ps1 -Phase N -RunId <unique-id>. No automatic polling service or cloud jobs installed. All traces are compressed originals: SHA256-MANIFEST.json validates uploaded bytes; RAW-TRACE-SHA256.json validates decompressed original JSON. Logs are labeled redacted derivatives; original logs remain local. INPUT-PRESERVATION.json verifies original raw trace bytes remained unchanged during collection.

## Requested independent GENESIS review

Review contact-event validity, dynamic support readiness, target reach/foot overlap, swing-ankle tracking, stance load transfer, touchdown timing, and why Phase-5 finite landing approach regresses the better voluntary result. Do not accept corrective stepping as successful while its measured recovery gates fail. Request new evidence rather than relaxing thresholds. Cloud spending: USD 0.

## Review exchange and reproduction note

Independent review request: https://github.com/tc615guy/Genesis-Physics-Research/issues/5 . The original completed PR4 review files are included unchanged and are already published at research commit 8537591. Their historical posting metadata is intentionally unmodified.

Source dependencies include the exact reference builder, WebGL telemetry bridge and current production bootstrap for inspection; the separate integration patch shows the minimal diagnostic exclusion. No large build binaries or Unity caches are uploaded. Use Methods/verify_upload.py --root <research-checkout> to verify both transferred files and decompressed original traces.
