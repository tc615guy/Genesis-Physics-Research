#!/usr/bin/env python3
"""
Genesis Physics Research — Zero-Dependency Manifest Generator & Verifier
Usage:
    python3 research/verify_research_manifest.py --generate   # Rebuild MANIFEST-SHA256.json
    python3 research/verify_research_manifest.py              # Verify all file hashes
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MANIFEST_PATH = ROOT / "MANIFEST-SHA256.json"
EXCLUDED_PARTS = {"__pycache__"}
EXCLUDED_NAMES = {"MANIFEST-SHA256.json", ".DS_Store"}

SECRET_PATTERNS = [
    re.compile(r"sk-[A-Za-z0-9_-]{20,}"),
    re.compile(r"ghp_[A-Za-z0-9]{20,}"),
    re.compile(r"github_pat_[A-Za-z0-9_]{20,}"),
    re.compile(r"r8_[A-Za-z0-9]{20,}"),
    re.compile(r"AIza[0-9A-Za-z_-]{30,}"),
]


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def iter_files() -> list[Path]:
    files: list[Path] = []
    for p in sorted(ROOT.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(ROOT)
        if any(part in EXCLUDED_PARTS for part in rel.parts):
            continue
        if p.name in EXCLUDED_NAMES or p.suffix == ".pyc":
            continue
        files.append(p)
    return files


def scan_secrets(files: list[Path]) -> list[str]:
    hits: list[str] = []
    for p in files:
        if p.stat().st_size > 2_000_000:
            continue
        try:
            text = p.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            continue
        for pat in SECRET_PATTERNS:
            if pat.search(text):
                hits.append(f"{p.relative_to(ROOT)} matches {pat.pattern}")
    return hits


def generate() -> int:
    files = iter_files()
    secret_hits = scan_secrets(files)
    if secret_hits:
        print("SECRET_SCAN_FAILED:", json.dumps(secret_hits, indent=2), file=sys.stderr)
        return 2

    entries = [
        {
            "path": str(p.relative_to(ROOT)).replace(os.sep, "/"),
            "bytes": p.stat().st_size,
            "sha256": sha256_of(p),
        }
        for p in files
    ]
    manifest = {
        "schema": "genesis.research_manifest.v1",
        "repository": "Genesis Physics Research",
        "root": "research/",
        "secret_scan_hits": 0,
        "file_count": len(entries),
        "files": entries,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"status": "MANIFEST_GENERATED", "file_count": len(entries), "secret_scan_hits": 0}))
    return 0


def verify() -> int:
    if not MANIFEST_PATH.exists():
        print("ERROR: MANIFEST-SHA256.json not found.", file=sys.stderr)
        return 1
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    expected = {e["path"]: e["sha256"] for e in manifest["files"]}
    mismatches = []
    missing = []
    for rel, exp_hash in expected.items():
        p = ROOT / rel
        if not p.exists():
            missing.append(rel)
            continue
        act = sha256_of(p)
        if act != exp_hash:
            mismatches.append({"path": rel, "expected": exp_hash, "actual": act})

    actual_paths = {str(p.relative_to(ROOT)).replace(os.sep, "/") for p in iter_files()}
    extra = sorted(actual_paths - set(expected.keys()))

    ok = not mismatches and not missing and not extra
    print(json.dumps({
        "status": "PASS" if ok else "FAIL",
        "verified_files": len(expected) - len(missing) - len(mismatches),
        "missing": missing,
        "mismatches": mismatches,
        "extra_unlisted": extra,
    }, indent=2))
    return 0 if ok else 1


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--generate", action="store_true")
    args = parser.parse_args()
    return generate() if args.generate else verify()


if __name__ == "__main__":
    sys.exit(main())
