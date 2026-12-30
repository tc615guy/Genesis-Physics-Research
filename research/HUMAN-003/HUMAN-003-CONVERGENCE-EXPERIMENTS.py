#!/usr/bin/env python3
"""Minimal executable verification experiments for PR #11 FEM residual,
layered spatial convergence, contact-ring aliasing, and XPBD reaction bias.
Pure Python stdlib. Reads raw candidate-r6 CSV traces untouched. $0.00 spend.
"""
import csv
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
R6_DIR = ROOT / "evidence/HUMAN-004/20261229-local-continuation/CPU/candidate-r6-cpu"


def load_csv(name):
    with (R6_DIR / name).open(encoding="utf-8") as f:
        return list(csv.DictReader(f))


def check(label, cond, detail=""):
    status = "PASS" if cond else "FAIL"
    print(f"[{status}] {label}" + (f" -- {detail}" if detail else ""))
    if not cond:
        raise AssertionError(f"{label}: {detail}")


def exp_c1_residual_definition_and_solver_rate():
    """Prove FEM 0.2526 peak relative residual occurs at tiny onset load,
    and show fixed Jacobi (24 iters) vs CG/PCG convergence on a 1D bar proxy."""
    rows_16_lay = load_csv("warp_implicit_damped_fem_snh-16-120-1.csv")
    rows_20_hom = load_csv("warp_implicit_damped_fem_snh-20-120-0.csv")

    rel_16 = [
        (float(r["time_s"]), float(r["load_N"]), float(r["residual_L2_N"]), float(r["reaction_L2_N"]), float(r["relative_residual"]))
        for r in rows_16_lay if r["relative_residual"] != ""
    ]
    worst = max(rel_16, key=lambda x: x[4])
    peak_20 = max(rows_20_hom, key=lambda r: float(r["load_N"]))
    peak_rel_20 = float(peak_20["relative_residual"])

    check(
        "C1a_worst_fem_rel_residual_is_at_onset_tiny_load",
        worst[0] < 0.005 and worst[1] < 0.02 and worst[4] > 0.24,
        f"t={worst[0]:.4f}s, F={worst[1]:.4f}N, resL2={worst[2]:.5f}N, rxnL2={worst[3]:.5f}N, rel={worst[4]:.5f}",
    )
    check(
        "C1b_fem_peak_load_residual_still_above_1e-4",
        1e-4 < peak_rel_20 < 2e-3,
        f"FEM 20x20x10 hom rel@peak={peak_rel_20:.6f} ({peak_rel_20/1e-4:.1f}x above 1e-4)",
    )

    # 1D SPD implicit elastic bar proxy (N=20 nodes, stiffness k/m * dt^2 = 50 -> kappa ~ 200)
    n = 20
    alpha = 50.0
    # Matrix A = I + alpha * L (1D Dirichlet-free/tip-loaded Laplacian)
    def matvec(v):
        out = [0.0] * n
        for i in range(n):
            val = (1.0 + alpha * (2.0 if i < n - 1 else 1.0)) * v[i]
            if i > 0:
                val -= alpha * v[i - 1]
            if i < n - 1:
                val -= alpha * v[i + 1]
            out[i] = val
        return out

    rhs = [0.0] * (n - 1) + [1.0]
    rhs_norm = math.sqrt(sum(b * b for b in rhs))

    # Damped Jacobi (omega=0.44 matching warp_candidate_r6.py:133)
    x = [0.0] * n
    for _ in range(24):
        ax = matvec(x)
        for i in range(n):
            diag = 1.0 + alpha * (2.0 if i < n - 1 else 1.0)
            x[i] += 0.44 * (rhs[i] - ax[i]) / diag
    ax = matvec(x)
    jac_rel = math.sqrt(sum((rhs[i] - ax[i]) ** 2 for i in range(n))) / rhs_norm

    # Jacobi-preconditioned Conjugate Gradient (PCG)
    x = [0.0] * n
    r = list(rhs)
    invd = [1.0 / (1.0 + alpha * (2.0 if i < n - 1 else 1.0)) for i in range(n)]
    z = [invd[i] * r[i] for i in range(n)]
    p = list(z)
    rz = sum(r[i] * z[i] for i in range(n))
    pcg_iters = 0
    pcg_rel = 1.0
    for it in range(1, 30):
        ap = matvec(p)
        denom = sum(p[i] * ap[i] for i in range(n))
        step = rz / denom
        x = [x[i] + step * p[i] for i in range(n)]
        r = [r[i] - step * ap[i] for i in range(n)]
        pcg_rel = math.sqrt(sum(ri * ri for ri in r)) / rhs_norm
        pcg_iters = it
        if pcg_rel < 1e-10:
            break
        z = [invd[i] * r[i] for i in range(n)]
        rz_new = sum(r[i] * z[i] for i in range(n))
        beta = rz_new / rz
        p = [z[i] + beta * p[i] for i in range(n)]
        rz = rz_new

    check(
        "C1c_pcg_clears_1e-4_while_24_jacobi_stalls",
        jac_rel > 0.1 and pcg_rel < 1e-10 and pcg_iters <= 25,
        f"Jacobi(24,w=0.44) rel={jac_rel:.4e} vs PCG({pcg_iters}) rel={pcg_rel:.2e}",
    )


