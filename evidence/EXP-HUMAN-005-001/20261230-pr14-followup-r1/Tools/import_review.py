"""Import immutable GENESIS review inputs and run the diagnostic against PR #14."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys

REVISION = "26883f27d2c344c4029b1b2fbe91b6f90b561001"
ROOT = Path(__file__).resolve().parents[3]
PR14 = "research/evidence/EXP-HUMAN-005-001/20261230-passive-ab-r1"
REVIEW = ROOT / "Genesis" / REVISION[:12]
INPUTS = [
    "research/queue/reviews/PR14-INDEPENDENT-REVIEW.md",
    "research/queue/reviews/PR14-INDEPENDENT-REVIEW.json",
    "research/queue/EXPERIMENT-QUEUE.json",
    "research/HUMAN-005/diagnose_pr14_energy_pendulum.py",
    "research/HUMAN-005/pr14_diagnostic_results.json",
    "research/HUMAN-005/HUMAN-005-VV-PROTOCOL.json",
    "research/HUMAN-005/run_human005_validation.py",
    "research/HUMAN-005/external/stanfordnmbl/silder2007_csv/silder2007_knee.csv",
    f"{PR14}/Source/Assets/HUMAN-005/Human005Profile.json",
    f"{PR14}/Runs/unity-editor-r6/fixtures.json",
    f"{PR14}/SHA256-MANIFEST.json",
    f"{PR14}/WEBGL-SHA256.json",
    f"{PR14}/PLAYABLE-BASELINE-SHA256.json",
]
parser = argparse.ArgumentParser()
parser.add_argument("repo", type=Path)
parser.add_argument("run", type=Path)
args = parser.parse_args()

def digest(data):
    return hashlib.sha256(data).hexdigest()

manifest = {}
for name in INPUTS:
    data = subprocess.check_output(["git", "-C", str(args.repo), "show", f"{REVISION}:{name}"])
    target = REVIEW / name
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        assert target.read_bytes() == data, target
    else:
        target.write_bytes(data)
    manifest[name] = digest(data)
(REVIEW / "INPUTS.json").write_text(json.dumps({"revision": REVISION, "sha256": manifest}, indent=2)+"\n", encoding="utf-8")

for output_name, folder in (
    ("PLAYABLE-BASELINE-SHA256.json", "RagdollsV1Passive"),
    ("WEBGL-SHA256.json", "HUMAN005"),
):
    original = json.loads((REVIEW / PR14 / output_name).read_bytes())
    directory = ROOT / "Builds" / folder
    actual = {p.relative_to(directory).as_posix(): digest(p.read_bytes()) for p in directory.rglob("*") if p.is_file()}
    assert actual == original, folder
    print(f"{folder}: {len(original)} archived build files matched")
print(f"{len(INPUTS)} pinned review blobs imported")

run = args.run.resolve()
run.mkdir(parents=True, exist_ok=False)
for name in [
    "research/HUMAN-005/diagnose_pr14_energy_pendulum.py",
    f"{PR14}/Source/Assets/HUMAN-005/Human005Profile.json",
    f"{PR14}/Runs/unity-editor-r6/fixtures.json",
]:
    output = run / name
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes((REVIEW / name).read_bytes())
diagnostic = run / "research/HUMAN-005/diagnose_pr14_energy_pendulum.py"
result = subprocess.run([sys.executable, "-B", str(diagnostic)], capture_output=True, check=True)
(run / "diagnostic.log.txt").write_bytes(result.stdout)
a = json.loads((REVIEW / "research/HUMAN-005/pr14_diagnostic_results.json").read_bytes())
b = json.loads((run / "research/HUMAN-005/pr14_diagnostic_results.json").read_bytes())
print(f"Independent diagnostic result semantically identical: {a == b}")
