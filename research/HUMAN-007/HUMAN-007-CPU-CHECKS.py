"""
Independent CPU Verification Checks for HUMAN-007 Audit (Commit f034850 / 16624f7).

Zero private source code embedded; pure Python stdlib.
Independently checks:
  1. Foot-corner vertical drop geometry under reported pitch/roll angles (+0.18 m toe, -0.07 m heel, +/-0.05 m half-width).
  2. Hof (2005) XCoM exponential growth across swing durations (155 ms human vs 267 ms RC2 vs 350 ms diagonal).
  3. Anatomical alignment deltas reported in f034850 editor-audit.txt vs Blender PROTOTYPE_V2.md.
  4. Tilting-platform static friction and ZMP/BoS tipping angle bounds (Mission 4 analytical baseline).
"""
import json
import math
from pathlib import Path

OUT_PATH = Path(__file__).resolve().parent / "HUMAN-007-CPU-CHECKS-RESULTS.json"

M = 75.0
G = 9.80665
L_COM = 0.985284
W0 = math.sqrt(G / L_COM)

# Reconciled foot box corners (local frame: X right, Z forward)
FOOT_CORNERS = [
    ("H_L", -0.05, -0.07),
    ("H_R",  0.05, -0.07),
    ("T_L", -0.05,  0.18),
    ("T_R",  0.05,  0.18),
]


def corner_drops(pitch_deg, roll_deg):
    p = math.radians(pitch_deg)
    r = math.radians(roll_deg)
    vals = {
        name: round((-z * math.sin(p) + x * math.sin(r) * math.cos(p)) * 1000.0, 2)
        for name, x, z in FOOT_CORNERS
    }
    lowest_name = min(vals, key=vals.get)
    span = round(max(vals.values()) - min(vals.values()), 2)
    return {
        "pitch_deg": pitch_deg,
        "roll_deg": roll_deg,
        "corners_mm": vals,
        "lowest_corner": lowest_name,
        "lowest_drop_mm": vals[lowest_name],
        "corner_span_mm": span,
        "min_ankle_lift_for_15mm_clr_mm": round(15.0 - vals[lowest_name], 2),
    }


def xcom_growth(impulse_Ns):
    dv = impulse_Ns / M
    x0 = dv / W0
    return {
        "impulse_Ns": impulse_Ns,
        "dv_m_s": round(dv, 4),
        "xcom_0_m": round(x0, 4),
        "xcom_155ms_human_m": round(x0 * math.exp(W0 * 0.155), 4),
        "xcom_267ms_rc2_m": round(x0 * math.exp(W0 * 0.267), 4),
        "xcom_350ms_diag_m": round(x0 * math.exp(W0 * 0.350), 4),
        "drift_ratio_267_vs_155": round(math.exp(W0 * (0.267 - 0.155)), 3),
        "drift_ratio_350_vs_155": round(math.exp(W0 * (0.350 - 0.155)), 3),
    }


def tilt_platform_bounds():
    """Analytical passive tipping & slip angle bounds for reconciled 1.750 m human."""
    # Effective standing BoS half-width: lateral (~0.15 m stance half-width from +/-0.10 + 0.05) and AP (+0.18/-0.07)
    bos_half_lat = 0.150
    bos_ap_toe = 0.180
    bos_ap_heel = 0.070
    results = {
        "static_tip_lateral_deg": round(math.degrees(math.atan2(bos_half_lat, L_COM)), 2),
        "static_tip_forward_deg": round(math.degrees(math.atan2(bos_ap_toe, L_COM)), 2),
        "static_tip_backward_deg": round(math.degrees(math.atan2(bos_ap_heel, L_COM)), 2),
        "static_slip_angle_by_mu_deg": {
            str(mu): round(math.degrees(math.atan(mu)), 2) for mu in [0.15, 0.30, 0.50, 0.70, 0.90]
        },
        "max_sustained_platform_accel_before_tip_m_s2": {
            "lateral_0_15m": round(G * bos_half_lat / L_COM, 3),
            "forward_0_18m": round(G * bos_ap_toe / L_COM, 3),
            "backward_0_07m": round(G * bos_ap_heel / L_COM, 3),
        },
    }
    return results


def main():
    orientation_audit = [
        ("Backward30_airTilt_0.16rad", 9.17, 0.0),
        ("Backward30_actual_TD", 12.81, 2.24),
        ("BackwardLeft30_TD", 6.80, -11.07),
        ("BackwardRight30_TD", 1.76, 13.03),
        ("Left45_swing_worst", 11.68, -10.37),
        ("ForwardLeft30_swing_worst", -7.57, -15.59),
        ("Target_envelope_4p_5r", 4.0, 5.0),
    ]
    foot_geom = {
        "visual_height_unity_m": 1.8596,
        "blender_fit_height_m": 1.75154,
        "stature_excess_unity_vs_blender_mm": round((1.8596 - 1.75154) * 1000.0, 2),
        "stature_excess_pct": round((1.8596 / 1.75154 - 1.0) * 100.0, 2),
        "head_neck_y_unity_m": 1.5131,
        "head_crown_above_neck_unity_m": round(1.8574 - 1.5131, 4),
        "head_crown_above_neck_xml_m": round(1.750 - 1.512, 4),
        "head_crown_excess_mm": round(((1.8574 - 1.5131) - (1.750 - 1.512)) * 1000.0, 2),
        "foot_L_visual_center_x_m": round(0.5 * (-0.1685 + -0.0657), 4),
        "foot_L_physics_center_x_m": round(0.5 * (-0.1501 + -0.0500), 4),
        "foot_L_lateral_shift_mm": round((0.5 * (-0.1685 + -0.0657) - 0.5 * (-0.1501 + -0.0500)) * 1000.0, 2),
        "foot_L_lateral_overhang_mm": round((-0.1685 - -0.1501) * 1000.0, 2),
        "foot_L_medial_shift_mm": round((-0.0657 - -0.0500) * 1000.0, 2),
        "foot_L_toe_overhang_mm": round((0.2342 - 0.2139) * 1000.0, 2),
        "foot_L_heel_delta_mm": round((-0.0349 - -0.0365) * 1000.0, 2),
        "foot_L_len_delta_mm": round((0.2690 - 0.2504) * 1000.0, 2),
    }

    out = {
        "schema": "genesis.human007_cpu_checks.v1",
        "audited_commit_head": "f034850bef",
        "baseline_commit": "531a9c304b",
        "scope": "INDEPENDENT_ANALYTICAL_AND_GEOMETRIC_VERIFICATION_NO_UNITY_EXECUTION",
        "omega0_rad_s": round(W0, 4),
        "time_constant_s": round(1.0 / W0, 4),
        "sole_corner_drop_checks": {k: corner_drops(p, r) for k, p, r in orientation_audit},
        "xcom_growth_checks": [xcom_growth(imp) for imp in [12, 30, 45, 60, 65, 75]],
        "alignment_geometry_deltas": foot_geom,
        "tilt_platform_analytical_bounds": tilt_platform_bounds(),
    }
    OUT_PATH.write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(out["alignment_geometry_deltas"], indent=2))
    print("Target ±4°/±5° min ankle lift for 15 mm clearance:", out["sole_corner_drop_checks"]["Target_envelope_4p_5r"]["min_ankle_lift_for_15mm_clr_mm"], "mm")
    print("Tilt bounds:", out["tilt_platform_analytical_bounds"])


if __name__ == "__main__":
    main()
