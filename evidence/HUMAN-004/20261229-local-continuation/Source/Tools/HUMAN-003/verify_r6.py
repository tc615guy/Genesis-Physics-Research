"""Verify candidate-r6 reports and raw traces across two completed CPU executions."""
import csv
import hashlib
import json
import math
import sys
from pathlib import Path


source = Path(__file__).with_name("warp_candidate_r6.py")
digest = hashlib.sha256(source.read_bytes()).hexdigest()
first, second = map(Path, sys.argv[1:])
reports = [json.loads((folder/"h3_b0_report.json").read_bytes()) for folder in (first, second)]
for report in reports:
    assert report["status"] == "COMPLETED_DIAGNOSTICS_ONLY"
    assert report["script_sha256"] == digest and report["device"] == "cpu"
    assert report["diagnostics"]["matrix_complete"] and len(report["runs"]) == 18
assert reports[0]["diagnostics"] == reports[1]["diagnostics"]
hashes = {}
for trial in reports[0]["runs"]:
    name = trial["trace"]
    trace = (first/name).read_bytes()
    assert trace == (second/name).read_bytes(), name
    hashes[name] = hashlib.sha256(trace).hexdigest()
    rows = [{key: float(value) for key, value in row.items() if value}
            for row in csv.DictReader(trace.decode().splitlines())]
    assert len(rows) == trial["steps"] * trial["substeps"]
    assert all(math.isfinite(value) for row in rows for value in row.values())
    assert min(row["minJ"] for row in rows) == trial["min_det_F"] > 0
    assert max(row["load_N"] for row in rows) == trial["peak_force_N"]
    assert rows[-1]["work_J"] == trial["work_J"]
    assert max(0, max(row["excess_J"] for row in rows))/trial["work_J"] == trial["energy_excess_fraction"]

print(json.dumps({
    "trace_count": len(hashes),
    "script_sha256": digest,
    "byte_identical_trace_sha256": hashes,
    "runtime_s": [report["elapsed_s"] for report in reports],
    "diagnostics": reports[0]["diagnostics"],
    "cloud_spend_usd": 0,
}, indent=2))
