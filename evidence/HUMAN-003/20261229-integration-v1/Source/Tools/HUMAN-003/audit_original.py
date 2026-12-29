"""Exercise frozen B0 kernels on CPU, without treating old self-reported status as acceptance."""
import json,sys,hashlib,traceback,os,platform,shutil,importlib.metadata,contextlib
from pathlib import Path
from datetime import datetime,timezone
from collections import Counter
from itertools import combinations
import numpy as np
dst=Path(sys.argv[2]).resolve()
dst.mkdir(parents=True,exist_ok=False)
sys.path.insert(0,str(Path(sys.argv[1]).resolve()/'research/HUMAN-003'))
import runpod_h3_b0_deformable_bench as b
audit={'started':datetime.now(timezone.utc).isoformat(),'device':'cpu','platform':platform.platform(),
       'python':sys.version,'numpy':np.__version__,'warp':importlib.metadata.version('warp-lang'),
       'original_sha256':b.sha256_file(b.__file__),'meshes':[],'runs':[]}
def save():
    (dst/'original-cpu.json').write_text(json.dumps(audit,indent=2,allow_nan=False))
for level in [(6,6,3),(10,10,5),(16,16,8)]:
    p,t,l=b.build_layered_hex_split_tets(*level,0.060,0.060,0.025)
    det=np.linalg.det(p[t[:,1:]]-p[t[:,0,None]])
    f=Counter(tuple(sorted(a)) for tet in t for a in combinations(tet,3))
    internal=sum(1 for a,n in f.items() if n==1 and not any(np.all(p[list(a),j]==u) for j in range(3) for u in [0,p[:,j].max()]))
    audit['meshes'].append(dict(res=level,nodes=len(p),tets=len(t),unmatched_interior_faces=internal,
        nonmanifold_faces=sum(n>2 for n in f.values()),degenerate=int((det==0).sum()),volume_m3=float(abs(det).sum()/6),
        layer_volume_equivalent_mm=[float(np.sum(abs(det[l==i]),dtype='float64')/6/.06**2*1000) for i in (0,1,2)],
        original_live_array_bytes_excluding_warp_jit_driver_scratch=68*len(p)+64*len(t)+12))
save()
import warp as wp
wp.init()
audit['cuda_device_count']=wp.get_cuda_device_count()
audit['wp_get_mempool_used_available']=hasattr(wp,'get_mempool_used')
for solver in ['warp_xpbd_snh','warp_implicit_damped_fem_snh']:
    try:
        r=b.run_warp_level(wp,'cpu',solver,(6,6,3),1/120,False)
        audit['runs'].append(json.loads(json.dumps(r),parse_constant=lambda x:str(x)))
    except Exception as exc:
        audit['runs'].append({'solver':solver,'exception':type(exc).__name__,'message':str(exc)})
        traceback.print_exc()
    save()
print(json.dumps(audit,indent=2))
