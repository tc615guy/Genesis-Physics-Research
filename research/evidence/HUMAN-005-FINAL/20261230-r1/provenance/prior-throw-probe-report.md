# HUMAN-005 Mode B straightening and rebound

## Reproduction and measurements

The isolated WebGL probe opens the PR #15 workshop, including its existing room colliders, drag controller, corrected anatomical frames, passive torque model and joint limits. The scripted cases feed the workshop's ordinary pointer path at fixed-step boundaries. They start from a reset, settle for 1.4 s, then lift the right ankle or fold and extend the right ankle or left wrist before releasing. The direct-mouse runs use actual Chrome pointer events over the rendered ankle. The sweep uses 120, 240 and 480 Hz with the same physical coefficients. A is the archived original rig. The B-zero-elastic diagnostic control retains B's geometry, masses, inertia, limits and knee viscosity and cancels only the calibrated elastic torque pairs. This control exists only in the probe.

Each JSON trace stores the native positions and velocities for all 37 rotational coordinates. It also records left and right clinical hip, knee and ankle angles and rates, the translational and rotational kinetic energies of all bodies, gravitational and modeled elastic potential energy, held elastic torque and work, grab point and applied force, floor and self-contact impulses, and whole-body momentum. The coordinate map, masses, inertia and joint limits are in the trace header. Coordinates are in radians, velocities in radians per second, impulse in newton-seconds, and energy and work in joules. Frame `t` contains the resulting state and the forces and contacts for the elapsed interval `[t−dt, t]`. The pointer phase describes the command entering the next interval. Use the last applied-grab step in the trace to identify release.

