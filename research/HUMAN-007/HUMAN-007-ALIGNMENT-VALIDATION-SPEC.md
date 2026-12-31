# HUMAN-007 — Anatomical & Visual Alignment Audit & Validation Spec (Mission 2)

**Audited Commit:** `grok-bot` @ `f034850bef` *(character integration + `H7CharacterAudit.cs` + `Exterior.cs` + `H7_Male_Runtime.prefab`)*  
**Reference:** `research/HUMAN-007/asset-pipeline/PROTOTYPE_V2.md` (`6190596`) & `human001_reconciled_1750mm.xml` (`1.750 m`, `75.0 kg`, `16` segments)  
**Classification:** **`CONTRADICTS_ALIGNMENT_CLAIM`** *(several concrete root causes found directly in prefab & C# source; existing `0.0000 mm` drift audit is mathematically circular)*

---

## 1. Independent Source & Data Findings at `f034850`

### 1.1 Smoking Gun: Why the `1.7515 m` Blender Fit Became `1.8596 m` in Unity (`+108.06 mm`, `+6.17%`)
- **Blender export (`PROTOTYPE_V2.md` / `h7_prototype_v2_report.json`):** `height_after_fit_m = 1.75154 m` (crown `1.7513`, sole `-0.0003`, `+1.5 mm` over `1.750 m`).
- **Unity runtime (`editor-audit.txt`):** `VISUAL_HEIGHT_M = 1.8596 m` (`minY = -0.0022`, `maxY = 1.8574`).
  - Note `head_neck` link matches XML (`1.5131 m` vs `1.512 m`, `+1.1 mm`) and `foot_L` link matches XML (`0.0712 m` vs `0.070 m`, `+1.2 mm`).
  - Yet crown sits **`0.3443 m`** above `head_neck` vs XML **`0.2380 m`** — **`+106.30 mm` excess above the neck!**
- **Verified Root Cause in `H7_Male_Runtime.prefab` (`lines 1547–1605`) & `Assets/RagdollsV1/Exterior.cs:102`:**
  - `PROTOTYPE_V2.md` **already baked** the MPFB macro & valgus shape keys into the exported mesh geometry, and notes **clothing has `0` shape keys**.
  - **Yet `H7_Male_Runtime.prefab` leaves 6 non-zero blendshape weights enabled on `Human_h7`:**
    - `32.6766, 32.6766, 32.6766` (`$md-$as-$ma-$yn`, `$md-$ca-$ma-$yn`, `$md-$af-$ma-$yn`)
    - `99.02` (`$md-universal-$ma-$yn-$av$mu-$av$wg`)
    - `100, 100` (`l-leg-valgus-incr`, `r-leg-valgus-incr`)
  - `Exterior.cs:102` copies all non-zero weights verbatim into the runtime `SkinnedMeshRenderer`, **double-applying the MPFB adult-male macro/valgus morphs onto `Human_h7` while clothing stays unmorphed!**
  - *Verification status:* **`PARTIALLY_SUPPORTED` / HIGH-CONFIDENCE HYPOTHESIS** — verify directly in Unity by zeroing those 6 non-ARKit keys on `Human_h7` and re-measuring `VISUAL_HEIGHT_M` and `FOOT_L` bounds! *(Also check why Blender exported `59` body shape keys while Unity imported `58` — likely `Basis` stripped.)*

### 1.2 Undetected Foot Lateral Offset (`-17.05 mm`) & Toe Overhang (`+20.30 mm`)
Computed independently from `editor-audit.txt` (`VISUAL_FOOT_L` vs `PHYSICS_FOOT_L` bounds):

| Foot L Metric | Visual Mesh (Unity) | Physics Collider | Delta (Visual − Physics) |
|---|---:|---:|---:|
| `minY` (sole) | `-0.0022 m` | `+0.0001 m` | `-2.26 mm` |
| `minZ` (heel) | `-0.0349 m` | `-0.0365 m` | `+1.60 mm` |
| `maxZ` (toe) | `+0.2342 m` | `+0.2139 m` | **`+20.30 mm` overhang** |
| `lenZ` (total length) | `0.2690 m` | `0.2504 m` | **`+18.70 mm`** |
| `minX` (lateral edge) | `-0.1685 m` | `-0.1501 m` | **`-18.40 mm` overhang** |
| `maxX` (medial edge) | `-0.0657 m` | `-0.0500 m` | **`-15.70 mm` inward** |
| **Center `X`** | **`-0.1171 m`** | **`-0.1001 m`** | **`-17.05 mm` lateral shift** |

*(Previously `CHARACTER_INTEGRATION.md` flagged only the `+20.28 mm` toe overhang and missed the **`-17.05 mm` lateral X shift** — likely driven by double-applied `l-leg-valgus-incr = 100%`!)*

### 1.3 `EXT_MAX_BIND_ERR_M = 2.135716 m` & `Exterior.cs` Binding Defects
- **`Assets/RagdollsV1/Exterior.cs:69–82`:** Computes `originOffset = physicsPelvis.position - srcPelvis.position` on line 69 and **never uses it**. Instead it sets `vb.localPosition = Vector3.zero` and `vb.localRotation = srcBone.rotation` (copying a **world** rotation into a **local** transform under `linkT`).
- **`Assets/RagdollsV1/Exterior.cs:143–144`:** Computes `renderedPivot = (vb.localToWorldMatrix * Mesh.bindposes[i]).inverse.MultiplyPoint3x4(vb.position)` and compares it to `root.InverseTransformPoint(vb.position)` — producing **`2.135716 m` bind error**! That formula mixes mesh-bind space with `root`-local space and exposes a real bindpose/transform mismatch that must be fixed or properly parameterized.
- **Asymmetric `hand_R` rest rotation (`editor-audit.txt`):** `hand_R` has `localRotEuler = (270.0, 90.0, 0.0)` while `hand_L` has `(0.0, 180.0, 180.0)` — verify mirroring and skin deformation under wrist flexion/extension and pronation/supination.
- **Pelvis landmark mismatch (`70.54 mm` vertical):** MPFB `joint-pelvis` sits at hip height (`z ≈ 0.921 m`), whereas physics `pelvis` root link sits at `z = 0.992 m`. Resolve explicitly by recording the anatomical pelvis **landmark offset** separately from bone transform error.
- **Right foot (`foot_R`) omitted from `editor-audit.txt`:** Only `foot_L` bounds were measured. Always audit **both** feet (`L` and `R`).

### 1.4 Why `H7CharacterAudit.cs` `LogDrift() = 0.0000 mm` Is Circular
In `H7CharacterAudit.cs`, `LogDrift()` records `restLocalPos[nm]` / `restLocalRot[nm]` from the **already parented** visual bone `vb` at frame 0, then checks whether `vb` still sits at `lk.TransformPoint(restLocalPos[nm])` during motion. Because `vb` is a rigid child of `linkT`, **`deltaMm = 0.0000` and `maxRotDeg = 0.0000` are mathematical tautologies** — they pass even if the character is `11 cm` too tall, shifted sideways, or heavily stretched/penetrated.

---

## 2. Independent Non-Circular Validation Methodology

Every metric below measures the **actual deformed world-space mesh vertices** (via `BakeMesh`) against **independent physical references** (XML joint anchors, physics collider boxes, floor plane, and rest-pose surface distances) — **never** parented transform offsets.

### 2.1 Static Rest-Pose Gates (Before Enabling Motion)
1. **Stature & Segment Crown Check:** Bake all visible SMRs (`body`, `hair`, `suit`, `shoes`) and separately bake `body`-only.
   - `body`-only height vs `1.750 m` XML: **`≤ ±10 mm`** (`[1.740, 1.760] m`).
   - Full-asset (with hair/shoes) height vs `1.750 m`: report explicitly (`≤ +25 mm` hair, shoe sole `≤ ±5 mm` offset).
2. **Non-Circular Blendshape Hygiene Gate:** Assert **all** non-expression/baked MPFB macro & proportion shape keys (`$md-*`, `*-valgus-*`, `*-height-*`, etc.) are **`0.0`** at runtime (or stripped at export). Only verified ARKit facial keys (`52`) may be driven by `FaceRig`.
3. **Independent Anatomical Landmark Alignment (Both Sides L & R):** Measure actual mesh-space anatomical landmarks (using vertex-group centroids or surface-band extrema: acromion, lateral epicondyle, radial styloid, greater trochanter, lateral femoral condyle, lateral malleolus, calcaneus, hallux tip, C7, crown) against XML physical joint anchors in world space:
   - Mean 3D error (excluding defined pelvis-root offset): **`≤ 10 mm`**
   - Max 3D error (any non-pelvis landmark): **`≤ 20 mm`**
   - L/R mirror symmetry error (`|x_L + x_R|`, `|y_L - y_R|`, `|z_L - z_R|`): **`≤ 3 mm`**
4. **Bilateral Foot-Sole & Collider Containment (`L` and `R`):**
   - Sole bottom `|minY_vis - minY_phys|`: **`≤ 3 mm`**
   - Heel `|minZ_vis - minZ_phys|`: **`≤ 5 mm`**
   - Toe `|maxZ_vis - maxZ_phys|`: **`≤ 8 mm`** (preferred `≤ 5 mm` once fitted shoes match the `0.250 m` physics box!)
   - Lateral/medial center `|cx_vis - cx_phys|`: **`≤ 5 mm`**
   - Width `|widX_vis - widX_phys|`: **`≤ 8 mm`**
5. **Valid Bindpose Verification (Replaces Broken `EXT_MAX_BIND_ERR_M`):**
   - At rest pose, transform a test vertex `v_rest` through the exact GPU skinning formula `sum_j w_j * (B_j * bindpose_j) * v_rest` and compare to `v_rest` in world space: max vertex error **`≤ 0.5 mm`** (`0.0005 m`) across **all** `8` SMRs.
6. **Bone Rest-Frame Symmetry & Length Ratio:**
   - Compare visual segment lengths `||joint_child - joint_parent||` to XML physics segment lengths: ratio **`[0.97, 1.03]`** (`≤ ±3%`).
   - Verify bilateral hand/foot/arm/leg bone rest frames are properly mirrored (fix/explain `hand_R (270, 90, 0)` vs `hand_L (0, 180, 180)`).

### 2.2 Full-ROM Skin Deformation & Clothing Penetration Gates
Sweep each joint individually to its anatomical min/max limits (`shoulder`, `elbow`, `wrist`, `hip`, `knee`, `ankle`, `trunk`, `neck`):
1. **Edge-Length Stretch Ratio (Skin & Suit):** For every triangle edge spanning a joint neighborhood, `max(L_posed / L_rest) ≤ 1.85` (warn `> 1.50`), `min(L_posed / L_rest) ≥ 0.45` (flags collapsing/candy-wrapper twist).
2. **Surface Normal Flip Count:** **`0`** inverted triangles outside concealed mouth/inner-eye geometry.
3. **Body-Through-Clothing Poke-Through:** Raycast/signed-distance check from body vertices to outer `suit03` mesh: **`≤ 0.5%`** exposed torso/shoulder skin area outside collar/cuff openings.
4. **Volume Preservation (Local Cross-Section):** Joint cross-section area at `90°` knee/elbow flexion stays within **`[0.75, 1.25]`** of rest area (flags linear-blend skinning collapse — motivates dual-quaternion skinning or corrective blendshapes if exceeded).

### 2.3 Dynamic Stepping & Falling Visual-Physical Consistency
Sample at `Standing`, `WeightShift`, `Forward30` mid-swing, `Forward30` TD, `Backward30` mid-swing, `Backward30` fall impact, `Left45`/`Right45` swing:
1. **Visual-vs-Physical Floor Penetration (`BakeMesh` lowest vertex vs floor):**
   - Standing & quiet stepping: **`minY_vis ≥ -5 mm`** (`-0.005 m`).
   - Fall impact peak: **`minY_vis ≥ -18 mm`** (tightly tracking `maxDepthM ≤ 15 mm` physics limit).
2. **Visual-vs-Physical Foot Ground Gap:** When `FloorContactSensor.Grounded == true` on a foot, lowest visual sole vertex height **`≤ +8 mm`** (no floating foot).
3. **Visual Support-Box Alignment:** Project visual heel/toe/medial/lateral extrema onto floor during stance; report signed offset vs physics `SupportPolygon` hull (target **`≤ 8 mm`** max boundary discrepancy).
4. **Self-Intersection Check:** Visual thigh-to-thigh, forearm-to-hip, and hand-to-jeans penetration depth during neutral standing and `Forward30` stepping: report max mm (target **`≤ 15 mm`** until soft limb-to-hip collider/offset is added).
5. **Hardware GPU Performance Gate:** Re-run `PERF.md` on **non-headless hardware Chrome** (ANGLE D3D11 / Radeon 860M) — target `≥ 55 FPS` mean, `p95 ≤ 18.5 ms`, `0` console errors, `≤ 120 MB` Unity reserved.

---

## 3. Summary Acceptance Table (Quick Reference)

| Check ID | Metric | Pass Criterion | Current `f034850` Status |
|---|---|---|---|
| `ALIGN-01` | Body height vs `1.750 m` | `1.740–1.760 m` | **FAIL (`1.8596 m`, `+109.6 mm`)** |
| `ALIGN-02` | Baked macro blendshapes active at runtime | `0` non-ARKit morphs > `0` | **FAIL (`6` active @ `32.7–100%`)** |
| `ALIGN-03` | Foot `L` & `R` sole / heel / toe / X-center delta | `≤ 3 / 5 / 8 / 5 mm` | **FAIL (`L`: toe `+20.3`, X `-17.1 mm`; `R` unmeasured)** |
| `ALIGN-04` | GPU skinning rest identity error | `≤ 0.5 mm` | **FAIL / INVALID (`EXT_MAX_BIND_ERR_M = 2.136 m`)** |
| `ALIGN-05` | Bilateral bone-frame symmetry (`hand_L` vs `R`) | mirrored / justified | **FLAGGED (`hand_R` `(270,90,0)` vs `L` `(0,180,180)`)** |
| `ALIGN-06` | Full-ROM stretch, flip, poke-through | `[0.45, 1.85]`, `0` flips, `≤ 0.5%` | **UNMEASURED** |
| `ALIGN-07` | Dynamic `BakeMesh` floor gap / penetration | `[-5, +8] mm` stance; `≥ -18 mm` fall | **UNMEASURED** |
| `ALIGN-08` | Hardware Chrome WebGL FPS (`MPFB` v2) | `≥ 55 FPS` mean, `p95 ≤ 18.5 ms` | **UNVERIFIED (SwiftShader `13.92 FPS` only)** |
