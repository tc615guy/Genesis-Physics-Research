# HUMAN-003 — Replicate Single-Human Mesh Requirements & Deformable-Pipeline QA

**Program:** PROJECT HUMAN-003 | **Version:** 0.1.0 | **Date:** 2026-12-29  
**Execution Status:** **NOT LAUNCHED — `$0.00` REPLICATE CREDITS SPENT — AWAITING EXPLICIT USER AUTHORIZATION.**  
**Extends:** `research/HUMAN-001/HUMAN-001-REPLICATE-SINGLE-HUMAN-v0.3.md` *(preserved untouched)*

---

## 1. Strict Role Separation
The Replicate-generated asset provides **external human surface geometry & PBR appearance only**.
- **Authoritative skeleton:** `HUMAN-001` canonical 16-bone `de Leva (1996)` SI rig (`75.00 kg`, `1.75 m`, ISB right-handed frame), aligned in Blender.
- **Authoritative deformable layers:** Volumetric tetrahedral cage (`L1_skin`, `L2_adipose`, `L3_muscle`, `CORE_bone`) generated downstream from the validated watertight exterior surface (e.g., TetGen / fTetWild / Blender remesh → Warp tet pipeline), **never** trusted directly from raw generative output.

---

## 2. Requirements for One Realistic Replicate-Generated Human Mesh

### Pose & Anatomy
- Single adult male reference subject matching `HUMAN-001` (`1.75 m ± 0.02 m` after normalization), minimal neutral attire or clean anatomical base mesh, **neutral symmetrical A-pose** (arms `~30–45°` abducted from torso so armpit/inner-thigh surfaces never fuse!).
- Feet flat on `y = 0`, shoulder-width apart (`~0.20 m` center-to-center to prevent `PR #4`-style medial foot overlap!), head facing forward, hands slightly open (fingers separated enough for clean skinning).
- **No props, no loose hair ribbons, no capes, no baked floor pedestal, no fused limbs.**

### Geometry & Topology (Required for Both WebGL & Volumetric Tet-Meshing)
- **Watertight, 2-manifold closed shell** (zero holes, zero self-intersections, zero inverted normals, zero internal floating shells) so tetrahedralization (`fTetWild` / `TetGen`) produces strictly positive-volume tets.
- **Triangle budget:** `<= 35,000` skin triangles for Unity WebGL export *(higher-res source mesh allowed prior to Blender quad-retopology/decimation)*.
- **Clean quad-friendly flow** around flexion rings (shoulders, elbows, hips, knees, ankles, waist, neck) — minimum 3–5 edge loops per major joint hinge to support DQS/LBS + modal deformation without pinching.
- **UVs & PBR textures:** Single non-overlapping UV atlas, `max 2048 × 2048` px albedo, normal, and roughness maps (`.glb` embedded for clean Unity/Blender import).

### Provenance, Licensing & Budget
- Record exact **live Replicate model owner/slug/version hash**, prompt, seed, input image hash (if image-to-3D), model license (verify redistribution/research permission), and actual billed cost.
- **Pilot budget cap:** **`$3.00–$5.00` max** (single human mesh only; reusing `research/HUMAN-001/replicate_single_human_job.py` with `--max-cost-usd 5.0`).
- **Pre-launch blocker:** `REPLICATE_API_TOKEN`, live Replicate model version hash/price, and local **Blender** installation must be confirmed before executing.

---

## 3. Mandatory Blender QA Gate (`QA-01` .. `QA-08`)

Run `research/HUMAN-001/human001_blender_qa.py` plus the two **HUMAN-003 deformable-readiness checks** (`QA-07`, `QA-08`) before accepting the mesh into `H3-W1` or Unity:

| Gate ID | Criterion | Pass Threshold | Source |
|---|---|---|---|
| `QA-01-SCALE` | Height & transform normalization | `1.75 ± 0.02 m`, applied scale `(1, 1, 1)` | HUMAN-001 v0.3 |
| `QA-02-TOPOLOGY` | Mesh hygiene & WebGL budget | `0` NaN verts, `0` degenerate tris, `0` non-manifold edges, `<= 35,000` skin tris | HUMAN-001 v0.3 |
| `QA-03-RIG` | Canonical bone presence | All `16` `HUMAN-001` bones present, zero negative scale | HUMAN-001 v0.3 |
| `QA-04-JOINT-SYMMETRY` | Bilateral symmetry | Hip/ankle symmetry error `<= 15.0 mm` | HUMAN-001 v0.3 |
| `QA-05-SKINNING` | Clean vertex binding | `0` unbound verts, weight sum `1.0 ± 1e-4`, `<= 4` influences/vert | HUMAN-001 v0.3 |
| `QA-06-ORGANS` | Internal organ containment | `0` organ bbox corners outside exterior body, `<= 10,000` organ tris | HUMAN-001 v0.3 |
| **`QA-07-WATERTIGHT-TET`** | **Deformable-tissue manifold check** | `0` boundary/open edges, `0` self-intersections, signed volume `> 0.060 m³` and `< 0.090 m³` (consistent with `~75 kg` at `~1000–1060 kg/m³`) | **NEW — HUMAN-003** |
| **`QA-08-LAYER-CLEARANCE`** | **Bone-core to skin minimum gap** | Minimum radial distance from bone core proxy to exterior skin `>= 4.0 mm` over shin/skull/knuckles (`>= 10.0 mm` over thigh/abdomen) so 3-layer tets remain non-degenerate | **NEW — HUMAN-003** |

## 4. Exact Execution Flow (Only After Approval)
1. Confirm live Replicate slug/version hash & pricing in Replicate console.
2. Execute `research/HUMAN-001/replicate_single_human_job.py --dry-run` first, then run with `--max-cost-usd 5.0 --authorize-spend` once approved.
3. Align mesh in Blender to `HUMAN-001` 16-bone SI rig & confirm `QA-01..QA-08` all return `PASS`.
4. Generate volumetric 3-layer tetrahedral mesh for `H3-W1` and clean `.glb` for Unity WebGL.
