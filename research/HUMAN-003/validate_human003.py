#!/usr/bin/env python3
"""
PROJECT HUMAN-003 — Pure-Stdlib Local Validation Suite
File: validate_human003.py
Version: 0.1.0

Executes deterministic local verification tests ($0.00 cloud spend, no GPU/NumPy required):
  T1: HUMAN-003-SPEC.json schema, SI bounds, and Prony viscoelastic passivity.
  T2: Exact mass-conservation parity with HUMAN-001-SPEC.v0.2.json (75.00 kg).
  T3: Budget arithmetic safety (Stage 1 <= $2.00, Stage 1+2 <= $24.00, auth == $0.00).
  T4: Analytical Hertzian work-integral quadrature & thin-layer stiffening sign.
  T5: Exact Prony SLS exponential decay & recursive update accuracy across dt/2 refinements.
  T6: runpod_h3_b0_deformable_bench.py --dry-run and --reference-only exit cleanly.
"""

from __future__ import annotations

import json
import math
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
SPEC_H3 = os.path.join(HERE, "HUMAN-003-SPEC.json")
SPEC_H1 = os.path.join(REPO, "research", "HUMAN-001", "HUMAN-001-SPEC.v0.2.json")
BENCH = os.path.join(HERE, "runpod_h3_b0_deformable_bench.py")


def check(name: str, cond: bool, detail: str = "") -> None:
    status = "PASS" if cond else "FAIL"
    print(f"[{status}] {name}" + (f" — {detail}" if detail else ""))
    if not cond:
        raise AssertionError(f"{name} failed: {detail}")


def main() -> int:
    h3 = json.load(open(SPEC_H3, encoding="utf-8"))
    h1 = json.load(open(SPEC_H1, encoding="utf-8"))

    # T1: Schema, layer thicknesses, Prony passivity
    check("T1a_schema", h3.get("schema") == "ragdolls.human003_deformable_spec.v0_1")
    layers = h3["tissue_layers"]
    check("T1b_layers_present", {l["id"] for l in layers} == {"L1_skin", "L2_adipose", "L3_muscle", "CORE_bone"})
    for l in layers:
        if "viscoelastic_prony" in l:
            p = l["viscoelastic_prony"]
            g_sum = p["g_inf_fraction"] + sum(m["weight"] for m in p["modes"])
            check(f"T1c_prony_sum_{l['id']}", abs(g_sum - 1.0) < 1e-6, f"sum={g_sum}")
            check(f"T1d_prony_passive_{l['id']}", p["g_inf_fraction"] > 0 and all(m["weight"] >= 0 and m["tau_s"] > 0 for m in p["modes"]))
    lt = h3["stage1_test_object_h3_b0"]["layer_thickness_m"]
    lz = h3["stage1_test_object_h3_b0"]["geometry_m"]["lz"]
    check("T1e_layer_thickness_sum", abs(sum(lt.values()) - lz) < 1e-9, f"{sum(lt.values()):.6f} vs {lz:.6f}")

    # T2: HUMAN-001 mass conservation parity
    segs = h1["skeleton"]["segments"]
    total_mass = sum(s["mass_kg"] * s["count"] for s in segs)
    check("T2a_h1_mass_75kg", abs(total_mass - 75.0) < 1e-6, f"sum={total_mass:.6f} kg")
    check("T2b_h3_mass_matches_h1", h3["reference_subject"]["total_mass_kg"] == h1["reference_subject"]["total_mass_kg"])
    check("T2c_h3_stature_matches_h1", h3["reference_subject"]["stature_m"] == h1["reference_subject"]["stature_m"])
    check("T2d_not_blocked_by_walking", h3["upstream_dependencies"]["blocked_by_human_002_walking"] is False)

    # T3: Budget guardrails
    bp = h3["budget_plan_usd"]
    stage2_sum = sum(p["cap_usd"] for p in bp["stage2_phases"])
    check("T3a_stage1_cap_1_to_2", 1.0 <= bp["stage1_h3_b0_cap_usd"] <= 2.0, f"${bp['stage1_h3_b0_cap_usd']}")
    check("T3b_total_within_24", bp["stage1_h3_b0_cap_usd"] + stage2_sum <= bp["runpod_total_balance_usd"] + 1e-9,
          f"${bp['stage1_h3_b0_cap_usd'] + stage2_sum:.2f} <= ${bp['runpod_total_balance_usd']:.2f}")
    check("T3c_zero_authorized_spend", bp["authorized_to_spend_now_usd"] == 0.0 and h3["cloud_spend_usd"] == 0.0)

    # T4 & T5 & T6: Run bench --dry-run and --reference-only
    out_dry = subprocess.run([sys.executable, BENCH, "--dry-run"], capture_output=True, text=True, check=True)
    dry_j = json.loads(out_dry.stdout)
    check("T6a_dry_run_zero_spend", dry_j["credits_spent_usd"] == 0.0 and dry_j["status"] == "DRY_RUN_NOT_EXECUTED")

    with tempfile.TemporaryDirectory() as td:
        ref_path = os.path.join(td, "ref.json")
        out_ref = subprocess.run([sys.executable, BENCH, "--reference-only", "--out", ref_path], capture_output=True, text=True, check=True)
        ref_j = json.loads(open(ref_path, encoding="utf-8").read())
        ref = ref_j["reference"]
        check("T4a_hertz_work_err", ref["hertz_work_rel_err"] < 1e-4, f"rel_err={ref['hertz_work_rel_err']:.2e}")
        check("T4b_thin_layer_stiffer", ref["thin_layer_stiffening_est_kappa"] > 1.0, f"kappa={ref['thin_layer_stiffening_est_kappa']}")
        check("T4c_series_modulus_between_bounds", 4000.0 < ref["layered_series_effective_E_pa"] < 40000.0,
              f"E_eff={ref['layered_series_effective_E_pa']} Pa")
        sls_errs = [row["max_abs_err"] for row in ref["sls_relaxation_check"]]
        check("T5a_sls_exact_update", all(e < 1e-12 for e in sls_errs), f"max_err={max(sls_errs):.2e}")
        check("T5b_sls_monotonic_relax", ref["sls_ratio_at_0_60s"] < ref["sls_ratio_at_0_12s"] < 1.0)
        check("T6b_ref_zero_spend", ref_j["credits_spent_usd"] == 0.0)

    print("\nALL HUMAN-003 VALIDATION CHECKS PASSED ($0.00 cloud spend).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
