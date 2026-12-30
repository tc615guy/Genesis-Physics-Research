# HUMAN-003 candidate-r6 and HUMAN-004 local integration

The continuation implements the PR #10 review exported at ac15370e2ba1b703d6ccf40cd0c17ce1b79ac431. The original review and queue artifacts are available at that immutable Git revision. The supplied V1–V9 suite passed locally, including all four finite-ramp comparisons. Authorized and actual cloud spending are USD 0.

## CPU results

Candidate-r6 implements finite-ramp SLS, discrete momentum contact reaction reconstruction, a 20×20×10 refinement grid and nonlinear residual telemetry. The original elastic energy split is retained. FEM is evaluated first. The 18-case matrix contains 12 FEM cases at 120/240 Hz and six XPBD comparisons at 120 Hz, each on homogeneous and layered 10×10×5, 16×16×8 and 20×20×10 grids.

Both complete runs produced identical bytes for all 18 CSV traces. They took 307.328 and 362.078 seconds. The source SHA-256 is 4b891d29d49887d1cd769108297b39f18358bccbe355abdb8e3048adf45148f5.

| Diagnostic | FEM | XPBD |
| --- | ---: | ---: |
| Minimum completed det(F) | 0.747505 | 0.592754 |
| Maximum positive energy excess fraction | 0 | 0 |
| Maximum homogeneous work error | 4.3003% | 62.8914% |
| Maximum homogeneous finite-ramp relaxation error | 2.7249% | 2.4791% |
| 16→20 grid peak difference at 120 Hz, homogeneous | 6.0669% | 7.1665% |
| 16→20 grid peak difference at 120 Hz, layered | 6.2466% | 10.7696% |
| Maximum loaded relative nonlinear residual | 0.252553 | 0.723244 |

The original 1%, 25%, 10% and 5% acceptance thresholds govern the comparisons. FEM passes energy, work and relaxation. Both solvers fail the spatial threshold and the 1e-4 nonlinear residual target. XPBD additionally fails the work criterion. Rental readiness remains blocked on these measurements.

The reaction kernel evaluates internal forces at the final iterate before the Maxwell history commit. It forms m*(v_new-v_old)/dt + damping*m*v_new - f_internal and projects its compressive component onto the sphere normal for nodes within a 5 nm distance tolerance. Gravity is zero in this block experiment. Free and tangential residuals remain in the reported L2 norm. The denominator is the L2 norm of nodal contact reactions. Contact onset with no measurable reaction yields an empty relative residual CSV field and a separately tracked absolute residual. Projection-force estimates remain in the CSV.

The reconstruction is a discrete momentum estimate. Under-converged elastic states can still produce a biased reaction. Zero positive energy excess alone is insufficient for equilibrium. FEM retains 24 projected Jacobi iterations. XPBD uses 40 iterations as an explicitly recorded convergence trial. Adaptive Newton/PCG convergence and a full XPBD iteration curve remain outstanding. These are open execution limitations.

The first source-root check detected changed bytes in the newer export of the original B0 script. The runs use the previously frozen b0c062c8a3b5 source from the 1fe95c8 import. Constitutive and geometry provenance therefore remain explicit. All original r5 files remain available.

## Unity results

Open Assets/HUMAN-004/OneWayLab.unity using Unity 6000.7.1f1. The menu entry is Ragdolls.lol / HUMAN-004 / Open one-way lab. The isolated local WebGL build is under Builds/HUMAN004.

The harness wraps the exact archived Phase 4-v5 source files in the Phase4Archive namespace. Its existing Level stance trial drives all articulation bodies. An entry-point timing defect in the first sequential ON/OFF comparison produced differing starting states. Those measured files are retained as editor-r2. The final editor-fresh and chrome-fresh trials each begin in a fresh scene with identical timing. ON/OFF poses and drive limits match exactly at all 480 recorded ticks within each platform.

| Integration check | Measured outcome |
| --- | --- |
| INT-01 | 16 canonical links, 75.00 kg, original force caps |
| INT-02 | 0 m position difference and 0° rotation difference ON versus OFF in Editor and Chrome |
| INT-03 | Visual rest bounds 1.749999881 m |
| INT-04 | 17,472 triangles and two character renderers, one body atlas and procedural materials |
| INT-05 | Largest Editor/Chrome regional peak difference 1.64844e-7 m, below 1e-6 m |
| INT-06 | All eight end residuals below 0.1 mm, largest observed residual about 0.00701 mm |
| INT-07 | Zero MeshCollider on the subject |

