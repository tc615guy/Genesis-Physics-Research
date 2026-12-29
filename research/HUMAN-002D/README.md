# HUMAN-002D — experimental phased controller

Implementation: `Unity/Assets/HUMAN-002D/`.

Measurements and report: `../../evidence/HUMAN-002D/20261229-phased-editor-webgl-v1/`.

Use Unity 6000.7.1f1 with the included package manifest and physics/JSON modules. For the existing Ragdolls project, import the new HUMAN-002D folder and apply the minimal bootstrap exclusion shown in `Methods/BOOTSTRAP-INTEGRATION.patch` only if absent. The exact reference body builder and WebGL telemetry bridge are supplied in evidence `Dependencies/Assets/HUMAN-001/Runtime/`; do not create duplicate classes if they already exist. A blank Unity project can use those dependencies without the production bootstrap.

Run Editor: `Human002DExecute.Run` via the recorded CLI arguments in Methods/run_phase.ps1. Build final WebGL: `Human002DWebBuild.Build` with `-buildTarget WebGL`. Serve Builds/HUMAN002D locally; browser driver details and actual exports are included. Local build binaries are deliberately excluded from this research PR.

This candidate is NOT ready for promotion: corrective recovery and final landing-regression cases fail. Better voluntary results in earlier Phase 4 revisions and all failed revisions are preserved. No prior HUMAN source/data or scientific outcome thresholds were modified. Independent GENESIS review requested through Issue #5.
