"""Create a lossless, independently verifiable HUMAN-006 evidence exchange."""
import argparse
import gzip
from hashlib import file_digest, sha256
import json
from pathlib import Path
import re
import shutil

parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
options = parser.parse_args()
output = options.output
local = Path("Tools/HUMAN-006")
output.mkdir(parents=True, exist_ok=False)
provenance = {}


def digest(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def copy(source, path, compress=False):
    target = output / path
    if compress:
        target = target.with_suffix(target.suffix + ".gz")
    target.parent.mkdir(parents=True, exist_ok=True)
    if compress:
        with source.open("rb") as original, target.open("wb") as archived:
            with gzip.GzipFile(filename="", mode="wb", fileobj=archived, compresslevel=4, mtime=0) as stream:
                shutil.copyfileobj(original, stream)
        with gzip.open(target, "rb") as decoded:
            assert file_digest(decoded, "sha256").hexdigest() == digest(source)
    else:
        shutil.copyfile(source, target)
        assert digest(source) == digest(target)
    provenance[target.relative_to(output).as_posix()] = {
        "originalPath": source.as_posix(), "originalBytes": source.stat().st_size,
        "originalSha256": digest(source), "artifactSha256": digest(target),
    }


source_files = [
    Path("Assets/RagdollsV1/Sandbox.cs"), Path("Assets/RagdollsV1/ReconciledBody.cs"),
    Path("Assets/HUMAN-005-Final/PassiveStability.cs"),
    Path("Assets/HUMAN-005-Followup/AnatomicalJointFrames.cs"),
    Path("Assets/HUMAN-005/ComparisonLab.cs"), Path("Assets/HUMAN-005/PassiveProfile.cs"),
    Path("Assets/HUMAN-005-ThrowProbe/ThrowDriver.cs"), Path("Assets/HUMAN-005-ThrowProbe/ThrowRecorder.cs"),
    Path("Assets/WebGLTemplates/Human006/index.html"),
]
source_files += [p for p in Path("Assets/HUMAN-006").rglob("*") if p.is_file()]
source_files += [p for p in local.glob("*") if p.suffix in (".cjs", ".py", ".ps1")]
for source in source_files:
    copy(source, Path("source") / source)
copy(local / "REPORT.md", Path("REPORT.md"))
for source in sorted((local / "Research").rglob("*")):
    if source.is_file():
        copy(source, source.relative_to(local))
log_records = {}
for source in sorted((local / "Runs").rglob("*")):
    if not source.is_file():
        continue
    relative = source.relative_to(local)
    if source.name == "unity.log":
        text = source.read_text(encoding="utf-8", errors="replace")
        log_records[relative.as_posix()] = {
            "sha256": digest(source), "bytes": source.stat().st_size,
            "markers": list(dict.fromkeys(line.strip() for line in text.splitlines()
                if re.search(r"(?:error CS\d{4}|H6-00[1-9] |HUMAN-006 WEB|Articulation cache size|"
                             r"IndexOutOfRangeException|Scripts have compiler errors)", line)))[:20],
            "note": "Raw Editor log retained locally. Export excludes license-client and workstation diagnostics.",
        }
        continue
    if source.suffix in (".dll", ".pdb", ".rsp") or source.parent.name.startswith("managed-compile"):
        continue
    copy(source, relative, source.suffix == ".json" and source.stat().st_size > 450_000)

(output / "EDITOR-LOG-PROVENANCE.json").write_text(json.dumps(log_records, indent=2) + "\n", encoding="utf-8")
(output / "FILE-PROVENANCE.json").write_text(json.dumps(provenance, indent=2) + "\n", encoding="utf-8")
(output / ".gitattributes").write_bytes(b"* -text\n")
manifest = {p.relative_to(output).as_posix(): digest(p) for p in sorted(output.rglob("*")) if p.is_file()}
(output / "SHA256-MANIFEST.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
print(f"Verified {len(manifest)} files ({sum(p.stat().st_size for p in output.rglob('*') if p.is_file())} bytes)")
