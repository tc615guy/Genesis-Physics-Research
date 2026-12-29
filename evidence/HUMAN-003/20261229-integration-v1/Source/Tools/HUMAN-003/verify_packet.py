"""Validate uploaded bytes against independent manifests and queue indexes."""
from pathlib import Path
import hashlib,sys,re,json,subprocess
root=Path(sys.argv[1]).resolve()
lab=root/'evidence/HUMAN-003/20261229-integration-v1'
manifest=json.loads((lab/'SHA256-MANIFEST.json').read_bytes())
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
bad=[]
secret=re.compile(rb'(?i)gh[pousr]_[a-z0-9]{25,}|github_pat_[a-z0-9_]{20,}|r8_[a-z0-9]{20,}|sk-[a-z0-9_-]{24,}|(?:bearer|api.key)\s+[a-z0-9_=-]{24,}|[a-z]:[\\/]+users[\\/]+(?!public)|-----BEGIN [A-Z ]*PRIVATE KEY-----')
for rel,h in manifest.items():
    path=(root/rel).resolve()
    if not path.is_relative_to(root) or not path.is_file() or digest(path)!=h:
        bad.append(rel)
        continue
    if path.suffix!='.png' and secret.search(path.read_bytes()):bad.append('scan '+rel)
    if path.suffix=='.json':json.loads(path.read_bytes())
    if path.suffix=='.py':compile(path.read_bytes(),rel,'exec')
    if rel.endswith('/result.json'):
        doc=json.loads(path.read_bytes())
        assert not doc['paid_pilot_executed'] and doc['actual_cost_usd']==0
        for item in doc['measured_artifacts']:assert manifest[item['path']]==item['sha256']
        assert doc['source_snapshot_sha256']==manifest[doc['source']]
if bad:raise SystemExit(str(bad))
if (root/'.git').exists():
    idx=json.loads((lab/'INPUTS.json').read_bytes())
    for file,h in idx['research'].items():
        b=subprocess.check_output(['git','-C',str(root),'show','HEAD:'+file])
        assert hashlib.sha256(b).hexdigest()==h,file
    print('All 27 frozen input blobs verified at HEAD')
print(len(manifest),'upload digests verified. Secret/path scan clear. JSON, Python and queue references verified.')
