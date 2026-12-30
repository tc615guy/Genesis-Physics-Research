"""Copy additive follow-up evidence, verify pinned inputs and both frozen builds."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess

ROOT=Path(__file__).resolve().parents[3]
TOOL=Path(__file__).resolve().parent
INPUT=ROOT/"Genesis/26883f27d2c3"
ORIGINAL=INPUT/"research/evidence/EXP-HUMAN-005-001/20261230-passive-ab-r1"
parser=argparse.ArgumentParser()
parser.add_argument("action",choices=("stage","verify"))
parser.add_argument("repo",type=Path)
args=parser.parse_args()
repo=args.repo.resolve()
destination=repo/"evidence/EXP-HUMAN-005-001/20261230-pr14-followup-r1"

def digest(data):
    return hashlib.sha256(data).hexdigest()

def hashes(directory):
    return {p.relative_to(directory).as_posix():digest(p.read_bytes())
            for p in sorted(directory.rglob("*")) if p.is_file()}

def verify():
    inputs=json.loads((destination/"INPUTS.json").read_bytes())
    for rel,expected in inputs["sha256"].items():
        blob=subprocess.check_output(["git","-C",str(repo),"show",inputs["revision"]+":"+rel])
        assert digest(blob)==expected,rel
    entries=hashes(destination)
    del entries["SHA256-MANIFEST.json"]
    assert entries==json.loads((destination/"SHA256-MANIFEST.json").read_bytes())
    print(f"Verified {len(entries)} new evidence entries and {len(inputs['sha256'])} pinned inputs.")

def copy(source,relative):
    target=destination/relative
    target.parent.mkdir(exist_ok=True,parents=True)
    shutil.copyfile(source,target)
    assert digest(source.read_bytes())==digest(target.read_bytes()),relative

def write(name,value):
    (destination/name).write_text(json.dumps(value,indent=2)+"\n",encoding="utf-8")

if args.action=="verify":
    verify()
    raise SystemExit

frozen={}
for label,name in (("RagdollsV1Passive","PLAYABLE-BASELINE-SHA256.json"),("HUMAN005","WEBGL-SHA256.json")):
    files=hashes(ROOT/"Builds"/label)
    assert files==json.loads((ORIGINAL/name).read_bytes()),label
    frozen[label]=files

destination.mkdir(parents=True,exist_ok=False)
(destination/".gitattributes").write_bytes(b"** -text\n")
copy(INPUT/"INPUTS.json",Path("INPUTS.json"))
for rel in ["Assets/HUMAN-005-Followup","Assets/WebGLTemplates/Human005Followup"]:
    folder=ROOT/rel
    for file in sorted(folder.rglob("*")):
        if file.is_file():
            copy(file,Path("Source")/file.relative_to(ROOT))
    meta=folder.with_suffix(".meta")
    if meta.exists():
        copy(meta,Path("Source")/meta.relative_to(ROOT))

for file in TOOL.iterdir():
    if file.is_file() and file.name!="PR.md":
        category=Path("Tools") if file.suffix in (".py",".cjs",".csv") else Path(".")
        copy(file,category/file.name)

runs=TOOL/"Runs"
for file in runs.rglob("*"):
    if not file.is_file():
        continue
    rel=file.relative_to(runs)
    if rel.parts[0]=="import-r1" and len(rel.parts)>2 and file.name!="pr14_diagnostic_results.json":
        continue
    if file.suffix in (".json",".png",".txt"):
        copy(file,Path("Runs")/rel)
    if file.suffix==".log":
        selected=[line for line in file.read_text(encoding="utf-8",errors="replace").splitlines()
                  if "error CS" in line or "FOLLOWUP WEB" in line or "Exception" in line or "Exiting batchmode" in line]
        dest=destination/"Runs"/rel.with_suffix(".filtered.txt")
        dest.parent.mkdir(exist_ok=True,parents=True)
        dest.write_text("\n".join(selected)+f"\nOriginal SHA-256 {digest(file.read_bytes())}\n",encoding="utf-8")

write("FROZEN-BUILDS-SHA256.json",frozen)
write("FOLLOWUP-WEBGL-SHA256.json",hashes(ROOT/"Builds/HUMAN005Followup"))
write("SHA256-MANIFEST.json",hashes(destination))
verify()
