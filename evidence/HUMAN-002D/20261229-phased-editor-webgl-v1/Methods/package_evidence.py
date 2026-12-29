"""Collect measured phase evidence without changing original data or acceptance logic."""
import csv,difflib,gzip,hashlib,io,json,math,re,shutil,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[2]
base=root/'Tools/HUMAN-002D'
repo=root.parent/'Genesis-Physics-Research'
out=root/'Tools/GitHubExchange/Human002DPayload'
evidence=out/'evidence/HUMAN-002D/20261229-phased-editor-webgl-v1'
sha=lambda data:hashlib.sha256(data).hexdigest()
def copy(src,dst):dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,dst);assert sha(src.read_bytes())==sha(dst.read_bytes())
def dump(path,value):path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(value,indent=2,allow_nan=False),encoding='utf-8')
def clean_log(src,dst):
    text=src.read_text(encoding='utf-8',errors='replace')
    text=re.sub(r'(?im)^.*(?:access.?token|Machine Id:|Session Id:|Correlation Id:|External correlation|License group:|Id:.*(?:ULF|UnityPers|F4-)).*$', '[REDACTED workstation/licensing metadata]',text)
    text=re.sub(r'(?i)[A-Z]:[/\\]Users[/\\]joshl','C:/Users/LOCAL_USER',text)
    text=re.sub(r'\b(?:\d{1,3}\.){3}\d{1,3}\b','[REDACTED_IP]',text)
    dst.parent.mkdir(parents=True,exist_ok=True);dst.write_text(text,encoding='utf-8')
def eight_corner_y(foot):
    # Derived geometry from measured foot pose and reference builder dimensions.
    q=foot['rotation'];p=foot['position'];ys=[]
    for x in (-.05,.05):
      for y in (-.035,.035):
       for z in (-.125,.125):
        tx=2*(q['y']*z-q['z']*y);ty=2*(q['z']*x-q['x']*z);tz=2*(q['x']*y-q['y']*x)
        ys.append(p['y']+y+q['w']*ty+q['z']*tx-q['x']*tz)
    return min(ys)

