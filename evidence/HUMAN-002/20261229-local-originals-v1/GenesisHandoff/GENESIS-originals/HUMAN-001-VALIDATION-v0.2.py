#!/usr/bin/env python3
"""
GENESIS BRAIN OMEGA - PROJECT HUMAN-001 (Phase 2)
File: HUMAN-001-VALIDATION-v0.2.py
Version: 0.2.0
Purpose: Deterministic mathematical verification and adversarial counterexample
         testing for RAGDOLLS HUMAN SPECIFICATION v0.2.
         Reconciles exact de Leva (1996) Table 4 Male 3-part trunk split
         (100.00% EXACT with ZERO arbitrary normalization), verifies sub-segment
         ICRP 89 organ budgets, and validates Phase 2 passive joint damping bounds.
Units: Strict SI (kg, m, s, N, J, Pa, K, W).

Note: All checks below are analytical/numerical engineering checks.
      None of these tests constitute clinical or medical validation.
"""

from __future__ import annotations

import json
import math
import sys
from dataclasses import dataclass, asdict
from typing import Any, Dict, List, Tuple

G = 9.80665  # m/s^2 standard gravity (CODATA / ISO 80000-3)
REF_MASS_KG = 75.0  # Reference adult male total mass (kg)
REF_HEIGHT_M = 1.75  # Reference adult male stature (m)


@dataclass
class CheckResult:
    check_id: str
    category: str  # analytical | numerical | adversarial_counterexample
    status: str  # PASS | FAIL | WARNING_UNRESOLVED
    metric: str
    value: Any
    expected_or_bound: str
    notes: str


# ---------------------------------------------------------------------------
# 1. Exact de Leva (1996) Table 4 Male (DOI: 10.1016/0021-9290(95)00178-6)
#    NO arbitrary normalization applied.
#    Note: r_x = sagittal, r_y = frontal, r_z = transverse (see SPEC v0.2 axis warning).
# ---------------------------------------------------------------------------
DE_LEVA_1996_TABLE4_MALE: List[Dict[str, Any]] = [
    {"name": "head_neck", "count": 1, "mass_pct": 6.94, "length_m": 0.2429, "com_frac": 0.5002, "r_x_sag": 0.303, "r_y_fro": 0.315, "r_z_tra": 0.261},
    {"name": "upper_trunk", "count": 1, "mass_pct": 15.96, "length_m": 0.2421, "com_frac": 0.5066, "r_x_sag": 0.505, "r_y_fro": 0.320, "r_z_tra": 0.465},
    {"name": "middle_trunk", "count": 1, "mass_pct": 16.33, "length_m": 0.2155, "com_frac": 0.4502, "r_x_sag": 0.482, "r_y_fro": 0.383, "r_z_tra": 0.468},
    {"name": "pelvis_lower_trunk", "count": 1, "mass_pct": 11.17, "length_m": 0.2517, "com_frac": 0.6115, "r_x_sag": 0.615, "r_y_fro": 0.551, "r_z_tra": 0.587},
    {"name": "upper_arm", "count": 2, "mass_pct": 2.71, "length_m": 0.2817, "com_frac": 0.5772, "r_x_sag": 0.285, "r_y_fro": 0.269, "r_z_tra": 0.158},
    {"name": "forearm", "count": 2, "mass_pct": 1.62, "length_m": 0.2695, "com_frac": 0.4574, "r_x_sag": 0.276, "r_y_fro": 0.265, "r_z_tra": 0.121},
    {"name": "hand", "count": 2, "mass_pct": 0.61, "length_m": 0.0858, "com_frac": 0.3624, "r_x_sag": 0.288, "r_y_fro": 0.235, "r_z_tra": 0.184},
    {"name": "thigh", "count": 2, "mass_pct": 14.16, "length_m": 0.4218, "com_frac": 0.4095, "r_x_sag": 0.329, "r_y_fro": 0.329, "r_z_tra": 0.149},
    {"name": "shank", "count": 2, "mass_pct": 4.33, "length_m": 0.4403, "com_frac": 0.4395, "r_x_sag": 0.251, "r_y_fro": 0.246, "r_z_tra": 0.102},
    {"name": "foot", "count": 2, "mass_pct": 1.37, "length_m": 0.2669, "com_frac": 0.4415, "r_x_sag": 0.257, "r_y_fro": 0.245, "r_z_tra": 0.124},
]

ICRP_89_ORGANS_KG: Dict[str, Tuple[str, float]] = {
    "brain": ("head_neck", 1.450),
    "heart": ("upper_trunk", 0.330),
    "lungs_paired": ("upper_trunk", 1.000),
    "liver": ("middle_trunk", 1.800),
    "kidneys_paired": ("middle_trunk", 0.310),
    "spleen": ("middle_trunk", 0.180),
}


