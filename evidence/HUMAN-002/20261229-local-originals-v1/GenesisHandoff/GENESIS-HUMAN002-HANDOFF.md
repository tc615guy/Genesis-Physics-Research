# GENESIS HUMAN-002 scientific evidence handoff

This package contains existing local runtime evidence and code snapshots. No controller changes, Unity runs, acceptance-threshold changes or cloud jobs were performed during collection. Original reports/telemetry are copied byte-for-byte. This is an evidence handoff, not a new validation or a claim that stepping succeeds.

## Independent review entrypoints

- `Evidence/HUMAN002-EXECUTION.md`: full original execution report, also reproduced below.
- `Evidence/`: all five historical/final telemetry datasets, Editor log, WebGL build log, browser console and screenshots. Successful stance runs and failed step runs retained.
- `Source/`: complete current controller, reference body builder, scene with serialized settings, Editor runner/build entrypoint, WebGL telemetry bridge, browser driver and project configuration snapshots. Read source without Unity.
- `Configuration/`: settings/provenance and measurement-availability inventory.
- `SteppingExperiments/`: ten extracted trials (corrective-step and excessive-shove for each of five datasets), raw recorded trial JSON, configured inputs, explicit missing measurements, CSV time series and bracketed sample contact transitions.
- `all-trials-summary.json`: all 30 trials, including successful and unsuccessful outcomes.
- `BrowserBuild/`: actual existing built HUMAN-002 player. Serve with `python -m http.server 8082 --directory BrowserBuild` from package root, then open http://localhost:8082. This reruns the final build; it does not replay historical trials or overwrite archived evidence. Browser build already includes export button. Independent source rebuild requires Unity 6000.7.1f1 and built-in modules in copied manifest.
- `MANIFEST-SHA256.json`: integrity hashes of every package file except the manifest itself. `source-preservation.json` compares input hashes before/after collection.
- `verify_genesis_handoff.py`: run `python verify_genesis_handoff.py` from the package to check file hashes and extracted trials against originals, without Unity or third-party dependencies. It verifies packaging, not scientific acceptance.

## Evidence interpretation

Final Editor and Chrome agree on five engineering scenario gates passing and corrective-step recovery failing. Excessive-shove PASS means the body fell as expected; it does not mean successful recovery. Passive PASS is a transition flag check, not a physiological validation. Initial run gate labels are retained despite a known broken contact listener. Never treat that run's zero-contact trace as physical support evidence.

Current controller source is not a historical source snapshot for 18 Ns or 45 Ns runs. Historical impulse values have report/history provenance only, not per-run input logging. Historical exact gains, knee conventions and triggers cannot be certified from telemetry alone. Final source/scene and build are available, but no source hash was embedded by the original runtime. Do not claim cryptographically proven build-to-source lineage.

The first saved sample is measured at approximately 1/120 s and is included per trial. Configuration declares the neutral 75 kg reference initialized at pelvis (0,1.052,0), zero initial velocity, flat floor at y=0, friction 0.8 and gravity (0,-9.80665,0). Exact geometry, segment masses, anchors and collider construction are in the reference builder. No initial joint-state dump exists.

## Requested measurements: recorded versus missing

- **COM_position_and_velocity**: RECORDED: actual samples, about 20 Hz, before applying that step's joint drive targets.
- **XCoM**: NOT EXPORTED at runtime. Derived separately from recorded COM/velocity using source formula; no fabricated observations.
- **support_polygon_vertices**: MISSING: scalar margin alone cannot reconstruct the polygon.
- **foot_contact_history**: RECORDED: sampled leftContact/rightContact booleans, with 2.1 fixed-step contact retention; no force or load distribution.
- **planned_foot_placement**: MISSING: stepOrigin, stepTarget and chosen swing side were not serialized.
- **actual_foot_placement_and_trajectory**: MISSING: no per-foot coordinates or velocities.
- **swing_clearance**: AGGREGATE ONLY in final Editor/Chrome: maxSwingClearance; older runs lack it. Foot-center height above step-start foot center, not minimum sole-ground clearance.
- **liftoff_touchdown_events**: MISSING exact events. Sampled contact changes exported as time brackets only; not accepted as physical liftoff/touchdown.
- **stance_leg_and_pelvis_orientation**: MISSING time series. Pelvis height and max relative joint angle aggregate only.
- **joint_drive_targets_stiffness_damping_limits**: MISSING runtime per-joint histories. Current configured values and exact target/activation code included.
- **actuator_torque**: RECORDED aggregate model estimate of maximum absolute drive torque per sampled tick, plus trial maximum. Not actual measured actuator torque; no per-joint trace.
- **mechanical_work**: RECORDED accumulated estimated positive drive work; negative work and metabolism absent. Kinetic energy sampled.
- **controller_state_transitions**: MISSING timestamps/state history. Trial name, attemptedSteps and landedSteps totals retained; landedSteps sampled. Trigger/timeout logic in source.
- **physics_settings**: CONFIGURATION evidence from source/scene; runtime metadata contains platform and Unity version but not settings.
- **impulse**: CONFIGURED input evidenced by current source or historical report; realized input not measured.

