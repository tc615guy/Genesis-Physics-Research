# Local reproduction and paid launch controls

## Frozen source and layout

Begin at Git revision `1fe95c8b139c1e8490d06469f1c5481b461d59cd`. Fetch PR #6 head `85fed111f22e46c19b6991fbe2930e424405589f` as well. Keep the repository separate. Use Source as the working directory for the example commands. Its Tools folder mirrors the local scripts. Set REPO to the path of that checkout. Use new, empty run IDs. The archived Source directory contains a Unity lab overlay, no Unity cache or whole game. Always preserve original exports. Git line-ending conversion can affect script hashes.

```powershell
python -B Tools/HUMAN-003/sync_inputs.py $REPO
$src = 'Genesis/1fe95c8b139c'
$h = 'Tools/HUMAN-003'
python -B "$h/run_originals.py" $src "$h/Runs/originals-r1"
python -B "$h/preflight.py" $src "$h/Runs/preflight-r1"
python -B "$h/pilot_guards.py" $src "$h/Runs/mesh-plan-local"
```

The original workstation has the Phase 4-v5 snapshot and traces locally. For independent use the verified Git copies are sufficient. Populate Tools/HUMAN-002D/Snapshots/20261229-phase4-v5 and Runs/20261229-phase4-v5 with the original PR #6 snapshot and summary before running sync_inputs.py. The optional integrity.py also needs the eight original JSONs decompressed without reserialization. All input digests are supplied separately.

For numerical tests use a dedicated Python 3.12 environment with Warp 1.20.1, NumPy 2.6.0 and psutil 7.2.2. The launch container pins Linux wheels separately. The following commands use CPU and local compilation.

```powershell
python -B "$h/audit_original.py" $src "$h/Runs/warp-original-r1"
python -B "$h/compat_probe.py" $src "$h/Runs/compat-r1"
python -B "$h/warp_candidate.py" $src "$h/Runs/candidate-r5"
python -B "$h/repeat_cpu.py" $src "$h/Runs/candidate-r5-tree"
python -B "$h/refinement.py" $src "$h/Runs/refinement-480"
python -B "$h/check_ptx.py" "$h/Runs/aot-r5"
```

Earlier Warp snapshots are in the individual run folders. Run each snapshot as a script with the same source root and a fresh destination. Only candidate-r4 used `--cpu-iteration-study`. The default r4 run intentionally retains the 8-iteration failure. Candidate r5, its repeats and supplementary 480 Hz tests used the delivered source. The early 4.4 MB sample is launcher-only. Use the process-tree repeat for host memory.

Use signed Blender 4.5.4 LTS with factory settings. The portable Windows release was checked against SHA-256 `0de55df1d99e4e7152605022cb648e795d5d49209c5c5c4889e1a19fb401a054` and its valid Windows signature. The separately installed bpy wheel could not load under Windows Application Control. The following command ran against constructed fixtures only.

```powershell
blender --background --factory-startup --disable-autoexec --python-exit-code 2 --python "$h/qa_fixtures.py" -- $src "$h/Runs/blender-r1"
npm ci --prefix "$h/.mj-local" --ignore-scripts --no-audit --no-fund
node "$h/locomotion_e0.mjs" $src "$h/Runs/e0-r2"
```

For the lab, copy Assets/HUMAN-003 and its .meta into the existing Unity 6000.7.1f1 project. The game bootstrap needs the single exclusion in bootstrap.patch. Do not replace existing controllers. In a minimal Unity project the lab needs no game bootstrap. Editor and WebGL run commands follow. Provide Playwright via NODE_PATH and Chrome locally. The HTTP server and browser run in separate terminals.

```powershell
& "$h/unity.ps1" -Mode Run -Id editor-r2
& "$h/unity.ps1" -Mode Build -Id build-r2
python -m http.server 8084 --bind 127.0.0.1 --directory Builds/HUMAN003
node "$h/browser.cjs" "$h/Runs/chrome-r2"
```

## EXP-HUMAN-003-B0-001 · no authorization

The staged build context is under preflight-r1/build-context in [B0 evidence](../../EXP-HUMAN-003-B0-001/20261229-local-v1/). It contains only the pinned originals required for validation, hash-pinned wheel list, worker, guarded candidate and Containerfile. The 23 staged tests passed locally. Both actual Linux x86-64 wheels matched the declared digests. The local Docker engine was unavailable. The image has not run, been pushed or been deployed. Build the image locally from that context with `docker build -f Containerfile -t h3-b0:local .` and record the resulting immutable image digest before any rental.

