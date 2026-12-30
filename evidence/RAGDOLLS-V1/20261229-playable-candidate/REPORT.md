# Ragdolls V1 playable candidate

The isolated scene opens at http://127.0.0.1:8086/ after serving Builds/RagdollsV1. Open Assets/RagdollsV1/PlayableV1.unity for the Editor scene. Original research exports are already on Genesis Physics Research main at fef5bb504db643341e7e2522a08f10ec3acac1ed. The input manifest covers 38 blobs including the PR #11 review, updated queue and experiment request, reconciled XML and JSON, stature script, convergence experiments and readiness plan.

## Workshop

Grab and drag a foam block, rubber ball, or wood block to lift it. Tap the figure to nudge it with a bounded impulse. Press mode lets the pointer hold a local deformation probe without injecting a force. The three props also affect panel compression on contact. Drag empty space or choose Orbit to move the camera and use scroll, pinch, or the zoom buttons for distance. The options panel contains gravity, grip, telemetry, deformation, and a limp control. Replay draws the last eight simulated seconds of the body and props on copies of their renderers at half speed. It pauses the live state and returns to it when replay ends. Replay currently captures rigid transforms and omits the deformation field. Camera orbit is limited to the room’s front opening to retain visibility.

The scene reuses the existing room shell, materials and interior. The V1 scene opts into a small deterministic prop set. The original live scene continues to use its existing prop set. A Unity scene exclusion prevents the original rig and UI from auto-instantiating inside V1. This is a standalone local build.

## Reconciled anatomy

The scene uses the original reconciled MJCF as its input rather than scaling the old proxy. Each Unity link uses the authored box center, orientation conversion, local pivot and mass. Inertia comes from all three box dimensions and mass. The XML actuator map defines the original force limits. The Unity joints use one or three angular axes to match the supplied coordinate count. The collision proxies are boxes with adjacent-link exclusions. A 2 mm initial foot clearance seeds the contact solver without changing the height of the rig. The reconstruction reproduced the original XML byte for byte. The independently regenerated JSON differed only in path separators.

The temporary exterior is one skinned mesh fitted to the measured boxes with one atlas. Bind matrices are evaluated against the physical pivots. The two 90° tests rotate the skinning transform numerically about the actual anchor. They measure mesh-to-pivot alignment, not live collision clearance during an extreme pose. Eight strictly one-way normal spring/Maxwell panels read link pose and velocity. A CPU vertex buffer applies visible regional displacement with 2× visual amplification. Physics and probes use the unamplified result. Continuous production skin and QA-approved PBR maps remain the mesh pilot dependency. [Mesh pilot readiness](Mesh/READINESS.md)

## Measured browser interaction

Chrome 159.0.8154.113 reported ANGLE on the laptop's AMD Radeon 860M through Direct3D11. The browser used hardware rendering with software raster fallback disabled. Measurements are browser frame intervals for draws detected at the WebGL command boundary. They include browser scheduling and are not GPU timer-query durations.

| GPU browser pass | Drawn samples | Median frame | p95 frame | Median draw commands |
| --- | ---: | ---: | ---: | ---: |
| Desktop workshop idle, 1360×880 | 171 | 16.7 ms | 16.8 ms | 11 |
| Desktop holding the probe, 1360×880 | 181 | 16.7 ms | 16.8 ms | 11 |
| Character-only camera layer | 121 | 16.7 ms | 16.8 ms | 4 |
| 402×874 CSS-pixel touch emulation | 119 | 16.7 ms | 16.8 ms | 11 |

All character-only frames issued four draw commands. The rendered character has 18,496 triangles including the overlays. Browser memory reported 45,982,929 bytes of JavaScript heap. Unity separately reported 27,465,390 allocated bytes and 74,317,824 reserved bytes. GPU VRAM was not measured.

The automated mouse drag lifted the foam block from 0.1250 m to 0.2995 m. Touch emulation lifted it from 0.1250 m to 0.2596 m. Both pointer modes exercised nudge, press and recovery. The desktop press showed a 3.243 mm compression sample 164 ms after the click, measured at the 250 ms telemetry polling interval. This sample bounds the observed interaction timing and is not a direct event-to-photon latency measure. The desktop run also exercised orbit, zoom, recentering, pausing, slow motion, replay, reset, gravity and surface friction.

