#!/usr/bin/env python3
"""
GENESIS BRAIN OMEGA — PROJECT HUMAN-001 (Phase 3)
File: replicate_single_human_job.py
Purpose: Dry-run-by-default single-human Replicate job wrapper + mandatory
         Blender QA acceptance gate verifier. Uses Python stdlib only.

Safety Rules:
  - Defaults to dry-run (0 network calls, $0.00 spent).
  - Refuses to call Replicate unless BOTH --authorize-spend AND
    REPLICATE_API_TOKEN are explicitly supplied, plus a live-verified
    owner/model:version hash.
  - Never accepts a generated character as HUMAN-001 reference mesh unless
    --verify-qa confirms human001_blender_qa.py returned gate_result == "PASS".
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import urllib.error
import urllib.request
from typing import Any, Dict

DEFAULT_PROMPT = (
    "Anatomically proportioned adult male human, neutral standing A-pose, "
    "symmetrical arms slightly away from torso, feet shoulder-width flat on ground, "
    "short hair, clean surface topology, neutral lighting, no props, no environment"
)


def payload_sha256(obj: Dict[str, Any]) -> str:
    raw = json.dumps(obj, sort_keys=True).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def verify_qa_report(path: str) -> int:
    with open(path, "r", encoding="utf-8") as fh:
        report = json.load(fh)
    gate = report.get("gate_result")
    failed = report.get("failed", -1)
    passed = report.get("passed", 0)
    ok = gate == "PASS" and failed == 0 and passed >= 6
    print(json.dumps({
        "qa_report": path,
        "gate_result": gate,
        "passed": passed,
        "failed": failed,
        "character_accepted_as_reference": ok,
        "next_step": "Proceed to Unity/RunPod W1 import" if ok else "REJECT — fix failing checks in Blender before accepting mesh",
    }, indent=2))
    return 0 if ok else 1


def create_prediction(token: str, version_hash: str, inputs: Dict[str, Any]) -> Dict[str, Any]:
    url = "https://api.replicate.com/v1/predictions"
    body = json.dumps({"version": version_hash, "input": inputs}).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "User-Agent": "HUMAN-001-Replicate-Gate/0.3",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="Print plan without making API calls (default safe mode)")
    parser.add_argument("--authorize-spend", action="store_true", help="Explicit authorization required to call paid Replicate API")
    parser.add_argument("--model-version", default="VERIFY_OWNER/MODEL:VERSION_HASH_IN_REPLICATE_CONSOLE")
    parser.add_argument("--input-image", default="", help="Optional reference front A-pose image URL")
    parser.add_argument("--prompt", default=DEFAULT_PROMPT)
    parser.add_argument("--max-cost-usd", type=float, default=5.0)
    parser.add_argument("--out", default="research/HUMAN-001/evidence/replicate_job_record.json")
    parser.add_argument("--verify-qa", default="", help="Path to qa_report.json from human001_blender_qa.py")
    args = parser.parse_args()

    if args.verify_qa:
        return verify_qa_report(args.verify_qa)

    inputs: Dict[str, Any] = {"prompt": args.prompt}
    if args.input_image:
        inputs["image"] = args.input_image

    plan = {
        "program": "PROJECT HUMAN-001",
        "workstream": "Replicate Single-Human Pilot",
        "model_version": args.model_version,
        "inputs": inputs,
        "max_cost_usd_cap": min(args.max_cost_usd, 7.0),
        "payload_sha256": payload_sha256({"version": args.model_version, "input": inputs}),
        "mandatory_post_gate": "blender --background human001_ref_male.blend --python research/HUMAN-001/human001_blender_qa.py -- --mesh ExteriorBody --armature HumanRig --organs OrganGroup --out qa_report.json",
        "status": "DRY_RUN_NOT_SUBMITTED",
        "credits_spent_usd": 0.0,
    }

    if args.dry_run or not args.authorize_spend:
        print(json.dumps(plan, indent=2))
        return 0

    if args.max_cost_usd <= 0.0 or args.max_cost_usd > 7.0:
        print("ERROR: --max-cost-usd must be within (0.0, 7.0] for the single-human base mesh pilot.", file=sys.stderr)
        return 2

    if "VERIFY_OWNER" in args.model_version or ":" not in args.model_version:
        print("ERROR: Provide a live-verified Replicate model version containing ':' (owner/model:hash).", file=sys.stderr)
        return 2

    token = os.environ.get("REPLICATE_API_TOKEN", "").strip()
    if not token:
        print("ERROR: REPLICATE_API_TOKEN environment variable is not set.", file=sys.stderr)
        return 2

    version_hash = args.model_version.split(":", 1)[1]
    try:
        resp = create_prediction(token, version_hash, inputs)
    except urllib.error.HTTPError as err:
        print(f"ERROR: Replicate API HTTP {err.code}: {err.read().decode('utf-8', errors='replace')}", file=sys.stderr)
        return 3
    except Exception as err:
        print(f"ERROR: Replicate submission failed: {err}", file=sys.stderr)
        return 3

    out_dir = os.path.dirname(args.out)
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
    record = {
        **plan,
        "status": "SUBMITTED_AWAITING_BLENDER_QA",
        "prediction_id": resp.get("id"),
        "prediction_status": resp.get("status"),
        "character_accepted_as_reference": False,
        "note": "Record actual billed USD from Replicate dashboard; run human001_blender_qa.py before accepting mesh.",
    }
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(record, fh, indent=2)
    print(json.dumps(record, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
