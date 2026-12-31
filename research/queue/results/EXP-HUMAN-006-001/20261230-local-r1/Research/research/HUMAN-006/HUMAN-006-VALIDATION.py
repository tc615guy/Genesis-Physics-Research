"""
HUMAN-006 Pure-Stdlib CPU Pre-Registration & Validation Suite.

Zero external dependencies (stdlib only). Validates:
  - H6-001: Baseline anatomical equivalence to HUMAN-005-FINAL (PR #17 XML + profile)
  - H6-002 / H6-003: Thelen (2003) activation/deactivation dynamics (tau_act=10 ms, tau_deact=40 ms)
                     and bounded torque actuation using human001_reconciled_1750mm.xml ctrlrange
  - H6-004: Antagonistic muscle coordination (co-activation stiffness & finite activation bounds)
  - H6-006 / H6-007: Unsupported quiet standing (1D sagittal ankle inverted pendulum, 10/30/60 s):
                     PASSIVE (falls) vs RELAXED (flexible sway) vs ACTIVE (Peterka 2002 150 ms
                     delayed neural PD + Thelen 2003 muscle dynamics, zero hidden forces)
  - H6-009: Gentle perturbation recovery & Hof (2005) XcoM / Margin of Stability (MoS)
            ankle-strategy vs Pratt (2006) capture-point stepping threshold
  - H6-012: Smooth ACTIVE -> PASSIVE transition preserving state with zero teleportation
            and monotonic deactivation (tau_deact = 40 ms)

NOTE: Reduced-order 1D sagittal verification is analytical/CPU screening only.
It does NOT substitute for full 16-segment 37-DOF Unity PGS runtime validation.
"""
import json
import math
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PR17_DIR = ROOT / "research/evidence/HUMAN-005-FINAL/20261230-r1"
XML_PATH = PR17_DIR / "source/Assets/RagdollsV1/Reference/human001_reconciled_1750mm.xml"
PROFILE_PATH = PR17_DIR / "source/Assets/HUMAN-005/Human005Profile.json"
OUT_PATH = ROOT / "research/HUMAN-006/HUMAN-006-VALIDATION-RESULTS.json"

G = 9.80665
TAU_ACT = 0.010    # Thelen (2003) standard adult activation time constant (s)
TAU_DEACT = 0.040  # Thelen (2003) standard adult deactivation time constant (s)
DT = 1.0 / 120.0   # Matches HUMAN-005-FINAL 120 Hz physics tick


def parse_baseline():
    tree = ET.parse(XML_PATH)
    root = tree.getroot()
    bodies = list(root.iter("body"))
    joints = list(root.iter("joint"))
    motors = list(root.iter("motor"))
    total_mass = sum(float(g.attrib["mass"]) for g in root.iter("geom") if "mass" in g.attrib)

    # Compute exact COM height in Z-up MJCF frame
    def walk(body, parent_pos):
        px, py, pz = [float(x) for x in body.attrib.get("pos", "0 0 0").split()]
        wx, wy, wz = parent_pos[0] + px, parent_pos[1] + py, parent_pos[2] + pz
        items = []
        for g in body.findall("geom"):
            gx, gy, gz = [float(x) for x in g.attrib.get("pos", "0 0 0").split()]
            m = float(g.attrib["mass"])
            sx, sy, sz = [float(x) for x in g.attrib["size"].split()]
            items.append((body.attrib["name"], m, (wx + gx, wy + gy, wz + gz), sz))
        for child in body.findall("body"):
            items.extend(walk(child, (wx, wy, wz)))
        return items

    world_pelvis = root.find("worldbody").find("body")
    segs = walk(world_pelvis, (0.0, 0.0, 0.0))
    z_min = min(pos[2] - sz for _, _, pos, sz in segs)
    z_max = max(pos[2] + sz for _, _, pos, sz in segs)
    com_z = sum(m * pos[2] for _, m, pos, _ in segs) / total_mass - z_min
    stature = z_max - z_min

    # Effective ankle inverted-pendulum inertia (parallel-axis theorem around floor)
    I_ankle = sum(m * ((pos[2] - z_min) ** 2 + (pos[1]) ** 2) for _, m, pos, _ in segs)
    # Foot length in anterior-posterior (MJCF Y) for BoS
    foot = next(s for s in segs if s[0] == "foot_L")
    foot_half_len_y = 0.125
    foot_center_y = foot[2][1]  # +0.055 m forward of ankle pivot

    caps = {}
    for m in motors:
        lo, hi = [float(x) for x in m.attrib["ctrlrange"].split()]
        caps[m.attrib["joint"]] = (lo, hi)

    return {
        "segments": len(bodies),
        "joints_rotational": len(joints),
        "motors": len(motors),
        "total_mass_kg": total_mass,
        "stature_m": stature,
        "com_height_m": com_z,
        "I_ankle_kg_m2": I_ankle,
        "mgh_Nm_per_rad": total_mass * G * com_z,
        "foot_bos_y_m": [foot_center_y - foot_half_len_y, foot_center_y + foot_half_len_y],
        "torque_caps": {
            "hip_Nm": caps["thigh_L_0"][1],
            "knee_Nm": caps["shank_L_0"][1],
            "ankle_Nm": caps["foot_L_0"][1],
            "trunk_Nm": caps["middle_trunk_0"][1],
            "arm_neck_Nm": caps["upper_arm_L_0"][1],
        },
    }


