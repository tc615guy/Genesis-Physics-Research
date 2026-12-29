# HUMAN-001 articulation audit

## Root cause confirmed in actual Unity execution

Every original nonroot body is SphericalJoint with LimitedMotion on X/Y/Z, but every drive has lowerLimit=upperLimit=0. Unity runtime logs confirmed x=0:0, y=0:0, z=0:0 on all 15 joints. Thus passive stiffness=0 still leaves a zero-width angular constraint: board-like motion is an implementation defect, not a valid passive-body result.

Original passive drives: stiffness 0, damping 0.5, forceLimit 500, target 0, targetVelocity 0. Standing stiffness varies by segment (spine 40, neck 15, shoulder 10, elbow 5, wrist 2, hip 60, knee 40, ankle 30); damping 20% of stiffness; same 500 cap. Zero-width limits dominate both states. Root immovable=false, gravity enabled, linear/angular damping 0.05. No root pinning found.

Anchor positions meet at original geometry boundaries. Runtime anchorRotation and parentAnchorRotation are both (0,0,0.70711,0.70711): 90 degrees about Z, not explicitly set by source. Diagnostic makes both frames explicit identity so local X is flexion axis. Bodies stay unit scale; geometry is a scaled child. Original adjacent colliders meet with small contact margins and can oppose joint constraints; diagnostic ignores only direct-parent collision pairs, preserving nonadjacent self collision and floor contact. Original continuous-speculative collision mode retained.

## Isolated correction

Original imported benchmark, source GENESIS files, old build and telemetry unchanged. New scene `Assets/HUMAN-001/Scenes/HUMAN001_ArticulationDiagnostic.unity` instantiates three separate reference bodies. Existing private reference builder is reused through reflection to preserve source geometry/masses without editing it. This adapter must be updated if GENESIS renames private members.

All modes have free roots. Passive: zero drive stiffness/damping/force cap; body drag retained. Relaxed: stiffness 8, damping 2, torque cap 12. Active: segment-specific gains based on existing project engineering calibration, velocity damping, zero pose targets with bent knee target and dynamic ankle lean/angular-velocity feedback. No translation snapping, gravity compensation or hidden support.

Explicit diagnostic freedoms: elbow/knee revolute, remaining joints spherical; 37 rotational coordinates. Engineering test limits: flexion -135..5 knee, -145..5 elbow, other X -45..45, Y -30..30, Z -45..45. These are intentionally diagnostic bounds, NOT GENESIS-approved anatomical constants. Relaxed settings and active strength exposed in Inspector. Original scientific acceptance thresholds unchanged.

One shared floor; controlled forearm impulse 1.5 Ns at 1 s and trunk impulse 8 Ns at 3 s. Actual joint travel measured throughout 8 s. Root speed includes gravity/contact contributions and must not be interpreted as an isolated transfer function.

## Editor execution and visual inspection

Unity 6000.7.1f1, graphics-enabled batch Editor execution. Actual camera captures `articulation-editor-0.png`, `-1.png`, `-2.png`; per-link data `articulation-editor.json`; full joint audit `articulation-editor.log`. Visually inspected intermediate capture: passive and relaxed collapse into different folded poses; active resists flexion but also loses balance. Independent motion examples: passive left forearm 27.6 degrees/right hand 70.9; relaxed left knee 46.0; active left forearm 3.2 and left knee 9.4. Root movable in all modes; no invalid root positions recorded. No anatomical realism validation claimed.

Screenshot capture required adding the Unity built-in imageconversion module. First graphics capture compilation failed without it; module enabled and rerun succeeded. Production bootstrap skips diagnostic scene to prevent production controllers changing gravity or adding another subject.

## Remaining limitation

Active posture feedback does NOT sustain upright balance under this sequence: final pelvis height ~0.127 m. Active upright balance remains FAIL/unresolved. Dynamic drives are demonstrated; successful balance recovery is not. No threshold changes or cloud credit spending. No clinical or anatomical calibration claims.

## Actual WebGL verification

Build succeeded (`articulation-webgl-build.log`); local output `Builds/HUMAN001_Diagnostic/`, served at http://localhost:8081. Chrome headless SwiftShader executed simulation and exported WebGLPlayer telemetry (`articulation-chrome.json`). Visually inspected `articulation-chrome-final.png`; intermediate captures `articulation-chrome-0.png` through `-2.png` also retained. Relative joint travel maxima: passive 66.16 degrees, relaxed 66.51 degrees, active 38.06 degrees. No invalid-position count in all three modes. Final pelvis heights 0.164 / 0.137 / 0.126 m confirm all fall under the sequence. Browser console captured separately; no matching ERROR/Exception entries. Software-rendered desktop testing does not establish phone behavior.

Original baseline telemetry untouched. No original scientific thresholds evaluated against these engineering mode tests because this is a separate diagnostic protocol. Root-speed measures are confounded by gravity/contact; formal isolated momentum-transfer validation remains outstanding. Active upright controller needs contact-aware ankle/hip feedback and support/stepping logic before this diagnostic meets the sustained-standing objective. Corrections deliberately confined to the diagnostic until reviewed; original benchmark retains its documented zero-range defect for reproducibility.
