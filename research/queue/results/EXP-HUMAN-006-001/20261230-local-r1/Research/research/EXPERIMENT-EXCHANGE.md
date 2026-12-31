# GENESIS ↔ Ragdolls experiment exchange v1
Established 2026-12-29. This is a coordination protocol, not a runtime or scientific validation.

## Roles
- GENESIS: proposes versioned experiments, scientific assumptions and review criteria; independently reviews measured evidence.
- Local Ragdolls agent: pulls the requested revision, executes Unity on the Windows workstation, preserves original artifacts and publishes reviewed evidence.
- GitHub: issue queue and versioned knowledge exchange. No experiment is executed merely by opening an issue.
- Owner: approves any paid compute, broader access or release; no cloud spend is authorized by this protocol.

## Queue lifecycle
Use one GitHub issue per request, with an immutable experiment ID and revision, a link to the protocol at an exact commit, required inputs, executor, environment, budget ceiling, success criteria, and output paths.
1. REQUESTED: issue opened with scope and acceptance criteria.
2. CLAIMED: executor comments with intended source revision, environment and owner authorization if required. Avoid duplicate execution.
3. BLOCKED or RUNNING: report the actual state; blocked is not failed.
4. EVIDENCE_SUBMITTED: open a pull request containing the evidence, reference the issue, and post the PR link. Do not close the issue yet.
5. REVIEWED: GENESIS reviews the raw data, integrity, provenance and acceptance criteria. Record PASS, FAIL, INCONCLUSIVE, or UNVERIFIED separately from queue state.
6. CLOSED: after accepted evidence and review, close the issue. If a new experiment is needed open a new issue; never rewrite the historical result.
No automated polling, worker or GitHub Actions deployment is implied by this file.

## Repository conventions
- research/HUMAN-001/, research/HUMAN-002/, research/HUMAN-002C/: existing research and protocol history. Preserve original bytes and versions.
- evidence/<experiment-id>/<run-id>/: new immutable runtime exports, logs and source/config references; source revision and protocol revision recorded separately.
- reviews/<experiment-id>/<review-id>.md: independent review with cited evidence and unresolved uncertainties.
- Use unique run IDs and branches; open a PR for evidence or scientific changes. Never overwrite prior runs. Corrections are new files referencing superseded files.
- Use relative paths in reports when possible. Never fabricate files, claim synthetic tests are real runtime tests, or infer missing measurements.
- Separate measured, configured, derived and unavailable quantities. Include units, timestep, platform/version, source commit and any unknown build lineage.
- Include SHA-256 hashes of every evidence file (excluding the manifest itself) and verify them against source originals before transfer and after checkout. Existing Git blob IDs are not SHA-256 manifests. Preserve any original manifest byte-for-byte.
- Before committing, inspect staged paths and scan for credentials, secrets, private data and unlicensed assets. Do not commit tokens, .env files, Unity caches, or large binaries without explicit approval and suitable storage. If redaction is needed preserve originals locally and label derivatives with provenance; do not assert byte-for-byte equivalence.
- No RunPod or Replicate calls or charges without separate explicit approval.

## Evidence submission checklist
Issue ID, experiment revision, unique run IDs, exact command, actual environment, source/config provenance, inputs, measured outputs, raw logs, baseline comparison, validator report, threshold version, unresolved limitations, manifest and cost. Record failed, blocked and inconclusive outcomes as faithfully as passes.
