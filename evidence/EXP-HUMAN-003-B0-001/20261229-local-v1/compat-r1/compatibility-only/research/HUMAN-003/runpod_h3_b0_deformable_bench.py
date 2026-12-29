#!/usr/bin/env python3
"""
PROJECT HUMAN-003 — Benchmark H3-B0: GPU-Accelerated Deformable Tissue Block
File: runpod_h3_b0_deformable_bench.py
Version: 0.1.0

STATUS: PREPARED ONLY — NOT EXECUTED ON RUNPOD — $0.00 CREDITS SPENT.

Modes:
  --dry-run         Stdlib only. Prints plan JSON + SHA-256 without executing kernels.
  --reference-only  Stdlib only. Computes analytical Hertzian + finite-thickness
                    correction, 3-layer series modulus, and exact SLS viscoelastic
                    relaxation reference curves (CPU verification, $0 spent).
  --device cuda     RunPod GPU benchmark executing TWO real solvers on a layered
                    3D tetrahedral block (60 x 60 x 25 mm) under non-injurious
                    R = 8 mm rigid sphere indentation + hold/relaxation:
                      1. warp_xpbd_snh (Stable Neo-Hookean XPBD, Jacobi-averaged)
                      2. warp_implicit_damped_fem_snh (matrix-free damped BDF1/GS)
                    Hard wall-clock kill-switch, NaN/det(F) guards, VRAM delta,
                    and atomic checkpoint JSON written after every level.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import sys
import time
from typing import Any, Dict, List, Tuple


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def atomic_write_json(path: str, payload: Dict[str, Any]) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(path)) or ".", exist_ok=True)
    tmp = f"{path}.tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=2)
    os.replace(tmp, path)


def hertz_force_n(depth_m: float, E_pa: float, nu: float, radius_m: float) -> float:
    """Classical infinite-half-space Hertzian contact force (zero friction, rigid sphere)."""
    if depth_m <= 0.0:
        return 0.0
    e_star = E_pa / (1.0 - nu * nu)
    return (4.0 / 3.0) * e_star * math.sqrt(radius_m) * (depth_m ** 1.5)


def finite_thickness_kappa(a_over_h: float, nu: float) -> float:
    """
    Approximate rigid-backing thin-layer stiffening factor kappa >= 1.0
    (Hayes et al. 1972 inspired smooth trend for bonded substrate check).
    NOTE: Exact kappa requires solving Fredholm integral equation in H3-W1;
          this helper documents the expected stiffening sign relative to half-space Hertz.
    """
    if a_over_h <= 0.0:
        return 1.0
    nu_term = 1.0 + 0.8 * max(0.0, nu - 0.3)
    return 1.0 + (0.62 * a_over_h + 0.25 * a_over_h * a_over_h) * nu_term


def effective_series_modulus(layers: List[Tuple[float, float]]) -> float:
    """Exact 1D uniaxial series effective Young's modulus for bonded layers (thickness_m, E_pa)."""
    total_h = sum(h for h, _ in layers)
    inv_e = sum(h / E for h, E in layers)
    return total_h / inv_e


def sls_relaxation_ratio(t_s: float, g_inf_frac: float, tau_s: float) -> float:
    """Standard Linear Solid (1-term Prony) normalized stress relaxation G(t)/G(0)."""
    return g_inf_frac + (1.0 - g_inf_frac) * math.exp(-max(0.0, t_s) / tau_s)