Touch input ran on the desktop GPU using Chrome emulation. A USB device inventory found no attached iPhone or Android test device. Physical phone performance and Safari input remain unmeasured.

## Final Unity Editor and hardware WebGL regressions

The final build measured 1.750 m over the collider and skinned bounds, 75.000 kg, 16 links, and 37 rotational coordinates in both runtimes. The standing center of mass was 0.98528 m. Hip and knee skin-to-pivot errors in the numerical 90° anchor probes stayed below 6 nm. Project settings and Editor build settings retained their original file hashes.

| Scenario | Unity Editor | Chrome WebGL |
| --- | --- | --- |
| First three seconds of quiet stance | Pass, 2.718 mm drift | Pass, 2.724 mm drift |
| Seven-second level stance | Fail, minimum pelvis 0.466 m | Fail, minimum pelvis 0.471 m |
| Weight shift | Fail, minimum pelvis 0.474 m | Fail, minimum pelvis 0.441 m |
| Gentle push | Fail, minimum pelvis 0.618 m | Fail, minimum pelvis 0.618 m |
| Voluntary left step | Fail, zero liftoffs and landings | Fail, zero liftoffs and landings |
| Voluntary right step | Fail, zero liftoffs and landings | Fail, zero liftoffs and landings |
| Transition to passive collapse | Pass, minimum pelvis 0.168 m | Pass, minimum pelvis 0.199 m |

The longer stance, recovery and step tests still fail on the reconciled anatomy. These results belong to the isolated V1 controller. The prior research locomotion baseline remains unchanged.

All six deformation-on/off regression pairs had matching pose hashes within the Editor, and all six matched within WebGL. Regional fixture peak depth was 4.140–7.690 mm in the Editor and 4.144–7.682 mm in WebGL. The maximum release residual was 0.0781 mm in the Editor and 0.0100 mm in WebGL, both below the 0.1 mm release criterion. The maximum cross-platform peak difference was 7.22 µm, above the original 1 µm INT-05 tolerance. This cross-platform fixture result is separate from the within-platform skeleton parity tests.

A fresh hardware browser session exercised Press alone with zero recorded grabs and nudges. Telemetry reported 0.013 mm before pressing, 4.563 mm while pressed and 0.032 mm after release. The compression and recovery samples appeared 325 ms and 613 ms after the respective pointer events at the 250 ms telemetry sampling interval. Both browser runs recorded zero captured errors. [Derived regression output](validation.json) · [Isolated press trace](Runs/isolated-press/probe.json)

## Numerical research

The four selected r6 traces reproduced all C1–C5 review diagnostics. Candidate-r7 is a separate SciPy CPU implementation with an implicit inertial term, exact nonlinear material gradient, an active spherical contact set, a projected quasi-Newton direction, and Jacobi-preconditioned CG. The search tangent is formed at rest. Backtracking checks the actual nonlinear energy and rejects invalid elements. The 20, 24 and 32 grids add two or three explicit skin subdivisions. Traces report the signed energy balance and the two-sided fractional error. The six diagnostic cases exhausted the 60-iteration nonlinear limit before the 5 mm depth. The 200-step PCG guard applies per linear solve. The partial traces are retained. End-of-ramp residual, full relaxation, spatial convergence and repeat determinism remain unestablished for r7. The published thresholds remain 1% energy, 25% work, 10% relaxation, 5% spatial and 1e-4 residual.

The r7 work is independent of the playable scene. No cloud generation, RunPod workload or paid training was submitted. Actual cloud spend is USD 0.

## Reproduction

Run V1Build.Regression from Unity batch mode twice, each with its own V1_RESULT path and the second with -v1Off. V1Build.Web builds the isolated scene with its own RagdollsV1 template. Tools/RagdollsV1/run-unity.ps1 wraps these commands for Unity 6000.7.1f1. The build procedure restores the project settings file. Serve Builds/RagdollsV1 with a local HTTP server on loopback port 8086 and run browser.cjs with Playwright installed. summarize.py derives the cross-platform report from the Editor and Chrome outputs. The manifests cover original Git blob inputs, the local build and the published source and evidence. Filtered Unity logs retain original file hashes.
