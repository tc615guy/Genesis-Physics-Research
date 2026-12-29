"""Offline by default. No RunPod provisioning. No approval is stored here."""
import argparse,hashlib,importlib.util,json,os,re,sys,time,urllib.request,urllib.parse
from decimal import Decimal
from pathlib import Path
B0='EXP-HUMAN-003-B0-001'
MESH='EXP-HUMAN-003-MESH-001'
MODEL='tencent/hunyuan-3d-3.6'
HERE=Path(__file__).resolve().parent
def require(ok,message):
    if not ok: raise ValueError(message)
def money(value):
    x=Decimal(str(value))
    require(x.is_finite() and x>=0,'Invalid cost')
    return x
def check_quote(experiment,approval,unit_price,extras,stop_seconds=None):
    require(experiment in (B0,MESH) and approval==experiment,'Explicit approval for this exact experiment is absent')
    price=money(unit_price)
    require(price>0,'Missing live quote')
    if experiment==B0:
        require(type(stop_seconds)==int and 0<stop_seconds<=900,'Missing 15 minute outer stop')
        # Budget for 20 minutes including setup, rounding and shutdown, plus all other charges.
        total=price*Decimal(1200)/3600+money(extras)
        require(total<=2,'RunPod ceiling exceeded')
    else:
        total=price+money(extras)
        require(total<=5,'Replicate ceiling exceeded')
    return total
def validate_cuda():
    e=os.environ
    require(e.get('H3_REVIEWED_SHA256')==hashlib.sha256((HERE/'warp_candidate.py').read_bytes()).hexdigest(),'Candidate revision unconfirmed')
    require(e.get('H3_EXTERNAL_TERMINATION_CONFIRMED')=='yes','External automatic termination unconfirmed')
    start=int(e['H3_POD_CREATED_EPOCH'])
    stop=int(e['H3_AUTO_TERMINATE_EPOCH'])
    require(start<=time.time() and stop-time.time()>=610,'Insufficient bounded lifetime for this attempt')
    check_quote(B0,e.get('H3_OWNER_APPROVAL'),e['H3_MAX_HOURLY_USD'],e['H3_MAX_EXTRAS_USD'],stop-start)
    require(e.get('H3_SINGLE_GPU')=='yes','One quoted GPU required')

def plan(root):
    jobs=json.loads((HERE.parent/'ContentPipeline/asset_jobs.json').read_bytes())['jobs']
    source=next(x for x in jobs if x['id']=='human-source')
    require(source['model']==MODEL and 'depends_on' not in source,'Unexpected pipeline')
    inputs={'enable_pbr':True,'generate_type':'Normal','face_count':40000,'prompt':(
      'One photorealistic adult male reference character, neutral expression, short hair, '
      'balanced natural proportions for a 1.75 metre 75 kg adult. Symmetrical A-pose, '
      'arms 35 degrees away from torso, elbows extended, open hands with separated fingers, '
      'head forward, feet flat parallel 20 cm apart, visible gaps at armpits and inner thighs. '
      'Close fitting opaque neutral grey athletic shirt and compression shorts, barefoot, '
      'realistic skin texture, single closed continuous shell ready for retopology and rigging. '
      'No loose accessories, no pedestal, no background geometry, no props or logos.')}
    request=root/'research/queue/requests'/f'{MESH}.json'
    return {'experiment':MESH,'request_sha256':hashlib.sha256(request.read_bytes()).hexdigest(),
            'jobs':[{'id':'human003-reference','model':MODEL,'input':inputs}],
            'max_cost_usd':5,'seed':None,'input_image_sha256':None,'authorized':False,
            'model_version':None,'postprocessing':'Local retopology, canonical rig, alignment and all eight gates. No auto-accept.'}
def module(name,path):
    spec=importlib.util.spec_from_file_location(name,path)
    m=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m
def generate_once(root,out,job,args):
    # Reachable only with a new explicit authorization, verified quote and live pinned model.
    check_quote(MESH,args.owner_approval,args.verified_usd,'0')
    require(args.pin_supported and args.rights_verified,'Need verified pinning and usage rights')
    require(re.fullmatch('[a-f0-9]{64}',args.version or ''),'Missing verified model hash')
    token=os.environ.get('REPLICATE_API_TOKEN','').strip()
    require(token,'Token unavailable')
    request=job['jobs'][0]
    legacy=module('legacy',root/'research/HUMAN-001/replicate_single_human_job.py')
    pipe=module('content',HERE.parent/'ContentPipeline/cloud_jobs.py')
    api='https://api.replicate.com/v1/'
    version=pipe.request_json(api+'models/'+MODEL+'/versions/'+args.version,token)
    require(version.get('id')==args.version,'Model version mismatch')
    props=version['openapi_schema']['components']['schemas']['Input']['properties']
    require(set(request['input']).issubset(props),'Model input changed')
    def record(state,**fields):
        doc={'status':state,'model':MODEL,'version':args.version,'input':request['input'],
             'seed':None,'input_image_sha256':None,'quoted_usd':args.verified_usd,'actual_billed_usd':None,
             'accepted':False,**fields}
        (out/(state+'.json')).write_text(json.dumps(doc,indent=2))
    # Immutable attempt marker. Ambiguous network failure must be reconciled manually.
    record('attempt')
    result=legacy.create_prediction(token,args.version,request['input'])
    pred=result['id']
    require(re.fullmatch('[a-zA-Z0-9_-]+',pred),'Invalid prediction ID')
    record('submitted',id=pred)
    deadline=time.monotonic()+900
    while result['status'] not in ('succeeded','failed','canceled','aborted'):
        require(time.monotonic()<deadline,'Stop polling. Reconcile the existing job before any retry.')
        time.sleep(4)
        result=pipe.request_json(api+'predictions/'+pred,token)
    record('finished',id=pred,outcome=result['status'],reported_version=result.get('version'))
    require(result['status']=='succeeded' and result.get('version')==args.version,'Prediction or version failed')
    urls=pipe.output_urls(result['output'])
    require(len(urls)==1,'Expected one GLB')
    url=urllib.parse.urlsplit(urls[0])
    require(url.scheme=='https' and (url.hostname=='replicate.delivery' or (url.hostname or '').endswith('.replicate.delivery')),'Review unexpected output host')
    with urllib.request.urlopen(urls[0],timeout=150) as response:
        data=response.read(256*1024**2+1)
    require(data[:4]==b'glTF' and len(data)<=256*1024**2 and int.from_bytes(data[8:12],'little')==len(data),'Invalid GLB')
    (out/'unverified.glb').write_bytes(data)
    record('quarantined',id=pred,asset_sha256=hashlib.sha256(data).hexdigest())

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('source_root',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('--submit-once',action='store_true')
    p.add_argument('--owner-approval')
    p.add_argument('--verified-usd')
    p.add_argument('--version')
    p.add_argument('--pin-supported',action='store_true')
    p.add_argument('--rights-verified',action='store_true')
    args=p.parse_args()
    job=plan(args.source_root)
    args.output.mkdir(parents=True,exist_ok=False)
    (args.output/'mesh-plan.json').write_text(json.dumps(job,indent=2))
    if args.submit_once: generate_once(args.source_root,args.output,job,args)
    else: print('DRY RUN. One mesh, no submission.')