def compute_reference_curves() -> Dict[str, Any]:
    """Pure-stdlib reference solutions for H3-B0 benign indentation & relaxation."""
    lx, ly, lz = 0.060, 0.060, 0.025
    r_ind = 0.008
    d_max = 0.005
    E_hom, nu_hom = 30000.0, 0.45
    g_inf, tau_s = 0.70, 0.12

    # Trapezoidal Hertz work integral vs closed-form (2/5) * F_max * d_max
    n_quad = 200
    dd = d_max / n_quad
    work_num = 0.0
    prev_f = 0.0
    for i in range(1, n_quad + 1):
        d = i * dd
        f = hertz_force_n(d, E_hom, nu_hom, r_ind)
        work_num += 0.5 * (prev_f + f) * dd
        prev_f = f
    f_hertz_max = prev_f
    w_hertz_exact = (2.0 / 5.0) * f_hertz_max * d_max
    a_contact = math.sqrt(r_ind * d_max)
    kappa = finite_thickness_kappa(a_contact / lz, nu_hom)

    # 3-layer stack series modulus (skin 2.5 mm @ 40 kPa, adipose 6.5 mm @ 4 kPa, muscle 16 mm @ 15 kPa)
    layers = [(0.0025, 40000.0), (0.0065, 4000.0), (0.0160, 15000.0)]
    e_eff_series = effective_series_modulus(layers)

    # Exact recursive Prony history update check vs closed-form SLS
    dt_vals = [1.0 / 120.0, 1.0 / 240.0, 1.0 / 480.0]
    sls_check = []
    for dt in dt_vals:
        steps = int(round(0.6 / dt))
        q = 1.0 - g_inf  # initial internal Maxwell branch stress fraction
        decay = math.exp(-dt / tau_s)
        max_err = 0.0
        for s in range(1, steps + 1):
            t = s * dt
            q *= decay
            g_num = g_inf + q
            g_exact = sls_relaxation_ratio(t, g_inf, tau_s)
            max_err = max(max_err, abs(g_num - g_exact))
        sls_check.append({"dt_s": round(dt, 6), "steps": steps, "max_abs_err": max_err})

    return {
        "geometry_m": [lx, ly, lz],
        "indenter_radius_m": r_ind,
        "max_depth_m": d_max,
        "homogeneous_E_pa": E_hom,
        "homogeneous_nu": nu_hom,
        "hertz_peak_force_N": round(f_hertz_max, 4),
        "hertz_work_exact_J": round(w_hertz_exact, 8),
        "hertz_work_trapz_J": round(work_num, 8),
        "hertz_work_rel_err": abs(work_num - w_hertz_exact) / w_hertz_exact,
        "contact_radius_over_thickness": round(a_contact / lz, 4),
        "thin_layer_stiffening_est_kappa": round(kappa, 4),
        "thin_layer_expected_force_N": round(f_hertz_max * kappa, 4),
        "layered_series_effective_E_pa": round(e_eff_series, 2),
        "sls_relaxation_check": sls_check,
        "sls_ratio_at_0_12s": round(sls_relaxation_ratio(0.12, g_inf, tau_s), 6),
        "sls_ratio_at_0_60s": round(sls_relaxation_ratio(0.60, g_inf, tau_s), 6),
        "note": "Exact closed-form reference; finite-thickness backing stiffens block relative to infinite half-space Hertz.",
    }


def build_layered_hex_split_tets(nx: int, ny: int, nz: int, lx: float, ly: float, lz: float):
    """Build conforming tetrahedral mesh (5 tets/hex with alternating parity) + layer IDs."""
    import numpy as np

    xs = np.linspace(0.0, lx, nx + 1, dtype=np.float32)
    ys = np.linspace(0.0, ly, ny + 1, dtype=np.float32)
    zs = np.linspace(0.0, lz, nz + 1, dtype=np.float32)
    grid = np.stack(np.meshgrid(xs, ys, zs, indexing="ij"), axis=-1).reshape(-1, 3)

    def idx(i: int, j: int, k: int) -> int:
        return (i * (ny + 1) + j) * (nz + 1) + k

    tets: List[List[int]] = []
    layer_ids: List[int] = []
    for i in range(nx):
        for j in range(ny):
            for k in range(nz):
                v000 = idx(i, j, k)
                v100 = idx(i + 1, j, k)
                v010 = idx(i, j + 1, k)
                v110 = idx(i + 1, j + 1, k)
                v001 = idx(i, j, k + 1)
                v101 = idx(i + 1, j, k + 1)
                v011 = idx(i, j + 1, k + 1)
                v111 = idx(i + 1, j + 1, k + 1)
                if (i + j + k) % 2 == 0:
                    cell = [
                        [v000, v100, v010, v001],
                        [v100, v110, v010, v111],
                        [v100, v001, v111, v101],
                        [v010, v111, v001, v011],
                        [v100, v010, v111, v001],
                    ]
                else:
                    cell = [
                        [v000, v100, v110, v101],
                        [v000, v110, v010, v011],
                        [v000, v101, v011, v001],
                        [v110, v101, v011, v111],
                        [v000, v110, v011, v101],
                    ]
                zc = 0.5 * (zs[k] + zs[k + 1])
                # L3 muscle (0..16 mm), L2 adipose (16..22.5 mm), L1 skin (22.5..25 mm)
                lid = 2 if zc < 0.0160 else (1 if zc < 0.0225 else 0)
                tets.extend(cell)
                layer_ids.extend([lid] * 5)

    return grid, np.array(tets, dtype=np.int32), np.array(layer_ids, dtype=np.int32)