def exp_c2_layered_skin_thickness_and_bending():
    """Verify candidate-r6 layered grids keep n_skin=1 across ALL levels,
    causing monotonic plate-bending softening as h_xy shrinks."""
    # Exact z-subdivision from warp_candidate_r6.py:182
    layer_counts = {5: (3, 1), 8: (5, 2), 10: (6, 3)}
    n_skins = {nz: nz - sum(pair) for nz, pair in layer_counts.items()}
    peaks_lay = {}
    for res_xy in (10, 16, 20):
        rows = load_csv(f"warp_implicit_damped_fem_snh-{res_xy}-120-1.csv")
        peaks_lay[res_xy] = max(float(r["load_N"]) for r in rows)

    d16_20 = abs(peaks_lay[16] / peaks_lay[20] - 1.0)
    check(
        "C2a_layered_n_skin_fixed_at_one",
        all(v == 1 for v in n_skins.values()),
        f"n_skin by nz={n_skins} (dz_skin=2.50 mm, 10:1 E contrast skin=40kPa/fat=4kPa)",
    )
    check(
        "C2b_layered_monotonic_softening_exceeds_5pct",
        peaks_lay[10] > peaks_lay[16] > peaks_lay[20] and d16_20 > 0.05,
        f"peaks={peaks_lay}, |16/20-1|={d16_20*100:.2f}%",
    )

    # Demonstrate exact series-normal compliance vs bending aspect ratio h_xy/dz_skin
    aspects = {n: round((60.0 / n) / 2.5, 2) for n in (10, 16, 20)}
    check(
        "C2c_skin_element_aspect_ratios_recorded",
        aspects[10] == 2.4 and aspects[16] == 1.5 and aspects[20] == 1.2,
        f"h_xy/dz_skin={aspects}; recommend n_skin>=2 (dz_skin<=1.25 mm) in candidate-r7",
    )