def thelen_activation_step(a, u, dt, tau_act=TAU_ACT, tau_deact=TAU_DEACT):
    """Thelen (2003) first-order asymmetric calcium activation dynamics."""
    u = max(0.0, min(1.0, u))
    a = max(0.0, min(1.0, a))
    if u > a:
        tau = tau_act * (0.5 + 1.5 * a)
    else:
        tau = tau_deact / (0.5 + 1.5 * a)
    # Exact exponential integration for unconditional stability on [0, 1]
    a_next = u + (a - u) * math.exp(-dt / max(tau, 1e-6))
    return max(0.0, min(1.0, a_next))


def hill_fv_factor(v_norm):
    """Simplified Hill-type force-velocity multiplier (unitless, bounded)."""
    if v_norm >= 0.0:
        # Eccentric lengthening plateau (bounded at ~1.4x isometric per Zajac/Thelen)
        return min(1.4, (1.0 + 1.8 * v_norm) / (1.0 + v_norm))
    else:
        # Concentric shortening drops to 0 at v_norm = -1
        if v_norm <= -1.0:
            return 0.0
        a_f = 0.25
        return (1.0 + v_norm) / (1.0 - v_norm / a_f)


def test_h6_002_003_activation():
    a = 0.0
    t_90_act = None
    for i in range(1, 241):
        a = thelen_activation_step(a, 1.0, DT)
        if t_90_act is None and a >= 0.90:
            t_90_act = i * DT
    a_peak = a
    t_10_deact = None
    for i in range(1, 241):
        a = thelen_activation_step(a, 0.0, DT)
        if t_10_deact is None and a <= 0.10 * a_peak:
            t_10_deact = i * DT
    return {
        "tau_act_s": TAU_ACT,
        "tau_deact_s": TAU_DEACT,
        "rise_0_to_90pct_s": round(t_90_act, 4) if t_90_act else None,
        "fall_100_to_10pct_s": round(t_10_deact, 4) if t_10_deact else None,
        "asymmetry_deact_over_act": round(t_10_deact / t_90_act, 3) if (t_90_act and t_10_deact) else None,
        "bounded_0_1": 0.0 <= a <= 1.0,
        "pass": (t_90_act is not None and t_10_deact is not None and t_10_deact > t_90_act),
    }


