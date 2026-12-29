#!/usr/bin/env python3
"""Offline cloud job client for ragdolls.lol. Never imported by the WebGL player."""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import time
import urllib.error
import urllib.request
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "Generated" / "CloudJobs"


def request_json(url: str, token: str, payload: dict | None = None) -> dict:
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(url, data=data)
    request.add_header("Authorization", f"Bearer {token}")
    request.add_header("Content-Type", "application/json")
    with urllib.request.urlopen(request, timeout=90) as response:
        return json.loads(response.read().decode("utf-8"))


def output_urls(value) -> list[str]:
    if isinstance(value, str) and value.startswith(("https://", "http://")):
        return [value]
    if isinstance(value, list):
        return [url for item in value for url in output_urls(item)]
    if isinstance(value, dict):
        return [url for item in value.values() for url in output_urls(item)]
    return []


def download_outputs(job_id: str, prediction: dict) -> list[pathlib.Path]:
    saved = []
    for index, url in enumerate(output_urls(prediction.get("output"))):
        suffix = pathlib.Path(urllib.parse.urlparse(url).path).suffix or ".bin"
        target = OUTPUT / f"{job_id}-{index + 1}{suffix}"
        with urllib.request.urlopen(url, timeout=180) as response:
            target.write_bytes(response.read())
        saved.append(target)
    return saved


def runpod(manifest: pathlib.Path, execute: bool) -> None:
    sweep = json.loads(manifest.read_text(encoding="utf-8"))
    payload = {"input": {"kind": "unity-physics-sweep", "sweep": sweep}}
    if not execute:
        print(json.dumps(payload, indent=2))
        print("Dry run only. Add --execute after configuring the endpoint.")
        return
    token = os.environ.get("RUNPOD_API_KEY")
    endpoint = os.environ.get("RUNPOD_ENDPOINT_ID")
    if not token or not endpoint:
        raise SystemExit("Set RUNPOD_API_KEY and RUNPOD_ENDPOINT_ID locally; never paste keys into Unity.")
    base = f"https://api.runpod.ai/v2/{endpoint}"
    job = request_json(base + "/run", token, payload)
    job_id = job["id"]
    wait = 2
    while True:
        status = request_json(f"{base}/status/{job_id}", token)
        if status.get("status") in {"COMPLETED", "FAILED", "CANCELLED", "TIMED_OUT"}:
            break
        time.sleep(wait)
        wait = min(wait * 2, 30)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    target = OUTPUT / f"runpod-{job_id}.json"
    target.write_text(json.dumps(status, indent=2), encoding="utf-8")
    print(target)


def replicate(manifest: pathlib.Path, execute: bool) -> None:
    document = json.loads(manifest.read_text(encoding="utf-8"))
    jobs = document["jobs"]
    if not execute:
        print(json.dumps(jobs, indent=2))
        print("Dry run only. Add --execute to spend Replicate credit.")
        return
    token = os.environ.get("REPLICATE_API_TOKEN")
    if not token:
        raise SystemExit("Set REPLICATE_API_TOKEN locally; never paste it into chat or Unity.")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    outputs: dict[str, str] = {}
    for job in jobs:
        owner, model = job["model"].split("/", 1)
        url = f"https://api.replicate.com/v1/models/{owner}/{model}/predictions"
        inputs = dict(job["input"])
        dependency = job.get("depends_on")
        if dependency:
            if dependency not in outputs:
                raise RuntimeError(f"{job['id']} depends on missing output {dependency}")
            inputs[job["dependency_field"]] = outputs[dependency]
        prediction = request_json(url, token, {"input": inputs})
        get_url = prediction["urls"]["get"]
        while prediction.get("status") not in {"succeeded", "failed", "canceled"}:
            time.sleep(3)
            prediction = request_json(get_url, token)
        target = OUTPUT / f"replicate-{job['id']}-{prediction['id']}.json"
        target.write_text(json.dumps(prediction, indent=2), encoding="utf-8")
        urls = output_urls(prediction.get("output"))
        if prediction.get("status") == "succeeded" and urls:
            outputs[job["id"]] = urls[0]
            saved = download_outputs(job["id"], prediction)
            print(target, *saved, sep="\n")
        else:
            print(target)


def main() -> None:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    for name, default in (("runpod", "physics_sweep.json"), ("replicate", "asset_jobs.json")):
        command = sub.add_parser(name)
        command.add_argument("--manifest", type=pathlib.Path,
                             default=pathlib.Path(__file__).with_name(default))
        command.add_argument("--execute", action="store_true")
    args = parser.parse_args()
    globals()[args.command](args.manifest, args.execute)


if __name__ == "__main__":
    main()