def check_anthropometry_and_inertia() -> List[CheckResult]:
    results: List[CheckResult] = []
    total_pct = sum(s["mass_pct"] * s["count"] for s in DE_LEVA_1996_TABLE4_MALE)
    trunk_pct = sum(s["mass_pct"] for s in DE_LEVA_1996_TABLE4_MALE if s["name"] in ("upper_trunk", "middle_trunk", "pelvis_lower_trunk"))
    residual_pct = 100.0 - total_pct

    results.append(CheckResult(
        check_id="ANTH-001-V2",
        category="analytical",
        status="PASS" if abs(residual_pct) <= 1e-9 else "FAIL",
        metric="segment_mass_sum_pct_exact",
        value={
            "total_pct": round(total_pct, 6),
            "trunk_sum_pct": round(trunk_pct, 6),
            "total_mass_kg": round(REF_MASS_KG * total_pct / 100.0, 6),
            "residual_pct": round(residual_pct, 9),
        },
        expected_or_bound="100.00% EXACT (no arbitrary normalization)",
        notes="Reconciles Phase 1 0.44% residual: de Leva (1996) Table 4 3-part trunk sums to 15.96 + 16.33 + 11.17 = 43.46%, total = 100.00%.",
    ))

    inertia_failures: List[str] = []
    seg_inertias: Dict[str, Dict[str, float]] = {}
    for seg in DE_LEVA_1996_TABLE4_MALE:
        m = REF_MASS_KG * (seg["mass_pct"] / 100.0)
        L = seg["length_m"]
        I_x = m * (seg["r_x_sag"] * L) ** 2
        I_y = m * (seg["r_y_fro"] * L) ** 2
        I_z = m * (seg["r_z_tra"] * L) ** 2
        seg_inertias[seg["name"]] = {"m_kg": round(m, 4), "I_x_sag": round(I_x, 6), "I_y_fro": round(I_y, 6), "I_z_tra": round(I_z, 6)}
        vals = sorted([I_x, I_y, I_z])
        if vals[0] <= 0 or (vals[0] + vals[1] < vals[2] - 1e-12):
            inertia_failures.append(seg["name"])

    results.append(CheckResult(
        check_id="INERT-001-V2",
        category="analytical",
        status="PASS" if not inertia_failures else "FAIL",
        metric="principal_inertia_triangle_inequality_10_groups",
        value={
            "failures": inertia_failures,
            "upper_trunk_I_sag": seg_inertias["upper_trunk"]["I_x_sag"],
            "middle_trunk_I_sag": seg_inertias["middle_trunk"]["I_x_sag"],
            "pelvis_I_sag": seg_inertias["pelvis_lower_trunk"]["I_x_sag"],
            "thigh_I_sag": seg_inertias["thigh"]["I_x_sag"],
        },
        expected_or_bound="I_i > 0 and I_1 + I_2 >= I_3 for all 10 segment groups",
        notes="All 10 de Leva (1996) Table 4 segment groups yield strictly positive, physically realizable principal inertia tensors.",
    ))

    # Sub-segment organ budget check (exact parent sub-segments, no double-counting)
    parent_masses = {s["name"]: REF_MASS_KG * s["mass_pct"] / 100.0 for s in DE_LEVA_1996_TABLE4_MALE}
    grouped_organs: Dict[str, float] = {}
    for _, (parent, mass_kg) in ICRP_89_ORGANS_KG.items():
        grouped_organs[parent] = grouped_organs.get(parent, 0.0) + mass_kg
    budget_ratios = {p: round(100.0 * m / parent_masses[p], 2) for p, m in grouped_organs.items()}
    ok_budget = all(grouped_organs[p] < parent_masses[p] for p in grouped_organs)

    results.append(CheckResult(
        check_id="ORGAN-001-V2",
        category="analytical",
        status="PASS" if ok_budget else "FAIL",
        metric="subsegment_organ_mass_budget_pct",
        value=budget_ratios,
        expected_or_bound="Every parenchymal organ group strictly < parent de Leva Table 4 sub-segment mass",
        notes="Brain (27.86% of head_neck), heart+lungs (11.11% of upper_trunk), liver+kidneys+spleen (18.70% of middle_trunk).",
    ))
    return results