Derived CSV XCoM uses only recorded values: XCoM_x = COM_x + velocity_x / sqrt(9.80665 / max(0.25, COM_y)); likewise Z. This reproduces the controller formula algebraically with Python floating-point precision. It is explicitly a post-hoc derived series, not the exact float32 runtime capturePoint observation. No missing polygon, target, joint motion or event was inferred. No interpolation between recorded samples. Contact-change intervals are bounded by two sample times and can miss intermediate changes; they are not true liftoff/touchdown events.

The runtime stores margin=-1 when the contact hull has fewer than three vertices. That sentinel must not be interpreted as a measured one-meter instability. Contact flags retain support for 2.1 fixed timesteps (~17.5 ms). contactFraction is fraction of simulation steps with either foot supported, not per-foot load or load-transfer quality. maxSwingClearance is a trial-wide maximum of swing-foot-center vertical displacement relative to step-start height; it is not minimum sole clearance or a trajectory. Older datasets have no clearance field and are left null.

Global solver defaults are set by reference Start (12 position/4 velocity); each articulation overrides them to 24/12. Timestep 1/120 s; samples scheduled every 0.05 s with actual sample times preserved. Settings are source evidence, not an exported runtime settings snapshot. All current drive base settings and dynamic target/activation equations are included. Reduced coordinates use radians; drive target angles are degrees. Torque/work are aggregate clamped-PD estimates, not direct actuator measurements.

## Review leads from code inspection (hypotheses, not experimentally established causes)

1. Step initiation does not first require verified stance-leg load transfer. Foot-contact booleans alone cannot establish load readiness.
2. Stance foot/COM target remains the global (shift,0,0.01) reference rather than being recentered under the stance foot during swing.
3. Swing side is selected by capturePoint.x sign, without measured load distribution or swing-side feasibility. The perturbation is along +Z.
4. The IK branch uses sagittal two-link geometry and a lateral proportional target, without a logged contact-aware landing controller or force/load feedback.
5. Landing counter uses a trial-wide maximum clearance and restored contact/position thresholds. It does not enforce explicit liftoff then touchdown event ordering or load acceptance. Timeout and attempted-step counts are not timestamped.
6. Joint work/targets are not logged per joint, so controller saturation timing and energy injection location cannot be recovered from current aggregates. Estimated work is integrated at 120 Hz, not reconstructed from 20 Hz samples.

These observations identify what GENESIS can inspect and what would need an explicitly authorized future instrumented run. This phase does not implement any proposed changes.

## Outcomes retained from actual execution

