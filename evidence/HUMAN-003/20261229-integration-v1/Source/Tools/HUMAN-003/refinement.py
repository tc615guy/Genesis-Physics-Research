"""Supplementary CPU only. The JSON's 480 Hz level is absent from the launch plan."""
import sys,time,json,hashlib
from pathlib import Path
import warp_candidate as c
import warp as wp
src=Path(sys.argv[1])/'research/HUMAN-003'
sys.path.insert(0,str(src.resolve()))
import runpod_h3_b0_deformable_bench as b
out=Path(sys.argv[2])
out.mkdir(exist_ok=False)
assert b.sha256_file(b.__file__)=='b0c062c8a3b5c79d048fa4d9bdfe6785c4fd76b46083d026a4bf9131d30b8417'
wp.init()
report={'device':'cpu','started_epoch':time.time(),'source':b.sha256_file(c.__file__),'supplementary':True,'runs':[]}
base=json.loads((out.parent/'candidate-r5/h3_b0_report.json').read_bytes())
assert report['source']==base['script_sha256']
deadline=time.monotonic()+480
for solver in c.SOLVERS:
    for layered in [False,True]:
        r=c.level(b,solver,c.LEVELS[1],480,layered,'cpu',deadline,out/(solver+'-'+str(int(layered))+'.csv'),8)
        prev=next(k for k in base['runs'] if k['hz']==240 and k['solver']==solver and k['layered']==layered)
        r['peak_difference_240_relative_to_480']=abs(prev['peak_force_N']/r['peak_force_N']-1)
        report['runs'].append(r)
        b.atomic_write_json(str(out/'refinement.json'),report)
