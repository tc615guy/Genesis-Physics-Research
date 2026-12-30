"""Archive the local Unity evidence byte-for-byte (gzip only for raw JSON)."""
import argparse
import gzip
import hashlib
import json
import shutil
from pathlib import Path


def digest(p):
    with p.open("rb") as stream:
        return hashlib.file_digest(stream,"sha256").hexdigest()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    final=Path("Tools/HUMAN-005/Final")
    output=args.output
    output.mkdir(parents=True,exist_ok=False)
    source=[
        Path("Assets/RagdollsV1/Sandbox.cs"),
        Path("Assets/RagdollsV1/ReconciledBody.cs"),
        Path("Assets/RagdollsV1/Reference/human001_reconciled_1750mm.xml"),
        Path("Assets/HUMAN-005/ComparisonLab.cs"),
        Path("Assets/HUMAN-005/Human005Profile.json"),
        Path("Assets/HUMAN-005/PassiveProfile.cs"),
        Path("Assets/HUMAN-005-Followup/AnatomicalJointFrames.cs"),
        Path("Assets/HUMAN-005-Followup/FollowupLab.cs"),
        Path("Assets/HUMAN-005-Followup/InteractionStress.cs"),
        Path("Assets/Scripts/WorldRoomManager.cs"),
        Path("Assets/WebGLTemplates/Human005Final/index.html"),
        Path("ProjectSettings/DynamicsManager.asset"),
    ]
    source.extend(sorted(Path("Builds").glob("HUMAN005Final*/stability-rate.js")))
    for p in (Path("Assets/HUMAN-005-Final"),Path("Assets/HUMAN-005-ThrowProbe")):
        source.extend(x for x in p.rglob("*") if x.is_file())
    source.extend([final/"browser.cjs",final/"analyze.py",final/"verify.py",final/"prepare_preview.py",final/"build.ps1",final/"export.py"])
    originals={}
    def copy(p,rel,compress=False):
        dest=output/rel
        if compress:
            dest=dest.with_suffix(dest.suffix+".gz")
        dest.parent.mkdir(parents=True,exist_ok=True)
        if compress:
            with p.open("rb") as original,dest.open("wb") as raw:
                with gzip.GzipFile(filename="",fileobj=raw,mode="wb",mtime=0,compresslevel=4) as zipped:
                    shutil.copyfileobj(original,zipped)
        else:
            shutil.copyfile(p,dest)
        entry={"original":p.as_posix(),"originalSha256":digest(p),"archiveSha256":digest(dest),"originalBytes":p.stat().st_size}
        if compress:
            with gzip.open(dest,"rb") as decoded:
                assert hashlib.file_digest(decoded,"sha256").hexdigest()==entry["originalSha256"]
        else:
            assert entry["archiveSha256"]==entry["originalSha256"]
        originals[dest.relative_to(output).as_posix()]=entry
    for p in source:
        copy(p,Path("source")/p)
    copy(final/"REPORT.md",Path("REPORT.md"))
    for p in sorted((final/"Runs").rglob("*")):
        if not p.is_file() or "video" in p.relative_to(final).parts:
            continue
        if p.name=="unity.log":
            # Build log contains license-service and workstation paths.
            # Publish the execution marker and original SHA via build provenance.
            continue
        raw=p.suffix==".json" and p.stat().st_size>350_000 and not p.stem.endswith("browser")
        copy(p,p.relative_to(final),raw)
    prior=Path("Tools/HUMAN-005/ThrowProbe")
    copy(prior/"REPORT.md",Path("provenance/prior-throw-probe-report.md"))
    for directory,name in (("chrome-r2","B-ankle-240"),("chrome-video-r1","B-manual-ankle-240"),
                           ("chrome-r2","B-zero-elastic-ankle-480")):
        p=prior/"Runs"/directory/(name+".json")
        copy(p,Path("provenance/prior-throw-probe")/directory/p.name,True)
    (output/"SOURCE-AND-ARCHIVE-PROVENANCE.json").write_text(json.dumps(originals,indent=2)+"\n",encoding="utf-8")
    manifest={p.relative_to(output).as_posix():digest(p) for p in sorted(output.rglob("*")) if p.is_file()}
    (output/"SHA256-MANIFEST.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    assert all(digest(output/name)==value for name,value in manifest.items())
    print(f"Exported and verified {len(manifest)} files, {sum(p.stat().st_size for p in output.rglob('*') if p.is_file())} bytes")


if __name__=="__main__":
    main()
