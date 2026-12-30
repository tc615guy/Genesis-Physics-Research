"""Stage the immutable HUMAN-005 evidence and verify original, local and published hashes."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess

parser=argparse.ArgumentParser()
parser.add_argument("action",choices=("stage","verify"))
parser.add_argument("repo",type=Path)
args=parser.parse_args()
root=Path(__file__).resolve().parents[2]
repo=args.repo.resolve()
tools=root/"Tools/HUMAN-005"
inputs=root/"Genesis/f166d44b478f"
dest=repo/"evidence/EXP-HUMAN-005-001/20261230-passive-ab-r1"

def digest(data):return hashlib.sha256(data).hexdigest()
def file_hash(path):return digest(path.read_bytes())

def manifest(folder):
    return {p.relative_to(folder).as_posix():file_hash(p) for p in sorted(folder.rglob("*")) if p.is_file()}

def manifest_without_self():
    return {k:v for k,v in manifest(dest).items() if k!="SHA256-MANIFEST.json"}

def verify():
    imported=json.loads((dest/"INPUTS.json").read_bytes())
    for name,expected in imported["sha256"].items():
        data=subprocess.check_output(["git","-C",str(repo),"show",imported["revision"]+":"+name])
        assert digest(data)==expected,name
    actual=manifest_without_self()
    assert actual==json.loads((dest/"SHA256-MANIFEST.json").read_bytes())
    print(f"{len(actual)} evidence hashes and {len(imported['sha256'])} original Git blobs verified")

def copy(src,relative):
    target=dest/relative
    target.parent.mkdir(exist_ok=True,parents=True)
    shutil.copyfile(src,target)
    assert file_hash(src)==file_hash(target)

if args.action=="verify":
    verify()
    raise SystemExit

dest.mkdir(parents=True,exist_ok=False)
(dest/".gitattributes").write_bytes(b"** -text\n")
copy(inputs/"INPUTS.json",Path("INPUTS.json"))
for directory in ["Assets/HUMAN-005","Assets/WebGLTemplates/Human005","Assets/RagdollsV1","Assets/WebGLTemplates/RagdollsV1"]:
    found=root/directory
    for file in found.rglob("*"):
        if file.is_file():
            copy(file,Path("Source")/file.relative_to(root))
    meta=found.with_suffix(".meta")
    if meta.exists():
        copy(meta,Path("Source")/meta.relative_to(root))
for rel in ["Assets/Scripts/RagdollsBootstrap.cs","Assets/Scripts/WorldRoomManager.cs","Assets/HUMAN-003/SurfaceModel.cs",
            "Assets/HUMAN-003/Displacement.shader","Assets/HUMAN-003/Displacement.shader.meta"]:
    copy(root/rel,Path("Source")/rel)
for file in tools.iterdir():
    if file.is_file() and file.name not in ("ISSUE.md","PR.md"):
        folder=Path("Tools") if file.suffix in (".py",".cjs",".ps1") else Path(".")
        copy(file,folder/file.name)
for file in (tools/"Runs").rglob("*"):
    if not file.is_file():continue
    relative=Path("Runs")/file.relative_to(tools/"Runs")
    if file.suffix in (".json",".csv",".png",".txt"):
        copy(file,relative)
    elif file.suffix==".log":
        lines=file.read_text(encoding="utf8",errors="replace").splitlines()
        keep=[line for line in lines if "error CS" in line or "HUMAN-005 WEB" in line
              or "InvalidOperationException" in line or "Exiting batchmode" in line]
        target=dest/relative.with_suffix(".filtered.txt")
        target.parent.mkdir(exist_ok=True,parents=True)
        target.write_text("\n".join(keep)+f"\nOriginal SHA-256 {file_hash(file)}\n",encoding="utf8")

def write(name,value):
    (dest/name).write_text(json.dumps(value,indent=2)+"\n",encoding="utf8")

write("WEBGL-SHA256.json",manifest(root/"Builds/HUMAN005"))
write("PLAYABLE-BASELINE-SHA256.json",manifest(root/"Builds/RagdollsV1Passive"))
write("SHA256-MANIFEST.json",manifest_without_self())
verify()
