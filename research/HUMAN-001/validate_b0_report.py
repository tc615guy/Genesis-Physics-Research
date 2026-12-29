#!/usr/bin/env python3
"""
GENESIS BRAIN OMEGA — PROJECT HUMAN-001 (Phase 3)
File: validate_b0_report.py
Purpose: Schema and acceptance validator for b0_benchmark_report.json
         produced by runpod_b0_warp_fem.py (v0.2.0).

Usage:
    python3 research/HUMAN-001/validate_b0_report.py --input path/to/b0_benchmark_report.json --billed-usd 0.35
    python3 research/HUMAN-001/validate_b0_report.py --self-test
"""

from __future__ import annotations

import argparse
import json
import sys
from typing import Any, Dict, List

EXPECTED_LEVELS = [[8, 8, 4], [16, 16, 8], [24, 24, 12]]
MAX_BUDGET_USD = 2.0
MAX_WORK_REL_ERR = 0.05


def evaluate(data: Dict[str, Any], billed_usd: float | None = None) -> Dict[str, Any]:
    checks: List[Dict[str, Any]] = []

    def add(cid: str, ok: bool, value: Any, bound: str) -> None:
        checks.append({"check_id": cid, "status": "PASS" if ok else "FAIL", "value": value, "expected": bound})

    add("B0-STATUS", data.get("status") == "COMPLETE", data.get("status"), "COMPLETE")
    add("B0-DEVICE", str(data.get("device", "")).startswith("cuda"), data.get("device"), "cuda*")
    add("B0-SHA256", isinstance(data.get("script_sha256"), str) and len(data.get("script_sha256")) == 64, data.get("script_sha256"), "64-hex SHA-256")

    levels = data.get("levels", [])
    seen_res = [lvl.get("grid_res") for lvl in levels if isinstance(lvl, dict)]
    add("B0-LEVELS", seen_res == EXPECTED_LEVELS, seen_res, str(EXPECTED_LEVELS))

    for lvl in levels:
        tag = "x".join(str(x) for x in lvl.get("grid_res", ["?"]))
        add(f"B0-{tag}-NAN", lvl.get("nan_count") == 0, lvl.get("nan_count"), "0")
        err = lvl.get("work_rel_err")
        add(f"B0-{tag}-WORK", isinstance(err, (int, float)) and err < MAX_WORK_REL_ERR, err, f"< {MAX_WORK_REL_ERR}")
        add(f"B0-{tag}-STATUS", lvl.get("status") == "PASS", lvl.get("status"), "PASS")

    if billed_usd is not None:
        add("B0-BUDGET", 0.0 <= billed_usd <= MAX_BUDGET_USD, billed_usd, f"<= ${MAX_BUDGET_USD:.2f}")

    passed = sum(1 for c in checks if c["status"] == "PASS")
    failed = sum(1 for c in checks if c["status"] == "FAIL")
    return {
        "program": "PROJECT HUMAN-001",
        "validator": "validate_b0_report.py",
        "passed": passed,
        "failed": failed,
        "gate_result": "PASS" if failed == 0 else "FAIL",
        "checks": checks,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", help="Path to b0_benchmark_report.json")
    parser.add_argument("--billed-usd", type=float, default=None, help="Actual billed USD recorded from RunPod console")
    parser.add_argument("--self-test", action="store_true", help="Test validator logic on synthetic fixture (NOT a GPU run)")
    args = parser.parse_args()

    if args.self_test:
        fixture = {
            "status": "COMPLETE",
            "device": "cuda",
            "script_sha256": "e21e954d8d80d81b0bba7cc1814d794cbc9e67f7c66a7a18042385ee52d4c125",
            "levels": [
                {"grid_res": [8, 8, 4], "nan_count": 0, "work_rel_err": 0.002, "status": "PASS"},
                {"grid_res": [16, 16, 8], "nan_count": 0, "work_rel_err": 0.002, "status": "PASS"},
                {"grid_res": [24, 24, 12], "nan_count": 0, "work_rel_err": 0.002, "status": "PASS"},
            ],
        }
        report = evaluate(fixture, billed_usd=0.0)
        report["warning"] = "SELF_TEST_ONLY: Synthetic fixture validates script logic only — NOT a RunPod GPU execution."
        print(json.dumps(report, indent=2))
        return 0 if report["failed"] == 0 else 1

    if not args.input:
        parser.error("Provide --input <json> or --self-test")

    with open(args.input, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    report = evaluate(data, args.billed_usd)
    print(json.dumps(report, indent=2))
    return 0 if report["failed"] == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
