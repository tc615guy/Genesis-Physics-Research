"""Stage and verify a new immutable evidence path with no secrets or build binaries."""
import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

work=Path(__file__).resolve().parents[2]
repo=Path(sys.argv[2]).resolve()
dest=repo/"evidence/RAGDOLLS-V1/20261229-playable-candidate"
revision_inputs=work/"Genesis/fef5bb504db6/INPUTS.json"
def sha(data):return hashlib.sha256(data).hexdigest()
def localhash(path):return sha(path.read_bytes())
def entries():
    return {p.relative_to(dest).as_posix():localhash(p) for p in sorted(dest.rglob("*"))
            if p.is_file() and p.name!="SHA256-MANIFEST.json"}
def verify():
    expected=json.loads((dest/"SHA256-MANIFEST.json").read_bytes())
    assert entries()==expected
    orig=json.loads((dest/"Inputs/INPUTS.json").read_bytes())
    for path,hash_ in orig["sha256"].items():
        data=subprocess.check_output(["git","-C",str(repo),"show",orig["revision"]+":"+path])
        assert sha(data)==hash_,path
    print(len(expected),"new evidence hashes and",len(orig["sha256"]),"original Git blobs verified")
if sys.argv[1]=="verify":
    verify()
    raise SystemExit
dest.mkdir(parents=True,exist_ok=False)
def copy(source,name):
    path=dest/name
    path.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(source,path)
    assert localhash(source)==localhash(path)
(dest/".gitattributes").write_bytes(b"** -text\n")
copy(revision_inputs,Path("Inputs/INPUTS.json"))
for rel in ["Assets/RagdollsV1","Assets/WebGLTemplates/RagdollsV1"]:
    folder=work/rel
    for p in folder.rglob("*"):
        if p.is_file():copy(p,Path("Source")/p.relative_to(work))
for rel in ["Assets/RagdollsV1.meta","Assets/WebGLTemplates/RagdollsV1.meta",
            "Assets/Scripts/RagdollsBootstrap.cs","Assets/Scripts/WorldRoomManager.cs",
            "Assets/HUMAN-003/SurfaceModel.cs","Assets/HUMAN-003/Displacement.shader",
            "Assets/HUMAN-003/Displacement.shader.meta","Tools/HUMAN-003/candidate_r7_cpu.py"]:
    copy(work/rel,Path("Source")/rel)
tools=work/"Tools/RagdollsV1"
for p in tools.glob("*"):
    if p.is_file() and p.name!="PR.md":
        copy(p,Path("Tools")/p.name if p.suffix in [".ps1",".py",".cjs"] else Path(p.name))
for p in (tools/"Mesh").rglob("*"):
    if p.is_file():copy(p,Path("Mesh")/p.name)
for p in (tools/"Runs").rglob("*"):
    if p.is_file() and p.suffix in [".csv",".png",".json"]:
        copy(p,Path("Runs")/p.relative_to(tools/"Runs"))
    if p.suffix==".log":
        keep=[line for line in p.read_text(encoding="utf8",errors="replace").splitlines()
              if "error CS" in line or "V1 WEB" in line or "Plugin 'Telemetry.jslib'" in line
              or "NullReferenceException" in line or "Exiting batchmode" in line]
        target=dest/"Runs"/p.relative_to(tools/"Runs").with_suffix(".filtered.txt")
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_text("\n".join(keep)+f"\nOriginal SHA-256 {localhash(p)}\n",encoding="utf8")
build=work/"Builds/RagdollsV1"
build_hashes={p.relative_to(build).as_posix():{"sha256":localhash(p),"bytes":p.stat().st_size} for p in build.rglob("*") if p.is_file()}
(dest/"BUILD-SHA256.json").write_text(json.dumps(build_hashes,indent=2),encoding="utf8")
(dest/"SHA256-MANIFEST.json").write_text(json.dumps(entries(),indent=2),encoding="utf8")
verify()