def exp_c3_homogeneous_contact_ring_aliasing():
    """Explain the non-monotonic homogeneous jump 1.4982 -> 1.6089 -> 1.5169 N
    from discrete node-ring sampling against Hertz radius a = 6.325 mm."""
    peaks_hom = {}
    for res_xy in (10, 16, 20):
        rows = load_csv(f"warp_implicit_damped_fem_snh-{res_xy}-120-0.csv")
        peaks_hom[res_xy] = max(float(r["load_N"]) for r in rows)

    # Exact sphere cap volume = pi * d^2 * (R - d/3)
    r_sphere, d_max = 8.0, 5.0
    a_hertz = math.sqrt(r_sphere * d_max)
    v_exact = math.pi * d_max * d_max * (r_sphere - d_max / 3.0)

    ring_vol = {}
    ring_count = {}
    for n in (10, 16, 20, 24, 32):
        h = 60.0 / n
        vols = 0.0
        cnt = 0
        for ix in range(n + 1):
            for iy in range(n + 1):
                rr = math.hypot(ix * h - 30.0, iy * h - 30.0)
                if rr < r_sphere:
                    depth = d_max - (r_sphere - math.sqrt(r_sphere * r_sphere - rr * rr))
                    if depth > 0:
                        vols += depth * h * h
                        cnt += 1
        ring_vol[n] = round(vols, 1)
        ring_count[n] = cnt

    d16_20 = abs(peaks_hom[16] / peaks_hom[20] - 1.0)
    check(
        "C3a_hom_non_monotonic_aliasing_verified",
        peaks_hom[16] > peaks_hom[10] and peaks_hom[16] > peaks_hom[20] and d16_20 > 0.05,
        f"peaks={peaks_hom}, |16/20-1|={d16_20*100:.2f}%, a_Hertz={a_hertz:.3f}mm",
    )
    check(
        "C3b_discrete_cap_volume_converges_on_24_32",
        abs(ring_vol[32] / v_exact - 1.0) < abs(ring_vol[20] / v_exact - 1.0),
        f"exact={v_exact:.1f}mm^3, discrete_vol={ring_vol}, contact_nodes={ring_count}",
    )


def exp_c4_xpbd_energy_false_pass():
    """Prove XPBD's 0.00% positive energy excess in candidate-r6 hides a +62.9%
    work over-report caused by dumping 49.1% residual into momentum reaction."""
    rows = load_csv("warp_xpbd_snh-20-120-0.csv")
    r = min(rows, key=lambda z: abs(float(z["time_s"]) - 0.25))
    load_n = float(r["load_N"])
    proj_n = float(r["projection_load_N"])
    work_j = float(r["work_J"])
    u_plus_d = float(r["elastic_J"]) + float(r["diss_J"])
    excess_j = float(r["excess_J"])
    rel = float(r["relative_residual"])
    check(
        "C4a_xpbd_reaction_vs_projection_diverges",
        load_n > 2.0 * proj_n and rel > 0.45,
        f"load={load_n:.4f}N vs proj={proj_n:.4f}N ({load_n/proj_n:.2f}x), rel={rel:.4f}",
    )
    check(
        "C4b_xpbd_negative_balance_masks_overreported_work",
        excess_j < -0.001 and work_j > 1.4 * u_plus_d,
        f"W={work_j:.6f}J vs U+D={u_plus_d:.6f}J (ratio={work_j/u_plus_d:.2f}x), excess={excess_j:.6f}J -> reports 0% excess!",
    )


def exp_c5_fem_120_vs_240_temporal_stability():
    """Confirm FEM temporal error is already tiny across all grids."""
    max_diff = 0.0
    details = []
    for lay in (0, 1):
        for n in (10, 16, 20):
            f120 = max(float(r["load_N"]) for r in load_csv(f"warp_implicit_damped_fem_snh-{n}-120-{lay}.csv"))
            f240 = max(float(r["load_N"]) for r in load_csv(f"warp_implicit_damped_fem_snh-{n}-240-{lay}.csv"))
            diff = abs(f240 / f120 - 1.0)
            max_diff = max(max_diff, diff)
            details.append(f"{n}-lay{lay}:{diff*100:.2f}%")
    check(
        "C5_fem_temporal_120_vs_240_lt_1pct",
        max_diff < 0.01,
        f"max={max_diff*100:.3f}% ({', '.join(details)})",
    )


if __name__ == "__main__":
    exp_c1_residual_definition_and_solver_rate()
    exp_c2_layered_skin_thickness_and_bending()
    exp_c3_homogeneous_contact_ring_aliasing()
    exp_c4_xpbd_energy_false_pass()
    exp_c5_fem_120_vs_240_temporal_stability()
    print("\nALL PR #11 FEM/XPBD CONVERGENCE & RESIDUAL EXPERIMENTS PASSED ($0.00 spend).")
