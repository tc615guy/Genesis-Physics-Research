"""Compare input hashes against original Git bytes. Does not rewrite any manifest."""
import subprocess,json,hashlib,sys,gzip
from pathlib import Path
root=Path(sys.argv[1]).resolve()
repo=Path(sys.argv[2]).resolve()
idx=json.loads((root/'INPUTS.json').read_bytes())
rev=idx['revision']
last=idx['pr6_head']
def sha(b): return hashlib.sha256(b).hexdigest()
def blobs(rev,where):
    tree=subprocess.check_output(['git','-C',str(repo),'ls-tree','-r',rev,where]).decode().splitlines()
    items={line.split('\t')[1]:line.split()[2] for line in tree if ' blob ' in line}
    git=subprocess.Popen(['git','-C',str(repo),'cat-file','--batch'],stdout=subprocess.PIPE,stdin=subprocess.PIPE)
    found={}
    for p,h in items.items():
        git.stdin.write((h+'\n').encode());git.stdin.flush()
        size=int(git.stdout.readline().split()[-1])
        found[p]=git.stdout.read(size)
        assert git.stdout.read(1)==b'\n'
    git.stdin.close()
    assert git.wait()==0
    return found
current=blobs(rev,'research')
for p,h in idx['research'].items():assert sha(current[p])==sha((root/p).read_bytes())==h,p
legacy=json.loads(current['research/MANIFEST-SHA256.json'])['files']
legacy_mismatch=[r['path'] for r in legacy if sha(current.get('research/'+r['path'],b''))!=r['sha256']]
prefix='evidence/HUMAN-002D/20261229-phased-editor-webgl-v1/'
source_manifest=json.loads((root/prefix/'SHA256-MANIFEST.json').read_bytes())
for p,h in idx['leading_experimental_baseline'].items():
    assert sha((root/p).read_bytes())==h
    if p in source_manifest: assert source_manifest[p]==h
subset={p[len('research/'):]:sha(b) for p,b in current.items() if p.startswith('research/'+prefix)}
raw=json.loads(current['research/'+prefix+'RAW-TRACE-SHA256.json'])
mismatch={p:[h,source_manifest.get(p)] for p,h in subset.items() if p in source_manifest and source_manifest[p]!=h}
raw_ok={}
for p in subset:
    if p.endswith('.json.gz'):
        h=sha(gzip.decompress(current['research/'+p]))
        raw_ok[p]=h==raw[p[len(prefix):]]
baseline=blobs(last,prefix+'Runs/20261229-phase4-v5')
baseline_check={}
for p,b in baseline.items():
    if p.endswith('.json.gz') or p.endswith('summary.json'):
        assert sha(b)==source_manifest[p]
        content=gzip.decompress(b) if p.endswith('.gz') else b
        file=Path(__file__).resolve().parent.parent/'HUMAN-002D'/'Runs'/'20261229-phase4-v5'/Path(p).name.removesuffix('.gz')
        assert sha(content)==sha(file.read_bytes())
        baseline_check[p]=sha(content)
out={'revision':rev,'verified_inputs':len(idx['research']),'previous_manifest_listed':len(legacy),'previous_manifest_mismatches':legacy_mismatch,
    'new_research_paths_outside_previous_manifest':len(set(current)-{'research/'+r['path'] for r in legacy}-{'research/MANIFEST-SHA256.json'}),
    'pr6_subset_files_in_new_main':len(subset),'subset_manifest_same_as_pr6':subset[prefix+'SHA256-MANIFEST.json']==idx['leading_experimental_baseline'][prefix+'SHA256-MANIFEST.json'],
    'pr6_subset_differences':mismatch,'pr6_subset_decompressed_checks':raw_ok,'pr6_baseline_original_sha256':baseline_check}
dest=Path(sys.argv[3])
with dest.open('x') as f:json.dump(out,f,indent=2)
print({k:len(v) if type(v)==dict else v for k,v in out.items()})