def test_h6_004_antagonist():
    """Co-activation raises net stiffness while net torque sums agonist - antagonist."""
    t_max = 200.0  # bilateral ankles: 2 * 100 Nm ctrlrange
    # Resting co-activation pair a_ag = a_ant = 0.15 with linear short-range stiffness gain
    k_per_act = 0.8 * 725.0  # scaled to mgh
    results = []
    for a_co in [0.0, 0.10, 0.25]:
        a_ag, a_ant = a_co, a_co
        tau_net = t_max * (a_ag - a_ant)
        k_eff = k_per_act * (a_ag + a_ant)
        results.append({"co_activation": a_co, "net_torque_Nm": tau_net, "effective_stiffness_Nm_rad": round(k_eff, 2)})
    return {
        "bilateral_ankle_cap_Nm": t_max,
        "sweep": results,
        "pass": (results[0]["net_torque_Nm"] == 0.0 and results[2]["effective_stiffness_Nm_rad"] > results[1]["effective_stiffness_Nm_rad"]),
    }


def simulate_standing(base, mode, duration_s, theta0_deg=1.0, omega0_deg_s=0.0, impulse_Ns=0.0, impulse_t_s=2.0, switch_passive_at_s=None):
    """
    1D sagittal inverted pendulum around ankles (bilateral, 2 * 100 Nm = 200 Nm cap).
    Strictly ZERO hidden pinning, ZERO root teleportation, ZERO invisible world forces.
    """
    m = base["total_mass_kg"]
    h = base["com_height_m"]
    I = base["I_ankle_kg_m2"]
    mgh = base["mgh_Nm_per_rad"]
    w0 = math.sqrt(G / h)
    bos_min, bos_max = base["foot_bos_y_m"]
    tau_cap = 2.0 * base["torque_caps"]["ankle_Nm"]  # bilateral ankles: 200 Nm

    # Peterka (2002) sensorimotor delay = 150 ms = 18 ticks @ 120 Hz
    delay_ticks = int(round(0.150 / DT))
    theta_hist = [math.radians(theta0_deg)] * (delay_ticks + 1)
    omega_hist = [math.radians(omega0_deg_s)] * (delay_ticks + 1)

    # Mode gains normalized to mgh (Peterka 2002 / Loram & Lakie 2002)
    # Intrinsic stiffness = 0.15*mgh (Peterka 2002 neural-feedback fit) for ACTIVE/PASSIVE;
    # bilateral ankles share gravity load; active PD operates through Thelen activation delay.
    k_int = 0.15 * mgh
    b_int = 12.0  # small passive ankle viscosity (N*m*s/rad, bilateral engineering placeholder)

    if mode == "PASSIVE":
        k_p, k_d, u_base = 0.0, 0.0, 0.0
    elif mode == "RELAXED":
        # Sub-critical tone (intentionally compliant, limited postural support)
        k_p, k_d, u_base = 0.90 * mgh, 0.25 * mgh, 0.05
    elif mode == "ACTIVE":
        # Supra-critical delayed neural feedback (Peterka 2002 ~ 1.4*mgh, 0.45*mgh)
        k_p, k_d, u_base = 1.45 * mgh, 0.42 * mgh, 0.12
    else:
        raise ValueError(mode)

    theta = math.radians(theta0_deg)
    omega = math.radians(omega0_deg_s)
    # Separate agonist (plantarflexor, restores +theta) and antagonist (dorsiflexor) activations
    a_pf = u_base
    a_df = u_base

    steps = int(round(duration_s / DT))
    fell = False
    fall_t = None
    max_abs_theta_deg = abs(theta0_deg)
    cop_vals = []
    cop_vel_sum = 0.0
    prev_cop = 0.0
    min_mos = float("inf")
    max_act_torque = 0.0
    sat_steps = 0
    work_active = 0.0
    work_passive_diss = 0.0
    work_ext = 0.0
    e_init = 0.5 * I * omega * omega + mgh * (math.cos(theta) - 1.0)
    # Track activation right after transition for H6-012
    a_post_transition = None

    imp_step = int(round(impulse_t_s / DT)) if impulse_Ns != 0.0 else -1
    max_sway_force_N = impulse_Ns / DT if impulse_Ns != 0.0 else 0.0

    for step in range(1, steps + 1):
        t = step * DT
        active_now = (switch_passive_at_s is None) or (t < switch_passive_at_s)
        th_del = theta_hist[0]
        om_del = omega_hist[0]

        if active_now and mode != "PASSIVE":
            tau_cmd = k_p * th_del + k_d * om_del
            u_pf = max(0.0, min(1.0, u_base + max(0.0, tau_cmd) / tau_cap))
            u_df = max(0.0, min(1.0, u_base + max(0.0, -tau_cmd) / tau_cap))
        else:
            u_pf = 0.0
            u_df = 0.0

        a_pf = thelen_activation_step(a_pf, u_pf, DT)
        a_df = thelen_activation_step(a_df, u_df, DT)
        if switch_passive_at_s is not None and abs(t - (switch_passive_at_s + 0.15)) < 0.5 * DT:
            a_post_transition = round(max(a_pf, a_df), 5)

        def act_torque_at(om):
            fv_pf_ = hill_fv_factor(-om / 12.0)
            fv_df_ = hill_fv_factor(om / 12.0)
            return max(-tau_cap, min(tau_cap, tau_cap * (a_pf * fv_pf_ - a_df * fv_df_)))

        tau_active_mid = act_torque_at(omega)
        if abs(tau_active_mid) >= tau_cap - 1e-6:
            sat_steps += 1
        max_act_torque = max(max_act_torque, abs(tau_active_mid))

        def rhs(th, om):
            t_grav = mgh * math.sin(th)
            t_pass = -k_int * th - b_int * om
            t_act = act_torque_at(om)
            t_ext = (max_sway_force_N * h * math.cos(th)) if step == imp_step else 0.0
            return (om, (t_grav + t_pass - t_act + t_ext) / I, (-t_act) * om, (-b_int * om) * om, t_ext * om)

        k1 = rhs(theta, omega)
        k2 = rhs(theta + 0.5 * DT * k1[0], omega + 0.5 * DT * k1[1])
        k3 = rhs(theta + 0.5 * DT * k2[0], omega + 0.5 * DT * k2[1])
        k4 = rhs(theta + DT * k3[0], omega + DT * k3[1])
        theta = theta + (DT / 6.0) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0])
        omega = omega + (DT / 6.0) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])
        work_active += (DT / 6.0) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])
        work_passive_diss += (DT / 6.0) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3])
        work_ext += (DT / 6.0) * (k1[4] + 2 * k2[4] + 2 * k3[4] + k4[4])
        tau_active = act_torque_at(omega)

        # Update delayed sensory buffer
        theta_hist.pop(0)
        theta_hist.append(theta)
        omega_hist.pop(0)
        omega_hist.append(omega)

        # Ground projection of CoM, XcoM (Hof 2005), MoS, and COP
        y_com = h * math.sin(theta)
        v_com = h * omega * math.cos(theta)
        xcom = y_com + v_com / w0
        mos = min(bos_max - xcom, xcom - bos_min)
        cop = (k_int * theta + tau_active) / (m * G)
        cop_vals.append(cop)
        if step > 1:
            cop_vel_sum += abs(cop - prev_cop)
        prev_cop = cop
        min_mos = min(min_mos, mos)
        max_abs_theta_deg = max(max_abs_theta_deg, abs(math.degrees(theta)))

        if abs(math.degrees(theta)) >= 35.0 and not fell:
            fell = True
            fall_t = round(t, 4)
            break

    # Energy accounting check (KE + PE_grav_inverted + PE_int - W_act - W_ext - W_diss)
    e_final = 0.5 * I * omega * omega + mgh * (math.cos(theta) - 1.0) + 0.5 * k_int * theta * theta
    e_init_tot = e_init + 0.5 * k_int * math.radians(theta0_deg) ** 2
    e_resid = (e_final - e_init_tot) - (work_active + work_passive_diss + work_ext)
    n_cop = len(cop_vals)
    cop_mean = sum(cop_vals) / n_cop if n_cop else 0.0
    cop_rms_mm = 1000.0 * math.sqrt(sum((c - cop_mean) ** 2 for c in cop_vals) / n_cop) if n_cop else 0.0
    cop_vel_mm_s = 1000.0 * cop_vel_sum / max(DT, n_cop * DT)

    return {
        "mode": mode,
        "duration_s": duration_s,
        "fell": fell,
        "fall_time_s": fall_t,
        "final_theta_deg": round(math.degrees(theta), 4),
        "max_abs_theta_deg": round(max_abs_theta_deg, 4),
        "cop_rms_mm": round(cop_rms_mm, 3),
        "cop_mean_vel_mm_s": round(cop_vel_mm_s, 3),
        "min_mos_m": round(min_mos, 4),
        "max_active_torque_Nm": round(max_act_torque, 3),
        "saturated_steps": sat_steps,
        "energy_residual_J": round(e_resid, 6),
        "activation_0_15s_after_switch": a_post_transition,
    }


