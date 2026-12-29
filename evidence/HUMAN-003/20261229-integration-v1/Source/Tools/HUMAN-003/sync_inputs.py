"""Export unconverted research blobs. Never replace a mismatching local copy."""
from pathlib import Path
import hashlib, json, subprocess, sys
BASE = "1fe95c8b139c1e8490d06469f1c5481b461d59cd"
PR6 = "85fed111f22e46c19b6991fbe2930e424405589f"
ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / 'Genesis' / BASE[:12]
REPO = Path(sys.argv[1])
def git(*args):
    return subprocess.check_output(['git', '-C', str(REPO), *args])
def sha(b): return hashlib.sha256(b).hexdigest()
def copy(path, b):
    path.parent.mkdir(exist_ok=True, parents=True)
    if path.exists():
        if path.read_bytes() != b: raise ValueError(f'Version conflict {path}')
    else:
        with path.open('xb') as f: f.write(b)
    if sha(path.read_bytes()) != sha(b): raise ValueError(path)
paths = git('ls-tree','-r','--name-only',BASE,'research/HUMAN-003','research/HUMAN-002E','research/queue','research/EXPERIMENT-EXCHANGE.md','research/HUMAN-001/HUMAN-001-SPEC.v0.2.json','research/HUMAN-001/replicate_single_human_job.py','research/HUMAN-001/human001_blender_qa.py','research/MANIFEST-SHA256.json').decode().splitlines()
hashes = {}
for path in paths:
    b = git('show',BASE+':'+path)
    copy(DEST/path,b)
    hashes[path] = sha(b)
prefix = 'evidence/HUMAN-002D/20261229-phased-editor-webgl-v1/'
paths = git('ls-tree','-r','--name-only',PR6,prefix+'Snapshots/20261229-phase4-v5',prefix+'Runs/20261229-phase4-v5/summary.json',prefix+'SHA256-MANIFEST.json').decode().splitlines()
originals = {}
for path in paths:
    b = git('show',PR6+':'+path)
    copy(DEST/path,b)
    originals[path]=sha(b)
    local = ROOT/'Tools/HUMAN-002D'/path[len(prefix):]
    if 'MANIFEST' not in path and sha(local.read_bytes()) != sha(b): raise ValueError(path)
out={'revision':BASE,'research':hashes,'pr6_head':PR6,'leading_experimental_baseline':originals,'promote_phase5':False}
copy(DEST/'INPUTS.json',json.dumps(out,indent=2).encode())
print(len(hashes),'original research files and',len(originals),'PR6 baseline files verified.')
