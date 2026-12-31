"""Verify frozen builds, original imports, and the measured HUMAN-006 verdicts."""
from hashlib import file_digest
import json
from pathlib import Path

root = Path("Tools/HUMAN-006")
runs = root / "Runs"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def digest(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


research = root / "Research"
imports = read(research / "IMPORT-PROVENANCE.json")
for name, metadata in imports["files"].items():
    assert digest(research / name) == metadata["sha256"], name
reference = read(Path("Tools/HUMAN-005/Final/Runs/VERIFICATION.json"))
frozen = {name: build["files"] for name, build in reference["frozenBuilds"].items()}
frozen.update(reference["newBuildHashes"])
for name, files in frozen.items():
    for relative, expected in files.items():
        assert digest(Path("Builds") / name / relative) == expected, (name, relative)
assert digest(Path("ProjectSettings/DynamicsManager.asset")) == "03fb1fdbeefbd287eb4f880e96821b142bd53b542175a35246c3c7e07cb1a439"
pins = read(Path("Assets/HUMAN-006/Reference/PR17-passive-reference.json"))
assert digest(Path("Assets/HUMAN-005/Human005Profile.json")) == pins["profileSha256"]
assert digest(Path("Assets/RagdollsV1/Reference/human001_reconciled_1750mm.xml")) == pins["anatomySha256"]

quiet = {}
for duration, editor in ((10,"editor-quiet10-r4"),(30,"editor-quiet30-r1"),(60,"editor-quiet60-r1")):
    pair = (runs / editor / "H6-007-editor.json",runs / "chrome-quiet-r1" / f"quiet-{duration}.json")
    for name, source in zip(("Editor","Chrome"),pair):
        row = read(source)
        assert row["passed"], source
        trial = row["trials"][0]
        assert trial["minMargin"]>0 and trial["peakWorkWindow"]<=1 and trial["maxPenetrationM"]<=.010
        assert trial["frames"][-1]["tick"]-trial["firstSupportTick"]==duration*120
        quiet[f"{name}-{duration}s"] = {"source":source.relative_to(runs).as_posix(),"samples":len(trial["frames"]),
            "minimumMarginM":trial["minMargin"],"maximumResidualJ":trial["peakWorkWindow"],
            "maximumPenetrationM":trial["maxPenetrationM"]}
negative = read(runs/"editor-negative-tgs-r1/H6-001-editor.json")
assert not negative["passed"] and "PGS" in negative["failure"]
assert read(runs/"editor-actuation-r5/H6-003-editor.json")["passed"]
assert read(runs/"editor-contact-r2/H6-005-editor.json")["passed"]
assert read(runs/"editor-transition-r1/H6-012-editor.json")["passed"]
weight = {}
for directory in sorted(runs.glob("editor-weight-r*")):
    source = directory/"H6-008-editor.json"
    if source.is_file():
        result = read(source)
        weight[directory.name] = {
            "fullGatePassed":result["passed"],
            "directions": [{"direction":t["direction"],"passed":t["passed"],
                "maxFootTravelM":t["maximumFootSlipM"],"maxWorkResidualJ":t["maximumResidualJ"],
                "leftLoad":t["meanLeftLoaded"],"leftReturn":t["meanLeftReturned"],
                "abort":t["abort"]} for t in result["trials"]],
        }

builds = {}
for name in ("HUMAN006Passive","HUMAN006Modes"):
    folder=Path("Builds")/name
    builds[name]={p.relative_to(folder).as_posix():digest(p) for p in sorted(folder.rglob("*")) if p.is_file()}
(runs/"VERIFICATION.json").write_text(json.dumps({
    "originalResearchBlobs":len(imports["files"]),"frozenFileHashesMatched":sum(len(f) for f in frozen.values()),
    "restoredPhysicsManagerSha256":digest(Path("ProjectSettings/DynamicsManager.asset")),
    "frozenBuilds":frozen,"newBuilds":builds,"quietStanding":quiet,"weightTransfer":weight,
    "cloudUSD":0.0
},indent=2)+"\n",encoding="utf-8")
print(f"{sum(len(f) for f in frozen.values())} frozen files and {len(imports['files'])} original imports verified")