def main():
    evidence.mkdir(parents=True,exist_ok=True)
    inputs={};compressed={};summaries=[];runs=[]
    for directory in sorted((base/'Runs').iterdir()):
      if not directory.is_dir() or not (directory/'summary.json').exists():continue
      run=directory.name;runs.append(run);target=evidence/'Runs'/run
      for source in sorted(directory.glob('*.json')):
        raw=source.read_bytes();inputs[str(source.relative_to(root)).replace('\\','/')]=sha(raw)
        if source.name=='summary.json':copy(source,target/source.name);continue
        data=json.loads(raw)
        if not isinstance(data,dict) or 'controllerSummary' not in data:
            copy(source,target/source.name);continue
        destination=target/(source.name+'.gz');destination.parent.mkdir(parents=True,exist_ok=True)
        if not destination.exists():destination.write_bytes(gzip.compress(raw,compresslevel=6,mtime=0))
        compressed[str(destination.relative_to(evidence)).replace('\\','/')]=sha(raw)
        trial=json.loads(data['controllerSummary']);frames=data['frames']
        loss=next((f['t'] for f in frames if f['pelvis']['y']<.8 or math.degrees(math.acos(max(-1,min(1,1-2*(f['pelvisRotation']['x']**2+f['pelvisRotation']['z']**2)))))>25),None)
        sw=[f for f in frames if f['selectedSwing']>=0 and f['state']=='SWING']
        solemax=max((eight_corner_y(f['left'] if f['selectedSwing']==0 else f['right']) for f in sw),default=None)
        stepping=data['name'].startswith('Voluntary') or data['name']=='Corrective step'
        ordered=trial['status']=='PASS' and (not stepping or (data['liftoff'] and data['touchdown'] and trial['landedSteps']>0))
        row={'run':run,'phase':data['phase'],'scenario':data['name'],'originalGate':trial['status'],'orderedPhysicalStepAndRecoveryGate':'PASS' if ordered else 'FAIL','attempts':trial['attemptedSteps'],'legacyAcceptedLandings':trial['landedSteps'],'minPelvisM':trial['minimumPelvisHeight'],'finalPelvisM':frames[-1]['pelvis']['y'],'maxFootCenterRiseM':trial['maxSwingClearance'],'maxDerivedWholeFootClearanceDuringSwingM':solemax,'verifiedLiftoff':data['liftoff'],'verifiedTouchdown':data['touchdown'],'events':data['events'],'balanceLossS':loss,'estimatedPositiveWorkJ':trial['positiveWorkJ'],'maxEstimatedTorqueNm':trial['maxTorqueNm'],'frames':len(frames)}
        summaries.append(row)
        if not (target/(source.stem+'.derived.csv.gz')).exists():
            buf=io.StringIO();w=csv.writer(buf);w.writerow(['t_s','state','swing','com_x','com_y','com_z','velocity_x','velocity_y','velocity_z','xcom_x','xcom_z','controller_margin','pelvis_y','target_x','target_y','target_z','left_floor_support','right_floor_support','left_impulse_y_Ns','right_impulse_y_Ns','left_nominal_sole_y','right_nominal_sole_y','left_toe_y','left_heel_y','right_toe_y','right_heel_y','derived_left_8corner_min_y','derived_right_8corner_min_y','estimated_positive_work_J'])
            for f in frames:w.writerow([f['t'],f['state'],f['selectedSwing'],*f['com'].values(),*f['velocity'].values(),f['xcom']['x'],f['xcom']['z'],f['margin'],f['pelvis']['y'],*f['target'].values(),f['left']['support'],f['right']['support'],f['left']['impulse']['y'],f['right']['impulse']['y'],f['left']['minimumSoleY'],f['right']['minimumSoleY'],f['left']['toeY'],f['left']['heelY'],f['right']['toeY'],f['right']['heelY'],eight_corner_y(f['left']),eight_corner_y(f['right']),f['positiveWork']])
            (target/(source.stem+'.derived.csv.gz')).write_bytes(gzip.compress(buf.getvalue().encode(),mtime=0))
      for source in directory.glob('*.png'):copy(source,target/source.name)
      log=base/(run+'.log')
      if log.exists():clean_log(log,target/'editor.redacted.log.txt')
      snapshot=base/'Snapshots'/run
      if snapshot.exists():
        for source in snapshot.rglob('*'):
          if source.is_file():copy(source,evidence/'Snapshots'/run/source.relative_to(snapshot))
    for source in (root/'Assets/HUMAN-002D').rglob('*'):
      if source.is_file():copy(source,out/'research/HUMAN-002D/Unity/Assets/HUMAN-002D'/source.relative_to(root/'Assets/HUMAN-002D'))
    for relative in ['Assets/HUMAN-001/Runtime/Human001WebGLBenchmark.cs','ProjectSettings/ProjectVersion.txt','ProjectSettings/DynamicsManager.asset','ProjectSettings/TimeManager.asset','Packages/manifest.json']:
      copy(root/relative,evidence/'Dependencies'/relative)
    for name in ['PHASE-PROTOCOL.md','SOURCE-PROVENANCE.md','run_phase.ps1','analyze_phases.py','browser.cjs','package_evidence.py','verify_upload.py']:
      copy(base/name,evidence/'Methods'/name)
    for source in (base/'ReviewOriginals/research/queue/reviews').glob('PR4-INDEPENDENT-REVIEW.*'):
      copy(source,evidence/'IndependentReviews'/source.name)
      git_bytes=subprocess.run(['git','show','8537591:research/queue/reviews/'+source.name],cwd=repo,capture_output=True,check=True).stdout
      assert sha(source.read_bytes())==sha(git_bytes),'Review differs from original Git bytes'
    if (base/'webgl-build.log').exists():clean_log(base/'webgl-build.log',evidence/'webgl-build.redacted.log.txt')
    dump(evidence/'REGRESSION-RESULTS.json',summaries)
    dump(evidence/'RAW-TRACE-SHA256.json',compressed)
    dump(evidence/'INPUT-PRESERVATION.json',inputs)
    assert all(sha((root/p).read_bytes())==value for p,value in inputs.items())
    historical={}
    for relative,expected in {
      'Assets/HUMAN-001/Runtime/Human001WebGLBenchmark.cs':'ca68f0deba7bd212bbd720b6d83e16b815d75deac87800592b58128c5c808997',
      'Tools/HUMAN-001/Reports/editor-telemetry.json':'cb86b0ad104b80f7b286ec946f9c64699cb067bd403545ed00c2b07ce08bba19',
    }.items():
      observed=sha((root/relative).read_bytes());assert observed==expected;historical[relative]={'expected_sha256':expected,'observed_sha256':observed,'unchanged':True}
    for relative in ['Assets/HUMAN-001/Runtime/Human002Balance.cs','Assets/HUMAN-002C/Human002CObservation.cs','Assets/HUMAN-002C/Human002CTraceRecorder.cs']:
      archived=subprocess.run(['git','show','c4f64f46f819b3e12f992f0737ed79131f867073:evidence/HUMAN-002C/20261229-editor-three-repeats-v1/Source/'+relative],cwd=repo,capture_output=True,check=True).stdout
      observed=sha((root/relative).read_bytes());assert observed==sha(archived);historical[relative]={'pr4_git_sha256':sha(archived),'observed_sha256':observed,'unchanged':True}
    dump(evidence/'HISTORICAL-PRESERVATION.json',historical)
    base_revision=subprocess.run(['git','rev-parse','8537591'],cwd=repo,capture_output=True,text=True,check=True).stdout.strip()
    dump(evidence/'PROVENANCE.json',{'research_review_commit':base_revision,'controller_source_commit':None,'source_commit_note':'Unity workspace has no Git repository; exact source snapshots and SHA-256 manifest provided.','runs':runs,'raw_trace_compression':'gzip level 6, deterministic mtime=0; decompress and compare against RAW-TRACE-SHA256.json. No raw values altered.','csv':'derived flattening of actual fixed-step values; 8-corner minimum is derived from measured pose and documented reference geometry, not new execution data.','physicsEvidenceCategory':'configured from included source; per-frame settings header unavailable; actual frame times preserved','physics':{'fixedDeltaTime':1/120,'articulationSolverIterations':24,'articulationVelocityIterations':12,'globalSolverIterations':12,'globalVelocityIterations':4,'gravity':[0,-9.80665,0]},'caps_Nm':{'ankle':100,'leg':220,'torso':150},'cloud_spend_usd':0,'excluded':['Unity caches','WebGL build binaries','credentials','unlicensed assets'],'missing':['before-run source snapshot for exploratory phase1-v1','direct solver actuator torque','metabolic cost','new independent review of HUMAN-002D']})
    latest=['20261229-phase1-v4','20261229-phase2-v2','20261229-phase3-v1','20261229-phase4-v5','20261229-phase5-r1','20261229-phase5-v2-r1','20261229-phase5-v2-r2','20261229-phase5-v2-r3','20261229-webgl-phase5']
    lines=['# HUMAN-002D phased execution and independent review request','', '**Experimental; corrective recovery is not solved. No promotion or merge requested without independent review.**','', '## Scientific history preserved','', 'GENESIS overturned the old A_BEFORE_SWING_LIFTOFF label. The two original completed review files are included byte-for-byte from research commit '+base_revision+'. HUMAN-001/002/002C and all original acceptance criteria/results remain unchanged. The prior analyzer output is not rewritten. New measurements and proposed controller corrections are separate experiments.','', '## Measured comparisons','', '| Run | Scenario | Original gate | Ordered step/recovery annotation | Attempts/landings | Min pelvis m |','|---|---|---|---|---|---|']
    for r in summaries:
      if r['run'] in latest:lines.append(f"| {r['run']} | {r['scenario']} | {r['originalGate']} | {r['orderedPhysicalStepAndRecoveryGate']} | {r['attempts']}/{r['legacyAcceptedLandings']} | {r['minPelvisM']:.4f} |")
    lines+=['','All successful and failed superseded runs are in REGRESSION-RESULTS.json and Runs/, not omitted from the evidence. Raw traces include every joint-axis drive, measured pose/velocity, per-contact collider/body identity, normal/separation/impulse, foot sole/toe/heel geometry, planned targets, controller state, COM/XCoM, original support hull and work estimates. Contacts reflect the previous PhysX callback window; drive values are the new commands before the next solve.','', '## Interpretation and unresolved limitations','', 'Phase 1 reproduces the original failure summary exactly. Finalized measurement records liftoff at ~2.433 s, floor touchdown at ~2.683 s, then balance loss at ~2.775 s. Floor manifolds alone do not establish load. Per-contact impulse/separation partitions speculative contact and self-collision. Both nominal sole-bottom corners and an independently derived whole eight-corner foot minimum are available.','', 'Phase 2 separates targets geometrically without disabling foot collision, but does not recover stepping. Phase 3 separates swing ankle commands and obtains physical landings, but sustained recovery still fails. Phase 4 versions preserve improvements and regressions: v1/v5 support measured voluntary stepping/recovery; preparation under the 25 Ns disturbance remained difficult. v4/v5 introduce a separately documented dynamic-support readiness policy while keeping the 65% load criterion and original outcome gates unchanged. Phase 5 introduces genuine-floor touchdown, finite landing flexion, load sharing and weight acceptance; measured regressions are retained. Do not interpret source completion or a landing counter as successful sustained recovery.','', 'Read Methods/PHASE-PROTOCOL.md and per-run snapshots to distinguish changes. Original upright-only PASS labels in voluntary trials can be false positives for stepping; the new ordered-event annotation is a separate stricter diagnostic, not a rewrite of archived acceptance criteria. No stiffness/torque cap increase, frozen body, pelvis pin or hidden stabilizing force is introduced. Controlled external thorax impulses remain explicit test inputs.','', 'The original legacy controller hull is still recorded and used in its trigger; new accepted floor contacts are recorded individually and can reconstruct a filtered hull. This residual input is disclosed. Direct actuator torque, metabolic work and physiological validity are unavailable; torque/work are clamped-PD estimates. LIFTOFF is an observed clearance/contact criterion at fixed-step resolution, not an exact continuous-time departure. If a foot is already airborne when a new step is requested, inspect the raw previous frames rather than assuming the new label is a fresh physical liftoff.','', 'The build and final browser evidence are included only as measured files, never inferred from compilation. Chrome uses software SwiftShader; no phone/hardware-performance claim. Large WebGL binaries are excluded from GitHub; the local build and command remain available for execution.','', '## Reproducibility, integrity and source','', 'Each run is selected by explicit -h2dPhase and a unique -h2dRun. Snapshots are captured before execution. Run command: powershell -File Tools/HUMAN-002D/run_phase.ps1 -Phase N -RunId <unique-id>. No automatic polling service or cloud jobs installed. All traces are compressed originals: SHA256-MANIFEST.json validates uploaded bytes; RAW-TRACE-SHA256.json validates decompressed original JSON. Logs are labeled redacted derivatives; original logs remain local. INPUT-PRESERVATION.json verifies original raw trace bytes remained unchanged during collection.','', '## Requested independent GENESIS review','', 'Review contact-event validity, dynamic support readiness, target reach/foot overlap, swing-ankle tracking, stance load transfer, touchdown timing, and why Phase-5 finite landing approach regresses the better voluntary result. Do not accept corrective stepping as successful while its measured recovery gates fail. Request new evidence rather than relaxing thresholds. Cloud spending: USD 0.']
    (evidence/'HUMAN002D-EXECUTION.md').write_text('\n'.join(lines),encoding='utf-8')
    readme=out/'research/HUMAN-002D/README.md';readme.parent.mkdir(parents=True,exist_ok=True);readme.write_text('# HUMAN-002D — experimental phased controller\n\nImplementation: Unity/Assets/HUMAN-002D/. Actual measurements, protocol, source snapshots and independent-review originals: ../../evidence/HUMAN-002D/20261229-phased-editor-webgl-v1/. Corrective recovery remains unresolved; independent review requested. No changes to prior HUMAN datasets or scientific outcome thresholds.\n',encoding='utf-8')
    manifest={str(p.relative_to(out)).replace('\\','/'):sha(p.read_bytes()) for p in sorted(out.rglob('*')) if p.is_file() and p.name!='SHA256-MANIFEST.json'}
    dump(evidence/'SHA256-MANIFEST.json',manifest)
    print(json.dumps({'runs':len(runs),'trials':len(summaries),'uploadFiles':len(manifest),'rawTraceBytes':sum((root/p).stat().st_size for p in inputs),'evidence':str(evidence)},indent=2))

if __name__=='__main__':main()
