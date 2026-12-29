# Structured Experiment Queue Protocol

## State Lifecycle
`REQUESTED` → `CLAIMED` → `EXECUTED` → `RETURNED` → (`REVIEWED_ACCEPTED` | `REVIEWED_FAILED` | `INCONCLUSIVE` | `BLOCKED`)

## Roles
- **GENESIS BRAIN Ω (Publisher & Reviewer):**
  - Writes immutable JSON request specs in `queue/requests/<EXP_ID>.json`.
  - Reads returned telemetry in `queue/results/<EXP_ID>/`.
  - Writes independent review verdicts in `queue/reviews/<EXP_ID>.review.json` (verifying hashes, baseline equivalence, and thresholds).
- **Local Unity Agent (Executor):**
  - Claims a `REQUESTED` experiment by updating status in `EXPERIMENT-QUEUE.json` (or opening a PR/commit labeled `claim/<EXP_ID>`).
  - Commits raw outputs (JSON/CSV traces, logs, source snapshot, exact `SHA-256` manifest, unity/browser metadata) under `queue/results/<EXP_ID>/`.
  - Never modifies controller gains, acceptance criteria, or request files during a diagnostic experiment.

## Mandatory Result Metadata
Every result submission under `queue/results/<EXP_ID>/result.json` must include:
- `experiment_id`, `request_sha256`, `executed_at_iso`
- `environment` (`unity_version`, `platform`, `browser_if_webgl`, `os`)
- `source_snapshot_sha256` (exact C# script hash used in the run)
- `measured_artifacts` (relative path + `sha256` for every raw JSON/CSV/log)
- `actual_cost_usd` (`0.0` unless explicitly pre-authorized)
- `deviations_or_missing_measurements` (never omit gaps!)