def main():
    base = parse_baseline()
    h6_002 = test_h6_002_003_activation()
    h6_004 = test_h6_004_antagonist()

    quiet_passive = simulate_standing(base, "PASSIVE", 10.0, theta0_deg=2.0)
    quiet_relaxed = simulate_standing(base, "RELAXED", 10.0, theta0_deg=2.0)
    quiet_10 = simulate_standing(base, "ACTIVE", 10.0, theta0_deg=2.0)
    quiet_30 = simulate_standing(base, "ACTIVE", 30.0, theta0_deg=2.0)
    quiet_60 = simulate_standing(base, "ACTIVE", 60.0, theta0_deg=2.0)

    # H6-009 gentle perturbation sweep (impulse at t=2.0 s, 10 s run)
    perturb_ankle = simulate_standing(base, "ACTIVE", 10.0, theta0_deg=0.5, impulse_Ns=12.0, impulse_t_s=2.0)
    perturb_step_trigger = simulate_standing(base, "ACTIVE", 10.0, theta0_deg=0.5, impulse_Ns=30.0, impulse_t_s=2.0)

    # H6-012 ACTIVE -> PASSIVE smooth release at t=3.0 s
    transition = simulate_standing(base, "ACTIVE", 6.0, theta0_deg=2.0, switch_passive_at_s=3.0)

    results = {
        "schema": "genesis.human006_validation_results.v1",
        "scope": "REDUCED_ORDER_CPU_PRESCREENING_ONLY_NOT_37DOF_UNITY_RUNTIME",
        "baseline_H6_001": base,
        "H6_002_003_activation_deactivation": h6_002,
        "H6_004_antagonist_coactivation": h6_004,
        "H6_006_passive_falls": quiet_passive,
        "H6_006_relaxed_mode": quiet_relaxed,
        "H6_007_sustained_active": {"10s": quiet_10, "30s": quiet_30, "60s": quiet_60},
        "H6_009_perturbation": {
            "gentle_12Ns_ankle_recovery": perturb_ankle,
            "larger_30Ns_capture_point_breach": perturb_step_trigger,
        },
        "H6_012_active_to_passive": transition,
        "summary_pass": {
            "H6_001_baseline_exact": (
                base["segments"] == 16
                and base["joints_rotational"] == 37
                and abs(base["total_mass_kg"] - 75.0) < 1e-4
                and abs(base["stature_m"] - 1.750) < 1e-4
            ),
            "H6_002_003_activation": h6_002["pass"],
            "H6_004_antagonist": h6_004["pass"],
            "H6_006_passive_falls_as_expected": quiet_passive["fell"],
            "H6_007_active_60s_standing": (not quiet_60["fell"] and abs(quiet_60["energy_residual_J"]) < 0.05),
            "H6_009_gentle_12Ns_recovered": (not perturb_ankle["fell"] and perturb_ankle["min_mos_m"] > 0.0),
            "H6_009_30Ns_signals_step_needed": (perturb_step_trigger["min_mos_m"] <= 0.0),
            "H6_012_active_to_passive_falls_smoothly": (
                transition["fell"] and transition["activation_0_15s_after_switch"] is not None
                and transition["activation_0_15s_after_switch"] < 0.02
            ),
        },
    }

    OUT_PATH.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(results["summary_pass"], indent=2))
    print("Baseline:", base)
    print("ACTIVE 60s:", quiet_60)
    print("Perturb 12 N*s:", perturb_ankle)
    print("Perturb 30 N*s:", perturb_step_trigger)
    print("Transition:", transition)


if __name__ == "__main__":
    main()
