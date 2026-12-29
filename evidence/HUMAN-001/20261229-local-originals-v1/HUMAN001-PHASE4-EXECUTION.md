# HUMAN-001 Phase 4 execution

Status: BASELINE EXECUTED IN EDITOR AND CHROME; acceptance FAIL. Phase 4 remains incomplete. No cloud jobs executed.

## Environment and provenance

Unity 6000.7.1f1; built-in render pipeline; PhysX. Physics, IMGUI and JSON modules available. Chrome and local Playwright available. Firefox/Safari/Blender not located in standard installations. Python 3.12 and Node available. Project has no Git repository; existing user files preserved.

All eight requested originals located in project `Genesis/`. Original files remain unchanged. Runtime and build scripts copied into `Assets/HUMAN-001/`; validator copied into `Tools/HUMAN-001/Validation/`.

Production bootstrap now skips automatic manager creation when a HUMAN-001 benchmark is present. No production scene modified. Imported build script uses required isolated `HUMAN001_BenchmarkLab.unity` path and standard local WebGL template. Added Editor batch runner and browser JSON download bridge. Existing unit-scale ArticulationBody geometry hierarchy preserved.

## Executed results

Analytical GENESIS v0.2 validator: 11 PASS, 0 FAIL, 1 WARNING_UNRESOLVED (primary joint coefficients). This is analytical evidence, not runtime validation.

Actual WindowsEditor benchmark completed all four supplied phases. Raw data: `editor-telemetry.json`; execution log: `editor-execution.log`. Original telemetry validator: 13 PASS, 4 FAIL. Mass 75 kg; every phase nanInfCount=0; maximum measured joint anchor error below 0.001 mm. Drop velocity -0.966775 m/s vs -4.4287 expected: FAIL. Reported drop penetration 130.542 mm and strike penetration 149.475 mm: FAIL. Strike tunneling flag true: FAIL. Lift applied vertical force at final sample 770.431 N; static target 735.499 N (4.75% difference), so static equilibrium is not established even though the supplied validator omits this check.

## Scientific and instrumentation limitations

Supplied JSON spec is v0.1 and retains unresolved trunk masses; benchmark and analytical validator use reconciled v0.2 masses. Source discrepancy retained for GENESIS review. Benchmark actually builds 16 segments despite header claiming 14. Geometry-derived total stature differs from hardcoded 1.75 m. Segment CoM and inertia are collider-derived rather than de Leva table-derived. All nonroot joints spherical with default drive bounds; anatomy-specific ROM remains unresolved. Standing uses pose drives, not XCoM active balance.

Original frame metrics sample FixedUpdate and cannot demonstrate rendering performance; reported ~8.33 ms mostly reflects configured timestep. Penetration subtracts unrotated half-height and is invalid for rotated segments. Drop velocity is sampled after penetration, not at first pre-impact contact. Tunneling heuristic can also trigger after a legitimate collision; no contact event confirmation exists. Final kinetic energy omits rotation. Peak drop speed 51.09 m/s requires investigation for solver/initialization transients. Do not interpret these baseline measurements as validated human biomechanics.

EXP-001 POKE: NOT IMPLEMENTED; no soft tissue. EXP-002 PUSH: NOT IMPLEMENTED in supplied runtime. EXP-003 STRIKE: executed rigid proxy; no rib/organ deformation or force-deflection corridor. EXP-004 LIFT: executed spring-force suspension; no force clamp, hold drift or settled reaction averaging. EXP-005 DROP: executed; acceptance FAIL. Original thresholds unchanged.

WebGL build SUCCEEDED: zero errors, one shader deprecation warning, output `Builds/HUMAN001_WebGL/`. Existing production scripts also emitted static lifecycle analyzer warnings during compilation. Production WebGL template, Gzip compression and data caching restored after isolated build.

Chrome headless with SwiftShader executed actual WebGLPlayer simulation and exported all four phases. Raw evidence: `chrome-telemetry.json`, `chrome-console.json`, `chrome.png`; unchanged validator output: `chrome-validation.json`. Browser validation: 12 PASS, 5 FAIL. Mass 75 kg; zero NaN/Inf; drop penetration 136.670 mm, strike penetration 149.444 mm, drop velocity -0.485733 m/s, tunneling flag true. Same instrumentation caveats apply. These are actual execution results, not synthetic fixtures.

Browser download button executed successfully and saved `chrome-downloaded-telemetry.json`; downloaded data also evaluated by the unchanged validator. Independent 180-frame requestAnimationFrame sampling after completion: average 47.291 ms, p95 66.600 ms, JS used heap 39,274,975 bytes. This measures headless software-rendered post-benchmark frames only, NOT active experiment timing, total WASM memory, phone performance or hardware-accelerated Chrome performance. No Firefox/Safari run. Reset/replay, camera controls, experiment selection, five-experiment completion and full trajectory telemetry remain UNVERIFIED/NOT IMPLEMENTED as applicable.

## Next action

Finish WebGL execution and archive browser telemetry. Then version measurement instrumentation (render timing, rotated collider penetration, contact velocity/impulse and angular energy), execute reset/replay tests, implement the missing registered experiment controls, and rerun unchanged GENESIS thresholds. Obtain GENESIS resolution of mass-spec revision and joint/inertia provenance before anatomical validation.
