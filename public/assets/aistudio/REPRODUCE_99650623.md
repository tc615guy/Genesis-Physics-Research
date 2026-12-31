# Reproduction Instructions — Paired Forward30 Traces (`inc1c` RECOVERED vs `inc3` FELL)

## Environment & Physics Contract
- **Engine:** Unity `6000.7.1f1` (Editor batchmode, headless)
- **Physics Solver:** PGS (`m_SolverType: 0`), fixed timestep `dt = 1/120 s` (`8.333 ms`)
- **Repository Branch:** `grok-bot`
- **Frozen Baseline Commit / Tag:** `4e3f080` (tag `h7-stepdir-baseline-1of10`)
  - Physics hash identity: `6b1b62035d4c8dcb936fa8422cfee725327ecefa20af6d2b97526b94409db4e7` (bit-identical to `7ce6da4`)
- **Trial:** `H7-STEP-DIR` Trial 0 (`Forward30`)
  - **Seed:** `70100` (`baseSeed = 701`, `idx = 0`, `seed = 701 * 100 + 0`)
  - **Push Tick:** `255` (`2.125 s`)
  - **Initial Standing Lean:** `0.4887255°`
  - **Push Direction:** `0.0°` (`+Z` forward)
  - **Push Impulse:** `30.0 N·s`

## Exact Commands
Both runs execute the exact same `run.ps1` harness with per-tick tracing enabled:

```powershell
$env:H7_TRACE = "1"
$env:H7_BWD_DIAG = "1"
powershell -ExecutionPolicy Bypass -File Tools/HUMAN-006/run.ps1 -Name <run-name> -Stage StepDir
```

1. **`inc1c` (RECOVERED):** Apply single-owner DOF arbiter on `waist` and `hips[stance]` during `Unloading/Swing/Landing` on top of `h7-stepdir-baseline-1of10`, with the baseline swing-foot orientation block (inverted roll sign `-0.4f * rollTilt`). Run the command above.
2. **`inc3` (FELL):** Apply `inc1c-to-inc3.diff` (sole change: `CaptureStep.cs` swing-foot pitch/roll orientation block; `PosturalBalanceController.cs` is bit-identical between `inc1c` and `inc3`). Run the exact same command above.

## Included Artifacts
- `forward30-inc1c-recovered-trace.csv` — Full 1201-tick state trace (`Forward30`, `inc1c`)
- `forward30-inc1c-recovered-joints.csv` — 186-tick joint/IK/GRF/clearance trace (`t = 250..435`, `inc1c`)
- `forward30-inc1c-recovered-summary.json` — Trial summary JSON (`inc1c`)
- `forward30-inc3-fell-trace.csv` — Full 768-tick state trace (`Forward30`, `inc3`)
- `forward30-inc3-fell-joints.csv` — 186-tick joint/IK/GRF/clearance trace (`t = 250..435`, `inc3`)
- `forward30-inc3-fell-summary.json` — Trial summary JSON (`inc3`)
- `inc1c-to-inc3.diff` — Exact unified diff between `inc1c` and `inc3` (`CaptureStep.cs` only)
- `ANALYSIS.md` — Quantitative planned-vs-actual mechanics analysis
- `GENESIS_REVIEW_REQUEST.md` — Structured independent review request
- `SHA256SUMS` — SHA-256 checksums for every file in this package


## Directional Pipeline Instrumentation (`H7_DIR_PIPE=1`)
- `directional-pipeline-baseline.csv` — Per-tick full directional pipeline for `Forward30`, `ForwardLeft30`, and `Forward65` (world perturbation, CoM/XCoM, `pelvis`/`stanceFoot`/`heading` transforms, selector inputs & branch, planned foot target, IK target, actual touchdown, resulting CoM direction) recorded on `h7-stepdir-baseline-1of10` with `$env:H7_DIR_PIPE="1"`.
- `DIRECTIONAL_DIVERGENCE_ANALYSIS.md` — Stage-by-stage divergence numbers split into `H-A` (Direction Selection: `ForwardLeft30`) and `H-B` (Landing Stability: `Forward30`), with isolated candidate tables (`Cand A/A2/B`, `Corr 1–5`, reproducibility SHA-256s) and promotion verdict.
