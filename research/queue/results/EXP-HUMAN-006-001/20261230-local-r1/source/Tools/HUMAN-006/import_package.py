"""Import original immutable research blobs into the Unity workspace."""
from pathlib import Path
from subprocess import check_output
import hashlib
import json
import sys

repo = Path(sys.argv[1])
pin = "4f1b8e57bbda48d7bb1b26e919092155889c2f56"
destination = Path("Tools/HUMAN-006/Research")
baseline = "research/evidence/HUMAN-005-FINAL/20261230-r1/source/Assets/"
paths = [
    "research/HUMAN-006", "research/queue/requests/EXP-HUMAN-006-001.json",
    "research/queue/reviews/PR17-INDEPENDENT-REVIEW.json", "research/queue/reviews/PR17-INDEPENDENT-REVIEW.md",
    "research/queue/EXPERIMENT-QUEUE.json", "research/EXPERIMENT-EXCHANGE.md",
    baseline + "RagdollsV1/Reference/human001_reconciled_1750mm.xml",
    baseline + "HUMAN-005/Human005Profile.json",
]


def git(*args):
    return check_output(["git", "-C", str(repo), *args])


names = git("ls-tree", "-rz", "--name-only", pin, "--", *paths).decode().strip("\0").split("\0")
assert all(path in names for path in paths[1:])
manifest = {}
for name in names:
    raw = git("show", f"{pin}:{name}")
    output = destination / name
    output.parent.mkdir(parents=True, exist_ok=True)
    if output.exists():
        assert output.read_bytes() == raw, name
    else:
        output.write_bytes(raw)
    manifest[name] = {
        "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest(),
        "gitBlob": git("rev-parse", f"{pin}:{name}").decode().strip(),
    }
(destination / "IMPORT-PROVENANCE.json").write_text(
    json.dumps({"ref": "origin/main", "commit": pin, "files": manifest}, indent=2) + "\n", encoding="utf-8")
print(f"Imported and verified {len(names)} original blobs")
