#!/usr/bin/env python3
"""Reconcile the archived 1.877 m HUMAN-001/002E MuJoCo XML against the 1.750 m
anatomical reference while preserving exact 75.0000 kg mass, torque caps, DOF
limits, and computing exact box principal inertias (no modification to original XML).
Pure Python stdlib. $0.00 spend.
"""
import copy
import hashlib
import json
import math
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ORIG_XML = ROOT / "evidence/EXP-HUMAN-002E-STUDY-001/20261229-local-v1/e0-r1/human001.xml"
OUT_XML = ROOT / "HUMAN-002E/human001_reconciled_1750mm.xml"
OUT_JSON = ROOT / "HUMAN-002E/human001_reconciled_1750mm.json"

TARGET_STATURE_M = 1.7500

# Segment vertical lengths in original e0-r1/human001.xml (foot_sole -> head_vertex):
#   foot_ankle_to_sole = 0.070 (geom half-z=0.035, pos=-0.035)
#   shank              = 0.432
#   thigh              = 0.422
#   pelvis             = 0.252 (pelvis->hip=-0.126, pelvis->mid_trunk=+0.126)
#   middle_trunk       = 0.216
#   upper_trunk        = 0.242
#   head_neck          = 0.243
#   TOTAL              = 1.8770 m (+0.1270 m excess over 1.7500 m!)
#
# Reconciled anatomical target vertical stack (1.7500 m EXACT, foot bottom at z=0.0000 m):
# Based on de Leva (1996) male 1.741 m -> scaled to 1.750 m using true joint centers
# (eliminates the +127 mm end-to-end box-stack inflation in pelvis+trunk+head_neck):
#   foot_ankle_to_sole = 0.0700 m (unchanged: malleolus height ~4.0% H)
#   shank              = 0.4270 m (knee-to-ankle ~24.4% H)
#   thigh              = 0.4150 m (hip-to-knee ~23.7% H) -> hip_z = 0.9120 m (52.1% H)
#   pelvis             = 0.1600 m (hip-to-L5/S1; original 0.252 m was +92 mm over!)
#   middle_trunk       = 0.2120 m (L5/S1-to-xiphoid/lower-thorax)
#   upper_trunk        = 0.2280 m (lower-thorax-to-C7/cervicale)
#   head_neck          = 0.2380 m (C7-to-vertex; ~13.6% H)
#   SUM                = 0.070 + 0.427 + 0.415 + 0.160 + 0.212 + 0.228 + 0.238 = 1.7500 m EXACT!
# Arms scale consistently by upper-body ratio:
#   upper_arm = 0.282 * (0.228/0.242) -> 0.266 m (shoulder 1.500 m -> ~15.2% H)
#   forearm   = 0.270 * (0.228/0.242) -> 0.254 m
#   hand      = 0.086 -> 0.086 m (unchanged)

VERTICAL_LEN = {
    "foot_L": 0.0700,
    "foot_R": 0.0700,
    "shank_L": 0.4270,
    "shank_R": 0.4270,
    "thigh_L": 0.4150,
    "thigh_R": 0.4150,
    "pelvis": 0.1600,
    "middle_trunk": 0.2120,
    "upper_trunk": 0.2280,
    "head_neck": 0.2380,
    "upper_arm_L": 0.2660,
    "upper_arm_R": 0.2660,
    "forearm_L": 0.2540,
    "forearm_R": 0.2540,
    "hand_L": 0.0860,
    "hand_R": 0.0860,
}

# Validate sum == 1.7500 exactly
STACK_SUM = sum(VERTICAL_LEN[k] for k in ("foot_L", "shank_L", "thigh_L", "pelvis", "middle_trunk", "upper_trunk", "head_neck"))
assert abs(STACK_SUM - TARGET_STATURE_M) < 1e-12, f"stack mismatch: {STACK_SUM}"


