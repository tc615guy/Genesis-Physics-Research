#!/usr/bin/env python3
"""
GENESIS BRAIN OMEGA — PROJECT HUMAN-001 (Phase 3)
File: validate_webgl_telemetry.py
Purpose: Deterministic acceptance validator for JSON exported by
         Human001WebGLBenchmark.cs (v0.2.1).

Usage:
    python3 research/HUMAN-001/validate_webgl_telemetry.py --input path/to/webgl_result.json
    python3 research/HUMAN-001/validate_webgl_telemetry.py --self-test
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from typing import Any, Dict, List

TARGET_MASS_KG = 75.0
MASS_TOL_KG = 0.05
TARGET_DROP_VEL_Y = -math.sqrt(2.0 * 9.80665 * 1.0)  # -4.42869 m/s
DROP_VEL_REL_TOL = 0.015
MAX_PEN_MM = 5.0
MAX_STRETCH_MM = 5.0
MAX_AVG_FRAME_MS = 16.6
MAX_P95_FRAME_MS = 25.0
REQUIRED_PHASES = ("T1_Stand", "T2_Drop", "T3_Strike", "T4_Lift")


def evaluate(data: Dict[str, Any]) -> Dict[str, Any]:
    checks: List[Dict[str, Any]] = []

    def add(cid: str, ok: bool, value: Any, bound: str, notes: str = "") -> None:
        checks.append({
            "check_id": cid,
            "status": "PASS" if ok else "FAIL",
            "value": value,
            "expected": bound,
            "notes": notes,
        })

    mass = data.get("totalMassKg")
    add(
        "WGL-MASS",
        isinstance(mass, (int, float)) and math.isfinite(mass) and abs(mass - TARGET_MASS_KG) <= MASS_TOL_KG,
        mass,
        f"{TARGET_MASS_KG} +/- {MASS_TOL_KG} kg",
    )

    phases = {p.get("phase"): p for p in data.get("phases", []) if isinstance(p, dict)}
    missing = [p for p in REQUIRED_PHASES if p not in phases]
    add("WGL-PHASES", len(missing) == 0, {"present": list(phases.keys()), "missing": missing}, f"All {REQUIRED_PHASES}")

    for name in REQUIRED_PHASES:
        p = phases.get(name)
        if not p:
            continue
        add(f"WGL-{name}-NAN", p.get("nanInfCount") == 0, p.get("nanInfCount"), "0")
        pen = p.get("maxPenetrationMm")
        add(f"WGL-{name}-PEN", isinstance(pen, (int, float)) and pen <= MAX_PEN_MM, pen, f"<= {MAX_PEN_MM} mm")
        avg_ms = p.get("avgFrameMs")
        p95_ms = p.get("p95FrameMs")
        add(
            f"WGL-{name}-FPS",
            isinstance(avg_ms, (int, float)) and avg_ms <= MAX_AVG_FRAME_MS and isinstance(p95_ms, (int, float)) and p95_ms <= MAX_P95_FRAME_MS,
            {"avgFrameMs": avg_ms, "p95FrameMs": p95_ms},
            f"avg <= {MAX_AVG_FRAME_MS} ms, p95 <= {MAX_P95_FRAME_MS} ms",
        )

    if "T2_Drop" in phases:
        v_meas = phases["T2_Drop"].get("measuredImpactVelY")
        rel_err = abs(v_meas - TARGET_DROP_VEL_Y) / abs(TARGET_DROP_VEL_Y) if isinstance(v_meas, (int, float)) and v_meas < 0 else None
        add(
            "WGL-T2-VEL",
            rel_err is not None and rel_err <= DROP_VEL_REL_TOL,
            {"measured": v_meas, "expected": round(TARGET_DROP_VEL_Y, 4), "rel_err": round(rel_err, 5) if rel_err is not None else None},
            f"<= {DROP_VEL_REL_TOL * 100:.1f}% error vs {TARGET_DROP_VEL_Y:.4f} m/s",
        )

    if "T3_Strike" in phases:
        tun = phases["T3_Strike"].get("impactorTunneled")
        add("WGL-T3-CCD", tun is False, tun, "false (0 pass-throughs)")

    if "T4_Lift" in phases:
        st = phases["T4_Lift"].get("maxJointStretchMm")
        add("WGL-T4-STRETCH", isinstance(st, (int, float)) and st <= MAX_STRETCH_MM, st, f"<= {MAX_STRETCH_MM} mm")

    passed = sum(1 for c in checks if c["status"] == "PASS")
    failed = sum(1 for c in checks if c["status"] == "FAIL")
    return {
        "program": "PROJECT HUMAN-001",
        "validator": "validate_webgl_telemetry.py",
        "source_platform": data.get("platform", "unknown"),
        "source_unity_version": data.get("unityVersion", "unknown"),
        "passed": passed,
        "failed": failed,
        "gate_result": "PASS" if failed == 0 else "FAIL",
        "checks": checks,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", help="Path to JSON exported by Human001WebGLBenchmark.cs")
    parser.add_argument("--self-test", action="store_true", help="Run validator logic on synthetic fixture (NOT a WebGL runtime test)")
    args = parser.parse_args()

    if args.self_test:
        fixture = {
            "platform": "SYNTHETIC_UNIT_TEST_FIXTURE_NOT_WEBGL",
            "unityVersion": "fixture",
            "totalMassKg": 75.0,
            "phases": [
                {"phase": "T1_Stand", "nanInfCount": 0, "maxPenetrationMm": 1.2, "avgFrameMs": 8.0, "p95FrameMs": 12.0},
                {"phase": "T2_Drop", "nanInfCount": 0, "maxPenetrationMm": 2.4, "avgFrameMs": 8.5, "p95FrameMs": 13.0, "measuredImpactVelY": -4.41},
                {"phase": "T3_Strike", "nanInfCount": 0, "maxPenetrationMm": 1.8, "avgFrameMs": 9.0, "p95FrameMs": 14.0, "impactorTunneled": False},
                {"phase": "T4_Lift", "nanInfCount": 0, "maxPenetrationMm": 0.0, "avgFrameMs": 8.2, "p95FrameMs": 12.5, "maxJointStretchMm": 1.1},
            ],
        }
        report = evaluate(fixture)
        report["warning"] = "SELF_TEST_ONLY: Synthetic fixture validates script logic only — NOT WebGL compatibility."
        print(json.dumps(report, indent=2))
        return 0 if report["failed"] == 0 else 1

    if not args.input:
        parser.error("Provide --input <json> or --self-test")

    with open(args.input, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    report = evaluate(data)
    print(json.dumps(report, indent=2))
    return 0 if report["failed"] == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
