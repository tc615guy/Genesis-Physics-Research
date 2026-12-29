#!/usr/bin/env python3
"""
GENESIS BRAIN OMEGA — HUMAN-002C Corrective-Step Failure-Phase Analyzer
File: analyze_human002c_trace.py
Version: 0.2.0

Supports single-run AND 3-run reproducibility analysis of 120 Hz traces
exported by Human002CTraceRecorder.cs. Checks behavioral equivalence against
the archived human002-editor.json baseline and classifies failure phase:
  A_BEFORE_SWING_LIFTOFF
  B_DURING_SINGLE_LEG_SUPPORT
  C_SWING_PLACEMENT_OR_TARGET_ERROR
  D_AT_TOUCHDOWN
  E_POST_LANDING_WEIGHT_ACCEPTANCE
  INCONCLUSIVE  (when evidence cannot cleanly distinguish phases)

Usage:
    python3 research/HUMAN-002C/analyze_human002c_trace.py --inputs run1.json run2.json run3.json --write-report HUMAN002C-GENESIS-RESULTS.md
    python3 research/HUMAN-002C/analyze_human002c_trace.py --input run1.json
    python3 research/HUMAN-002C/analyze_human002c_trace.py --self-test
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
from typing import Any, Dict, List, Optional

BASELINE_EDITOR = {
    "min_pelvis_m": 0.1224,
    "max_clearance_m": 0.1095,
    "attempts": 1,
    "landings": 0,
}

PELVIS_LOSS_M = 0.80
PELVIS_TILT_LOSS_DEG = 25.0
BOUNCE_WINDOW_S = 0.05
TOUCHDOWN_BUCKLE_WINDOW_S = 0.10
XCOM_MISS_TOL_M = 0.05


def pelvis_tilt_deg(euler: Dict[str, float]) -> float:
    ex = ((float(euler.get("x", 0.0)) + 180.0) % 360.0) - 180.0
    ez = ((float(euler.get("z", 0.0)) + 180.0) % 360.0) - 180.0
    return math.hypot(ex, ez)


def foot_key(side: str) -> str:
    return "leftFoot" if side.upper() == "LEFT" else "rightFoot"


def analyze_trace(trace: Dict[str, Any], label: str = "") -> Dict[str, Any]:
    frames: List[Dict[str, Any]] = trace.get("frames", [])
    if not frames:
        return {
            "label": label,
            "error": "No frames in trace JSON.",
            "classified_failure_phase": "INCONCLUSIVE",
            "classification_reason": "Trace contains zero frames.",
        }

    min_pelvis = trace.get("minPelvisHeightM", min(f["pelvisPos"]["y"] for f in frames))
    max_clr = trace.get("maxSwingClearanceM", max(f.get("swingClearanceM", 0.0) for f in frames))
    attempts = trace.get("attemptedSteps", 0)
    landings = trace.get("landedSteps", 0)

    pelvis_delta = abs(min_pelvis - BASELINE_EDITOR["min_pelvis_m"])
    clr_delta = abs(max_clr - BASELINE_EDITOR["max_clearance_m"])
    equiv_ok = (
        attempts == BASELINE_EDITOR["attempts"]
        and landings == BASELINE_EDITOR["landings"]
        and pelvis_delta <= 0.015
        and clr_delta <= 0.010
    )

    trigger_f: Optional[Dict[str, Any]] = None
    liftoff_f: Optional[Dict[str, Any]] = None
    touchdown_f: Optional[Dict[str, Any]] = None
    bounce_detected = False
    loss_f: Optional[Dict[str, Any]] = None
    swing_side = "NONE"

    for f in frames:
        if trigger_f is None and f.get("hasStepPlan"):
            trigger_f = f
            swing_side = str(f.get("selectedSwingSide", "NONE")).upper()
        if trigger_f is not None and swing_side in ("LEFT", "RIGHT"):
            sw = f[foot_key(swing_side)]
            if liftoff_f is None and not sw["rawContact"]:
                liftoff_f = f
            elif liftoff_f is not None and touchdown_f is None and sw["rawContact"]:
                touchdown_f = f
            elif touchdown_f is not None and not bounce_detected:
                dt_td = f["simTimeSec"] - touchdown_f["simTimeSec"]
                if 0.0 < dt_td <= BOUNCE_WINDOW_S and not sw["rawContact"]:
                    bounce_detected = True

        tilt = pelvis_tilt_deg(f.get("pelvisEulerDeg", {}))
        if loss_f is None and (f["pelvisPos"]["y"] < PELVIS_LOSS_M or tilt > PELVIS_TILT_LOSS_DEG):
            loss_f = f

    target_vs_xcom_m: Optional[float] = None
    actual_vs_target_m: Optional[float] = None
    if trigger_f is not None and swing_side in ("LEFT", "RIGHT"):
        tgt = trigger_f.get("stepTarget", {"x": 0.0, "z": 0.0})
        xcom = trigger_f.get("runtimeCapturePointXZ", {"x": 0.0, "y": 0.0})
        if all(isinstance(v, (int, float)) for v in (tgt.get("x"), tgt.get("z"), xcom.get("x"), xcom.get("y"))):
            target_vs_xcom_m = round(math.hypot(tgt["x"] - xcom["x"], tgt["z"] - xcom["y"]), 4)
        if touchdown_f is not None:
            af = touchdown_f[foot_key(swing_side)]["position"]
            actual_vs_target_m = round(math.hypot(af["x"] - tgt["x"], af["z"] - tgt["z"]), 4)

    sat_frames = 0
    sat_by_joint: Dict[str, int] = {}
    for f in frames:
        any_sat = False
        for j in f.get("joints", []):
            if j.get("saturated"):
                any_sat = True
                sat_by_joint[j["jointName"]] = sat_by_joint.get(j["jointName"], 0) + 1
        if any_sat:
            sat_frames += 1

    t_loss = loss_f["simTimeSec"] if loss_f else None
    t_lift = liftoff_f["simTimeSec"] if liftoff_f else None
    t_td = touchdown_f["simTimeSec"] if touchdown_f else None

    phase = "INCONCLUSIVE"
    reason = "Evidence could not cleanly distinguish a single failure phase."
    if loss_f is None:
        phase = "INCONCLUSIVE"
        reason = "No balance-loss threshold crossing (pelvis < 0.80 m or tilt > 25 deg) observed."
    elif swing_side not in ("LEFT", "RIGHT") or trigger_f is None:
        phase = "INCONCLUSIVE"
        reason = "Missing step trigger / selected swing side; cannot distinguish phases A-E."
    elif not equiv_ok:
        phase = "INCONCLUSIVE"
        reason = "Instrumented run diverged from archived baseline tolerance; verify instrumentation overhead first."
    elif t_lift is None or t_loss < t_lift:
        phase = "A_BEFORE_SWING_LIFTOFF"
        reason = "Loss of balance occurred before swing-foot raw contact opened."
    elif t_td is None or t_loss < t_td:
        if target_vs_xcom_m is not None and target_vs_xcom_m > XCOM_MISS_TOL_M and t_loss >= t_lift + 0.05:
            phase = "C_SWING_PLACEMENT_OR_TARGET_ERROR"
            reason = f"Step target missed runtime XCoM by {target_vs_xcom_m:.3f} m (>5 cm) and loss occurred mid-swing."
        else:
            phase = "B_DURING_SINGLE_LEG_SUPPORT"
            reason = "Loss of balance occurred while swing foot was airborne (after liftoff, before raw touchdown)."
    else:
        dt_after_td = t_loss - t_td
        if dt_after_td <= TOUCHDOWN_BUCKLE_WINDOW_S or bounce_detected:
            phase = "D_AT_TOUCHDOWN"
            reason = f"Loss occurred at touchdown (dt={dt_after_td:.3f} s, bounce={bounce_detected})."
        elif actual_vs_target_m is not None and actual_vs_target_m > XCOM_MISS_TOL_M:
            phase = "C_SWING_PLACEMENT_OR_TARGET_ERROR"
            reason = f"Swing foot landed {actual_vs_target_m:.3f} m from planned target before collapsing."
        else:
            phase = "E_POST_LANDING_WEIGHT_ACCEPTANCE"
            reason = f"Touchdown held contact past {TOUCHDOWN_BUCKLE_WINDOW_S:.2f} s without bounce; collapse followed {dt_after_td:.3f} s post-touchdown."

    return {
        "label": label,
        "source_platform": trace.get("platform", "unknown"),
        "source_unity_version": trace.get("unityVersion", "unknown"),
        "frames_analyzed": len(frames),
        "baseline_equivalence": {
            "matches_archived_editor_baseline": equiv_ok,
            "archived": BASELINE_EDITOR,
            "observed": {
                "min_pelvis_m": round(min_pelvis, 4),
                "max_clearance_m": round(max_clr, 4),
                "attempts": attempts,
                "landings": landings,
            },
            "delta_min_pelvis_m": round(pelvis_delta, 4),
            "delta_max_clearance_m": round(clr_delta, 4),
        },
        "ordered_events_s": {
            "trigger_s": trigger_f["simTimeSec"] if trigger_f else None,
            "liftoff_s": t_lift,
            "touchdown_s": t_td,
            "balance_loss_s": t_loss,
            "selected_swing_side": swing_side,
            "bounce_within_50ms": bounce_detected,
        },
        "placement_diagnostics": {
            "target_minus_xcom_m": target_vs_xcom_m,
            "actual_minus_target_m": actual_vs_target_m,
        },
        "saturation_summary": {
            "frames_with_any_saturated_joint": sat_frames,
            "by_joint": sat_by_joint,
        },
        "classified_failure_phase": phase,
        "classification_reason": reason,
    }


def summarize_multi_run(results: List[Dict[str, Any]]) -> Dict[str, Any]:
    phases = [r["classified_failure_phase"] for r in results]
    unique_phases = sorted(set(phases))
    pelvis_vals = [r["baseline_equivalence"]["observed"]["min_pelvis_m"] for r in results if "baseline_equivalence" in r]
    clr_vals = [r["baseline_equivalence"]["observed"]["max_clearance_m"] for r in results if "baseline_equivalence" in r]
    consensus = unique_phases[0] if len(unique_phases) == 1 else "INCONCLUSIVE"
    return {
        "program": "PROJECT HUMAN-002C",
        "analyzer_version": "0.2.0",
        "run_count": len(results),
        "consensus_failure_phase": consensus,
        "phases_observed": phases,
        "all_runs_match_baseline": all(r.get("baseline_equivalence", {}).get("matches_archived_editor_baseline", False) for r in results),
        "min_pelvis_m_spread": round(max(pelvis_vals) - min(pelvis_vals), 5) if pelvis_vals else None,
        "max_clearance_m_spread": round(max(clr_vals) - min(clr_vals), 5) if clr_vals else None,
        "runs": results,
    }


def write_markdown_report(summary: Dict[str, Any], out_path: str) -> None:
    lines = [
        "# HUMAN002C-GENESIS-RESULTS.md",
        f"**Runs Analyzed:** {summary['run_count']} | **Consensus Failure Phase:** **`{summary['consensus_failure_phase']}`** | **All Match Baseline:** `{summary['all_runs_match_baseline']}`",
        "",
        "## Reproducibility Summary",
        f"- Phases observed: `{summary['phases_observed']}`",
        f"- `min_pelvis_m` spread across runs: `{summary['min_pelvis_m_spread']} m`",
        f"- `max_clearance_m` spread across runs: `{summary['max_clearance_m_spread']} m`",
        "",
        "## Per-Run Timeline & Classification",
        "| Run | Phase | Equiv? | Trigger (s) | Liftoff (s) | Touchdown (s) | Loss (s) | Swing | Min Pelvis (m) | Max Clr (m) |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for r in summary["runs"]:
        ev = r["ordered_events_s"]
        ob = r["baseline_equivalence"]["observed"]
        lines.append(
            f"| `{r['label']}` | `{r['classified_failure_phase']}` | `{r['baseline_equivalence']['matches_archived_editor_baseline']}` "
            f"| `{ev['trigger_s']}` | `{ev['liftoff_s']}` | `{ev['touchdown_s']}` | `{ev['balance_loss_s']}` "
            f"| `{ev['selected_swing_side']}` | `{ob['min_pelvis_m']}` | `{ob['max_clearance_m']}` |"
        )
    lines.extend([
        "",
        "## Full Analyzer JSON Output",
        "```json",
        json.dumps(summary, indent=2),
        "```",
        "",
    ])
    with open(out_path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines))


def _make_synthetic_case(case: str) -> Dict[str, Any]:
    base_foot = lambda x, y, z, c: {"position": {"x": x, "y": y, "z": z}, "rawContact": c, "contactImpulseNs": {"x": 0, "y": 3.0 if c else 0.0, "z": 0}}
    frames: List[Dict[str, Any]] = []
    for i in range(60):
        t = i * 0.02
        pelvis_y, tilt_x = 1.04, 2.0
        l_raw, r_raw = True, True
        has_plan = (i >= 5) if case != "INCONCLUSIVE" else False
        tgt = {"x": -0.1, "y": 0.0, "z": 0.25}
        xcom = {"x": -0.1, "y": 0.25}
        l_y, l_z = 0.05, 0.0

        if case == "A" and i >= 8:
            pelvis_y, tilt_x = 0.72, 30.0
        elif case == "B":
            if i >= 10:
                l_raw, l_y = False, 0.16
            if i >= 18:
                pelvis_y, tilt_x = 0.74, 29.0
        elif case == "C":
            tgt = {"x": -0.1, "y": 0.0, "z": 0.05}
            if i >= 10:
                l_raw, l_y = False, 0.16
            if i >= 18:
                pelvis_y, tilt_x = 0.74, 29.0
        elif case == "D":
            if 10 <= i < 20:
                l_raw, l_y = False, 0.16
            if i == 21:
                l_raw = False
            if i >= 22:
                pelvis_y, tilt_x = 0.70, 32.0
        elif case == "E":
            if 10 <= i < 20:
                l_raw, l_y, l_z = False, 0.16, 0.12
            if i >= 20:
                l_z = 0.25
            if i >= 30:
                pelvis_y, tilt_x = 0.72, 31.0
        elif case == "INCONCLUSIVE" and i >= 20:
            pelvis_y, tilt_x = 0.70, 30.0

        frames.append({
            "fixedStep": i,
            "simTimeSec": round(t, 4),
            "controllerState": "STEP" if has_plan else "STAND",
            "hasStepPlan": has_plan,
            "selectedSwingSide": "LEFT" if has_plan else "NONE",
            "stepTarget": tgt,
            "runtimeCapturePointXZ": xcom,
            "pelvisPos": {"x": 0.0, "y": pelvis_y, "z": 0.0},
            "pelvisEulerDeg": {"x": tilt_x, "y": 0.0, "z": 0.0},
            "leftFoot": base_foot(-0.1, l_y, l_z, l_raw),
            "rightFoot": base_foot(0.1, 0.05, 0.0, r_raw),
            "swingClearanceM": 0.1095 if not l_raw else 0.0,
            "joints": [{"jointName": "hip_R", "saturated": i >= 12}],
        })
    return {
        "platform": "SYNTHETIC_UNIT_TEST_FIXTURE_NOT_UNITY",
        "unityVersion": "fixture",
        "attemptedSteps": 1,
        "landedSteps": 0,
        "minPelvisHeightM": 0.1224,
        "maxSwingClearanceM": 0.1095,
        "frames": frames,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", help="Single human002c_step_trace.json path")
    parser.add_argument("--inputs", nargs="+", help="Multiple trace JSON paths for reproducibility analysis")
    parser.add_argument("--write-report", default="", help="Optional markdown output path (e.g. HUMAN002C-GENESIS-RESULTS.md)")
    parser.add_argument("--self-test", action="store_true", help="Test A/B/C/D/E/INCONCLUSIVE & multi-run logic on synthetic fixtures")
    args = parser.parse_args()

    if args.self_test:
        expected = {"A": "A_", "B": "B_", "C": "C_", "D": "D_", "E": "E_", "INCONCLUSIVE": "INCONCLUSIVE"}
        out = {}
        for k, pref in expected.items():
            res = analyze_trace(_make_synthetic_case(k), label=f"syn_{k}")
            ok = res["classified_failure_phase"].startswith(pref)
            out[k] = {"phase": res["classified_failure_phase"], "ok": ok}
            if not ok:
                print(json.dumps({"self_test": "FAIL", "results": out}, indent=2))
                return 1
        multi = summarize_multi_run([analyze_trace(_make_synthetic_case("B"), f"r{i}") for i in (1, 2, 3)])
        multi_ok = multi["consensus_failure_phase"] == "B_DURING_SINGLE_LEG_SUPPORT" and multi["run_count"] == 3
        print(json.dumps({"self_test": "PASS" if multi_ok else "FAIL", "warning": "SELF_TEST_ONLY: synthetic fixtures, NOT Unity runtime evidence.", "results": out, "multi_run_consensus": multi["consensus_failure_phase"]}, indent=2))
        return 0 if multi_ok else 1

    paths = args.inputs if args.inputs else ([args.input] if args.input else [])
    if not paths:
        parser.error("Provide --input <json>, --inputs <json...>, or --self-test")

    results = []
    for p in paths:
        with open(p, "r", encoding="utf-8") as fh:
            results.append(analyze_trace(json.load(fh), label=os.path.basename(p)))

    summary = summarize_multi_run(results)
    if args.write_report:
        write_markdown_report(summary, args.write_report)
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
