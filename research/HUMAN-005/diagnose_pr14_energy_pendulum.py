"""
Independent diagnostic of PR #14 (HUMAN-005 runtime validation) T6 energy
accounting and T4 knee pendulum settling behavior.

Pure Python stdlib (no numpy/scipy). Reproduces the exact Fixtures.cs dynamics
and compares:
  1. Small-angle 2 deg undamped pendulums @ 480 Hz:
     - Analytical symplectic Euler shadow-Hamiltonian drift vs PR #14 trace
     - RK4 energy drift at the exact same dt = 1/480 s
  2. B knee release (hip=90 deg, knee=0 deg, ankle=0 deg, rootPitch=-90 deg):
     - Explicit-lagged elastic torque (Fixtures.cs:256,264) @ 120 Hz & 480 Hz
     - Implicit-midpoint / RK4 reference @ 120 Hz, 480 Hz, and 2400 Hz
     - Corrected energy ledger: dE + b*v^2*dt + d_ang*I*v^2*dt (separating
       unphysical explicit-torque work injection from viscous damping & stop impact)
  3. Unclipped damping ratio (zeta) and required b_viscous to hit [0.08, 0.15]
  4. Non-extrapolated Wartenberg release checks (no 60.3 Nm catapult into 135 deg stop)
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PR14 = ROOT / "research/evidence/EXP-HUMAN-005-001/20261230-passive-ab-r1"
G = 9.80665


def load_json(path: Path):
    with path.open(encoding="utf-8-sig") as f:
        return json.load(f)


def make_elastic_fn(profile):
    terms = profile["terms"]

    def elastic_knee(q, hip=math.pi / 2.0, ankle=0.0):
        u = 0.0
        tau_k = 0.0
        for term in terms:
            ax = term["axis"]
            s = ax[0] * hip + ax[1] * q + ax[2] * ankle
            sc = min(s, term["maxStretch"])
            force = math.exp(term["logAmplitude"] + term["slope"] * sc)
            u += force * (1.0 / term["slope"] + s - sc)
            tau_k -= ax[1] * force
        return tau_k, u

    return elastic_knee


def simulate_pendulum(
    m, r, I, root_pitch_deg, q0_deg, hz, dur_s,
    elastic_fn=None, b_visc=0.0, ang_damp=0.0,
    method="explicit_lagged", limit_deg=None, hip_rad=math.pi / 2.0
):
    dt = 1.0 / hz
    steps = int(round(hz * dur_s))
    pitch = math.radians(root_pitch_deg)
    q = math.radians(q0_deg)
    v = 0.0

    def energy(q_, v_):
        u_el = elastic_fn(q_, hip_rad)[1] if elastic_fn else 0.0
        return 0.5 * I * v_ * v_ + m * G * r * (1.0 - math.cos(pitch + q_)) + u_el

    def accel(q_, v_, tau_fixed=None):
        tau_grav = -m * G * r * math.sin(pitch + q_)
        if tau_fixed is not None:
            tau = tau_fixed
        else:
            tau_el = elastic_fn(q_, hip_rad)[0] if elastic_fn else 0.0
            tau = tau_el - b_visc * v_
        return (tau_grav + tau) / I - ang_damp * v_

    rows = [(0.0, q, v, energy(q, v), 0.0)]
    max_de_raw = -1e9
    max_de_raw_t = 0.0
    max_de_corr = -1e9
    max_de_corr_t = 0.0
    stop_loss_J = 0.0
    ad_loss_J = 0.0
    visc_loss_J = 0.0
    hit_stop = False

    for step in range(1, steps + 1):
        e_prev = rows[-1][3]
        v_prev = v
        q_prev = q

        if method == "explicit_lagged":
            tau_el = elastic_fn(q, hip_rad)[0] if elastic_fn else 0.0
            tau_cmd = tau_el - b_visc * v
            # Semi-implicit Euler matching PhysX (velocity then position)
            a = accel(q, v, tau_fixed=tau_cmd)
            v = v + a * dt
            q = q + v * dt
        elif method == "symplectic_exact_el":
            # Evaluate conservative torques at q_n, semi-implicit Euler
            tau_el = elastic_fn(q, hip_rad)[0] if elastic_fn else 0.0
            tau_grav = -m * G * r * math.sin(pitch + q)
            v = (v + ((tau_grav + tau_el) / I) * dt) / (1.0 + (b_visc / I + ang_damp) * dt)
            q = q + v * dt
        elif method == "rk4":
            def f(state):
                return (state[1], accel(state[0], state[1]))
            s0 = (q, v)
            k1 = f(s0)
            k2 = f((s0[0] + 0.5 * dt * k1[0], s0[1] + 0.5 * dt * k1[1]))
            k3 = f((s0[0] + 0.5 * dt * k2[0], s0[1] + 0.5 * dt * k2[1]))
            k4 = f((s0[0] + dt * k3[0], s0[1] + dt * k3[1]))
            q = s0[0] + (dt / 6.0) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0])
            v = s0[1] + (dt / 6.0) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])
        else:
            raise ValueError(method)

        hit_now = False
        if limit_deg is not None:
            lo, hi = math.radians(limit_deg[0]), math.radians(limit_deg[1])
            if q > hi:
                e_before = energy(q, v)
                q = hi
                v = min(0.0, v)
                stop_loss_J += e_before - energy(q, v)
                hit_stop = True
                hit_now = True
            elif q < lo:
                e_before = energy(q, v)
                q = lo
                v = max(0.0, v)
                stop_loss_J += e_before - energy(q, v)
                hit_stop = True
                hit_now = True

        e_now = energy(q, v)
        de = e_now - e_prev
        diss_visc = 0.5 * b_visc * (v_prev * v_prev + v * v) * dt
        diss_ad = 0.5 * ang_damp * I * (v_prev * v_prev + v * v) * dt
        visc_loss_J += diss_visc
        ad_loss_J += diss_ad
        de_corr = de + diss_visc + diss_ad

        if not hit_now:
            if de > max_de_raw:
                max_de_raw = de
                max_de_raw_t = step * dt
            if de_corr > max_de_corr:
                max_de_corr = de_corr
                max_de_corr_t = step * dt

        rows.append((step * dt, q, v, e_now, de_corr))

    e0 = rows[0][3]
    max_rel_drift = max(abs(x[3] - e0) for x in rows) / e0 if e0 > 0 else 0.0
    rest = sum(x[1] for x in rows[-hz:]) / hz
    peaks = [
        (rows[i][0], rows[i][1] - rest, math.degrees(rows[i][1]))
        for i in range(1, len(rows) - 1)
        if rows[i][1] > rows[i - 1][1] and rows[i][1] >= rows[i + 1][1] and rows[i][1] - rest > 1e-6
    ]
    zeta_01 = None
    zeta_12 = None
    if len(peaks) >= 2:
        d = math.log(peaks[0][1] / peaks[1][1])
        zeta_01 = d / math.hypot(2 * math.pi, d)
    if len(peaks) >= 3:
        d = math.log(peaks[1][1] / peaks[2][1])
        zeta_12 = d / math.hypot(2 * math.pi, d)

    return {
        "max_rel_drift": max_rel_drift,
        "max_de_raw_J": max_de_raw,
        "max_de_raw_t": max_de_raw_t,
        "max_de_corr_J": max_de_corr,
        "max_de_corr_t": max_de_corr_t,
        "stop_loss_J": stop_loss_J,
        "visc_loss_J": visc_loss_J,
        "ad_loss_J": ad_loss_J,
        "hit_stop": hit_stop,
        "peak_count_2deg": sum(p[1] >= math.radians(2.0) for p in peaks),
        "zeta_01": zeta_01,
        "zeta_12": zeta_12,
        "rest_deg": math.degrees(rest),
        "angle_4s_rad": rows[4 * hz][1],
        "first_peaks_deg": [(round(t, 3), round(a, 2)) for t, _, a in peaks[:5]],
    }


def main():
    prof = load_json(PR14 / "Source/Assets/HUMAN-005/Human005Profile.json")
    ed = load_json(PR14 / "Runs/unity-editor-r6/fixtures.json")
    elastic_fn = make_elastic_fn(prof)

    out = {"small_angle_480Hz": {}, "b_knee_release": {}, "unclipped_damping_scan": {}}

    print("=== 1. SMALL-ANGLE 2 DEG @ 480 Hz (SYMPLECTIC EULER vs RK4 vs PR #14) ===")
    for i in range(4):
        s = ed["swings"][i]
        m, r, I = s["mass"], s["radius"], s["pivotInertia"]
        w0 = math.sqrt(m * G * r / I)
        se = simulate_pendulum(m, r, I, 0.0, 2.0, 480, 8.0, method="explicit_lagged")
        rk = simulate_pendulum(m, r, I, 0.0, 2.0, 480, 8.0, method="rk4")
        e0 = s["frames"][0]["energy"]
        ie0 = s["frames"][0]["idealEnergy"]
        pr14_e = max(abs(f["energy"] - e0) for f in s["frames"]) / e0
        pr14_ie = max(abs(f["idealEnergy"] - ie0) for f in s["frames"]) / ie0
        theory = 0.5 * w0 / 480.0
        out["small_angle_480Hz"][s["name"]] = {
            "theory_symplectic_half_w_dt": theory,
            "python_symplectic_drift": se["max_rel_drift"],
            "pr14_idealEnergy_drift": pr14_ie,
            "pr14_unityEnergy_drift": pr14_e,
            "python_rk4_drift": rk["max_rel_drift"],
            "excess_unity_readout_vs_ideal": pr14_e - pr14_ie,
        }
        print(
            f"  {s['name']:22s} | theory={100*theory:.4f}% | pySE={100*se['max_rel_drift']:.4f}% | "
            f"PR14_iE={100*pr14_ie:.4f}% | PR14_E={100*pr14_e:.4f}% | pyRK4={100*rk['max_rel_drift']:.2e}%"
        )

    print("\n=== 2. B KNEE RELEASE (hip=90 deg, knee=0 deg, pitch=-90 deg): EXPLICIT vs RK4 ===")
    s6 = ed["swings"][6]
    m, r, I = s6["mass"], s6["radius"], s6["pivotInertia"]
    cases = [
        ("b0_120_explicit", 120, 0.0, 0.09, "explicit_lagged"),
        ("b0_120_rk4", 120, 0.0, 0.09, "rk4"),
        ("b0_480_rk4", 480, 0.0, 0.09, "rk4"),
        ("b1_120_explicit", 120, 1.0, 0.09, "explicit_lagged"),
        ("b1_480_explicit", 480, 1.0, 0.09, "explicit_lagged"),
        ("b1_120_rk4", 120, 1.0, 0.09, "rk4"),
        ("b1_480_rk4", 480, 1.0, 0.09, "rk4"),
        ("b1_2400_rk4", 2400, 1.0, 0.09, "rk4"),
    ]
    for label, hz, b, ad, meth in cases:
        res = simulate_pendulum(m, r, I, -90.0, 0.0, hz, 8.0, elastic_fn, b, ad, meth, limit_deg=(0.0, 135.0))
        out["b_knee_release"][label] = res
        print(
            f"  {label:16s} | max_dE_raw={res['max_de_raw_J']:+9.5f} J (@{res['max_de_raw_t']:.3f}s) | "
            f"max_dE_corr={res['max_de_corr_J']:+9.5f} J (@{res['max_de_corr_t']:.3f}s) | "
            f"stop_loss={res['stop_loss_J']:6.2f} J | zeta01={res['zeta_01']:.4f} | zeta12={res['zeta_12'] if res['zeta_12'] else 0:.4f}"
        )

    print("\n=== 3. FREE-PENDULUM RELEASE FROM 60 DEG (NO 135 DEG STOP, NO 60.3 Nm CATAPULT) ===")
    for b in [0.0, 0.2, 0.35, 0.45, 0.55, 0.65, 1.0]:
        res = simulate_pendulum(m, r, I, -90.0, 45.0, 480, 8.0, elastic_fn, b, 0.0, "rk4", limit_deg=(0.0, 135.0))
        out["unclipped_damping_scan"][f"b={b:.2f}"] = res
        print(
            f"  hip=90, q0=45d, b={b:.2f}, ad=0.00 | hit_stop={str(res['hit_stop']):5s} | "
            f"peaks>2d={res['peak_count_2deg']} | zeta01={res['zeta_01']:.4f} | zeta12={res['zeta_12'] if res['zeta_12'] else 0:.4f} | "
            f"max_dE_corr={res['max_de_corr_J']:+.2e} J"
        )

    print("\n=== 4. NON-EXTRAPOLATED POSTURE: hip=20 deg (INSIDE SILDER 2007), q0=0 deg ===")
    tau_h20, u_h20 = elastic_fn(0.0, math.radians(20.0))
    print(f"  At (hip=20d, knee=0d, ankle=0d): tau_knee={tau_h20:.3f} Nm, U_el={u_h20:.3f} J")
    for b in [0.0, 0.35, 0.50, 0.65, 1.0]:
        res = simulate_pendulum(m, r, I, -90.0, 0.0, 480, 8.0, elastic_fn, b, 0.0, "rk4", limit_deg=(0.0, 135.0), hip_rad=math.radians(20.0))
        print(
            f"  hip=20, q0=0d, b={b:.2f}, ad=0.00 | hit_stop={str(res['hit_stop']):5s} | "
            f"peaks>2d={res['peak_count_2deg']} | zeta01={res['zeta_01']:.4f} | rest={res['rest_deg']:.2f}d"
        )

    # Also check unclipped damping ratio on PR #14 actual [4], [5], [6], [7] using peaks[1]/peaks[2]
    print("\n=== 5. PR #14 ACTUAL TRACE: CLIPPED peaks[0]/peaks[1] vs UNCLIPPED peaks[1]/peaks[2] ===")
    for idx in [4, 5, 6, 7]:
        s = ed["swings"][idx]
        fr = s["frames"]
        hz = s["hz"]
        rest = sum(f["angle"] for f in fr[-hz:]) / hz
        peaks = [
            (fr[j]["t"], fr[j]["angle"] - rest, math.degrees(fr[j]["angle"]))
            for j in range(1, len(fr) - 1)
            if fr[j]["angle"] > fr[j - 1]["angle"] and fr[j]["angle"] >= fr[j + 1]["angle"] and fr[j]["angle"] - rest > 1e-6
        ]
        z01 = math.log(peaks[0][1] / peaks[1][1]) / math.hypot(2 * math.pi, math.log(peaks[0][1] / peaks[1][1])) if len(peaks) >= 2 else None
        z12 = math.log(peaks[1][1] / peaks[2][1]) / math.hypot(2 * math.pi, math.log(peaks[1][1] / peaks[2][1])) if len(peaks) >= 3 else None
        print(
            f"  [{idx}] {s['name']:32s} @ {hz}Hz | p0={peaks[0][2]:.2f}d p1={peaks[1][2]:.2f}d p2={peaks[2][2]:.2f}d | "
            f"zeta(0->1)={z01:.5f} | zeta(1->2)={z12:.5f}"
        )

    out_path = ROOT / "research/HUMAN-005/pr14_diagnostic_results.json"
    out_path.write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    print(f"\nSaved {out_path}")


if __name__ == "__main__":
    main()
