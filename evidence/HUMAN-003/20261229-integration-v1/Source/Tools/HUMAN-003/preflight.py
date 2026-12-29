"""Run offline guard and pipeline tests. Stage a minimal Docker build context."""
import hashlib, sys, json, os, subprocess, shutil, time, platform, importlib.metadata as md
from pathlib import Path
from unittest.mock import patch
from pilot_guards import check_quote,B0,MESH,validate_cuda,plan
here=Path(__file__).resolve().parent
src=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]).resolve()
out.mkdir(exist_ok=False,parents=True)
cases=[]
def case(name,expected,fn):
    try: fn(); actual=True
    except (KeyError,ValueError,ArithmeticError):actual=False
    cases.append({'test':name,'allowed':actual,'expected_allowed':expected})
    if actual!=expected:raise AssertionError(name)
for eid,cap in [(B0,'6'),(MESH,'5')]:
    for name,expected,approval,price,extras in [
        ('no approval',False,None,'1','0'),('cross-approval',False,MESH if eid==B0 else B0,'1','0'),
        ('exact ceiling',True,eid,cap,'0'),('extra fee',False,eid,cap,'0.01'),('negative',False,eid,'1','-1'),
        ('zero',False,eid,'0','0'),('non-finite',False,eid,'NaN','0'),('infinite',False,eid,'Infinity','0')]:
        case(eid+' '+name,expected,lambda:check_quote(eid,approval,price,extras,900))
case('unbounded termination',False,lambda:check_quote(B0,B0,'1','0',901))
with patch.dict(os.environ,{},clear=True):
    case('empty GPU worker environment',False,validate_cuda)
    now=int(time.time())
    os.environ.update(H3_REVIEWED_SHA256=hashlib.sha256((here/'warp_candidate.py').read_bytes()).hexdigest(),
        H3_EXTERNAL_TERMINATION_CONFIRMED='yes',H3_POD_CREATED_EPOCH=str(now),H3_AUTO_TERMINATE_EPOCH=str(now+900),
        H3_MAX_HOURLY_USD='1.00',H3_MAX_EXTRAS_USD='.01',H3_SINGLE_GPU='yes')
    case('otherwise complete without approval',False,validate_cuda)
    # Synthetic inputs exercise the pure guard only. No GPU or provider operation.
    os.environ.update(H3_OWNER_APPROVAL=B0)
    case('synthetic valid quote',True,validate_cuda)
    os.environ.update(H3_AUTO_TERMINATE_EPOCH=str(now+100))
    case('insufficient lifetime',False,validate_cuda)
    os.environ.update(H3_REVIEWED_SHA256='wrong')
    case('wrong code hash',False,validate_cuda)
context=out/'build-context'
context.mkdir()
for file in ['requirements-linux.txt','Containerfile','gpu_entry.py','warp_candidate.py','pilot_guards.py']:
    shutil.copyfile(here/file,context/file)
for rel in ['HUMAN-003/runpod_h3_b0_deformable_bench.py','HUMAN-003/validate_human003.py','HUMAN-003/HUMAN-003-SPEC.json','HUMAN-001/HUMAN-001-SPEC.v0.2.json']:
    dst=context/'research'/rel
    dst.parent.mkdir(exist_ok=True,parents=True)
    shutil.copyfile(src/'research'/rel,dst)
job=plan(src)
manifest=out/'mesh-plan.json'
manifest.write_text(json.dumps(job,indent=2))
def dry(file,*args):
    p=subprocess.run([sys.executable,'-B',str(file),*args],capture_output=True,env={**os.environ,'PYTHONUTF8':'1','PYTHONDONTWRITEBYTECODE':'1'},timeout=30,check=True)
    return p.stdout
minimal=dry(context/'research/HUMAN-003/validate_human003.py')
(out/'staged-validation.txt').write_bytes(minimal)
pipe=dry(here.parent/'ContentPipeline/cloud_jobs.py','replicate','--manifest',str(manifest))
(out/'pipeline-dry.txt').write_bytes(pipe)
original=dry(src/'research/HUMAN-001/replicate_single_human_job.py','--dry-run','--prompt',job['jobs'][0]['input']['prompt'],'--max-cost-usd','5.0')
(out/'mesh-prompt-dry.json').write_bytes(original)
assert len(job['jobs'])==1 and job['jobs'][0]['id']=='human003-reference'
assert json.JSONDecoder().raw_decode(pipe.decode())[0]==job['jobs']
assert json.loads(original)['inputs']['prompt']==job['jobs'][0]['input']['prompt']
outcome={'utc_epoch':time.time(),'guard_scenarios':cases,'staged_validation_pass_count':minimal.count(b'[PASS]'),
    'one_exterior_job':True,'live_pilot_approved':False,'cloud_api_calls':0,'actual_cost_usd':0,
    'key_names_present':{k:bool(os.getenv(k)) for k in ['RUNPOD_API_KEY','REPLICATE_API_TOKEN']},
    'linux_container_tested':False,'python':sys.version,'os':platform.platform(),
    'context_sha256':{x.relative_to(context).as_posix():hashlib.sha256(x.read_bytes()).hexdigest() for x in context.rglob('*') if x.is_file()}}
(out/'preflight.json').write_text(json.dumps(outcome,indent=2))
print(len(cases),'guard scenarios matched. One dry-run request. Staged tests:',outcome['staged_validation_pass_count'])
