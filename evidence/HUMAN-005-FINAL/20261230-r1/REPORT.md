# HUMAN-005-FINAL r1

## Scope and provenance

This experiment continues PR #15 Mode B from `1cc8613ff37b8d585baeeaf6c41445c3cc016c32`. Issue [#16](https://github.com/tc615guy/Genesis-Physics-Research/issues/16) tracks independent review. The original standalone passive build, the original A/B and the PR #15 build live in their archived locations. The new A/B maps A to the PR #15 calibrated rig and B to the selected candidate. The original 75 kg body, corrected inertia tensors, 37 anatomical coordinates, anatomical ranges, passive resistance curve and measured knee viscosity are retained in both playable modes.

The recorder samples after every completed physics interval. It preserves native coordinate positions and rates, clinical sagittal angles and rates, stored elastic energy, body translational and rotational kinetic energy, gravitational energy, applied grab wrench and work, reported contact impulses and estimated contact work. Angular and linear engine damping estimates, the calibrated viscous term, the elastic time-discretization defect and the remaining work are separate fields. Frame `t` contains the measured state at the end of the interval `[t−dt,t]`. Forces, work and contact belong to that interval. Input phase belongs to the next step. The raw contact rows retain link and collider identities, contact point and separation, oriented and unmodified collision-pair impulses, and summed point impulse magnitudes.

## Controlled changes

| Variant | Change from PR #15 Mode B |
| --- | --- |
| B | PR #15 foundation with the original grab and contact settings |
| C | Per-link overlap recovery limited to 1 m/s via the native depenetration setting |
| G | Same grab stiffness, damping, force ceiling and target speed, evaluated with backward Euler and the point inverse mass of the picked segment |
| F | C and G together |
| I | F plus 48 position and 24 velocity iterations per link, compared with the original 24 and 12 |

The new grab is an external force at the picked surface point. The next-step position and velocity are predicted from the force using the segment's translational inverse mass and rotated inertia tensor. Solving the resulting three-dimensional system avoids the original explicit force oscillation when a light foot or hand is grabbed. The free segment is a conservative mobility approximation to the coupled articulation. Contact recovery changes the speed of moving a link out of interpenetration. It applies no joint damping and leaves the underlying collision shapes, restitution, surface friction, gravity and open anatomical coordinates in place. [Unity depenetration setting](https://docs.unity.cn/6000.1/Documentation/ScriptReference/ArticulationBody-maxDepenetrationVelocity.html) · [Stable PD integration background](https://faculty.cc.gatech.edu/~turk/my_papers/stable_pd.pdf)