The [Warp installation requirements](https://github.com/NVIDIA/warp#installing) for these PyPI wheels call for NVIDIA driver R580 or newer and a Turing-class or later GPU. The offline targets cover 75, 86 and 89. Require a single compatible NVIDIA device, working nvidia-smi, CUDA memory pool support and measured free headroom on the actual pod. Offline PTX cannot validate a driver's JIT, runtime, memory or performance.

- **Hold for review.** The original script cannot be used as a certified GPU experiment. An owner can authorize a diagnostic of a specific reviewed candidate. Budget USD 2 total, one attempt. Do not run the old unguarded script or the unrelated serverless Unity sweep. No automatic retry or Stage 2.
- Before any paid provisioning, obtain the live all-in quote, confirm external termination within 900 seconds of pod creation, arrange checkpoint retrieval and disable persistent fee sources. The worker does not create or terminate a pod. A local timer cannot end provider billing. Verify termination independently. [RunPod billing](https://docs.runpod.io/accounts-billing/billing) and [pod lifecycle](https://docs.runpod.io/pods/manage-pods) distinguish stopped resources from terminated resources.
- Guard inputs are named H3_OWNER_APPROVAL (exact approved experiment ID), H3_REVIEWED_SHA256 (reviewed candidate bytes), H3_POD_CREATED_EPOCH, H3_AUTO_TERMINATE_EPOCH, H3_EXTERNAL_TERMINATION_CONFIRMED, H3_SINGLE_GPU, H3_MAX_HOURLY_USD and H3_MAX_EXTRAS_USD. Set them only after actual explicit permission and verifying the provider schedule and quote. No credentials are passed into the worker. Missing or mismatched inputs block execution. These confirmations are operator attestations, not a provider-enforced balance limit.
- Cost check reserves 1,200 seconds at the upper rate plus all non-compute charges. At zero extras the conservative maximum is USD 6/hour. The worker independently checks one GPU and the available time. The solver has a 480-second watchdog, a substep deadline, per-case atomic checkpoints and a 600-second shell timeout. No GPU runtime duration was forecast from CPU timing.
- Export /workspace/h3-b0, including the case CSVs, h3_b0_report.json, GPU-wide sampled MiB and the actual_billed_rate_and_duration_log.json stub. Collect partial files even on failure. The external stop always takes priority over downloads. Terminate the pod and reconcile the provider invoice into a separate signed-off record with actual rate, duration, storage, fees and total. Missing billing remains unverified. Do not declare a pass based on a return code.

## EXP-HUMAN-003-MESH-001 · no authorization

The [Replicate model documentation](https://replicate.com/tencent/hunyuan-3d-3.6) lists a 40,000-face minimum and separate PBR and custom face-count pricing. The public indication at review was USD 0.50 plus two USD 0.20 additions, or USD 0.90 for one source, subject to live verification. This is neither an invoice nor an approved quote. The proposed ceiling is USD 5, one prediction only. No chargeable rigging, props or retries.

- The HUMAN-001 request wrapper supports a dry prompt and a version-pinned submission. Its six-check acceptance logic and USD 7 limit do not govern this pilot. The separate pilot_guards.py uses the original version-pinned request helper only after the stricter checks. The content pipeline supplies the single human source and output URL parsing. PBR and face count appear in the staged JSON. The original prompt-only dry run is labeled separately.
- Confirm the exact model hash, pinned endpoint support, current schema, terms for research and redistribution, final quote and a locally configured REPLICATE_API_TOKEN. The public [official model API](https://replicate.com/docs/topics/models/official-models) may expose only a moving version. If no verifiable version is available, hold for a protocol decision. No seed or input image was invented.
- After explicit approval only, the guarded single submission takes a new output path, --submit-once, --owner-approval with the exact mesh experiment ID, --verified-usd, --version, --pin-supported and --rights-verified. It writes an attempt marker before the single POST. Reconcile uncertain submission state using the existing prediction ID. Never retry blindly. Keep provider responses and temporary URLs private. Verify billed cost, prompt, version, output digest and rights before further work.
- Retopologize the exterior in Blender, apply transforms in SI metres, use one UV atlas and embedded albedo, normal and roughness maps at most 2K. Inspect neutral pose, foot spacing, limb separation, three to five flexion loops, deformations and anatomical coverage. Bind the canonical 16-bone rest rig. The checker expects ExteriorBody, HumanRig, OrganGroup and CoreProxies with world-space spherical empties tagged by h3_region and radius_m. Check all regions in mesh_qa.py. Then run Blender with --background --factory-startup --disable-autoexec followed by the prepared .blend, --python-exit-code 2 --python Tools/HUMAN-003/mesh_qa.py -- SOURCE_ROOT NEW_OUTPUT. Preserve the original and supplementary reports. Require every QA ID and manual review before importing any asset. No real subject was accepted.

No RunPod or Replicate API was called during this work. The 22 synthetic guard cases test missing approval, mismatched experiments, invalid charges, budget boundaries, termination windows and code hashes without submitting any job.
