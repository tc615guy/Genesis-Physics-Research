# HUMAN-001 Phase 3 — Replicate Single-Human Generation Job & Blender QA Gate
**Program:** PROJECT HUMAN-001 | **Version:** 0.3.0 | **Date:** 2026-12-28  
**Execution Status:** **NOT LAUNCHED — $0.00 CREDITS SPENT — AWAITING EXPLICIT USER AUTHORIZATION.**

---

## 1. Environment & Access Audit (Verified This Session)
- **Replicate API token present:** **NO** (`REPLICATE_API_TOKEN` absent).
- **Replicate Python SDK installed:** **NO** (`replicate: False`, `requests: False`).
- **Blender installed locally:** **NO** (`blender: NOT_FOUND`, `bpy: False`).
- **Existing pipeline references (from `HUMAN-001-REPLICATE-PLAN.md`):** Hunyuan 3D 3.6 (GLB/PBR mesh generation) / Uthana `create-character-v1` (experimental character pipeline). Exact live Replicate model slugs, version hashes, and pricing **must** be verified in the Replicate console before executing — none are fabricated here.

---

## 2. Single-Human Target Spec (Neutral Reference Subject)
- **Subject:** Single adult male, clothing-free neutral anatomical base mesh (or minimal neutral shorts), **A-pose / T-pose**, feet flat, symmetrical, closed silhouette.
- **Target scale after Blender normalization:** `1.75 m ± 0.02 m`, right-handed SI meters, transforms applied `(1, 1, 1)`.
- **Format:** `.glb` with embedded PBR maps (`max 2K` albedo/normal/roughness for initial WebGL budget).
- **Pilot budget cap:** **`$3.00–$5.00` max** (strictly within the `$7.00` base-mesh line item of the `$18.00` total Replicate cap).
- **Hard rule:** AI generates **appearance only**. The canonical skeleton (`16` bones matching `de Leva 1996`), joint rotation centers, and simplified internal organs come from curated anatomical reference aligned in Blender.

---

## 3. Exact Execution & Mandatory Blender QA Flow
```bash
# 1. Local dry run (no API calls, $0 spent)
python3 research/HUMAN-001/replicate_single_human_job.py --dry-run

# 2. ONLY AFTER verifying live model slug/version/price & explicit approval:
export REPLICATE_API_TOKEN="<YOUR_TOKEN>"
python3 research/HUMAN-001/replicate_single_human_job.py \
  --model-version "<VERIFIED_OWNER/MODEL:VERSION_HASH>" \
  --input-image "<OPTIONAL_FRONT_APOSE_IMAGE_URL>" \
  --prompt "Anatomically proportioned adult male human, neutral standing A-pose, symmetrical arms slightly away from torso, feet shoulder-width flat on ground, bald/short hair, neutral gray studio background, clean surface topology, no props, no clothing" \
  --max-cost-usd 5.0 \
  --authorize-spend \
  --out research/HUMAN-001/evidence/replicate_job_record.json

# 3. Import generated .glb into Blender, align to 1.75 m + canonical 16-bone rig + organ proxies,
#    then run the MANDATORY QA gate before accepting the mesh for Unity or RunPod:
blender --background human001_ref_male.blend \
  --python research/HUMAN-001/human001_blender_qa.py -- \
  --mesh ExteriorBody --armature HumanRig --organs OrganGroup \
  --out research/HUMAN-001/evidence/qa_report.json

# 4. Enforce acceptance gate programmatically (exits non-zero if any QA check fails):
python3 research/HUMAN-001/replicate_single_human_job.py \
  --verify-qa research/HUMAN-001/evidence/qa_report.json
```

---

## 4. Acceptance Criteria (All Must Pass in `qa_report.json`)
- `QA-01-SCALE`: `1.75 ± 0.02 m`, applied scale `(1, 1, 1)`.
- `QA-02-TOPOLOGY`: `0` NaN verts, `0` degenerate tris, `0` non-manifold edges, `<= 35,000` skin tris.
- `QA-03-RIG`: All `16` canonical bones present (`pelvis`, `middle_trunk`, `upper_trunk`, `head_neck`, bilateral arms & legs), no negative scale.
- `QA-04-JOINT-SYMMETRY`: Bilateral hip symmetry error `<= 15.0 mm`.
- `QA-05-SKINNING`: `0` unbound verts, weight sum `1.0 ± 1e-4`, `<= 4` influences/vertex.
- `QA-06-ORGANS`: `0` organ bbox corners outside exterior body, `<= 10,000` organ tris.
