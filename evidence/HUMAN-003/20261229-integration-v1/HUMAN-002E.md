# HUMAN-002E · separate feasibility study

**No training and no policy transfer.** This study returns offline observations against EXP-HUMAN-002E-STUDY-001, issue #9. No HUMAN-003 money is assigned. Phase 4-v5 stays the leading experimental Unity controller. The approved training spend is USD 0.

## Local E0 smoke

[The two generated MJCFs and traces](../../EXP-HUMAN-002E-STUDY-001/20261229-local-v1/) contain no learned policy. Windows Application Control blocked the installed native MuJoCo plug-in. The official [MuJoCo WebAssembly bindings](https://github.com/google-deepmind/mujoco/tree/main/wasm) ran on CPU under Node instead. Both runs use 16 bodies, free root, 37 scalar joint drives, 120 Hz and 9.80665 m/s². The mass sums to 75.00000000000001 kg in the engine. Caps match the archived 100 Nm ankles, 220 Nm hips/knees, 150 Nm trunk and 35 Nm remaining drives. The specification supplies segment masses and reference lengths. The HUMAN-001 builder supplies box widths, thicknesses and attachment dimensions. The Phase 4-v5 source supplies hinge limits and drive settings. Three serial axes only approximate a spherical articulation. Contact, joint-stop, inertia and damping equivalence remain unverified.

| Observation | Result |
| --- | --- |
| Explicit PD, r1 | 46 non-monotonic time transitions in 840 logged rows. Last simulated time 0.100 s. Invalid as a sustained stance trial. |
| Implicit velocity feedback, r2 | Seven uninterrupted simulated seconds. Quiet PD fell to 0.08765 m minimum pelvis height. No cap violation. |
| Passive r2 with 0.5° initial tilt | Zero motor torque. Minimum pelvis 0.24804 m. Seven simulated seconds. |
| Rest box extent | 1.877 m from lowest foot to highest head, 127 mm above the specified 1.75 m stature. |

The measured extent follows the stacked dimensions. The declared metadata alone cannot establish physical height. Preserve body lengths and baseline dimensions until GENESIS resolves whether joint center offsets, overlapping segment proxies or a different anatomical convention should reconcile them. No hidden pose support or rescaling was added. The E0 PD smoke lacks active balance and does not reproduce Phase 4-v5. It cannot establish a Unity failure, a successful E0 parity test or a trained-controller result.

## Training and transfer

- [MJX-JAX or MJX-Warp](https://mujoco.readthedocs.io/en/stable/mjx.html) is the first candidate for throughput testing. MJCF loading worked in CPU WASM. Actual device compilation, GPU memory per parallel environment, observation agreement, solver variance and steps per second remain unknown. Do not assume PhysX equivalence.
- [Isaac Lab](https://github.com/isaac-sim/IsaacLab) offers a PhysX-based comparison. Contact and drive conventions still need measurement against Unity. Provisioning, GPU memory and startup would consume part of a small pilot. The environment was not installed. Warp or Newton remains an alternative if a runnable trainer with matching dynamics is available.
- Lock joint order, local axis signs, quaternion convention, SI units, observation normalization and action decimation in a versioned contract. An example uses a pelvis quaternion, three angular rates, 37 joint angles and velocities, two contact flags, two normal loads and a planar command. This gives 87 inputs. A 256/256/128 hidden network with 37 outputs needs 125,989 FP32 parameters including biases, or 503,956 bytes before framing. This exceeds a strict decimal 500 KB goal. Browser evaluation time is unmeasured.
- Compare identical held-out observations in the trainer and a pure C# evaluator before closing the loop. Bound target angles and torques at the existing joints. Only issue finite commands at 60 or 120 Hz with 120 Hz physics. No world-space stabilization or privileged observations. Evaluate without tuning after export in Editor and Chrome. Retain failed seeds and all logs, raw floor contacts, saturation, work, ordered events, angular momentum and fall outcomes.

## Regression requirements and cost

The imported regression table in e0-r2/feasibility.json is historical. Repeat level stance, weight shift, gentle push, 25 N·s corrective step, voluntary left and right, 110 N·s unrecoverable shove and passive transition. Preserve both upright and ordered step criteria. Separate a landing from sustained recovery. Count recovery fraction on a predeclared set of independent 25 N·s cases. Require at least 80% after zero-shot Unity transfer for E2 and report the denominator, seed design and confidence interval. No transferred trials are available.

E1 remains a separately proposed USD 2–5 pilot for 50–100 million environment steps. Cost is the quoted hourly rate times setup, compilation, training and evaluation seconds divided by 3,600 plus fees and storage. For illustration only, at USD 1/hour and 10 minutes of setup, 100 million steps need at least 5,748 steps/s to fit USD 5 with no other fees. Neither this rate nor throughput is measured. The two local 840-tick CPU tests are inadequate for a GPU cost forecast. Resolve parity first, then obtain a bounded live quote and explicit permission.
