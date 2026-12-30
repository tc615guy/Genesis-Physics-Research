"""Export original Git blobs to a revision-specific Unity input directory."""
import hashlib
import json
import subprocess
import sys
from pathlib import Path

revision = "fef5bb504db643341e7e2522a08f10ec3acac1ed"
repo = sys.argv[1]
root = Path(__file__).resolve().parents[2]
target = root/"Genesis"/revision[:12]
target.mkdir(exist_ok=False)
prefixes = ["research/HUMAN-002E", "research/HUMAN-003", "research/HUMAN-004", "research/queue"]
def git(*args):
    return subprocess.check_output(["git","-C",repo,*args])
paths = git("ls-tree","-r","--name-only",revision,*prefixes).decode().splitlines()
hashes = {}
for path in paths:
    data = git("show",revision+":"+path)
    out = target/path
    out.parent.mkdir(parents=True,exist_ok=True)
    out.write_bytes(data)
    hashes[path] = hashlib.sha256(data).hexdigest()
    assert hashlib.sha256(out.read_bytes()).hexdigest() == hashes[path]
(target/"INPUTS.json").write_text(json.dumps({"revision":revision,"sha256":hashes},indent=2),encoding="utf8")
print(len(hashes),"original research blobs verified")