The primitive ellipsoid proxy is bound with one bone influence per vertex. Its visual Y envelope is normalized to 1.75 m. The physical stack measures 1.877000093 m and stays in the exported physical-center table. This visual normalization is an engineering stub decision. It leaves canonical anatomical joint-center reconciliation outstanding for production binding and HUMAN-002E training.

Eight regional mounts read articulation pose and velocity. Each advances the existing 361-node normal spring/Maxwell sheet at 120 Hz with eight substeps. A combined dynamic vertex buffer supplies the CPU fallback at 361 vertices per region. The existing shader draws vertex displacement colors. Float-texture displacement sampling, production PBR maps, a continuous anatomical skin, physical device frame timing and measured character draw calls remain outstanding. The budget check currently establishes geometry and renderer count only.

Chrome 159.0.8154.113 ran with SwiftShader and captured zero JavaScript/runtime errors. The screenshot confirms the procedural proxy and regional panels. The standard reference floor appears white. ProjectSettings.asset and EditorBuildSettings.asset match the prior hashes. The game bootstrap includes a one-line HUMAN-004 scene exclusion. The archived locomotion controller is accessed only through the experimental harness.

## Paid pilot readiness

Docker Desktop's engine pipe is unavailable, including under the workstation account. An image digest remains unavailable. The CPU convergence gate, live RunPod quote, external 900-second termination and owner approval remain required by the revised request.

Replicate authentication was previously verified. Read-only model checks in this continuation returned Tencent model metadata version e317a3f2209d39e7f0d6298d67c53dbc7ecc78421aeede890da2438499e1d48a, with HTTP 404 on its versions list. TRELLIS metadata and version listing returned e8f6c45206993f297372f5436b90350817bd9b4a0d52d2a76df50c1c8afa2b3c. Versioned invocation has yet to be exercised.

The public TRELLIS page currently indicates approximately USD 0.046 per run, with variable inputs and runtime. This is a public estimate. Its deployed model requires an input image. The upstream project carries MIT terms, while included third-party dependencies and hosted service terms still require review. Tencent's hosted partner API terms for this specific asset and redistribution territory remain unresolved. The older open-weight Hunyuan3D-2 license alone cannot establish terms for hosted 3.6. A single exterior asset remains the approved pilot scope. The previous single-mesh job already excludes Uthana.

Sources were checked at [Replicate TRELLIS](https://replicate.com/firtoz/trellis), [Microsoft TRELLIS license](https://github.com/microsoft/TRELLIS/blob/main/LICENSE), [Replicate Hunyuan 3D 3.6](https://replicate.com/tencent/hunyuan-3d-3.6) and [Tencent Hunyuan3D-2 license](https://github.com/Tencent-Hunyuan/Hunyuan3D-2/blob/main/LICENSE). Fresh owner authorization remains required for either paid pilot.

## Reproduction and review

Run warp_candidate_r6.py with the frozen Genesis/1fe95c8b139c root and a new output directory using the existing local Warp 1.20.1 / NumPy 2.6.0 environment. Run it twice and supply both directories to verify_r6.py. The repeat report includes all original trace hashes.

The Unity harness supports Human004Execute.Run and Human004Execute.Build. Set H4_EVIDENCE to an empty existing directory before the Editor run. Run a fresh Editor process for ON, then another with -h4Off for OFF. Serve Builds/HUMAN004 on localhost port 8085 and run browser.cjs with a fresh output directory and Playwright available via NODE_PATH. The browser uses ?deformation=on and ?deformation=off in fresh page loads. Supply both Editor and Chrome output directories to verify.py.

The package includes source snapshots, measured CPU CSV/JSON, fresh Unity frame records, the failed initial comparison, screenshot, supplied verification output and hashes of every imported protocol artifact. Earlier compile-error logs and the licensing/machine-path-bearing Unity logs remain local. GENESIS review is requested for reaction reconstruction, the residual definition, finite-ramp reference, spatial error and the visual-stature stub boundary. The remaining convergence and integration gaps are explicitly open.
