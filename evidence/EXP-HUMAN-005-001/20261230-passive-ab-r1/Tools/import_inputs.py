"""Copy the exact experiment inputs from the pinned Genesis Git revision."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

REVISION = "f166d44b478fa0ba95c7b82138fa4ad7a8fbf81f"
ROOT = Path(__file__).resolve().parents[2]
repo = Path(sys.argv[1]).resolve()
target = ROOT / "Genesis" / REVISION[:12]

def git(*args):
    return subprocess.check_output(["git", "-C", str(repo), *args])

prefixes = [
    "research/HUMAN-005",
    "research/queue/EXPERIMENT-QUEUE.json",
    "research/queue/requests/EXP-HUMAN-005-001.json",
    "research/HUMAN-002E/human001_reconciled_1750mm.xml",
    "research/evidence/EXP-HUMAN-002E-STUDY-001/20261229-local-v1/e0-r1/human001.xml",
    "research/evidence/HUMAN-004/20261229-local-continuation/Source/Assets/HUMAN-004/Phase4Archive/Human002DBalance.cs",
]
paths = git("ls-tree", "-r", "--name-only", REVISION, *prefixes).decode().splitlines()
assert len(paths) == 26, paths
target.mkdir(exist_ok=True)
if any(target.iterdir()):
    raise FileExistsError(target)
hashes = {}
for path in paths:
    data = git("show", REVISION + ":" + path)
    output = target / path
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(data)
    hashes[path] = hashlib.sha256(data).hexdigest()
    assert hashlib.sha256(output.read_bytes()).hexdigest() == hashes[path]
(target / "INPUTS.json").write_text(json.dumps({"revision": REVISION, "sha256": hashes}, indent=2) + "\n", encoding="utf-8")
print(f"Imported and verified {len(hashes)} Git blobs at {REVISION}")