Energy accounting uses the body as the control volume. The applied grab wrench is sampled immediately after the API call. Two ways of estimating its work are reported: the applied force through measured material-point displacement and trapezoidal wrench/velocity integration. Gravity is included as potential storage. Recorded static-room, internal and dynamic-prop contact work estimates use the reported point impulses and midpoint point velocity. Dynamic-prop transfer is tabulated separately with the estimated reaction on the prop. Because Unity does not expose a native per-stop impulse or all contact/friction solver work, the rest of the ledger is explicitly unassigned. The no-stop diagnostic changes only the rotational lock enforcement for that test and alters the subsequent trajectory. Its result cannot assign a specific native impulse in the playable run. [Unity collision impulse](https://docs.unity3d.com/6000.0/Documentation/ScriptReference/Collision-impulse.html) · [Unity contact-point impulse](https://docs.unity.cn/6000.1/Documentation/ScriptReference/ContactPoint-impulse.html) · [Unity reduced-space force API](https://docs.unity3d.com/kr/6000.0/ScriptReference/ArticulationBody.GetJointForces.html)

The rate selection uses actual release and settling evidence. The diagnostic compares the greatest one-step kinetic rise and the greatest 16.7 ms gain of total mechanical energy after removing any estimated positive transfer from a moving prop. A net added 37.5 J corresponds to giving the 75 kg body 1 m/s from rest and is a gameplay screening marker for a visibly abrupt motion. The marker does not change historical scientific thresholds. A usable candidate also needs the intended grip, body-part mobility, natural settling, successful reset, and adequate measured Chrome input and rendering. An upward impact by itself is not evidence of numerical injection if the body loses total energy.

## Solver and frequency results

The first build retained Temporal Gauss–Seidel (TGS). It reproduced strong spikes on the archived grab curve. Changing either penetration recovery or the grab improved particular trajectories. The combined change and the higher iteration control both still failed other TGS trajectories. A second build separated Projected Gauss–Seidel (PGS) from the per-link changes. A discrete-contact PGS candidate paired with the 1 m/s recovery limit and implicit grab was substantially more consistent across the tested gestures. The continuous speculative variants had separate results at both backends. They exposed new high-energy cases at higher rates. The staged candidate uses discrete colliders and 24 position and 12 velocity iterations, matching the original per-link iteration counts. [Unity project solver settings](https://docs.unity3d.com/ru/current/Manual/class-PhysicsManager.html) · [Unity continuous collision modes](https://docs.unity.com/en-us/engine/6000.7/manual/physics-section/physics-overview/collision-section/collision-detection/choose-collision-detection-mode)

Maximum added mechanical energy in the 16.7 ms release window, in joules. Unless marked repeated, rows use the four matched gestures, or all available members of the listed factor screen.

| Configuration | 120 Hz | 240 Hz | 480 Hz |
| --- | ---: | ---: | ---: |
| TGS PR #15 baseline B | 7,097.27 | 1,566.03 | 1,532.13 |
| TGS combined F | 3,131.96 | 995.25 | 626.21 |
| TGS F plus more iterations (I) | 155.65 | 2,745.88 | 854.95 |
| TGS F plus speculative contacts (D) | 1,496.25 | 870.86 | 136.69 |
| TGS speculative plus .35 m/s bias limit (S) | 72.04 | 1,164.30 | 3,299.07 |
| PGS F plus speculative contacts (D) | 0.21 | 65.45 | 2,039.91 |
| PGS combined F | 0.68 | 4.43 | 284.25 |
| PGS combined F, repeated | **10.12** | 43.15 | 456.98 |

120 Hz is the lowest measured frequency and the experiment's preview default. The three repeat series at that rate captured nine grabs and releases without reset between grabs within each series. The projected pick selected the forearm on one intended wrist pass and the neighboring trunk segment on one torso pass. At 120 Hz the maximum COM speed during the final 400 ms was 0.0063 m/s for ankle, 0.0050 m/s for wrist and 0.0117 m/s for torso. The left elbow traversed 124.1° in the wrist series. The right knee traversed 119.2° in the torso series. This tests preserved articulation under load as well as the ability to settle. The 240 and 480 Hz variants are retained as evidence, including their worse repeated wrist results.

Turning on PGS alone left a +109.48 J post-release torso window in the original-grab control at 120 Hz. The 120 Hz F torso step with the largest kinetic rise gained 35.96 J of kinetic energy and lost 36.48 J of gravitational energy. Its modeled elastic energy fell only 0.046 J, reported contact work was below 0.003 J, applied grab work was zero and the remaining work estimate was −0.48 J. This is a physically accounted fall. By comparison, the TGS wrist control at 120 Hz gained 6,935.23 J of kinetic energy in one 8.33 ms step. Stored elasticity fell 1.51 J, gravity released 27.30 J, the grab did zero work, and the self-contact estimate was −478.47 J. The remaining work was around +7,386 J. That step included a head/forearm contact at 73.26 mm reported penetration and no reported external contact impulse. This measured association supports a constraint-solver defect during contact. The contact event does not measure the solver's hidden correction work directly.

Elastic and stop controls changed the trajectory as expected. The TGS elasticity-off ankle at 480 Hz still gained 3,508 J in a step. The TGS stop-off ankle at 120 Hz gained 5,823 J, with floor, torso and leg contact in the same step. Neither element is necessary for the throwing motion. The original mouse grab can produce real external work before release. In the 1D numerical check, an explicit spring with the original gains oscillated against the force cap at 120 Hz for the selected low effective mass. The implicit calculation kept stored energy monotonically falling in that stationary-target check. The 1D result verifies a numerical mechanism in the grab and is separate from the Unity collision measurements.

The staged A/B runs both modes on the chosen PGS backend at 120 Hz. A uses the original grab and per-link recovery settings. B uses the tested new grab and recovery settings. The exact TGS PR #15 executable remains archived separately. Mode B remains experimental pending independent review and owner gameplay feedback.

## Contact penetration and connected-segment audit

A separate TGS build recorded minimum callback separation, geometric overlap queried at the resulting pose, and the number of joints connecting both bodies. In the 120 Hz wrist throw, the head/left forearm pair was three joints apart. The callback reported −73.3 mm separation and the independent geometric query found 74.5 mm overlap. A separate 240 Hz ankle throw included 110.5 N·s at the pelvis/upper-trunk pair two joints apart, alongside 89.6 N·s at the head/floor pair. Immediate parent-child pairs generated zero self-contact rows in the five baseline trajectories. Normal self-contact was retained in the playable candidate.

| TGS gesture | Rate | Maximum added energy with self-contact | With self-contact disabled in the diagnostic |
| --- | ---: | ---: | ---: |
| Wrist fold | 120 Hz | 7,097.27 J | 595.04 J |
| Wrist fold | 240 Hz | 999.06 J | 478.10 J |
| Wrist fold | 480 Hz | 670.41 J | 36.84 J |
| Ankle lift | 240 Hz | 1,366.73 J | 5,130.16 J |
| Torso lift | 120 Hz | 1,475.59 J | 11.48 J |

The self-contact-off records contained zero same-body contact callbacks. Room and prop collisions remained active. The altered paths suppressed some spikes and made the 240 Hz ankle case worse. That case gained 2,237.66 J of kinetic energy in one step, with the floor as the only reported external collider during the spike. Self-contact and heavy penetration can contribute to the instability, and the solver also reproduced it with room contact alone. This result does not quantify a unique share of the original spike due to each constraint. The first attempt to build the deeper audit failed because layout fields were conditional between Unity Editor and the Web player. The final audit build uses a shared layout and enables only the extra measurements through a build flag. Build provenance retains the failed attempt.

## Playable validation

The selected preview ran in hardware Chrome 159 using Direct3D11 through ANGLE on an AMD Radeon 860M. Playwright used real browser pointer events, verified the hold label, released each grip, and clicked the on-screen Reset button. The first UI pass showed the toolbar sometimes intercepted the right foot's pick point. The revised preview placed controls above the play area. Its two wrist, two ankle and two torso mouse interactions at each rate registered all six grips and resets. The corresponding 120 Hz A-mode UI check also registered all six, for 24 successful grabs and resets in the revised UI across both modes. One torso target selected the waist because it was in front of the chest. The larger body region remained directly draggable.

| Selected-grab UI run | Mean rendered FPS | 95th-percentile frame | Median hold feedback | Median acknowledged reset |
| --- | ---: | ---: | ---: | ---: |
| 120 Hz | 59.91 | 16.8 ms | 17.5 ms | 82.0 ms |
| 240 Hz | 59.79 | 16.8 ms | 57.5 ms | 137.5 ms |
| 480 Hz | 59.77 | 16.8 ms | 17.5 ms | 96.0 ms |

These are short desktop samples. All three ran at about 11 draw calls per rendered frame. The 120 Hz run reported ~27.3 MB Unity allocated, ~74.3 MB Unity reserved and ~47.5 MB of JS heap. The revised mouse runs reported no browser errors. Mobile hardware was outside this run. The formal rate choice relies on the physics and repeat tests, given how close the measured frame rates are.

In the 120 Hz preview, torso grabs lifted the whole rig 1.23–1.53 m off the floor in the normal mouse sequences. The wrist and foot flexed, lifted locally and released, with other segments often remaining in floor contact. A separate longer mouse lift with normal camera zoom measured up to 1.15 cm of whole-body ankle clearance and 1.84 m of torso clearance. The wrist lifts still had another body part in contact with the floor. Consistent full-body wrist suspension at the selected rate is still unverified and these results do not establish stability across arbitrary input or geometry.

## Reproduction and evidence

- [120 Hz experimental preview on localhost](http://127.0.0.1:8097/) and [hands-on mouse clip](Runs/playable-r3/F-ui-120.webm).
- [120 Hz and higher-rate solver evidence](Runs/pgs-r2/summary.json), [repeated-grab evidence](Runs/repeats-r2/summary.json), [self-contact audit](Runs/contacts-r4/summary.json), and [UI performance](Runs/playable-r3/summary.json).
- Raw per-tick traces, browser logs, energy ledgers, independent numerical grab check, byte hashes and source provenance accompany the report. Some raw files are losslessly packaged as `.json.gz`. The provenance includes the SHA-256 of the decoded original and of each published archive.
- `PassiveStabilityBuild.Web` builds the original TGS factor screen. `PassiveStabilityBuild.CompareSolvers` builds the isolated PGS and TGS continuous-collision comparison and restores the global project settings. `PassiveStabilityBuild.AuditContacts` builds only the separate deeper contact recorder. `prepare_preview.py Builds/HUMAN005Final-PGS Builds/HUMAN005FinalPlayable-r2 --hz 120` stages the chosen executable with a relabeled experimental A/B and the UI control placement fix. `browser.cjs` runs the deterministic or real-input case named on its command line. `analyze.py` produces the release energy and performance summaries. `verify.py` verifies coordinates, applied-release behavior, experimental anatomy parity and byte-level archived-build preservation.

No published production build, historical scientific threshold, or calibrated biomechanical coefficient was altered. The three archived builds matched all 18 recorded SHA-256 hashes. Total cloud spend was $0.00.
