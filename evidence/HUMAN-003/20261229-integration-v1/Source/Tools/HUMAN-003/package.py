"""Prepare a new immutable, vetted research packet. No git write or upload."""
import difflib,json,hashlib,re,sys,shutil,platform
from pathlib import Path
from datetime import datetime,timezone
here=Path(__file__).resolve().parent
root=here.parents[1]
src=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]).resolve()
out.mkdir(exist_ok=False,parents=True)
ids=['EXP-HUMAN-003-B0-001','EXP-HUMAN-003-MESH-001','EXP-HUMAN-002E-STUDY-001']
evidence=[out/'evidence'/eid/'20261229-local-v1' for eid in ids]
lab=out/'evidence/HUMAN-003/20261229-integration-v1'
queues=[out/'research/queue/results'/eid for eid in ids]
def rel(p):return p.relative_to(out).as_posix()
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def put(p,b):
    p.parent.mkdir(exist_ok=True,parents=True)
    if isinstance(b,str):b=b.encode()
    with p.open('xb') as f:f.write(b)
    if p.read_bytes()!=b:raise IOError(p)
def dump(p,d):put(p,json.dumps(d,indent=2,ensure_ascii=False,allow_nan=False)+'\n')
def cp(s,p):
    put(p,s.read_bytes())
    assert sha(p)==sha(s)
def files(folder):
    return sorted(p for p in folder.rglob('*') if p.is_file())
for d in [*evidence,lab,*queues]: put(d/'.gitattributes','** -text\n')
for p in here.glob('*.md'):
    if p.name in ['EXECUTION.md','LAUNCH.md','HUMAN-002E.md']:cp(p,lab/p.name)
for p in list(here.glob('*'))+list((here/'.mj-local').glob('package*.json')):
    if p.is_file() and (p.suffix in ('.py','.mjs','.cjs','.ps1','.json') or p.name in ('Containerfile','requirements-linux.txt')):
        cp(p,lab/'Source'/p.relative_to(root))
for name in ['asset_jobs.json','cloud_jobs.py']:
    cp(here.parent/'ContentPipeline'/name,lab/'Source/Tools/ContentPipeline'/name)
for p in files(root/'Assets/HUMAN-003')+[root/'Assets/HUMAN-003.meta',root/'ProjectSettings/ProjectVersion.txt',root/'Packages/manifest.json']:
    cp(p,lab/'Source'/p.relative_to(root))
game=root/'Assets/Scripts/RagdollsBootstrap.cs'
old=here/'Baseline/RagdollsBootstrap.cs'
name=game.relative_to(root).as_posix()
patch=''.join(difflib.unified_diff(old.read_text().splitlines(True),game.read_text().splitlines(True),'a/'+name,'b/'+name,n=2))
put(lab/'bootstrap.patch',patch)
cp(src/'INPUTS.json',lab/'INPUTS.json')
cp(here/'Runs/inputs-audit.json',lab/'inputs-audit.json')
cp(here/'Runs/linux-wheel-check.json',evidence[0]/'linux-wheel-check.json')
review=json.loads((src/'INPUTS.json').read_bytes())
redacted={}
def derivative(original,new,data,why):
    put(new,data)
    redacted[rel(new)]={'original_sha256':sha(original),'reason':why}
for p in files(here/'Runs'):
    sub=p.relative_to(here/'Runs')
    folder=sub.parts[0]
    if len(sub.parts)==1:continue
    if folder.startswith(('build-','chrome-','editor-','validation-')):base=lab
    elif folder.startswith('blender-'):base=evidence[1]
    elif folder.startswith('e0-'):base=evidence[2]
    else:base=evidence[0]
    if p.name in ['mesh-original-dry.json','mesh-plan.json','pipeline-dry.txt','mesh-prompt-dry.json']:base=evidence[1]
    new=base/sub
    if p.suffix=='.log':
        markers=('H3 LAB ','H3 BUILD ','Total compressed size ','Exiting batchmode','Built from ','Exiting Unity','[ExitDontLaunchBugReporter]')
        lines=[l for l in p.read_text(encoding='utf8',errors='replace').splitlines() if l.startswith(markers)]
        derivative(p,new.with_suffix('.filtered.txt'),'\n'.join(lines)+'\n','Unity version, completion and lab markers only. Licensing and machine paths omitted.')
    elif folder=='warp-original-r1':
        doc=json.loads(p.read_bytes())
        for run in doc['runs']:
            run['message']=run['message'].replace(str(root),'[UNITY_ROOT]')
        derivative(p,new.with_suffix('.redacted.json'),json.dumps(doc,indent=2),'Original exception source paths made relative')
    elif p.suffix in ['.json','.txt','.csv','.xml','.mjs','.py','.png'] or p.name=='Containerfile':
        cp(p,new)
    else:raise ValueError(sub)