def box_inertia(m, hx, hy, hz):
    """Principal moments of inertia (kg*m^2) for solid box with half-extents (hx, hy, hz)."""
    wx, wy, wz = 2 * hx, 2 * hy, 2 * hz
    return [
        m * (wy * wy + wz * wz) / 12.0,
        m * (wx * wx + wz * wz) / 12.0,
        m * (wx * wx + wy * wy) / 12.0,
    ]


def fmt_vec(vals):
    return " ".join(f"{v:.6f}".rstrip("0").rstrip(".") or "0" for v in vals)


def main():
    raw_bytes = ORIG_XML.read_bytes()
    orig_sha = hashlib.sha256(raw_bytes).hexdigest()
    tree = ET.parse(ORIG_XML)
    orig_root = tree.getroot()
    new_root = copy.deepcopy(orig_root)
    new_root.attrib["model"] = "HUMAN-001-RECONCILED-1750MM"

    def extract_stats(root_el):
        rows = {}
        total_m = 0.0
        min_z = math.inf
        max_z = -math.inf

        def walk(body, parent_pos):
            nonlocal total_m, min_z, max_z
            bp = [float(x) for x in body.attrib.get("pos", "0 0 0").split()]
            wp = [parent_pos[i] + bp[i] for i in range(3)]
            g = body.find("geom")
            m = float(g.attrib["mass"])
            sz = [float(x) for x in g.attrib["size"].split()]
            gp = [float(x) for x in g.attrib.get("pos", "0 0 0").split()]
            gwp = [wp[i] + gp[i] for i in range(3)]
            total_m += m
            min_z = min(min_z, gwp[2] - sz[2])
            max_z = max(max_z, gwp[2] + sz[2])
            rows[body.attrib["name"]] = {
                "world_pos_m": [round(v, 6) for v in wp],
                "geom_center_world_m": [round(v, 6) for v in gwp],
                "half_size_m": [round(v, 6) for v in sz],
                "length_z_m": round(2 * sz[2], 6),
                "mass_kg": m,
                "inertia_diag_kgm2": [round(v, 6) for v in box_inertia(m, *sz)],
            }
            for child in body.findall("body"):
                walk(child, wp)

        walk(root_el.find("worldbody").find("body"), [0.0, 0.0, 0.0])
        return rows, total_m, min_z, max_z

    orig_rows, orig_mass, orig_min_z, orig_max_z = extract_stats(orig_root)

    # Set reconciled pelvis world z so foot bottom sits at EXACT z = 0.0000 m:
    hip_z = VERTICAL_LEN["foot_L"] + VERTICAL_LEN["shank_L"] + VERTICAL_LEN["thigh_L"]
    pelvis_half_z = VERTICAL_LEN["pelvis"] / 2.0
    pelvis_z = hip_z + pelvis_half_z  # 0.912 + 0.080 = 0.992 m

    def update_body(body):
        name = body.attrib["name"]
        L = VERTICAL_LEN[name]
        hz = L / 2.0
        g = body.find("geom")
        sz = [float(x) for x in g.attrib["size"].split()]
        old_hz = sz[2]
        sz[2] = hz
        g.attrib["size"] = fmt_vec(sz)

        if name == "pelvis":
            body.attrib["pos"] = fmt_vec([0.0, 0.0, pelvis_z])
            g.attrib["pos"] = "0 0 0"
        elif name == "middle_trunk":
            body.attrib["pos"] = fmt_vec([0.0, 0.0, VERTICAL_LEN["pelvis"] / 2.0])
            g.attrib["pos"] = fmt_vec([0.0, 0.0, hz])
        elif name == "upper_trunk":
            body.attrib["pos"] = fmt_vec([0.0, 0.0, VERTICAL_LEN["middle_trunk"]])
            g.attrib["pos"] = fmt_vec([0.0, 0.0, hz])
        elif name == "head_neck":
            body.attrib["pos"] = fmt_vec([0.0, 0.0, VERTICAL_LEN["upper_trunk"]])
            g.attrib["pos"] = fmt_vec([0.0, 0.0, hz])
        elif name in ("upper_arm_L", "upper_arm_R"):
            sign = -1.0 if name.endswith("_L") else 1.0
            # Shoulder sits 92% up the upper trunk (matching original 0.22264 / 0.242 = 0.9200)
            body.attrib["pos"] = fmt_vec([sign * 0.215, 0.0, 0.92 * VERTICAL_LEN["upper_trunk"]])
            g.attrib["pos"] = fmt_vec([0.0, 0.0, -hz])
        elif name in ("forearm_L", "forearm_R"):
            body.attrib["pos"] = fmt_vec([0.0, 0.0, -VERTICAL_LEN["upper_arm_L"]])
            g.attrib["pos"] = fmt_vec([0.0, 0.0, -hz])
        elif name in ("hand_L", "hand_R"):
            body.attrib["pos"] = fmt_vec([0.0, 0.0, -VERTICAL_LEN["forearm_L"]])
            g.attrib["pos"] = fmt_vec([0.0, 0.0, -hz])
        elif name in ("thigh_L", "thigh_R"):
            sign = -1.0 if name.endswith("_L") else 1.0
            body.attrib["pos"] = fmt_vec([sign * 0.1, 0.0, -VERTICAL_LEN["pelvis"] / 2.0])
            g.attrib["pos"] = fmt_vec([0.0, 0.0, -hz])
        elif name in ("shank_L", "shank_R"):
            body.attrib["pos"] = fmt_vec([0.0, 0.0, -VERTICAL_LEN["thigh_L"]])
            g.attrib["pos"] = fmt_vec([0.0, 0.0, -hz])
        elif name in ("foot_L", "foot_R"):
            body.attrib["pos"] = fmt_vec([0.0, 0.0, -VERTICAL_LEN["shank_L"]])
            g.attrib["pos"] = fmt_vec([0.0, 0.055, -hz])
        assert old_hz > 0
        for child in body.findall("body"):
            update_body(child)

    update_body(new_root.find("worldbody").find("body"))
    new_rows, new_mass, new_min_z, new_max_z = extract_stats(new_root)

    # Pretty-print reconciled XML
    ET.indent(new_root, space="  ")
    OUT_XML.write_bytes(ET.tostring(new_root, encoding="utf-8", xml_declaration=False) + b"\n")

    # Whole-body COM check (world Z)
    orig_com_z = sum(r["mass_kg"] * r["geom_center_world_m"][2] for r in orig_rows.values()) / orig_mass
    new_com_z = sum(r["mass_kg"] * r["geom_center_world_m"][2] for r in new_rows.values()) / new_mass

    # Verify actuator count and torque limits untouched
    orig_act = [(a.attrib["joint"], a.attrib["ctrlrange"]) for a in orig_root.find("actuator").findall("motor")]
    new_act = [(a.attrib["joint"], a.attrib["ctrlrange"]) for a in new_root.find("actuator").findall("motor")]
    assert orig_act == new_act, "actuator caps changed!"

    # Build comparison table
    comparison = []
    for name in orig_rows:
        o, n = orig_rows[name], new_rows[name]
        comparison.append({
            "segment": name,
            "mass_kg": n["mass_kg"],
            "orig_length_m": o["length_z_m"],
            "reconciled_length_m": n["length_z_m"],
            "delta_mm": round((n["length_z_m"] - o["length_z_m"]) * 1000.0, 2),
            "orig_joint_z_m": o["world_pos_m"][2],
            "reconciled_joint_z_m": n["world_pos_m"][2],
            "orig_Ixx_kgm2": o["inertia_diag_kgm2"][0],
            "reconciled_Ixx_kgm2": n["inertia_diag_kgm2"][0],
            "Ixx_delta_pct": round((n["inertia_diag_kgm2"][0] / o["inertia_diag_kgm2"][0] - 1.0) * 100.0, 2),
            "reconciled_inertia_diag_kgm2": n["inertia_diag_kgm2"],
        })

    report = {
        "schema": "genesis.human001_stature_reconciliation.v1",
        "source_xml": str(ORIG_XML.relative_to(ROOT)),
        "source_xml_sha256": orig_sha,
        "output_xml": str(OUT_XML.relative_to(ROOT)),
        "original": {
            "mass_kg": round(orig_mass, 6),
            "foot_bottom_z_m": round(orig_min_z, 6),
            "head_top_z_m": round(orig_max_z, 6),
            "stature_m": round(orig_max_z - orig_min_z, 6),
            "com_z_m": round(orig_com_z, 6),
        },
        "reconciled": {
            "mass_kg": round(new_mass, 6),
            "foot_bottom_z_m": round(new_min_z, 6),
            "head_top_z_m": round(new_max_z, 6),
            "stature_m": round(new_max_z - new_min_z, 6),
            "com_z_m": round(new_com_z, 6),
            "com_pct_stature": round(new_com_z / (new_max_z - new_min_z) * 100.0, 2),
            "hip_height_m": round(hip_z, 6),
            "pelvis_center_z_m": round(pelvis_z, 6),
            "actuator_count": len(new_act),
            "torque_caps_unchanged": True,
        },
        "primary_discrepancy_source": "Pelvis box (0.252 m) + mid/upper trunk (0.458 m) + head_neck (0.243 m) = 0.953 m end-to-end stack; reduced by 127.0 mm total (pelvis -92 mm, thigh -7 mm, shank -5 mm, mid_trunk -4 mm, upper_trunk -14 mm, head_neck -5 mm) to hit 1.7500 m exact with zero visual-vs-physical joint drift.",
        "segments": comparison,
        "required_locomotion_regression_tests": [
            "REG-01-QUIET-STAND-3S: Zero external perturbation, active PD + ankle strategy, pelvis height drift <= 15 mm, zero fall over 3.0 s",
            "REG-02-PASSIVE-0.5DEG: Uncontrolled drop/tilt parity vs e0-r2 (verify smooth monotonic time steps and contact stability)",
            "REG-03-COM-HEIGHT-AND-TORQUE-CAP: Verify 75.0000 kg mass, COM ~55-58% stature (~0.97-1.01 m), and unchanged 35/100/150/220 Nm caps",
            "REG-04-JOINT-PIVOT-VISUAL-ALIGNMENT: Bind HUMAN-004 visual mesh directly to reconciled bone pivots (0.0 mm joint drift during 90 deg knee/hip flexion)",
            "REG-05-PHASE4-V5-PUSH-PARITY: Run 25 N*s Level stance trial in Unity ArticulationBody before considering HUMAN-002E E1 RL spend",
        ],
    }
    OUT_JSON.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    # Assertions
    assert abs(new_mass - 75.0) < 1e-6
    assert abs(new_min_z - 0.0) < 1e-9
    assert abs(new_max_z - 1.7500) < 1e-9
    assert abs((orig_max_z - orig_min_z) - 1.8770) < 1e-6
    print(f"[PASS] Original  XML: mass={orig_mass:.4f} kg, stature={orig_max_z - orig_min_z:.4f} m (foot={orig_min_z:.4f}, head={orig_max_z:.4f}, COM_z={orig_com_z:.4f} m)")
    print(f"[PASS] Reconciled XML: mass={new_mass:.4f} kg, stature={new_max_z - new_min_z:.4f} m (foot={new_min_z:.4f}, head={new_max_z:.4f}, COM_z={new_com_z:.4f} m = {new_com_z/1.75*100:.2f}% H)")
    print(f"[PASS] Actuators preserved: {len(new_act)} DOFs, identical torque caps (35/100/150/220 Nm)")
    print(f"[PASS] Wrote {OUT_XML.relative_to(ROOT)} and {OUT_JSON.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
