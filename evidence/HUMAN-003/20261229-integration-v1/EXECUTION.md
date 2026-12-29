# HUMAN-003 execution integration

**Decision on 2026-12-29 — keep both pilots on hold.** Local tests exposed numerical failures. No cloud job, paid training, deployment or asset submission occurred. Total spend was USD 0. The owner has proposed ceilings of USD 2 for B0 and USD 5 for the mesh. Neither ceiling authorizes spending.

## Evidence and baseline

The original [export commit](https://github.com/tc615guy/Genesis-Physics-Research/commit/1fe95c8b139c1e8490d06469f1c5481b461d59cd) already contains HUMAN-003, HUMAN-002E, the review files, request JSON and updated queue. Exact Git bytes were imported into a revision-specific local directory. The 27 input hashes in INPUTS.json cover those packages, the queue, the exchange protocol, the legacy manifest and the relevant HUMAN-001 dependencies. No scientific request or acceptance threshold was edited. The old research manifest covers 46 entries, of which the queue index now differs. 73 paths fall outside its list. It was left intact. Use this submission's SHA256-MANIFEST.json and the pinned input hashes.

The [PR #6 review](https://github.com/tc615guy/Genesis-Physics-Research/blob/1fe95c8b139c1e8490d06469f1c5481b461d59cd/research/queue/reviews/PR6-INDEPENDENT-REVIEW.md) selects **20261229-phase4-v5** as the leading experimental baseline. The 20 imported PR #6 artifacts covered by its manifest matched, as did the manifest itself and all three extracted trace hashes. All eight local baseline traces, summary and three frozen sources independently matched [PR #6 head](https://github.com/tc615guy/Genesis-Physics-Research/commit/85fed111f22e46c19b6991fbe2930e424405589f). See inputs-audit.json. The original Unity workspace has no Git revision. File hashes carry that provenance.

Both voluntary directions retained two landings and recovery. The 25 N·s corrective trial still failed after two landings. Trigger latency, the older support hull and the already-airborne second liftoff annotation remain unresolved. Phase 5 stays unpromoted. Its premature timeout cleared the airborne swing and commanded a sudden knee extension. No controller was edited or promoted in this work.

## RunPod readiness · #7

Use [the B0 evidence directory](../../EXP-HUMAN-003-B0-001/20261229-local-v1/) for raw outputs and [the launch notes](LAUNCH.md) for controls. The original SHA-256 begins b0c062c8a3b5. Its dry run, CPU reference run and all **23** supplied checks succeeded. These are configuration and reference checks. The 5 mm Hertz reference is 1.5861 N and 0.00317219 J. Relative quadrature error was 7.70e-6. The maximum recursive SLS error was 2.22e-16. The finite-thickness factor 1.1936 is a heuristic trend. No exact backing solution was measured.

**Frozen source audit**

- Both original CPU entry paths failed Warp 1.20.1 compilation at line 297. Vector arguments to mat33 are unsupported. The CUDA path also names an absent memory API. Its reported memory delta would miss peak use.
- Grid counts and topology checked out. Midpoint layer assignment produced effective skin thicknesses of 0, 5.0 and 3.125 mm on coarse, medium and fine grids against 2.5 mm specified. The coarse grid omitted a material.
- The original XPBD iteration resets compliance history, the FEM update evaluates elastic force at the old state, and damping is the only implicit term. The hold lacks a viscoelastic state. The energy offset, missing kinetic and dissipated work, sparse determinant checks, inter-level time limit and partial refinement path cannot establish the declared gates. Both original solver labels stayed in the archive.
- The isolated compatibility-only change used column constructors and the current pool API. Both coarse runs then self-reported PASS. Measured work was 0.000049 J for XPBD and 0.006350 J for FEM against 0.00317219 J. Both miss the unchanged 25% bound. Neither label is an acceptance.

**Separate Warp execution candidate**

The CPU experiments retain original topology, dimensions, moduli, 8 mm sphere, 5 mm ramp over 0.25 s, 0.35 s hold and fixed base. Layered grids fit the exact three interfaces. Each completed substep records force, deformation determinants, elastic energy, kinetic energy, dissipated energy, work and final update size. Non-finite or invalid elements trigger abort at the substep boundary. Per-case checkpoints and partial CSVs survive failures. The CSV's minJ column on the last completed substep excludes a later invalid iteration. In r1 the diagnostic positivity flag describes only completed cases. The abort always takes precedence.

| CPU run | Method change | Observed outcome |
| --- | --- | --- |
| candidate-r1 | Scalar stable Neo-Hookean energy constraint, XPBD accumulated multiplier, projected Jacobi BDF1 residual for FEM | 8 cases completed, fine homogeneous XPBD aborted at substep 113 |
| candidate-r2 | XPBD substeps 4 to 8 | 8 completed, aborted at 274 |
| candidate-r3 | Jacobi relaxation changed from 1 to 4 divided by maximum valence | 8 completed, aborted at 262 |
| candidate-default-r4 | FEM evaluated first, same XPBD settings | 9 completed, aborted at 262 |
| candidate-r4 | Separate 64-iteration CPU sensitivity study outside the planned 4–8 range | 16 completed, several gates failed |
| candidate-r5 and two repeats | Split distortional and volumetric constraints, 8 XPBD substeps and 8 iterations, 4 FEM substeps and 24 projected residual iterations | 16 completed per run, identical CSV bytes across the three runs |

The final candidate uses two energy coordinates whose squared energies sum to the prescribed stable Neo-Hookean potential. Each has a single exponentially relaxing internal coordinate with the homogeneous 0.70 equilibrium fraction and 0.12 s time constant, including in the exploratory layered runs. This is an uncalibrated constitutive choice. Projection reactions are estimated from incremental XPBD impulses or the final preconditioned FEM residual. The FEM iteration count is fixed. Residual convergence, contact pressure reconstruction, locking sensitivity and full energy closure remain open. No release segment exists in the frozen B0 script. Release and rebound were tested separately in Unity.

| r5 CPU diagnostic | Homogeneous | Layered |
| --- | ---: | ---: |
| XPBD medium to fine peak force difference relative to fine | 19.18% | 13.07% |
| FEM medium to fine peak force difference relative to fine | 6.88% | 7.97% |
| XPBD 240 to 480 Hz peak difference on medium grid | 11.55% | 12.02% |
| FEM 240 to 480 Hz peak difference on medium grid | 0.049% | 0.358% |

**The CPU candidate fails the scientific gates.** Across the 16 cases the lowest completed determinant was 0.440498 and all traces were finite. The worst excess relative to peak work was 302.81% against 1%. Worst homogeneous work error was 71.70% against less than 25%. Worst normalized hold error was 19.21% against less than 10%. These diagnostics use the stricter explicit queue delta of less than 5%, while the plan also mentions monotone convergence. The hold comparison uses the largest pointwise relative error against the step SLS curve normalized at hold onset. A finite input ramp may affect that comparison. Neither alternative interpretation was used to declare success. The separate 480 Hz CPU runs follow the machine specification and are outside the shorter launch matrix. Medium-to-fine disagreement and the force/work accounting deserve review before renting hardware.

The three r5 host runs took roughly 53–65 s each, including different JIT/cache states. The corrected 50 ms process-tree RSS sample peaked at 97,431,552 bytes, including possible shared-page duplication. The first repeat's 4,440,064-byte sample only tracked the Windows launcher. The fine candidate's explicit device arrays require 56 bytes per node plus 80 per tetrahedron plus 40 bytes of statistics, or 964,896 bytes before runtime, JIT, allocator and scratch storage. That is a lower bound. GPU throughput, driver validation, peak VRAM, GPU numerical agreement and billing are unavailable. Offline NVRTC produced PTX for architectures 75, 86 and 89. No CUDA GPU was available.

## Mesh readiness · #8

[Mesh evidence](../../EXP-HUMAN-003-MESH-001/20261229-local-v1/) includes the pinned original prompt dry run and the actual single-job content pipeline dry run. The job requests a clothed adult male neutral A-pose, 35° arms, separated hands and feet, one exterior GLB with PBR. A 40,000-face source must be retopologized to the original 35,000-triangle ceiling. Canonical 16-bone rigging and organ/core proxies stay local. No automatic rigging job is included.

**15 of 15 synthetic Blender cases behaved as expected.** A closed box with an artificial rig exercises the positive code path. Fourteen malformed variants test rejection. Blender 4.5.4 LTS ran the original HUMAN-001 checker and supplementary QA in the same scene. The original six-check verifier alone cannot admit a HUMAN-003 asset. The new report always leaves release subject to review.

| Gate | Additional implementation and coverage |
| --- | --- |
| QA-01 | World height, metres, applied scale. Reject rescaled input. |
| QA-02 | Finite geometry, triangles, original manifold and degeneracy checks, applied geometry. Reject an open shell. |
| QA-03 | All 16 required deform bones, positive rig transforms, active armature binding. Reject missing bone. |
| QA-04 | Both hip and ankle centers tested before rounding at the original 15 mm bound. Reject ankle asymmetry. |
| QA-05 | Bone groups only, normalized weights within 1e-4, at most four influences. Reject unbound or overbound vertices. |
| QA-06 | Actual shell ray parity on all organ box corners, nonempty proxies and 10,000-triangle ceiling. Reject outside or absent proxies. |
| QA-07 | Oriented edge pairing, connected shell, BVH overlap and signed volume strictly between 0.060 and 0.090 m³. Reject inverted, intersecting and bad-volume cases. |
| QA-08 | Nearest surface distance minus proxy radius for all required regions. Reject missing coverage, gaps below 4 mm at shin, skull or knuckles and below 10 mm at thigh or abdomen. |

BVH tolerances, coplanar or very small intersections, anatomical placement, spherical proxy coverage, flexion edge flow, pose, joint alignment, UV overlap, embedded maps up to 2048 px, source rights and actual tet generation require review on the real asset. Measurements on fixtures cannot establish anatomy or asset quality. No mesh has been submitted, generated, accepted or imported.

## Isolated Unity lab

Open `Assets/HUMAN-003/DeformationLab.unity` or use **Ragdolls.lol → HUMAN-003 → Open deformation lab** and press Play. A 120 Hz revolute articulation moves a 60 × 60 × 25 mm test patch under an 8 mm spherical indenter. The link adapter reads pose and velocity only. The rigid bench is a mechanical fixture. No contact feedback enters a skeleton. The lab can bind an alternate unit-scale link and local surface frame in the Inspector. It has not been validated on a complete skinned subject.

The numerical model is a 361-node, normal-only damped spring sheet with a Maxwell branch, eight substeps and penalty contact. Material values are engineering examples. Tangential deformation, rotational inertial terms, three-dimensional FEM, volumetric preservation and clinical interpretation are outside this model. The layer colors and translucency are visual aids. The center profile comes from actual vertices with 3× vertical scale.

| 480 ticks per material | Editor peak compression | Chrome peak compression | Editor peak force | Editor end compression |
| --- | ---: | ---: | ---: | ---: |
| Soft, 12 N/m | 4.583576 mm | 4.583575 mm | 0.51070 N | 0.000080 mm |
| Firm, 30 N/m | 4.234185 mm | 4.234183 mm | 0.97424 N | 0.000060 mm |

The driver moved through ±4.973°. Both materials unloaded to zero contact. Four runs, two Editor and two Chrome, yielded 3,840 per-tick records. Display revision 2 exposed the obscured contact area. Physics fields within each platform were unchanged across revisions. The largest cross-platform compression difference was 3.725e-9 m. Chrome 159.0.8154.113 used SwiftShader with no captured runtime errors. Most browser solver timings quantized to zero, so no hardware timing or phone FPS claim is justified. Production settings matched prior hashes. The only bootstrap change is the isolated lab exclusion. See [the rendered hold](chrome-r2/tick-168.png), [recovery](chrome-r2/tick-383.png) and [validation data](validation-r2/lab-validation.json). Validation r1 was captured while the final CPU repeat was in progress. Use validation r2.

## Independent locomotion track · #9

See [HUMAN-002E feasibility](HUMAN-002E.md). No policy training or transfer was launched. This track does not block the deformation lab.

## Provenance and review

See [reproduction and launch controls](LAUNCH.md), INPUTS.json, files in Source, and the three queue result indexes. Original logs remain local. Filtered Unity logs retain run markers, versions and build results with original hashes. The frozen CPU exception text is path-redacted with its original digest retained. No credentials, personal account data, caches, cloud outputs, reusable third-party binaries or production builds are included. Independent GENESIS review is requested before considering any launch, scientific interpretation or promotion.
