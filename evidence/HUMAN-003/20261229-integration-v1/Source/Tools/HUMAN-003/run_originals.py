"""Local original scripts only. No cloud client is invoked in execution mode."""
import hashlib, json, os, platform, subprocess, sys, time
from pathlib import Path
from datetime import datetime, timezone
here=Path(__file__).resolve().parent
src=Path(sys.argv[1]).resolve()
dest=Path(sys.argv[2]).resolve()
dest.mkdir(parents=True,exist_ok=False)
h3=src/'research/HUMAN-003'
h1=src/'research/HUMAN-001'
bench=h3/'runpod_h3_b0_deformable_bench.py'
metadata={'python':sys.version,'platform':platform.platform(),'start_utc':datetime.now(timezone.utc).isoformat(),'commands':[]}
def run(name,path,*args):
    cmd=[sys.executable,'-B',str(path),*args]
    start=time.perf_counter()
    p=subprocess.run(cmd,cwd=dest,capture_output=True,timeout=60,env={**os.environ,'PYTHONUTF8':'1','PYTHONDONTWRITEBYTECODE':'1'})
    (dest/name).write_bytes(p.stdout)
    if p.stderr: (dest/(name+'.stderr')).write_bytes(p.stderr)
    metadata['commands'].append({'file':name,'args':['python','-B',path.relative_to(src).as_posix(),*args],
        'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'exit':p.returncode,'elapsed_s':time.perf_counter()-start})
    print(name,p.returncode)
    return p.stdout
dry=run('dry.json',bench,'--dry-run')
ref=run('reference-stdout.json',bench,'--reference-only','--out','h3_b0_ref.json')
checks=run('validation.txt',h3/'validate_human003.py')
mesh=run('mesh-original-dry.json',h1/'replicate_single_human_job.py','--dry-run','--max-cost-usd','5.0')
(dest/'execution.json').write_text(json.dumps(metadata,indent=2),encoding='utf8')
assert all(c['exit']==0 for c in metadata['commands'])
assert json.loads(ref)==json.loads((dest/'h3_b0_ref.json').read_bytes())
assert json.loads(dry)['script_sha256']==json.loads(ref)['script_sha256']==hashlib.sha256(bench.read_bytes()).hexdigest()
print(checks.count(b'[PASS]'),'validation checks',json.loads(ref)['reference'])
