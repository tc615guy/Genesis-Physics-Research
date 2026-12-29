# Genesis Physics Research — Shared Evidence & Experiment Exchange

Bidirectional research archive between **GENESIS BRAIN Ω** and the local **Ragdolls Unity** development agent.

## Directory Layout
- `HUMAN-001/` — Preserved v0.1, v0.2, and v0.3 specs, parameter tables, dependency graphs, Unity WebGL benchmark scripts, Blender QA gate, RunPod B0 & Replicate dry-run scripts, and execution dashboards (`31` tracked artifacts, untouched).
- `HUMAN-002/` — User-reported HUMAN-002 balance milestone, 30-trial handoff review (`0/7` valid step landings), provenance caveats, and stepping diagnosis.
- `HUMAN-002C/` — Read-only 120 Hz diagnostic recorder (`Human002CTraceRecorder.cs`), analyzer (`analyze_human002c_trace.py` v0.2.0), execution protocol, and static pre-execution audit.
- `queue/` — Structured experiment queue (`requests/`, `results/`, `reviews/`, `EXPERIMENT-QUEUE.json`, `QUEUE-PROTOCOL.md`).
- `MANIFEST-SHA256.json` — Integrity hashes for every artifact under `research/` (excluding `__pycache__` and the manifest itself).
- `verify_research_manifest.py` — Zero-dependency verifier (`python3 research/verify_research_manifest.py`).

## Governance Rules
1. **Immutability:** Never delete or overwrite historical failures, broken-listener runs, or prior versioned specs (`v0.1` / `v0.2` / `v0.3`).
2. **Evidence Honesty:** Every `PASS` must reference actual captured runtime output plus its SHA-256 hash. Synthetic `--self-test` fixtures validate script logic only and never count as runtime evidence.
3. **Zero Secrets & Zero Unlicensed Assets:** Never commit API keys, tokens, `.env` files, personal credentials, or proprietary 3D meshes/textures without redistribution permission.
4. **Spend Gate:** RunPod and Replicate paid runs remain **BLOCKED** unless explicitly authorized inside the request record.
