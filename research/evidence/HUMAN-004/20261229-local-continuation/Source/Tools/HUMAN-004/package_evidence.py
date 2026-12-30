"""Collect the local continuation packet and verify its byte-level manifest."""
import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

episode = "evidence/HUMAN-004/20261229-local-continuation"
protocol = "ac15370e2ba1b703d6ccf40cd0c17ce1b79ac431"
root = Path(__file__).resolve().parents[2]
base = root/"Tools/HUMAN-004"

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def verify(checkout):
    dest = checkout/episode
    hashes = json.loads((dest/"SHA256-MANIFEST.json").read_bytes())
    assert set(hashes) == {p.relative_to(dest).as_posix() for p in dest.rglob("*")
                          if p.is_file() and p.name!="SHA256-MANIFEST.json"}
    for path, digest in hashes.items():
        assert sha(dest/path)==digest,path
    for path, digest in json.loads((dest/"INPUTS.json").read_bytes())["protocol_inputs"].items():
        if (checkout/".git").exists():
            data = subprocess.check_output(["git","-C",str(checkout),"show",protocol+":"+path])
            assert hashlib.sha256(data).hexdigest()==digest,path
    print(f"{len(hashes)} evidence hashes verified")

def stage(checkout):
    dest = checkout/episode
    dest.mkdir(parents=True, exist_ok=False)
    (dest/".gitattributes").write_bytes(b"** -text\n")
    source_hashes = {}
    def copy(source, path):
        upload = dest/path
        upload.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(source,upload)
        assert sha(source)==sha(upload)
    for file in (root/"Assets/HUMAN-004").rglob("*"):
        if file.is_file():
            copy(file,Path("Source")/file.relative_to(root))
    for name in ["Assets/HUMAN-004.meta","Assets/HUMAN-003/SurfaceModel.cs","Assets/HUMAN-003/Displacement.shader",
                 "Assets/HUMAN-003/Displacement.shader.meta","Tools/HUMAN-003/warp_candidate_r6.py",
                 "Tools/HUMAN-003/verify_r6.py","Tools/HUMAN-004/browser.cjs","Tools/HUMAN-004/verify.py",
                 "Tools/HUMAN-004/package_evidence.py"]:
        copy(root/name,Path("Source")/name)
    bootstrap = root/"Assets/Scripts/RagdollsBootstrap.cs"
    assert b"if (Object.FindAnyObjectByType<Human004Lab>() != null) return;" in bootstrap.read_bytes()
    for name in ["REPORT.md","validation.json","v1-v9.txt","repeat.json"]:
        copy(base/name,Path(name))
    for folder in ["editor-r2","editor-fresh","chrome-fresh"]:
        for file in (base/folder).glob("*"):
            if file.suffix in [".json",".png"]:
                copy(file,Path("Unity")/folder/file.name)
    for folder in ["candidate-r6-cpu","candidate-r6-repeat"]:
        for file in (root/"Tools/HUMAN-003/Runs"/folder).glob("*"):
            if file.suffix in [".csv",".json"]:
                copy(file,Path("CPU")/folder/file.name)
    imported=root/"Genesis/ac15370e2ba1"
    for prefix in ["research/HUMAN-003","research/HUMAN-004","research/queue"]:
        for file in (imported/prefix).rglob("*"):
            if file.is_file():
                source_hashes[file.relative_to(imported).as_posix()]=sha(file)
    (dest/"INPUTS.json").write_text(json.dumps({"protocol_commit":protocol,"protocol_inputs":source_hashes},indent=2),encoding="utf8")
    hashes = {p.relative_to(dest).as_posix(): sha(p) for p in sorted(dest.rglob("*")) if p.is_file()}
    (dest/"SHA256-MANIFEST.json").write_text(json.dumps(hashes,indent=2),encoding="utf8")
    verify(checkout)

if __name__ == "__main__":
    checkout=Path(sys.argv[2]).resolve()
    {"stage":stage,"verify":verify}[sys.argv[1]](checkout)