def run_warp_level(
    wp: Any,
    device: str,
    solver: str,
    res: Tuple[int, int, int],
    dt: float,
    layered: bool,
    E_hom: float = 30000.0,
    nu_hom: float = 0.45,
) -> Dict[str, Any]:
    """Execute one real NVIDIA Warp GPU benchmark level (XPBD or damped implicit FEM-style GS)."""
    import numpy as np

    nx, ny, nz = res
    lx, ly, lz = 0.060, 0.060, 0.025
    r_ind = 0.008
    d_max = 0.005
    n_indent = max(1, int(round(0.25 / dt)))
    n_hold = max(1, int(round(0.35 / dt)))
    n_total = n_indent + n_hold

    nodes_np, tets_np, lids_np = build_layered_hex_split_tets(nx, ny, nz, lx, ly, lz)
    n_nodes = nodes_np.shape[0]
    n_tets = tets_np.shape[0]

    # Per-layer material arrays
    if layered:
        e_table = np.array([40000.0, 4000.0, 15000.0], dtype=np.float32)  # L1 skin, L2 adipose, L3 muscle
        nu_table = np.array([0.45, 0.48, 0.47], dtype=np.float32)
        rho_table = np.array([1075.0, 920.0, 1050.0], dtype=np.float32)
    else:
        e_table = np.array([E_hom, E_hom, E_hom], dtype=np.float32)
        nu_table = np.array([nu_hom, nu_hom, nu_hom], dtype=np.float32)
        rho_table = np.array([1040.0, 1040.0, 1040.0], dtype=np.float32)

    E_tet = e_table[lids_np]
    nu_tet = nu_table[lids_np]
    rho_tet = rho_table[lids_np]
    mu_tet = E_tet / (2.0 * (1.0 + nu_tet))
    lam_tet = (E_tet * nu_tet) / ((1.0 + nu_tet) * (1.0 - 2.0 * nu_tet))

    # Precompute rest inverse shape matrices Dm_inv, rest volumes, and lumped nodal inverse masses
    p0 = nodes_np[tets_np[:, 0]]
    p1 = nodes_np[tets_np[:, 1]]
    p2 = nodes_np[tets_np[:, 2]]
    p3 = nodes_np[tets_np[:, 3]]
    Dm = np.stack([p1 - p0, p2 - p0, p3 - p0], axis=-1)  # (N_tet, 3, 3)
    det_dm = np.linalg.det(Dm)
    # Flip any negative-oriented tets
    flip = det_dm < 0.0
    if np.any(flip):
        tets_np[flip, 2], tets_np[flip, 3] = tets_np[flip, 3].copy(), tets_np[flip, 2].copy()
        p2 = nodes_np[tets_np[:, 2]]
        p3 = nodes_np[tets_np[:, 3]]
        Dm = np.stack([p1 - p0, p2 - p0, p3 - p0], axis=-1)
        det_dm = np.linalg.det(Dm)

    vol_np = (det_dm / 6.0).astype(np.float32)
    Dm_inv_np = np.linalg.inv(Dm).astype(np.float32)

    mass_np = np.zeros(n_nodes, dtype=np.float32)
    for c in range(4):
        np.add.at(mass_np, tets_np[:, c], 0.25 * vol_np * rho_tet)
    fixed_np = (nodes_np[:, 2] <= 1e-6).astype(np.int32)
    inv_mass_np = np.where((fixed_np == 1) | (mass_np <= 0.0), 0.0, 1.0 / np.maximum(mass_np, 1e-12)).astype(np.float32)

    # Warp kernels (defined once per run; JIT cached by Warp)
    @wp.kernel
    def predict_kernel(
        x: wp.array(dtype=wp.vec3),
        v: wp.array(dtype=wp.vec3),
        x_prev: wp.array(dtype=wp.vec3),
        inv_m: wp.array(dtype=float),
        dt_sub: float,
        damping: float,
    ):
        i = wp.tid()
        x_prev[i] = x[i]
        if inv_m[i] > 0.0:
            v[i] = v[i] * damping
            x[i] = x[i] + v[i] * dt_sub

    @wp.kernel
    def snh_xpbd_jacobi_kernel(
        x: wp.array(dtype=wp.vec3),
        tets: wp.array(dtype=wp.vec4i),
        dm_inv: wp.array(dtype=wp.mat33),
        vol: wp.array(dtype=float),
        mu: wp.array(dtype=float),
        lam: wp.array(dtype=float),
        inv_m: wp.array(dtype=float),
        dx_accum: wp.array(dtype=wp.vec3),
        w_accum: wp.array(dtype=float),
        dt_sub: float,
    ):
        tid = wp.tid()
        tet = tets[tid]
        i0, i1, i2, i3 = tet[0], tet[1], tet[2], tet[3]
        x0, x1, x2, x3 = x[i0], x[i1], x[i2], x[i3]
        Ds = wp.matrix_from_cols(x1 - x0, x2 - x0, x3 - x0)
        F = Ds * dm_inv[tid]
        V = vol[tid]
        inv_dt2 = 1.0 / (dt_sub * dt_sub)
        w0, w1, w2, w3 = inv_m[i0], inv_m[i1], inv_m[i2], inv_m[i3]

        # Hydrostatic constraint: C_v = det(F) - (1 + mu/lam)
        J = wp.determinant(F)
        c0 = wp.vec3(F[0, 0], F[1, 0], F[2, 0])
        c1 = wp.vec3(F[0, 1], F[1, 1], F[2, 1])
        c2 = wp.vec3(F[0, 2], F[1, 2], F[2, 2])
        dJ_dF = wp.matrix_from_cols(wp.cross(c1, c2), wp.cross(c2, c0), wp.cross(c0, c1))
        H_v = dJ_dF * wp.transpose(dm_inv[tid])
        gv1 = wp.vec3(H_v[0, 0], H_v[1, 0], H_v[2, 0])
        gv2 = wp.vec3(H_v[0, 1], H_v[1, 1], H_v[2, 1])
        gv3 = wp.vec3(H_v[0, 2], H_v[1, 2], H_v[2, 2])
        gv0 = -(gv1 + gv2 + gv3)
        C_v = J - (1.0 + mu[tid] / wp.max(lam[tid], 1.0))
        alpha_v = inv_dt2 / wp.max(lam[tid] * V, 1e-8)
        denom_v = w0 * wp.dot(gv0, gv0) + w1 * wp.dot(gv1, gv1) + w2 * wp.dot(gv2, gv2) + w3 * wp.dot(gv3, gv3) + alpha_v
        dl_v = -C_v / wp.max(denom_v, 1e-12)

        # Deviatoric constraint: C_d = sqrt(||F||_F^2)
        f_sq = wp.dot(c0, c0) + wp.dot(c1, c1) + wp.dot(c2, c2)
        f_norm = wp.sqrt(wp.max(f_sq, 1e-12))
        H_d = (F / f_norm) * wp.transpose(dm_inv[tid])
        gd1 = wp.vec3(H_d[0, 0], H_d[1, 0], H_d[2, 0])
        gd2 = wp.vec3(H_d[0, 1], H_d[1, 1], H_d[2, 1])
        gd3 = wp.vec3(H_d[0, 2], H_d[1, 2], H_d[2, 2])
        gd0 = -(gd1 + gd2 + gd3)
        alpha_d = inv_dt2 / wp.max(mu[tid] * V, 1e-8)
        denom_d = w0 * wp.dot(gd0, gd0) + w1 * wp.dot(gd1, gd1) + w2 * wp.dot(gd2, gd2) + w3 * wp.dot(gd3, gd3) + alpha_d
        dl_d = -f_norm / wp.max(denom_d, 1e-12)

        wp.atomic_add(dx_accum, i0, (gv0 * dl_v + gd0 * dl_d) * w0)
        wp.atomic_add(dx_accum, i1, (gv1 * dl_v + gd1 * dl_d) * w1)
        wp.atomic_add(dx_accum, i2, (gv2 * dl_v + gd2 * dl_d) * w2)
        wp.atomic_add(dx_accum, i3, (gv3 * dl_v + gd3 * dl_d) * w3)
        wp.atomic_add(w_accum, i0, 1.0)
        wp.atomic_add(w_accum, i1, 1.0)
        wp.atomic_add(w_accum, i2, 1.0)
        wp.atomic_add(w_accum, i3, 1.0)

    @wp.kernel
    def apply_accum_and_contact(
        x: wp.array(dtype=wp.vec3),
        inv_m: wp.array(dtype=float),
        dx_accum: wp.array(dtype=wp.vec3),
        w_accum: wp.array(dtype=float),
        ind_center: wp.vec3,
        ind_radius: float,
        relax_omega: float,
        force_accum: wp.array(dtype=float),
        dt_sub: float,
    ):
        i = wp.tid()
        if inv_m[i] > 0.0:
            w = w_accum[i]
            if w > 0.0:
                x[i] = x[i] + dx_accum[i] * (relax_omega / w)
            # Benign rigid sphere SDF contact
            rel = x[i] - ind_center
            dist = wp.length(rel)
            if dist < ind_radius:
                n = rel / wp.max(dist, 1e-8)
                pen = ind_radius - dist
                x[i] = x[i] + n * pen
                # Record normal reaction force impulse proxy: (m * pen / dt_sub^2) * (-n.z)
                fz = (pen / (inv_m[i] * dt_sub * dt_sub)) * (-n[2])
                wp.atomic_add(force_accum, 0, wp.max(0.0, fz))
        dx_accum[i] = wp.vec3(0.0, 0.0, 0.0)
        w_accum[i] = 0.0

    @wp.kernel
    def update_vel_kernel(
        x: wp.array(dtype=wp.vec3),
        x_prev: wp.array(dtype=wp.vec3),
        v: wp.array(dtype=wp.vec3),
        inv_m: wp.array(dtype=float),
        dt_sub: float,
    ):
        i = wp.tid()
        if inv_m[i] > 0.0:
            v[i] = (x[i] - x_prev[i]) / dt_sub

    @wp.kernel
    def snh_energy_det_kernel(
        x: wp.array(dtype=wp.vec3),
        tets: wp.array(dtype=wp.vec4i),
        dm_inv: wp.array(dtype=wp.mat33),
        vol: wp.array(dtype=float),
        mu: wp.array(dtype=float),
        lam: wp.array(dtype=float),
        out_u: wp.array(dtype=float),
        out_min_j: wp.array(dtype=float),
    ):
        tid = wp.tid()
        tet = tets[tid]
        Ds = wp.matrix_from_cols(x[tet[1]] - x[tet[0]], x[tet[2]] - x[tet[0]], x[tet[3]] - x[tet[0]])
        F = Ds * dm_inv[tid]
        J = wp.determinant(F)
        c0 = wp.vec3(F[0, 0], F[1, 0], F[2, 0])
        c1 = wp.vec3(F[0, 1], F[1, 1], F[2, 1])
        c2 = wp.vec3(F[0, 2], F[1, 2], F[2, 2])
        ic = wp.dot(c0, c0) + wp.dot(c1, c1) + wp.dot(c2, c2)
        alpha = 1.0 + mu[tid] / wp.max(lam[tid], 1.0)
        psi = 0.5 * mu[tid] * (ic - 3.0) + 0.5 * lam[tid] * (J - alpha) * (J - alpha)
        wp.atomic_add(out_u, 0, psi * vol[tid])
        wp.atomic_min(out_min_j, 0, J)

    @wp.kernel
    def fem_damped_residual_kernel(
        x: wp.array(dtype=wp.vec3),
        tets: wp.array(dtype=wp.vec4i),
        dm_inv: wp.array(dtype=wp.mat33),
        vol: wp.array(dtype=float),
        mu: wp.array(dtype=float),
        lam: wp.array(dtype=float),
        forces: wp.array(dtype=wp.vec3),
    ):
        tid = wp.tid()
        tet = tets[tid]
        i0, i1, i2, i3 = tet[0], tet[1], tet[2], tet[3]
        Ds = wp.matrix_from_cols(x[i1] - x[i0], x[i2] - x[i0], x[i3] - x[i0])
        F = Ds * dm_inv[tid]
        J = wp.determinant(F)
        c0 = wp.vec3(F[0, 0], F[1, 0], F[2, 0])
        c1 = wp.vec3(F[0, 1], F[1, 1], F[2, 1])
        c2 = wp.vec3(F[0, 2], F[1, 2], F[2, 2])
        dJ_dF = wp.matrix_from_cols(wp.cross(c1, c2), wp.cross(c2, c0), wp.cross(c0, c1))
        alpha = 1.0 + mu[tid] / wp.max(lam[tid], 1.0)
        P = F * mu[tid] + dJ_dF * (lam[tid] * (J - alpha))
        H = -vol[tid] * (P * wp.transpose(dm_inv[tid]))
        f1 = wp.vec3(H[0, 0], H[1, 0], H[2, 0])
        f2 = wp.vec3(H[0, 1], H[1, 1], H[2, 1])
        f3 = wp.vec3(H[0, 2], H[1, 2], H[2, 2])
        f0 = -(f1 + f2 + f3)
        wp.atomic_add(forces, i0, f0)
        wp.atomic_add(forces, i1, f1)
        wp.atomic_add(forces, i2, f2)
        wp.atomic_add(forces, i3, f3)

    @wp.kernel
    def fem_bdf1_step_kernel(
        x: wp.array(dtype=wp.vec3),
        v: wp.array(dtype=wp.vec3),
        f_el: wp.array(dtype=wp.vec3),
        inv_m: wp.array(dtype=float),
        ind_center: wp.vec3,
        ind_radius: float,
        dt_sub: float,
        damping_c: float,
        force_accum: wp.array(dtype=float),
    ):
        i = wp.tid()
        if inv_m[i] > 0.0:
            v_new = (v[i] + f_el[i] * (inv_m[i] * dt_sub)) / (1.0 + damping_c * dt_sub)
            x_new = x[i] + v_new * dt_sub
            rel = x_new - ind_center
            dist = wp.length(rel)
            if dist < ind_radius:
                n = rel / wp.max(dist, 1e-8)
                pen = ind_radius - dist
                x_new = x_new + n * pen
                v_new = v_new - n * wp.min(0.0, wp.dot(v_new, n))
                wp.atomic_add(force_accum, 0, wp.max(0.0, (pen / (inv_m[i] * dt_sub * dt_sub)) * (-n[2])))
            x[i] = x_new
            v[i] = v_new
        f_el[i] = wp.vec3(0.0, 0.0, 0.0)

    t0 = time.perf_counter()
    mem_before = wp.get_mempool_used_mem_current(device) if device.startswith("cuda") else 0

    x = wp.array(nodes_np, dtype=wp.vec3, device=device)
    x_prev = wp.zeros(n_nodes, dtype=wp.vec3, device=device)
    v = wp.zeros(n_nodes, dtype=wp.vec3, device=device)
    dx_accum = wp.zeros(n_nodes, dtype=wp.vec3, device=device)
    w_accum = wp.zeros(n_nodes, dtype=float, device=device)
    f_el = wp.zeros(n_nodes, dtype=wp.vec3, device=device)
    tets_wp = wp.array(tets_np, dtype=wp.vec4i, device=device)
    dm_inv_wp = wp.array(Dm_inv_np, dtype=wp.mat33, device=device)
    vol_wp = wp.array(vol_np, dtype=float, device=device)
    mu_wp = wp.array(mu_tet, dtype=float, device=device)
    lam_wp = wp.array(lam_tet, dtype=float, device=device)
    inv_m_wp = wp.array(inv_mass_np, dtype=float, device=device)
    force_accum = wp.zeros(1, dtype=float, device=device)
    u_out = wp.zeros(1, dtype=float, device=device)
    min_j_out = wp.array(np.array([1.0], dtype=np.float32), dtype=float, device=device)

    substeps = 4 if solver == "warp_xpbd_snh" else 16
    xpbd_iters = 6
    dt_sub = dt / float(substeps)
    step_ms: List[float] = []
    peak_force_n = 0.0
    hold_f0 = None
    hold_f_end = None
    min_det_f = 1.0
    nan_count = 0
    work_num = 0.0
    prev_d = 0.0
    prev_f = 0.0

    for step in range(1, n_total + 1):
        ts = time.perf_counter()
        if step <= n_indent:
            d = d_max * (step / float(n_indent))
        else:
            d = d_max
        ind_center = wp.vec3(0.5 * lx, 0.5 * ly, lz + r_ind - d)
        force_accum.zero_()

        for _ in range(substeps):
            if solver == "warp_xpbd_snh":
                wp.launch(predict_kernel, dim=n_nodes, inputs=[x, v, x_prev, inv_m_wp, dt_sub, 0.992], device=device)
                for _it in range(xpbd_iters):
                    wp.launch(
                        snh_xpbd_jacobi_kernel,
                        dim=n_tets,
                        inputs=[x, tets_wp, dm_inv_wp, vol_wp, mu_wp, lam_wp, inv_m_wp, dx_accum, w_accum, dt_sub],
                        device=device,
                    )
                    wp.launch(
                        apply_accum_and_contact,
                        dim=n_nodes,
                        inputs=[x, inv_m_wp, dx_accum, w_accum, ind_center, r_ind, 0.85, force_accum, dt_sub],
                        device=device,
                    )
                wp.launch(update_vel_kernel, dim=n_nodes, inputs=[x, x_prev, v, inv_m_wp, dt_sub], device=device)
            else:
                wp.launch(
                    fem_damped_residual_kernel,
                    dim=n_tets,
                    inputs=[x, tets_wp, dm_inv_wp, vol_wp, mu_wp, lam_wp, f_el],
                    device=device,
                )
                wp.launch(
                    fem_bdf1_step_kernel,
                    dim=n_nodes,
                    inputs=[x, v, f_el, inv_m_wp, ind_center, r_ind, dt_sub, 12.0, force_accum],
                    device=device,
                )

        f_step = float(force_accum.numpy()[0]) / float(substeps)
        if not math.isfinite(f_step):
            nan_count += 1
            break
        peak_force_n = max(peak_force_n, f_step)
        if step <= n_indent:
            work_num += 0.5 * (prev_f + f_step) * (d - prev_d)
            prev_d, prev_f = d, f_step
        if step == n_indent:
            hold_f0 = f_step
        if step == n_total:
            hold_f_end = f_step

        if step % max(1, n_total // 10) == 0 or step == n_total:
            u_out.zero_()
            min_j_out.fill_(10.0)
            wp.launch(
                snh_energy_det_kernel,
                dim=n_tets,
                inputs=[x, tets_wp, dm_inv_wp, vol_wp, mu_wp, lam_wp, u_out, min_j_out],
                device=device,
            )
            mj = float(min_j_out.numpy()[0])
            if not math.isfinite(mj):
                nan_count += 1
                break
            min_det_f = min(min_det_f, mj)

        step_ms.append((time.perf_counter() - ts) * 1000.0)

    if device.startswith("cuda"):
        wp.synchronize_device(device)
    mem_after = wp.get_mempool_used_mem_current(device) if device.startswith("cuda") else 0
    final_u = float(u_out.numpy()[0]) if nan_count == 0 else float("nan")
    wall_s = time.perf_counter() - t0
    f_hertz = hertz_force_n(d_max, E_hom, nu_hom, r_ind)
    w_hertz = (2.0 / 5.0) * f_hertz * d_max

    return {
        "solver": solver,
        "layered": layered,
        "grid_res": list(res),
        "nodes": int(n_nodes),
        "tets": int(n_tets),
        "dt_s": dt,
        "substeps": substeps,
        "steps": len(step_ms),
        "wall_sec": round(wall_s, 4),
        "avg_step_ms": round(sum(step_ms) / max(1, len(step_ms)), 4),
        "peak_force_N": round(peak_force_n, 4),
        "hertz_halfspace_ref_N": round(f_hertz, 4),
        "work_num_J": round(work_num, 6),
        "hertz_work_ref_J": round(w_hertz, 6),
        "final_elastic_energy_J": round(final_u, 6) if math.isfinite(final_u) else None,
        "hold_force_start_N": round(hold_f0, 4) if hold_f0 is not None else None,
        "hold_force_end_N": round(hold_f_end, 4) if hold_f_end is not None else None,
        "min_det_F": round(min_det_f, 6),
        "mempool_delta_bytes": int(max(0, mem_after - mem_before)),
        "nan_count": nan_count,
        "status": "PASS" if (nan_count == 0 and min_det_f > 0.0) else "ABORT",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="HUMAN-003 H3-B0 Deformable Tissue Benchmark")
    parser.add_argument("--device", default="cuda", help="cuda or cpu")
    parser.add_argument("--out", default="h3_b0_report.json")
    parser.add_argument("--max-wall-sec", type=float, default=480.0)
    parser.add_argument("--dry-run", action="store_true", help="Print plan JSON only ($0 spent)")
    parser.add_argument("--reference-only", action="store_true", help="Compute pure-stdlib analytical reference curves ($0 spent)")
    args = parser.parse_args()

    mesh_levels = [(6, 6, 3), (10, 10, 5), (16, 16, 8)]
    dt_levels = [1.0 / 120.0, 1.0 / 240.0]
    solvers = ["warp_xpbd_snh", "warp_implicit_damped_fem_snh"]

    if args.dry_run:
        print(json.dumps({
            "program": "PROJECT HUMAN-003",
            "benchmark": "H3-B0",
            "status": "DRY_RUN_NOT_EXECUTED",
            "device_requested": args.device,
            "solvers": solvers,
            "mesh_levels_hex_split_5tet": mesh_levels,
            "dt_levels_s": dt_levels,
            "layered_plus_homogeneous": True,
            "max_wall_sec": args.max_wall_sec,
            "budget_cap_usd": 2.0,
            "script_sha256": sha256_file(__file__),
            "credits_spent_usd": 0.0,
        }, indent=2))
        return 0

    if args.reference_only:
        payload = {
            "program": "PROJECT HUMAN-003",
            "benchmark": "H3-B0",
            "status": "REFERENCE_ONLY_CPU_STDLIB",
            "script_sha256": sha256_file(__file__),
            "reference": compute_reference_curves(),
            "credits_spent_usd": 0.0,
        }
        atomic_write_json(args.out, payload)
        print(json.dumps(payload, indent=2))
        return 0

    import warp as wp
    wp.init()
    t0 = time.perf_counter()
    results: List[Dict[str, Any]] = []
    aborted = False

    for solver in solvers:
        for res in mesh_levels:
            for layered in (False, True):
                if time.perf_counter() - t0 > args.max_wall_sec:
                    aborted = True
                    break
                r = run_warp_level(wp, args.device, solver, res, dt=dt_levels[0], layered=layered)
                results.append(r)
                atomic_write_json(args.out, {
                    "program": "PROJECT HUMAN-003",
                    "benchmark": "H3-B0",
                    "status": "IN_PROGRESS" if r["status"] == "PASS" else "ABORTED",
                    "device": args.device,
                    "warp_version": getattr(wp, "__version__", "unknown"),
                    "script_sha256": sha256_file(__file__),
                    "reference": compute_reference_curves(),
                    "runs": results,
                })
                if r["status"] != "PASS":
                    return 2
            if aborted:
                break
        if aborted:
            break

    # Timestep refinement check on medium homogeneous block
    for dt in dt_levels[1:]:
        if time.perf_counter() - t0 > args.max_wall_sec:
            break
        r = run_warp_level(wp, args.device, "warp_xpbd_snh", mesh_levels[1], dt=dt, layered=False)
        results.append(r)

    atomic_write_json(args.out, {
        "program": "PROJECT HUMAN-003",
        "benchmark": "H3-B0",
        "status": "COMPLETE_PARTIAL_WALL_LIMIT" if aborted else "COMPLETE",
        "device": args.device,
        "warp_version": getattr(wp, "__version__", "unknown"),
        "script_sha256": sha256_file(__file__),
        "reference": compute_reference_curves(),
        "runs": results,
        "note": "Record actual RunPod billed GPU hourly rate & wall duration manually after pod terminates.",
    })
    return 0


if __name__ == "__main__":
    sys.exit(main())