cp(here/'blender-r1.log',evidence[1]/'blender-r1/blender-output.txt')
dump(lab/'DERIVATIVES.json',redacted)
dump(lab/'build-sha256.json',{p.relative_to(root/'Builds/HUMAN003').as_posix():sha(p) for p in files(root/'Builds/HUMAN003')})
dump(lab/'PROVENANCE.json',{
 'protocol_commit':review['revision'],'historical_review_head':review['pr6_head'],'unity_source_commit':None,
 'workspace':'non-git Unity project. Exact delivered sources in Source. r1 lab display preceded transparency and center-profile changes. No original r1 UI snapshot was retained.',
 'blender':'4.5.4 LTS b3efe983cc58','unity':'6000.7.1f1','platform':platform.platform(),
 'graphics':'AMD Radeon 860M, no CUDA. Headless Chrome requested SwiftShader.',
 'python':sys.version,'credits_spent_usd':0,'paid_execution_authorized':False,
 'local_source_sha256':{rel(p):sha(p) for p in files(lab/'Source')},
 'manual_checks':['Worker image, external termination, actual GPU, VRAM, billing and provider quotes remain unverified',
                  'Missing production mesh, rig, PBR and anatomical review','No trained policy or Unity transfer','No iPhone timing or biological calibration']})
stamp=datetime.now(timezone.utc).isoformat()
def utc(path):return datetime.fromtimestamp(path.stat().st_mtime,timezone.utc).isoformat()
for i,eid in enumerate(ids):
    paths=files(evidence[i])
    snapshot=lab/'Source/Tools/HUMAN-003'/['warp_candidate.py','mesh_qa.py','locomotion_e0.mjs'][i]
    cmd=[['run_originals.py','audit_original.py','compat_probe.py','warp_candidate.py','repeat_cpu.py','refinement.py','check_ptx.py','preflight.py'],
         ['run_originals.py','preflight.py','mesh_qa.py','qa_fixtures.py','pilot_guards.py'],['locomotion_e0.mjs']][i]
    record={'experiment_id':eid,'request_sha256':review['research']['research/queue/requests/'+eid+'.json'],
        'issue':7+i,'protocol_commit':review['revision'],'evidence_prepared_utc':stamp,
        'executed_at_iso':[json.loads((here/'Runs/candidate-r5/h3_b0_report.json').read_bytes())['started'],
             utc(here/'Runs/blender-r1/tests.json'),json.loads((here/'Runs/e0-r2/feasibility.json').read_bytes())['started']][i],
        'time_basis':'Local run start for B0 and E0. Fixture results last-write time for mesh.',
        'scope':['Local B0 readiness and diagnostics only','Single mesh plan and Blender fixtures only','Local CPU feasibility only'][i],
        'status':['BLOCKED','BLOCKED','INCONCLUSIVE'][i],'paid_pilot_executed':False,'actual_cost_usd':0,
        'environment':{'unity_version':'6000.7.1f1 (separate lab)','platform':'local CPU','browser_if_webgl':'Chrome 159.0.8154.113 only for separate lab','os':platform.platform()},
        'source_snapshot_sha256':sha(snapshot),'source':rel(snapshot),'methods':{k:sha(snapshot.parent/k) for k in cmd},
        'lab_source_snapshot_sha256':sha(lab/'Source/Assets/HUMAN-003/Human003Lab.cs'),
        'execution_report':rel(lab/'EXECUTION.md'),'lab_evidence':rel(lab),
        'measured_artifacts':[{'path':rel(p),'sha256':sha(p)} for p in paths if p.suffix in ['.csv','.json','.xml','.txt'] and 'build-context' not in p.parts],
        'deviations_or_missing_measurements':[
        ['No GPU execution, peak VRAM or invoice','Independent candidate only. Frozen JIT failed. CPU convergence, work, energy and relaxation failed.','Supplementary 480 Hz and 64 iteration results are separate.'],
        ['No provider submission, generated GLB, bill, approved model version, anatomy, rig or texture verification','QA fixtures only. Real asset remains unaccepted.'],
        ['MuJoCo WASM CPU smoke only. Stature mismatch, one invalid timeline and quiet standing failure.','No MJX training, Unity inference or transfer measurements.']][i]}
    dump(queues[i]/'result.json',record)
manifest={rel(p):sha(p) for p in files(out)}
dump(lab/'SHA256-MANIFEST.json',manifest)
print(len(manifest),'manifest entries',sum(p.stat().st_size for p in files(out)),'bytes')