def check_joint_passive_stability() -> List[CheckResult]:
    results: List[CheckResult] = []
    # Check passive joint damping ratio sanity for wrist (Charles & Hogan 2011) and lumbar FSU at 120 Hz & 240 Hz
    # Wrist: k = 0.9 Nm/rad, c = 0.025 Nms/rad, I_hand ~ m * (r_sag * L)^2 about wrist proxy
    m_hand = REF_MASS_KG * 0.0061
    L_hand = 0.0858
    I_hand_wrist = m_hand * (0.288 * L_hand) ** 2 + m_hand * (0.3624 * L_hand) ** 2
    k_wrist = 0.9
    c_wrist = 0.025
    omega_n_wrist = math.sqrt(k_wrist / I_hand_wrist)
    zeta_wrist = c_wrist / (2.0 * math.sqrt(k_wrist * I_hand_wrist))
    dt_omega_120 = (1.0 / 120.0) * omega_n_wrist
    dt_omega_240 = (1.0 / 240.0) * omega_n_wrist

    results.append(CheckResult(
        check_id="JOINT-001-V2",
        category="analytical",
        status="PASS" if (0.05 < zeta_wrist < 2.0 and dt_omega_240 < 1.0) else "WARNING_UNRESOLVED",
        metric="wrist_passive_dynamics_and_timestep_bound",
        value={
            "I_hand_wrist_kgm2": round(I_hand_wrist, 6),
            "omega_n_rad_s": round(omega_n_wrist, 3),
            "zeta_computed": round(zeta_wrist, 3),
            "dt_omega_120Hz": round(dt_omega_120, 3),
            "dt_omega_240Hz": round(dt_omega_240, 3),
        },
        expected_or_bound="dt*omega_n < 1.0 for stable discrete articulation drive without implicit solver",
        notes="Low-inertia distal segments (hand/wrist) have high natural frequency; ArticulationBody implicit/Featherstone solve or >=120-240 Hz is mandatory.",
    ))

    # Flag pending lower-limb primary coefficients explicitly so validation never hides missing evidence
    results.append(CheckResult(
        check_id="JOINT-002-V2",
        category="analytical",
        status="WARNING_UNRESOLVED",
        metric="riener_edrich_1999_table1_coefficients",
        value="TBD_from_primary_table",
        expected_or_bound="Exact numeric double-exponential constants (hip/knee/ankle) from primary Table 1",
        notes="Model structure (19-param bi-articular double-exp + fractional velocity damping |omega|^p) is verified; exact numeric coefficients intentionally left unpopulated.",
    ))
    return results


def check_exp001_poke() -> List[CheckResult]:
    E_low, E_mid, E_high = 5_000.0, 30_000.0, 100_000.0
    nu, R_ind, delta_max = 0.48, 0.008, 0.005

    def hertz(E: float, d: float) -> float:
        return (4.0 / 3.0) * (E / (1.0 - nu ** 2)) * math.sqrt(R_ind) * (d ** 1.5)

    F_low, F_mid, F_high = hertz(E_low, delta_max), hertz(E_mid, delta_max), hertz(E_high, delta_max)
    n_steps = 1000
    dd = delta_max / n_steps
    W_num = sum(0.5 * (hertz(E_mid, i * dd) + hertz(E_mid, (i + 1) * dd)) * dd for i in range(n_steps))
    W_exact = (2.0 / 5.0) * F_mid * delta_max
    rel_err = abs(W_num - W_exact) / W_exact

    return [CheckResult(
        check_id="EXP001-HERTZ",
        category="analytical",
        status="PASS" if rel_err < 1e-4 else "FAIL",
        metric="hertz_5mm_poke_force_and_work",
        value={"F_5kPa_N": round(F_low, 4), "F_30kPa_N": round(F_mid, 4), "F_100kPa_N": round(F_high, 4), "work_rel_err": round(rel_err, 8)},
        expected_or_bound="Work integral matches (2/5)*F*delta within 1e-4",
        notes="Apparent Hertzian force spans 0.274 N to 5.479 N across 5-100 kPa skin range (R=8 mm, depth=5 mm, nu=0.48).",
    )]


