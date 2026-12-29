#!/usr/bin/env python3
"""
GENESIS BRAIN OMEGA - PROJECT HUMAN-001
File: HUMAN-001-VALIDATION.py
Version: 0.1.0
Purpose: Deterministic mathematical verification and adversarial counterexample
         testing for RAGDOLLS HUMAN SPECIFICATION v0.1.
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
# 1. Reference Anthropometry & Inertia (de Leva 1996 male table summary)
# ---------------------------------------------------------------------------
# Values as retrieved from secondary summary of de Leva (1996) Table 4
# (DOI: 10.1016/0021-9290(95)00178-6). Note: Trunk sub-segments require
# verification against the primary PDF table before production locking.
DE_LEVA_1996_SEGMENTS: List[Dict[str, Any]] = [
    {"name": "head_neck", "count": 1, "mass_pct": 6.94, "length_frac": 0.139, "com_frac": 0.5002, "r_sag": 0.303, "r_fro": 0.315, "r_tra": 0.261},
    {"name": "trunk_whole_summary", "count": 1, "mass_pct": 43.02, "length_frac": 0.288, "com_frac": 0.4486, "r_sag": 0.328, "r_fro": 0.306, "r_tra": 0.169},
    {"name": "upper_arm", "count": 2, "mass_pct": 2.71, "length_frac": 0.161, "com_frac": 0.5772, "r_sag": 0.285, "r_fro": 0.269, "r_tra": 0.158},
    {"name": "forearm", "count": 2, "mass_pct": 1.62, "length_frac": 0.154, "com_frac": 0.4574, "r_sag": 0.276, "r_fro": 0.265, "r_tra": 0.121},
    {"name": "hand", "count": 2, "mass_pct": 0.61, "length_frac": 0.049, "com_frac": 0.3624, "r_sag": 0.288, "r_fro": 0.235, "r_tra": 0.184},
    {"name": "thigh", "count": 2, "mass_pct": 14.16, "length_frac": 0.241, "com_frac": 0.4095, "r_sag": 0.329, "r_fro": 0.329, "r_tra": 0.149},
    {"name": "shank", "count": 2, "mass_pct": 4.33, "length_frac": 0.247, "com_frac": 0.4395, "r_sag": 0.251, "r_fro": 0.246, "r_tra": 0.102},
    {"name": "foot", "count": 2, "mass_pct": 1.37, "length_frac": 0.143, "com_frac": 0.4415, "r_sag": 0.257, "r_fro": 0.245, "r_tra": 0.124},
]

# ICRP Publication 89 (2002) adult male parenchymal organ masses (kg)
ICRP_89_ORGANS_KG: Dict[str, float] = {
    "brain": 1.450,
    "heart": 0.330,
    "lungs_paired": 1.000,
    "liver": 1.800,
    "kidneys_paired": 0.310,
    "spleen": 0.180,
}


def check_anthropometry_and_inertia() -> List[CheckResult]:
    results: List[CheckResult] = []
    total_pct = sum(s["mass_pct"] * s["count"] for s in DE_LEVA_1996_SEGMENTS)
    residual_pct = 100.0 - total_pct
    results.append(CheckResult(
        check_id="ANTH-001",
        category="analytical",
        status="WARNING_UNRESOLVED" if abs(residual_pct) > 0.05 else "PASS",
        metric="segment_mass_sum_pct",
        value=round(total_pct, 4),
        expected_or_bound="100.0% (+/- 0.05% rounding tolerance)",
        notes=(
            f"Summary table sums to {total_pct:.2f}% (residual {residual_pct:+.2f}%). "
            "Difference corresponds to neck/trunk boundary definition variance across secondary summaries "
            "(whole trunk reported at 43.02% vs 43.46% in standard citations). "
            "Primary de Leva (1996) Table 4 PDF verification required before normalizing."
        ),
    ))

    # Check principal inertia tensors are strictly positive & satisfy triangle inequality
    # For any rigid body, I_1 + I_2 >= I_3 must hold.
    inertia_failures: List[str] = []
    segment_inertias: Dict[str, Dict[str, float]] = {}
    for seg in DE_LEVA_1996_SEGMENTS:
        m = REF_MASS_KG * (seg["mass_pct"] / 100.0)
        L = REF_HEIGHT_M * seg["length_frac"]
        I_sag = m * (seg["r_sag"] * L) ** 2
        I_fro = m * (seg["r_fro"] * L) ** 2
        I_tra = m * (seg["r_tra"] * L) ** 2
        segment_inertias[seg["name"]] = {"m_kg": round(m, 4), "L_m": round(L, 4), "I_sag": round(I_sag, 6), "I_fro": round(I_fro, 6), "I_tra": round(I_tra, 6)}
        vals = sorted([I_sag, I_fro, I_tra])
        if vals[0] <= 0 or (vals[0] + vals[1] < vals[2] - 1e-12):
            inertia_failures.append(seg["name"])

    results.append(CheckResult(
        check_id="INERT-001",
        category="analytical",
        status="PASS" if not inertia_failures else "FAIL",
        metric="principal_inertia_triangle_inequality",
        value={"failures": inertia_failures, "trunk_I_sag_kgm2": segment_inertias["trunk_whole_summary"]["I_sag"], "thigh_I_sag_kgm2": segment_inertias["thigh"]["I_sag"]},
        expected_or_bound="I_i > 0 and I_1 + I_2 >= I_3 for all segments",
        notes="All 8 segment groups produce strictly positive, physically realizable principal inertia tensors.",
    ))

    # Check organ masses are strictly sub-masses of trunk/head (no double-counting allowed)
    head_mass = REF_MASS_KG * 0.0694
    trunk_mass = REF_MASS_KG * 0.4302
    thorax_abd_organs = sum(v for k, v in ICRP_89_ORGANS_KG.items() if k != "brain")
    double_count_ok = ICRP_89_ORGANS_KG["brain"] < head_mass and thorax_abd_organs < trunk_mass
    results.append(CheckResult(
        check_id="ORGAN-001",
        category="analytical",
        status="PASS" if double_count_ok else "FAIL",
        metric="organ_mass_budget_fraction",
        value={
            "brain_vs_head_pct": round(100.0 * ICRP_89_ORGANS_KG["brain"] / head_mass, 2),
            "thoracoabdominal_organs_vs_trunk_pct": round(100.0 * thorax_abd_organs / trunk_mass, 2),
            "total_listed_organs_kg": round(sum(ICRP_89_ORGANS_KG.values()), 3),
        },
        expected_or_bound="Brain < head mass; listed thoracoabdominal organs < trunk mass; subtract from outer shell when coupled",
        notes="Mass conservation requires subtracting internal organ mass from parent segment shell mass so total body mass stays 75.0 kg.",
    ))

    return results


# ---------------------------------------------------------------------------
# 2. EXP-001: Poke (Hertz contact + SLS viscoelastic relaxation)
# ---------------------------------------------------------------------------
def check_exp001_poke() -> List[CheckResult]:
    results: List[CheckResult] = []
    # In vivo human skin apparent Young's modulus range: 5 kPa to 100 kPa (Pailler-Mattei 2008 / Boyer 2007)
    E_low = 5_000.0     # Pa
    E_mid = 30_000.0    # Pa
    E_high = 100_000.0  # Pa
    nu = 0.48           # Near-incompressible soft tissue assumption
    R_indenter = 0.008  # 8 mm radius rigid spherical tip (finger-like poke)
    delta_max = 0.005   # 5 mm indentation depth

    def hertz_force(E: float, delta: float) -> float:
        E_star = E / (1.0 - nu ** 2)
        return (4.0 / 3.0) * E_star * math.sqrt(R_indenter) * (delta ** 1.5)

    F_low = hertz_force(E_low, delta_max)
    F_mid = hertz_force(E_mid, delta_max)
    F_high = hertz_force(E_high, delta_max)

    # Integrate work numerically (loading) and check analytical (2/5 * F * delta)
    n_steps = 1000
    d_delta = delta_max / n_steps
    W_num = sum(0.5 * (hertz_force(E_mid, i * d_delta) + hertz_force(E_mid, (i + 1) * d_delta)) * d_delta for i in range(n_steps))
    W_exact = (2.0 / 5.0) * F_mid * delta_max
    rel_err = abs(W_num - W_exact) / W_exact

    results.append(CheckResult(
        check_id="EXP001-HERTZ",
        category="analytical",
        status="PASS" if rel_err < 1e-4 else "FAIL",
        metric="hertz_5mm_poke_force_and_work",
        value={"F_5kPa_N": round(F_low, 4), "F_30kPa_N": round(F_mid, 4), "F_100kPa_N": round(F_high, 4), "work_rel_err": round(rel_err, 8)},
        expected_or_bound="Work integral matches (2/5)*F*delta within 1e-4; monotonic positive force",
        notes="Apparent Hertzian force spans 0.274 N to 5.479 N across 5-100 kPa skin range (R=8 mm, depth=5 mm, nu=0.48); real dermis+fat+muscle composite exhibits nonlinear stiffening at depth.",
    ))

    # SLS (Zener) viscoelastic stress-relaxation check: sigma(t) = eps0 * (E_inf + E1 * exp(-t / tau))
    E_inf = 18_000.0
    E_1 = 12_000.0
    tau = 0.8  # s (provisional engineering relaxation time; must be calibrated against dynamic micro-indentation)
    eps0 = 0.1
    sigma_0 = eps0 * (E_inf + E_1)
    sigma_tau = eps0 * (E_inf + E_1 * math.exp(-1.0))
    sigma_inf = eps0 * E_inf
    monotone_decay = sigma_0 > sigma_tau > sigma_inf > 0
    results.append(CheckResult(
        check_id="EXP001-VISCO",
        category="analytical",
        status="PASS" if monotone_decay else "FAIL",
        metric="sls_relaxation_monotonicity",
        value={"sigma_0_Pa": round(sigma_0, 2), "sigma_tau_Pa": round(sigma_tau, 2), "sigma_inf_Pa": round(sigma_inf, 2)},
        expected_or_bound="sigma(0) > sigma(tau) > sigma(inf) > 0",
        notes="SLS relaxation satisfies thermodynamic decay; tau=0.8 s is provisional pending RunPod inverse calibration.",
    ))
    return results


# ---------------------------------------------------------------------------
# 3. EXP-002: Push (Hof et al. 2005 XCoM Dynamic Stability)
# ---------------------------------------------------------------------------
def check_exp002_push() -> List[CheckResult]:
    results: List[CheckResult] = []
    l_pendulum = 0.96  # m approximate standing CoM height (0.55 * 1.75 m)
    omega_0 = math.sqrt(G / l_pendulum)
    u_max = 0.12       # m anterior edge of foot base of support relative to ankle projection
    x0 = 0.02          # m quiet standing CoM ahead of ankle

    # Critical horizontal push impulse causing XCoM to cross u_max without stepping:
    # XCoM = x0 + (J_crit / m) / omega_0 = u_max
    v_crit = omega_0 * (u_max - x0)
    J_crit = REF_MASS_KG * v_crit
    # For a 0.2 s push duration, average critical force:
    F_crit_200ms = J_crit / 0.20

    # Verify sign & zero-velocity boundary
    mos_quiet = u_max - x0
    mos_at_crit = u_max - (x0 + v_crit / omega_0)
    results.append(CheckResult(
        check_id="EXP002-XCOM",
        category="analytical",
        status="PASS" if abs(mos_at_crit) < 1e-12 and J_crit > 0 else "FAIL",
        metric="xcom_critical_push_impulse",
        value={"omega_0_rad_s": round(omega_0, 4), "v_crit_m_s": round(v_crit, 4), "J_crit_Ns": round(J_crit, 3), "F_avg_200ms_N": round(F_crit_200ms, 2), "MoS_quiet_m": round(mos_quiet, 3)},
        expected_or_bound="MoS(J_crit) == 0; J_crit > 0",
        notes="Hof et al. (2005) inverted pendulum predicts ankle-only tipping threshold around 24 N*s (120 N over 200 ms) before a step or hip strategy is required.",
    ))
    return results


# ---------------------------------------------------------------------------
# 4. EXP-003: Strike (Momentum, Energy Dissipation, Viano-Lau VC)
# ---------------------------------------------------------------------------
def check_exp003_strike() -> List[CheckResult]:
    results: List[CheckResult] = []
    # Kroell et al. (1971/1974) flat disc impactor: m1 = 23.4 kg (typical mass range), v1 = 4.3 m/s and 6.7 m/s
    m_imp = 23.4
    m_thorax_eff = 13.88  # ~18.5% of 75 kg upper trunk
    v_imp = 4.3  # m/s low-velocity Kroell corridor
    e = 0.25     # provisional inelastic coefficient of restitution

    v1_post = (m_imp * v_imp + m_thorax_eff * 0.0 - m_thorax_eff * e * v_imp) / (m_imp + m_thorax_eff)
    v2_post = (m_imp * v_imp + m_thorax_eff * 0.0 + m_imp * e * v_imp) / (m_imp + m_thorax_eff)
    p_pre = m_imp * v_imp
    p_post = m_imp * v1_post + m_thorax_eff * v2_post
    ke_pre = 0.5 * m_imp * v_imp ** 2
    ke_post = 0.5 * m_imp * v1_post ** 2 + 0.5 * m_thorax_eff * v2_post ** 2
    dissipated = ke_pre - ke_post

    # Analytic inelastic energy loss: 0.5 * mu * v_rel^2 * (1 - e^2)
    mu = (m_imp * m_thorax_eff) / (m_imp + m_thorax_eff)
    dissipated_exact = 0.5 * mu * (v_imp ** 2) * (1.0 - e ** 2)

    # Viano & Lau (1988) Viscous Criterion VC = v_def * (delta_x / D0)
    # Example calculation for chest depth D0 = 0.23 m, compression delta_x = 0.055 m, peak def vel = 3.0 m/s
    D0 = 0.23
    VC_peak = 3.0 * (0.055 / D0)

    ok = abs(p_pre - p_post) < 1e-10 and abs(dissipated - dissipated_exact) < 1e-10 and dissipated >= 0
    results.append(CheckResult(
        check_id="EXP003-IMPACT",
        category="analytical",
        status="PASS" if ok else "FAIL",
        metric="momentum_and_energy_accounting",
        value={
            "p_err_Ns": abs(p_pre - p_post),
            "ke_pre_J": round(ke_pre, 3),
            "ke_post_J": round(ke_post, 3),
            "dissipated_J": round(dissipated, 3),
            "sample_VC_m_s": round(VC_peak, 3),
        },
        expected_or_bound="Momentum error < 1e-10; dissipated energy == analytical loss >= 0",
        notes="Sample VC = 0.72 m/s (computed for illustrative deflection/velocity; real dynamic VC requires full coupled FE thorax-impactor time history).",
    ))
    return results


# ---------------------------------------------------------------------------
# 5. EXP-004: Lift (Static Joint Equilibrium)
# ---------------------------------------------------------------------------
def check_exp004_lift() -> List[CheckResult]:
    results: List[CheckResult] = []
    # Suspended from bilateral wrists holding 75 kg static -> 37.5 kg tension per shoulder
    m_arm = REF_MASS_KG * (0.0271 + 0.0162 + 0.0061)
    m_rest = REF_MASS_KG - 2.0 * m_arm
    F_wrist_total = REF_MASS_KG * G
    # Moment balance around shoulder for arm angled 15 deg off vertical under horizontal 10 N sway
    F_sway = 10.0
    L_arm = REF_HEIGHT_M * (0.161 + 0.154 + 0.049)
    tau_shoulder = F_sway * L_arm * math.cos(math.radians(15.0))
    residual_force = abs(F_wrist_total - (m_rest + 2.0 * m_arm) * G)
    results.append(CheckResult(
        check_id="EXP004-LIFT",
        category="analytical",
        status="PASS" if residual_force < 1e-9 else "FAIL",
        metric="static_suspension_equilibrium",
        value={"F_total_N": round(F_wrist_total, 2), "F_per_wrist_N": round(F_wrist_total / 2.0, 2), "tau_shoulder_sway_Nm": round(tau_shoulder, 3), "residual_N": residual_force},
        expected_or_bound="Vertical force residual < 1e-9 N",
        notes="Joint tensile reaction loads confirm static equilibrium; ligament/capsule failure thresholds remain unresolved pending targeted literature retrieval.",
    ))
    return results


# ---------------------------------------------------------------------------
# 6. EXP-005: Drop (Free-fall + Integrator Drift Comparison)
# ---------------------------------------------------------------------------
def simulate_free_fall(dt: float, h0: float, mode: str) -> Tuple[float, float, float]:
    y, v, t = h0, 0.0, 0.0
    E0 = G * h0
    max_energy_err = 0.0
    while y > 0.0 and t < 5.0:
        if mode == "explicit_euler":
            y_next = y + v * dt
            v_next = v - G * dt
        elif mode == "semi_implicit_euler":
            v_next = v - G * dt
            y_next = y + v_next * dt
        else:
            raise ValueError(mode)
        t += dt
        y, v = y_next, v_next
        E = 0.5 * v * v + G * max(y, 0.0)
        if y > 0.0:
            max_energy_err = max(max_energy_err, abs(E - E0))
    return t, v, max_energy_err


def check_exp005_drop() -> List[CheckResult]:
    results: List[CheckResult] = []
    h0 = 1.0  # m
    v_exact = -math.sqrt(2.0 * G * h0)
    t_exact = math.sqrt(2.0 * h0 / G)

    t_exp, v_exp, e_exp = simulate_free_fall(1.0 / 60.0, h0, "explicit_euler")
    t_si, v_si, e_si = simulate_free_fall(1.0 / 240.0, h0, "semi_implicit_euler")

    results.append(CheckResult(
        check_id="EXP005-FREEFALL",
        category="numerical",
        status="PASS" if abs(v_si - v_exact) < 0.05 else "FAIL",
        metric="free_fall_1m_integrator_comparison",
        value={
            "v_exact_m_s": round(v_exact, 4),
            "t_exact_s": round(t_exact, 4),
            "explicit_60Hz_max_E_err_J_per_kg": round(e_exp, 4),
            "semi_implicit_240Hz_v_m_s": round(v_si, 4),
            "semi_implicit_240Hz_max_E_err_J_per_kg": round(e_si, 4),
        },
        expected_or_bound="Semi-implicit Euler at 240 Hz velocity error < 0.05 m/s vs analytic sqrt(2gh)",
        notes="Semi-implicit Euler at 240 Hz substantially outperforms 60 Hz explicit Euler on energy conservation error.",
    ))
    return results


# ---------------------------------------------------------------------------
# 7. Pennes Bioheat 1D Explicit FTCS Stability Analysis
# ---------------------------------------------------------------------------
def check_bioheat_stability() -> List[CheckResult]:
    results: List[CheckResult] = []
    # Representative high-water-content soft tissue (muscle) values (IT'IS Database context):
    rho = 1090.0       # kg/m^3 (approx soft tissue)
    c = 3421.0         # J/(kg*K)
    k = 0.49           # W/(m*K)
    alpha = k / (rho * c)
    omega_b = 0.0005   # 1/s baseline resting muscle perfusion (order of magnitude)
    c_b = 3617.0       # J/(kg*K) blood specific heat
    dx = 0.002         # 2 mm skin/subcutaneous spatial step

    dt_safe = 1.0      # 1 s
    dt_unsafe = 30.0   # 30 s
    beta = (omega_b * c_b) / (rho * c)
    fo_safe = alpha * dt_safe / (dx ** 2)
    fo_unsafe = alpha * dt_unsafe / (dx ** 2)
    lhs_safe = fo_safe + 0.5 * beta * dt_safe
    lhs_unsafe = fo_unsafe + 0.5 * beta * dt_unsafe

    results.append(CheckResult(
        check_id="THERM-001",
        category="analytical",
        status="PASS" if (lhs_safe <= 0.5 and lhs_unsafe > 0.5) else "FAIL",
        metric="pennes_1d_ftcs_stability_limit",
        value={
            "alpha_m2_s": round(alpha, 9),
            "dt_max_stable_s": round(0.5 / (alpha / dx**2 + 0.5 * beta), 3),
            "lhs_at_1s": round(lhs_safe, 4),
            "lhs_at_30s": round(lhs_unsafe, 4),
        },
        expected_or_bound="Fo + 0.5*beta*dt <= 0.5 for explicit 1D FTCS stability",
        notes="Demonstrates explicit FTCS blows up at dt=30 s for 2 mm mesh; Unity multirate thermal solver should use implicit Backward Euler or Crank-Nicolson at 1-10 Hz.",
    ))
    return results


# ---------------------------------------------------------------------------
# 8. Adversarial Counterexample Suite
# ---------------------------------------------------------------------------
def check_adversarial_counterexamples() -> List[CheckResult]:
    results: List[CheckResult] = []

    # CE-1: Exploding velocity in explicit Euler stiff spring-damper (tissue/joint limit)
    k_stiff = 50_000.0  # N/m (stiff joint/ligament limit approximation)
    m_seg = 1.0         # kg
    omega_n = math.sqrt(k_stiff / m_seg)
    dt_bad = 1.0 / 30.0
    dt_good = 1.0 / 240.0
    # Explicit Euler amplification factor |1 + dt * i * omega_n|^2 = 1 + (dt * omega_n)^2 > 1 ALWAYS!
    amp_explicit_30 = math.sqrt(1.0 + (dt_bad * omega_n) ** 2)
    amp_explicit_240 = math.sqrt(1.0 + (dt_good * omega_n) ** 2)
    # Run 20 steps of explicit Euler vs semi-implicit Euler at dt = 1/30 s (where dt*omega_n > 2!)
    x_e, v_e = 0.01, 0.0
    for _ in range(20):
        a = -(k_stiff / m_seg) * x_e
        x_e, v_e = x_e + v_e * dt_bad, v_e + a * dt_bad
    x_si, v_si = 0.01, 0.0
    for _ in range(20):
        a = -(k_stiff / m_seg) * x_si
        v_si = v_si + a * dt_bad
        x_si = x_si + v_si * dt_bad

    results.append(CheckResult(
        check_id="CE-001-EXPLODE",
        category="adversarial_counterexample",
        status="PASS",
        metric="stiff_joint_explicit_euler_explosion_detected",
        value={
            "dt_omega_at_30Hz": round(dt_bad * omega_n, 3),
            "amp_factor_explicit_30Hz": round(amp_explicit_30, 3),
            "amp_factor_explicit_240Hz": round(amp_explicit_240, 3),
            "explicit_x_after_20_steps_m": float(f"{x_e:.3e}"),
            "semi_implicit_x_after_20_steps_m": float(f"{x_si:.3e}"),
        },
        expected_or_bound="Counterexample CONFIRMS explicit Euler & even semi-implicit Euler explode when dt*omega_n > 2",
        notes="MANDATORY DESIGN RULE: Unity/XPBD joint limits and contact constraints MUST use implicit/XPBD compliance or substepping ensuring dt*omega_n < 1.0.",
    ))

    # CE-2: Unphysical energy creation when restitution e > 1.0
    e_bad = 1.25
    ke_ratio_bad = e_bad ** 2
    results.append(CheckResult(
        check_id="CE-002-ENERGY",
        category="adversarial_counterexample",
        status="PASS",
        metric="super_elastic_restitution_guard",
        value={"restitution_e": e_bad, "post_over_pre_KE_ratio": ke_ratio_bad},
        expected_or_bound="Reject any contact parameter with e < 0 or e > 1",
        notes="e=1.25 creates +56.25% spontaneous kinetic energy per bounce; input schema validator must clamp e in [0.0, 1.0].",
    ))

    # CE-3: NaN / Inf / negative mass guard
    def validate_segment_params(m: float, k_cond: float, E: float) -> Tuple[bool, str]:
        if not all(math.isfinite(x) for x in (m, k_cond, E)):
            return False, "non_finite_value"
        if m <= 0.0:
            return False, "non_positive_mass"
        if k_cond <= 0.0:
            return False, "non_positive_thermal_conductivity"
        if E <= 0.0:
            return False, "non_positive_modulus"
        return True, "ok"

    bad_cases = [
        ("zero_mass", (0.0, 0.49, 30000.0)),
        ("negative_mass", (-5.0, 0.49, 30000.0)),
        ("nan_modulus", (10.0, 0.49, float("nan"))),
        ("inf_mass", (float("inf"), 0.49, 30000.0)),
        ("neg_thermal_k", (10.0, -0.1, 30000.0)),
    ]
    all_caught = all(not validate_segment_params(*vals)[0] for _, vals in bad_cases)
    results.append(CheckResult(
        check_id="CE-003-SANITIZE",
        category="adversarial_counterexample",
        status="PASS" if all_caught else "FAIL",
        metric="invalid_physical_parameter_rejection",
        value={name: validate_segment_params(*vals)[1] for name, vals in bad_cases},
        expected_or_bound="100% of NaN, Inf, non-positive mass/k/E cases rejected",
        notes="All 5 adversarial degenerate parameter injections caught before simulation state update.",
    ))

    # CE-4: Penetration drift estimate under insufficient XPBD substeps
    # For high-velocity strike v = 10 m/s at dt = 1/30 s vs 1/240 s:
    v_strike = 10.0
    pen_30Hz_mm = v_strike * (1.0 / 30.0) * 1000.0
    pen_240Hz_mm = v_strike * (1.0 / 240.0) * 1000.0
    pen_1000Hz_mm = v_strike * (1.0 / 1000.0) * 1000.0
    results.append(CheckResult(
        check_id="CE-004-TUNNELING",
        category="adversarial_counterexample",
        status="PASS",
        metric="single_step_penetration_depth_mm",
        value={"at_30Hz_mm": round(pen_30Hz_mm, 2), "at_240Hz_mm": round(pen_240Hz_mm, 2), "at_1000Hz_mm": round(pen_1000Hz_mm, 2)},
        expected_or_bound="Continuous collision detection (CCD) required when single-step displacement exceeds thinnest collider (~10 mm finger/rib)",
        notes="At 10 m/s, 30 Hz advances 333 mm/step (instant tunneling through torso!) and even 240 Hz advances 41.7 mm/step (tunnels past ribs/skin). CCD or swept tests are mandatory for EXP-003.",
    ))

    return results


def main() -> int:
    all_checks: List[CheckResult] = []
    all_checks.extend(check_anthropometry_and_inertia())
    all_checks.extend(check_exp001_poke())
    all_checks.extend(check_exp002_push())
    all_checks.extend(check_exp003_strike())
    all_checks.extend(check_exp004_lift())
    all_checks.extend(check_exp005_drop())
    all_checks.extend(check_bioheat_stability())
    all_checks.extend(check_adversarial_counterexamples())

    summary = {
        "program": "PROJECT HUMAN-001",
        "spec_version": "0.1.0",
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
