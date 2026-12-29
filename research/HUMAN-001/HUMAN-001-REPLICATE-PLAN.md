# GENESIS BRAIN Ω — HUMAN-001-REPLICATE-PLAN.md
**Program:** PROJECT HUMAN-001 | **Credit Budget Cap:** $18.00 USD (HARD CAP — DO NOT SPEND YET)  
**Pricing Disclaimer:** No Replicate provider prices are fabricated here. Check live Replicate model pricing prior to triggering runs.

---

## 1. Strategic Rule: AI Generates Appearance, NOT Anatomical Ground Truth
Existing pipeline references: **Hunyuan 3D 3.6** (GLB/PBR asset generation), **Uthana `create-character-v1`** (experimental character generation), **Blender** (processing/alignment), **Unity WebGL** (final runtime).

**Do NOT assume an AI-generated mesh has medically accurate bone proportions, joint rotation centers, closed manifold topology, or valid organ placement.**

| Asset Type | Recommended Source | Why |
|---|---|---|
| **Visual exterior human mesh & concept variations** | **Replicate (Hunyuan 3D / Uthana)** + Blender cleanup | Strong for visual surface quality, clothing-free neutral base silhouette, rapid iteration. |
| **Skin albedo, roughness, normal, micro-detail maps** | **Replicate** | High visual realism impact per dollar. |
| **Injury/bruise/thermal surface decal & material experiments** | **Replicate** (texture maps / layered masks) | Cheap PBR experimentation driven by simulation state variables (never hardcoded animation). |
| **Standardized articulated skeleton & joint centers** | **Curated anatomical reference (ISB / de Leva 1996)** + Blender | Must be exact for mass/inertia/kinematics — AI generation is NOT trustworthy here. |
| **Simplified internal organs (brain, heart, lungs, liver, kidneys, spleen)** | **Curated CC/medical reference anatomy** (decimated in Blender) or sculpted primitives matched to ICRP 89 volumes | Exact positioning inside ribcage/skull/pelvis matters for the Live Anatomy View; AI meshes frequently misplace or fuse organs. |
| **Physics collision capsules / hulls / FEM tets** | **Procedural generation in Blender/Python from skeleton** | Must be watertight, convex/capsule, non-interpenetrating, zero degenerate triangles. |

---

## 2. Spending Allocation Cap ($18.00 Total)

| Workstream | Budget Limit | Notes |
|---|---|---|
| **Human character base mesh & skin PBR materials** | **$7.00** | Single canonical neutral A-pose/T-pose adult male (~1.75 m proportions) — zero decorative props/bar stools yet. |
| **Anatomical visual textures & surface cutaway experiments** | **$5.00** | Layered muscle/ribcage/organ surface texture maps aligned onto curated geometry for Live Anatomy View. |
| **Surface state material maps (bruising, erythema, thermal tint)** | **$3.00** | Parameterized shader masks driven by mechanical impulse / thermal state from Unity. |
| **Retries & QA validation reserve** | **$3.00** | Reserved strictly for fixing topology/seam failures caught by automated QA. |
| **Decorative environments / props** | **$0.00** | **Explicitly deferred** until the single interactive human passes EXP-001 through EXP-005. |

---

## 3. Automated Blender / Python Asset QA Gate (Mandatory Before RunPod or Unity)
Every generated or edited `.glb` / `.fbx` asset must pass all 8 automated checks:

1. **Mesh Topology:** Watertight/manifold where used for FEM/collision; zero NaN vertices, zero non-manifold edges, zero zero-area/degenerate triangles; WebGL budget target (e.g., 15k–35k tris visual skin, <10k tris combined internal organ overlay — provisional engineering target).
2. **Scale & Proportions:** Total height `1.75 m +/- 0.02 m` (SI meters, scale factor `1.0, 1.0, 1.0` applied); limb ratios checked against `HUMAN-001-SPEC.json`.
3. **Rig Compatibility:** Single canonical root (`pelvis`), exact bone naming matching ISB/Unity Humanoid mapping, zero negative scale bones.
4. **Joint Alignment:** Rotation centers aligned to bony landmarks (hip, knee, ankle, shoulder, elbow, wrist, spine levels) within provisional tolerance `<= 15 mm`.
5. **Skinning Weights:** Every vertex normalized (`sum(weights) == 1.0 +/- 1e-4`), max 4 bone influences per vertex (WebGL GPU skinning compatibility), zero unbound floating vertices.
6. **Anatomical Correspondence:** Simplified internal organ meshes fit strictly *inside* cranial/thoracic/abdominal inner cavities with zero clipping through ribcage/skin at rest pose.
7. **Collision Geometry:** Convex hulls / capsules generated separately from render mesh; zero resting self-interpenetration between adjacent non-parented segments.
8. **Rendering Performance:** PBR textures compressed / power-of-two (max 2K albedo/normal/mask for WebGL initial budget), single draw-call/atlas consolidation where practical.