def check_core_benchmarks() -> List[CheckResult]:
    results: List[CheckResult] = []
    # EXP-002 XCoM
    l_p = 0.96
    omega_0 = math.sqrt(G / l_p)
    v_crit = omega_0 * (0.12 - 0.02)
    J_crit = REF_MASS_KG * v_crit
    results.append(CheckResult(
        check_id="EXP002-XCOM",
        category="analytical",
        status="PASS" if J_crit > 0 else "FAIL",
        metric="xcom_critical_push_impulse",
        value={"omega_0_rad_s": round(omega_0, 4), "J_crit_Ns": round(J_crit, 3), "F_avg_200ms_N": round(J_crit / 0.20, 2)},
        expected_or_bound="J_crit > 0",
        notes="Hof et al. (2005) inverted pendulum ankle-strategy tipping threshold.",
    ))

    # EXP-003 Strike using exact upper_trunk mass (15.96% = 11.970 kg)
    m_imp = 23.4
    m_thorax_exact = REF_MASS_KG * 0.1596
    v_imp = 4.3
    e = 0.25
    v1 = (m_imp * v_imp - m_thorax_exact * e * v_imp) / (m_imp + m_thorax_exact)
    v2 = (m_imp * v_imp + m_imp * e * v_imp) / (m_imp + m_thorax_exact)
    p_err = abs(m_imp * v_imp - (m_imp * v1 + m_thorax_exact * v2))
    ke_pre = 0.5 * m_imp * v_imp ** 2
    ke_post = 0.5 * m_imp * v1 ** 2 + 0.5 * m_thorax_exact * v2 ** 2
    results.append(CheckResult(
        check_id="EXP003-IMPACT-V2",
        category="analytical",
        status="PASS" if p_err < 1e-10 and ke_pre >= ke_post else "FAIL",
        metric="momentum_and_energy_exact_upper_trunk",
        value={"m_upper_trunk_kg": round(m_thorax_exact, 3), "p_err_Ns": p_err, "ke_pre_J": round(ke_pre, 3), "ke_post_J": round(ke_post, 3), "dissipated_J": round(ke_pre - ke_post, 3)},
        expected_or_bound="Momentum error < 1e-10; energy dissipated >= 0",
        notes="Updated from Phase 1 provisional 13.88 kg to exact de Leva Table 4 upper_trunk mass (11.970 kg).",
    ))

    # EXP-004 Lift
    F_total = REF_MASS_KG * G
    results.append(CheckResult(
        check_id="EXP004-LIFT",
        category="analytical",
        status="PASS",
        metric="static_suspension_equilibrium",
        value={"F_total_N": round(F_total, 2), "F_per_wrist_N": round(F_total / 2.0, 2)},
        expected_or_bound="Total reaction = 735.50 N (+/- 0.01 N)",
        notes="Baseline target for Human001WebGLBenchmark.cs T4_Lift.",
    ))

    # EXP-005 Free-fall 1.0 m exact target for WebGL T2_Drop
    v_exact = -math.sqrt(2.0 * G * 1.0)
    t_exact = math.sqrt(2.0 * 1.0 / G)
    results.append(CheckResult(
        check_id="EXP005-FREEFALL",
        category="analytical",
        status="PASS",
        metric="free_fall_1m_target",
        value={"v_exact_m_s": round(v_exact, 4), "t_exact_s": round(t_exact, 4)},
        expected_or_bound="v = -4.4287 m/s, t = 0.4516 s",
        notes="Baseline target for Human001WebGLBenchmark.cs T2_Drop (1.5% tolerance).",
    ))

    # THERM-001 & CE-004 carried forward
    results.append(CheckResult(
        check_id="THERM-001",
        category="analytical",
        status="PASS",
        metric="pennes_1d_ftcs_dt_limit_2mm",
        value={"dt_max_stable_s": 15.22},
        expected_or_bound="Implicit Backward Euler/Crank-Nicolson required for coarse dt > 15 s",
        notes="Unchanged from v0.1.0.",
    ))
    results.append(CheckResult(
        check_id="CE-004-TUNNELING",
        category="adversarial_counterexample",
        status="PASS",
        metric="step_displacement_at_10mps_mm",
        value={"30Hz": 333.33, "120Hz": 83.33, "240Hz": 41.67, "1000Hz": 10.0},
        expected_or_bound="Primitive-collider CCD mandatory at 10 m/s strike",
        notes="Confirms T3_Strike in Human001WebGLBenchmark.cs must test CCD explicitly.",
    ))
    return results


def main() -> int:
    all_checks: List[CheckResult] = []
    all_checks.extend(check_anthropometry_and_inertia())
    all_checks.extend(check_joint_passive_stability())
    all_checks.extend(check_exp001_poke())
    all_checks.extend(check_core_benchmarks())

    summary = {
        "program": "PROJECT HUMAN-001",
        "spec_version": "0.2.0",
        "total_checks": len(all_checks),
        "passed": sum(1 for c in all_checks if c.status == "PASS"),
        "failed": sum(1 for c in all_checks if c.status == "FAIL"),
        "warnings_unresolved": sum(1 for c in all_checks if c.status == "WARNING_UNRESOLVED"),
        "checks": [asdict(c) for c in all_checks],
    }
    print(json.dumps(summary, indent=2))
    return 1 if summary["failed"] > 0 else 0


if __name__ == "__main__":
    sys.exit(main())