Grab work is estimated from the actual world force sent to `AddForceAtPosition` and the measured displacement of the same material point through the interval. The trace also includes a trapezoidal wrench/velocity estimate. The two estimates can differ during rapid rotations and contact corrections. Analytical elastic storage and held-torque work are reported independently. Known damping terms and estimated contact work are kept as separate entries because they answer different questions. Contact callbacks report collision-pair impulses and sums of point-impulse magnitudes. Dotting the reported pair impulse with the estimated midpoint relative velocity gives a coarse contact-work estimate. The callbacks do not expose all tangential solver impulses or a separate native impulse for each hard angular stop. Near-limit decelerations in the summary are flags from observed position and velocity. They do not measure joint-limit work. [Unity collision-pair impulse](https://docs.unity3d.com/6000.0/Documentation/ScriptReference/Collision-impulse.html) · [Unity contact-point impulse](https://docs.unity3d.com/6000.0/Documentation/ScriptReference/ContactPoint-impulse.html)

The first capture, `Runs/chrome-r1`, is preserved. The accumulator read returned zero even while the rig was being dragged, so the first capture's grab impulse and work fields are unusable. The revised capture adds a build-only tap at the actual force application point. The settlement and contact data from the first capture remain available, including the failed grab measurement. [Unity force accumulator](https://docs.unity3d.com/kr/6000.0/ScriptReference/ArticulationBody.GetAccumulatedForce.html)

`summarize.py` analyzes exact ticks, selects the largest kinetic-energy rise, the largest center-of-mass changes over about 16.7 ms, and the fastest observed knee and elbow extensions. The event-window JSON files retain every original frame around those selections, with 75 ms of context on each side. These event selections help inspect the motion and do not introduce acceptance thresholds.

## Measured results

Unity 6000.7.1f1 WebGL ran in Chrome 159.0.8154.113 using ANGLE Direct3D11 on the AMD Radeon 860M. The 18-case force-instrumented sweep produced finite state traces through the scheduled end of all 18 runs. Two fixed-input cases, B at 240 Hz with the ankle lift and B at 120 Hz with the wrist fold, reproduced every telemetry frame exactly during a separate video capture. Direct-mouse timing varied across captures.

Largest one-step kinetic-energy increase **after** the final grab-force step, in joules. The gestures were identical at each rate within the fixed-input rows.

| Gesture and rig | 120 Hz | 240 Hz | 480 Hz |
| --- | ---: | ---: | ---: |
| B ankle lift | +256.74 | +885.61 | +113.91 |
| B ankle fold and extend | +54.41 | +5.01 | +88.43 |
| B wrist fold and extend | +848.59 | +145.98 | +299.32 |
| B ankle lift, elastic torque canceled | +19.89 | +15.44 | +2,783.81 |
| A ankle lift | +227.30 | +259.27 | +7,078.09 |
| B direct-mouse ankle lift, first sweep | +109.28 | +3.16 | +108.58 |

The largest upward COM speed changes over 16.7 ms in the B ankle sequence were **0.86, 4.48 and 1.79 m/s** at 120, 240 and 480 Hz. Their floor/contact impulse sums along world Y were 64.61, 335.64 and 146.58 N·s. The 480 Hz upward event at 2.6625 s was dissipative: kinetic energy fell from 484.0 to 236.5 J. A separate event at 2.9208 s at the same rate gained 113.91 J. Consequently higher frequency did not reliably remove the throwing behavior, and an upward change in COM velocity by itself did not establish an energy anomaly.

### B ankle lift at 240 Hz

Grab force ended at 2.1500 s. At 2.5458 s the floor supplied **258.52 N·s upward** through the head/neck and the pelvis contacted the upper trunk with a **160.43 N·s** reported self-contact impulse. The front glass supplied a further 7.69 N·s normal impulse. The floor accounted for about 98% of the observed increase in upward momentum after allowing for gravity. In 4.17 ms, whole-body kinetic energy went from **317.96 to 1,203.57 J**, rotational kinetic energy went from 24.03 to 657.89 J, gravitational energy fell 5.25 J, and stored elastic energy went from **3.409 to 3.418 J**. The held elastic torques did about **−0.006 J** of work and the grab did **0 J**. The measured gain in mechanical energy was about 880 J. The coarse contact-work estimate was +113 J, so it does not close the energy balance.

| Joint | Before angle | After angle | Before angular velocity | After angular velocity |
| --- | ---: | ---: | ---: | ---: |
| Left elbow | −5.49° | −7.61° | −9.77 rad/s | +11.15 rad/s |
| Right elbow | −24.00° | −24.19° | −17.46 rad/s | +24.30 rad/s |
| Left knee | +115.26° | +115.13° | +0.89 rad/s | −3.27 rad/s |
| Right knee | +19.92° | +21.47° | +4.56 rad/s | +29.24 rad/s |

The left ankle and right hip had near-limit reversals in the same step. None of the sampled knees or elbows hit the straight stop at the main spike. At the 120 Hz wrist event, the left elbow had extended from −73.47° to −25.15° in the preceding 16.7 ms. During the +848.59 J spike, it re-flexed to −33.07°, the elastic potential rose 0.50 J, the grab did 0 J and the stop detector found no near-limit deceleration. The right forearm contacted the wood block. These runs reproduce the owner's timing impression without requiring a straight knee or elbow as the trigger.

### Direct mouse reproduction

The separate 240 Hz clip shows the body falling after the right foot is released, then flying across the room into the wall. It is visible around **6.5–7.0 s in the clip**. In the matching trace, grab force ended at simulation time 3.1750 s. At 3.4417 s, kinetic energy rose from **1,428.18 to 12,550.72 J** in one step. The upper trunk's floor contact reported **570.73 N·s upward**, the pelvis/forearm contact reported 528.99 N·s, and the COM's upward speed jumped from **1.30 to 8.92 m/s**. Elastic storage fell from 3.34 to 2.90 J and grab work was zero. The other 240 Hz direct-mouse capture had only a 3.16 J maximum post-release increase. That difference is consistent with the behavior being intermittent under actual pointer timing.

## Diagnosis

- **The large throws are contact/constraint solver energy spikes.** Floor impulses explain the upward launch in the two large 240 Hz ankle captures, with strong self-contact at the same time. The passive surfaces and the sampled stored energy cannot supply the measured increases in total mechanical energy. In A at 480 Hz, kinetic energy jumped **7,078 J** with zero modeled elastic energy and no applied grab. The middle trunk/upper-arm self-contact reported **494 N·s**, the floor reported only **9.62 N·s** upward, and the right elbow's native velocity went from **13.8 to 868.2 rad/s**. The B control with elastic torque canceled also produced a **2,784 J** post-release spike at 480 Hz. The solver's exact division of work among contact correction, friction and native joint limits remains unresolved.
- **The drag loads the motion before release.** Its direct force was zero at the large release-phase spikes. It can explain some distinct accelerations while held. In B's 120 Hz ankle-fold gesture, the largest held-step kinetic rise was **109.57 J** while the force-through-point estimate for the grab was **144.9 J**. The same estimate and the trapezoidal wrench estimate disagreed over the full 240 Hz ankle lift, at +3,760 J versus +1,398 J. Neither is treated as exact energy accounting under rapid contact and rotation.
- **The calibrated elastic term contributes small recoils and is not required for the throw.** In the 240 Hz ankle trace, a contact-free, ungrabbed step at 2.2000 s released 2.75 J of elastic energy and total measured mechanical energy fell 1.19 J. At the later throwing event the elastic component gained energy. The control cases show that removing it would leave the bug possible.
- **Native limit impulses remain a possible contributor in individual events.** The 240 Hz ankle event had two near-limit markers away from the knee and elbow. Multiple anomalous events, including the 120 Hz wrist and 480 Hz B ankle events, had no marker. An internal stop alone cannot change whole-body linear momentum. No direct measurement or exclusive attribution to a specific joint limit is claimed.

Four sweep cases logged `SpringPatch` deformation-range exceptions, including the 120 Hz wrist run and the 480 Hz A and elastic-off runs. The exceptional 240 Hz mouse video also logged three. The complete console records are retained. The render deformation is one-way, and the physics traces continued. Motion was visually inspected in the direct-mouse recording and in the before/held/released captures. No touch or mobile performance claim follows from this desktop Chrome test.

## Evidence and replay

- [Force-instrumented summary](Runs/chrome-r2/summary.json) and raw traces, event windows and browser logs in `Runs/chrome-r2/`.
- [Direct-mouse throw video](Runs/chrome-video-r1/B-manual-ankle-240.webm) and [matching trace](Runs/chrome-video-r1/B-manual-ankle-240.json).
- [Repeatable 240 Hz ankle video](Runs/chrome-video-r1/B-ankle-240.webm) and [120 Hz wrist video](Runs/chrome-video-r1/B-wrist-fold-120.webm).
- [Existing build verification](Runs/PRESERVED-BUILDS.json) and [diagnostic integrity manifest](SHA256-MANIFEST.json).

`ThrowProbeBuild.Web` produces `Builds/HUMAN005ThrowProbe-r2`. Serve that directory over HTTP and point `browser.cjs` at it with Playwright and desktop Chrome. The localhost preview for this capture is [port 8092](http://127.0.0.1:8092/). The probe's exact-force tap is compiled only into its experimental build. The runnable baseline, original A/B and PR #15 WebGL files matched all 18 archived hashes. The physical coefficients, limits and historical acceptance criteria were preserved. Total cloud spend was $0.