| Dataset | Scenario | Recorded gate | Attempts / landings | Min pelvis m | Max clearance m |
|---|---|---|---|---|---|
| human002-editor-initial.json | Level stance | PASS | 0 / 0 | 1.0497 | MISSING |
| human002-editor-initial.json | Weight shift | PASS | 0 / 0 | 1.0495 | MISSING |
| human002-editor-initial.json | Gentle push | PASS | 0 / 0 | 1.0496 | MISSING |
| human002-editor-initial.json | Corrective step | FAIL | 0 / 0 | 1.0461 | MISSING |
| human002-editor-initial.json | Unrecoverable shove | PASS | 0 / 0 | 0.1243 | MISSING |
| human002-editor-initial.json | Passive transition | PASS | 0 / 0 | 0.2749 | MISSING |
| human002-editor-contact-fixed.json | Level stance | PASS | 0 / 0 | 1.0468 | MISSING |
| human002-editor-contact-fixed.json | Weight shift | PASS | 0 / 0 | 1.0468 | MISSING |
| human002-editor-contact-fixed.json | Gentle push | PASS | 0 / 0 | 1.0466 | MISSING |
| human002-editor-contact-fixed.json | Corrective step | FAIL | 0 / 0 | 1.0383 | MISSING |
| human002-editor-contact-fixed.json | Unrecoverable shove | PASS | 1 / 0 | 0.1076 | MISSING |
| human002-editor-contact-fixed.json | Passive transition | PASS | 0 / 0 | 0.2249 | MISSING |
| human002-editor-45Ns.json | Level stance | PASS | 0 / 0 | 1.0470 | MISSING |
| human002-editor-45Ns.json | Weight shift | PASS | 0 / 0 | 1.0469 | MISSING |
| human002-editor-45Ns.json | Gentle push | PASS | 0 / 0 | 1.0469 | MISSING |
| human002-editor-45Ns.json | Corrective step | FAIL | 1 / 0 | 0.1147 | MISSING |
| human002-editor-45Ns.json | Unrecoverable shove | PASS | 1 / 0 | 0.1353 | MISSING |
| human002-editor-45Ns.json | Passive transition | PASS | 0 / 0 | 0.2069 | MISSING |
| human002-editor.json | Level stance | PASS | 0 / 0 | 1.0470 | 0.0000 |
| human002-editor.json | Weight shift | PASS | 0 / 0 | 1.0469 | 0.0000 |
| human002-editor.json | Gentle push | PASS | 0 / 0 | 1.0469 | 0.0000 |
| human002-editor.json | Corrective step | FAIL | 1 / 0 | 0.1224 | 0.1095 |
| human002-editor.json | Unrecoverable shove | PASS | 1 / 0 | 0.1233 | 0.1154 |
| human002-editor.json | Passive transition | PASS | 0 / 0 | 0.2069 | 0.0000 |
| human002-chrome.json | Level stance | PASS | 0 / 0 | 1.0470 | 0.0000 |
| human002-chrome.json | Weight shift | PASS | 0 / 0 | 1.0469 | 0.0000 |
| human002-chrome.json | Gentle push | PASS | 0 / 0 | 1.0469 | 0.0000 |
| human002-chrome.json | Corrective step | FAIL | 1 / 0 | 0.1236 | 0.1095 |
| human002-chrome.json | Unrecoverable shove | PASS | 1 / 0 | 0.1018 | 0.0982 |
| human002-chrome.json | Passive transition | PASS | 0 / 0 | 0.2044 | 0.0000 |

## Original full HUMAN002-EXECUTION.md (verbatim text)

# HUMAN-002 local balance controller

## Implementation and scope

New runtime `Human002Balance.cs`, Editor entrypoints `Human002Build.cs`, scene `HUMAN002_BalanceLab.unity`; HUMAN-001 original code and telemetry preserved. No scientific acceptance thresholds changed; these are separately defined controller engineering scenarios. No cloud calls or credits.

Reference geometry/masses reused from HUMAN-001 builder, with corrected explicit joint freedoms/anchor frames, unit body scale and adjacent self-collision exclusion. HUMAN-002 knee flexion uses positive X (0..135 degrees) to bend the distal leg backward; original diagnostic convention is preserved unchanged. Neutral-pose initialization is a controlled experiment reset, never a runtime recovery snap.

No root immobilization, frozen bodies, pelvis pinning, support forces or body position setters in feedback. Only articulation angular drives produce muscle action. External AddForce calls are the controlled test impulses on the thorax. Gravity and contact supply all support. Linear drag zero; angular drag 0.02.

Controller uses actual mass-weighted COM/velocity, collision-callback foot contact points, convex support hull, signed capture-point margin, ankle torque targets converted into finite drive targets, hip/torso posture strategies, velocity-driven arm counterbalance, dynamic activation and knee/hip inverse kinematics for swing-foot targets. All drive properties and principal feedback settings exposed in Inspector. Ankle cap 100 Nm, leg cap 220 Nm, torso cap 150 Nm. These are engineering settings, not validated physiological coefficients.

