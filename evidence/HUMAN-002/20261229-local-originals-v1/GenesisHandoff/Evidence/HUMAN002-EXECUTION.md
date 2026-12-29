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
