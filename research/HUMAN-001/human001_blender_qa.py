#!/usr/bin/env python3
"""
GENESIS BRAIN OMEGA — PROJECT HUMAN-001 (Phase 2)
File: human001_blender_qa.py
Version: 0.2.0
Purpose: Automated Blender (bpy) anatomical alignment & asset QA gate for the
         single 1.75 m reference human BEFORE spending RunPod GPU credits.

Usage inside Blender:
    blender --background path/to/human.blend --python human001_blender_qa.py -- \
        --mesh ExteriorBody --armature HumanRig --organs OrganGroup --out qa_report.json
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from typing import Any, Dict, List

TARGET_HEIGHT_M = 1.75
HEIGHT_TOL_M = 0.02
MAX_SKIN_TRIS = 35_000
MAX_ORGAN_TRIS = 10_000
MAX_BONE_INFLUENCES = 4
WEIGHT_SUM_TOL = 1e-4

REQUIRED_BONES = [
    "pelvis",
    "middle_trunk",
    "upper_trunk",
    "head_neck",
    "upper_arm_L", "forearm_L", "hand_L",
    "upper_arm_R", "forearm_R", "hand_R",
    "thigh_L", "shank_L", "foot_L",
    "thigh_R", "shank_R", "foot_R",
]


def run_qa(mesh_name: str, armature_name: str, organs_collection: str, out_path: str) -> int:
    import bpy  # noqa: F401
    import bmesh
    from mathutils import Vector

    checks: List[Dict[str, Any]] = []

    def add_check(cid: str, ok: bool, value: Any, bound: str, notes: str) -> None:
        checks.append({
            "check_id": cid,
            "status": "PASS" if ok else "FAIL",
            "value": value,
            "expected": bound,
            "notes": notes,
        })

    obj = bpy.data.objects.get(mesh_name)
    rig = bpy.data.objects.get(armature_name)
    if obj is None or obj.type != "MESH":
        add_check("QA-00-INPUT", False, mesh_name, "Existing MESH object", "Exterior body mesh not found.")
    else:
        # 1. Scale & Proportions (applied 1,1,1 and 1.75 m +/- 0.02 m)
        scale_ok = all(abs(s - 1.0) < 1e-3 for s in obj.scale)
        bbox_world = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
        z_min = min(v.z for v in bbox_world)
        z_max = max(v.z for v in bbox_world)
        height_m = z_max - z_min
        add_check(
            "QA-01-SCALE",
            scale_ok and abs(height_m - TARGET_HEIGHT_M) <= HEIGHT_TOL_M,
            {"height_m": round(height_m, 4), "scale": [round(s, 4) for s in obj.scale], "min_z_m": round(z_min, 4)},
            f"height {TARGET_HEIGHT_M}+/-{HEIGHT_TOL_M} m, scale (1,1,1)",
            "Blender Z-up SI meters assumed; apply transforms before export.",
        )

        # 2. Mesh Topology (zero NaN verts, zero degenerate tris, non-manifold check, tri budget)
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        nan_verts = sum(1 for v in bm.verts if not all(math.isfinite(c) for c in v.co))
        degen_tris = sum(1 for f in bm.faces if f.calc_area() <= 1e-10)
        non_manifold_edges = sum(1 for e in bm.edges if not e.is_manifold)
        tri_count = len(bm.faces)
        bm.free()

        add_check(
            "QA-02-TOPOLOGY",
            nan_verts == 0 and degen_tris == 0 and non_manifold_edges == 0 and tri_count <= MAX_SKIN_TRIS,
            {"tris": tri_count, "nan_verts": nan_verts, "degen_tris": degen_tris, "non_manifold_edges": non_manifold_edges},
            f"0 NaN, 0 degen, 0 non-manifold, tris <= {MAX_SKIN_TRIS}",
            "Strict manifoldness required before tetrahedralizing for RunPod FEM.",
        )

        # 3. Skinning Weights (normalized & <= 4 influences per vertex for WebGL GPU skinning)
        bad_weight_sum = 0
        too_many_inf = 0
        unbound = 0
        for v in obj.data.vertices:
            weights = [g.weight for g in v.groups if g.weight > 1e-6]
            if not weights:
                unbound += 1
            else:
                if abs(sum(weights) - 1.0) > WEIGHT_SUM_TOL:
                    bad_weight_sum += 1
                if len(weights) > MAX_BONE_INFLUENCES:
                    too_many_inf += 1
        add_check(
            "QA-05-SKINNING",
            unbound == 0 and bad_weight_sum == 0 and too_many_inf == 0,
            {"unbound": unbound, "bad_weight_sum": bad_weight_sum, "over_4_influences": too_many_inf},
            "0 unbound, sum==1.0+/-1e-4, <=4 influences/vert",
            "Unity WebGL GPU skinning caps default influences at 4 bones/vertex.",
        )

    # 4. Rig Compatibility
    if rig is None or rig.type != "ARMATURE":
        add_check("QA-03-RIG", False, armature_name, "Existing ARMATURE object", "Armature not found.")
    else:
        bone_names = {b.name for b in rig.data.bones}
        missing = [b for b in REQUIRED_BONES if b not in bone_names]
        neg_scale = any(s <= 0 for s in rig.scale)
        add_check(
            "QA-03-RIG",
            len(missing) == 0 and not neg_scale,
            {"bone_count": len(bone_names), "missing_bones": missing, "negative_scale": neg_scale},
            f"All {len(REQUIRED_BONES)} canonical ISB bones present, positive scale",
            "Exact names must match Human001WebGLBenchmark.cs & de Leva (1996) hierarchy.",
        )

        # Left/Right symmetry sanity check on shoulders & hips
        sym_err_mm = None
        if {"thigh_L", "thigh_R", "upper_arm_L", "upper_arm_R"}.issubset(bone_names):
            hip_l = rig.matrix_world @ rig.data.bones["thigh_L"].head_local
            hip_r = rig.matrix_world @ rig.data.bones["thigh_R"].head_local
            sym_err_mm = round(max(abs(hip_l.x + hip_r.x), abs(hip_l.y - hip_r.y), abs(hip_l.z - hip_r.z)) * 1000.0, 2)
        add_check(
            "QA-04-JOINT-SYMMETRY",
            sym_err_mm is not None and sym_err_mm <= 15.0,
            {"hip_symmetry_err_mm": sym_err_mm},
            "<= 15.0 mm L/R asymmetry (provisional)",
            "Verifies bilateral joint center alignment before physics setup.",
        )

    # 5. Internal Organ Containment & Tri Budget
    organs_col = bpy.data.collections.get(organs_collection)
    if organs_col is None:
        add_check("QA-06-ORGANS", False, organs_collection, "Existing Collection with organ meshes", "Organ collection not found.")
    elif obj is not None and obj.type == "MESH":
        organ_tris = 0
        outside_bbox = []
        ext_pts = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
        ex_min = Vector((min(p.x for p in ext_pts), min(p.y for p in ext_pts), min(p.z for p in ext_pts)))
        ex_max = Vector((max(p.x for p in ext_pts), max(p.y for p in ext_pts), max(p.z for p in ext_pts)))
        for o in organs_col.objects:
            if o.type != "MESH":
                continue
            organ_tris += sum(max(0, len(p.vertices) - 2) for p in o.data.polygons)
            for c in o.bound_box:
                p = o.matrix_world @ Vector(c)
                if not (ex_min.x <= p.x <= ex_max.x and ex_min.y <= p.y <= ex_max.y and ex_min.z <= p.z <= ex_max.z):
                    outside_bbox.append(o.name)
                    break
        add_check(
            "QA-06-ORGANS",
            len(outside_bbox) == 0 and organ_tris <= MAX_ORGAN_TRIS,
            {"organ_tris": organ_tris, "outside_exterior_bbox": outside_bbox},
            f"0 outside exterior bounds, organ tris <= {MAX_ORGAN_TRIS}",
            "Basic bbox check; follow with signed-distance raycast inside thoracic/cranial cavities.",
        )

    passed = sum(1 for c in checks if c["status"] == "PASS")
    failed = sum(1 for c in checks if c["status"] == "FAIL")
    report = {
        "program": "PROJECT HUMAN-001",
        "version": "0.2.0",
        "passed": passed,
        "failed": failed,
        "gate_result": "PASS" if failed == 0 else "BLOCKED",
        "checks": checks,
    }
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2)
    print(json.dumps(report, indent=2))
    return 0 if failed == 0 else 1


def main() -> int:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--mesh", default="ExteriorBody")
    parser.add_argument("--armature", default="HumanRig")
    parser.add_argument("--organs", default="OrganGroup")
    parser.add_argument("--out", default="qa_report.json")
    args = parser.parse_args(argv)
    return run_qa(args.mesh, args.armature, args.organs, args.out)


if __name__ == "__main__":
    sys.exit(main())