Foot contact listeners must attach to ArticulationBody objects, not child collider objects; initial run returned zero contact due to incorrect placement. Fixed; initial data retained (`human002-editor-initial.json`). Contact-fixed and 45 Ns runs also retained separately. Initially 18 Ns recovered without stepping; 45 Ns generated a failed step. Final explicit corrective-step trial uses 25 Ns with an earlier capture-margin trigger. This is a versioned test configuration change, not a modification to GENESIS scientific thresholds.

## Protocol and measurements

Six trials, 7 seconds each, reset between trials. Level standing; sinusoidal requested lateral weight shift of 2.5 cm; 3 Ns gentle thorax impulse at 2 seconds; 25 Ns corrective-step test; 110 Ns excessive shove; zero drive torque/stiffness/damping from 3 seconds in passive-transition test. Fixed timestep 1/120 s.

Samples at 20 Hz record COM/velocity, capture margin, pelvis height, foot contact, kinetic energy (linear plus principal-axis rotational), estimated positive actuator work and estimated maximum drive torque. Per-trial records include maximum relative joint angle and step attempts/landings/clearance. Torque is clamped PD-model estimate, NOT directly measured solver actuator torque; positive work is mechanical work estimate, NOT metabolism. No physiological energy-use claim.

Recovery requires final pelvis >0.8 m and COM speed <0.3 m/s; stance trials additionally require >5 seconds upright. Step trial additionally requires verified landing: measured foot clearance >2.5 cm, displacement >2.5 cm and restored contact. Excessive-shove result passes only if subject loses upright posture. Passive result checks transition request; trajectory confirms collapse. These gates are local engineering tests, not anatomical certification.

## Actual Editor results

Unity 6000.7.1f1; real Play Mode suite completed. `human002-editor.json` and `human002-editor.log`.

Level stance PASS, weight shift PASS, gentle push PASS: minimum pelvis ~1.047 m and ~99.9% supported samples. Corrective step FAIL: one attempt, measured swing clearance 0.109 m, zero accepted landings, final pelvis ~0.145 m. Excessive shove PASS for natural failure: one attempted step, final pelvis ~0.148 m. Passive transition PASS for disabling drives and collapsing: final pelvis ~0.209 m. Five scenario gates pass; sustained corrective stepping/recovery remains unresolved.

Missing: robust single-leg load transfer before lift, contact-aware step landing and follow-through, longer-duration standing tests, varying surfaces, physiological calibration, direct actuator torque measurement, active-experiment render profiling. Controller is a working balance prototype; not complete human neuromuscular control. No claim of successful corrective stepping.

## Browser

WebGL build SUCCEEDED (`human002-webgl-build.log`). Chrome headless SwiftShader actually ran all six scenarios and exported `WebGLPlayer` telemetry to `human002-chrome.json`; browser console `human002-chrome-console.json`; final screenshot `human002-chrome.png` visually inspected. Five scenario gates PASS; corrective-step recovery FAIL, consistent with Editor. No ERROR/Exception console matches. No phone or hardware-accelerated performance claim.

Chrome stance minimum height 1.047 m, 99.9% support; maximum relative joint angle 4.41 degrees, maximum estimated joint torque 37.27 Nm, estimated positive work 5.13 J over 7 s. Weight-shift work 6.74 J; gentle-push work 6.02 J. Step trial: ~11 cm clearance, zero successful landings, collapses. Passive final estimated drive torque exactly 0 Nm and maximum observed knee flexion ~135 degrees. No sustained-step recovery claim.

Local URL http://localhost:8082 while server runs; output `Builds/HUMAN002/`. Original HUMAN-001 runtime hash CA68F0DEBA7BD212BBD720B6D83E16B815D75DEAC87800592B58128C5C808997 and original Editor telemetry hash CB86B0AD104B80F7B286EC946F9C64699CB067BD403545ED00C2B07CE08BBA19 remained unchanged after this work. Production WebGL settings restored after isolated build.
