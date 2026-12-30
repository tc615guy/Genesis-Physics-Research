import json,math
from pathlib import Path
root=Path(__file__).resolve().parents[2]
cache=root/'Tools/HUMAN-002D/PHASE-COMPARISON.json'
existing=json.loads(cache.read_text()) if cache.exists() else []
cached={(r['run'],r['scenario']):r for r in existing}
rows=[]
for directory in sorted((root/'Tools/HUMAN-002D/Runs').glob('*')):
    if not directory.is_dir():continue
    if not (directory/'summary.json').exists():continue
    for path in sorted(directory.glob('*.json')):
        if path.name in ('summary.json','browser-console.json'):continue
        scenario=path.stem.replace('_',' ')
        if (directory.name,scenario) in cached:
            rows.append(cached[(directory.name,scenario)]);continue
        data=json.loads(path.read_text());trial=json.loads(data['controllerSummary']);frames=data['frames']
        loss=next((f['t'] for f in frames if f['pelvis']['y']<.8 or math.degrees(math.acos(max(-1,min(1,1-2*(f['pelvisRotation']['x']**2+f['pelvisRotation']['z']**2)))))>25),None)
        events=data['events'];event=lambda key:next((e['t'] for e in events if e['type']==key),None)
        sides=sorted(set(f['selectedSwing'] for f in frames if f['state']=='SWING' and f['selectedSwing']>=0))
        baseline=data['name']=='Corrective step' and trial['attemptedSteps']==1 and trial['landedSteps']==0 and abs(trial['minimumPelvisHeight']-.1224)<=.015 and abs(trial['maxSwingClearance']-.1095)<=.010
        stepping=data['name'].startswith('Voluntary') or data['name']=='Corrective step'
        stricter=trial['status']=='PASS' and (not stepping or (data['liftoff'] and data['touchdown'] and trial['landedSteps']>0))
        row={'run':directory.name,'phase':data['phase'],'scenario':data['name'],'legacyGate':trial['status'],'orderedStepAndRecoveryGate':'PASS' if stricter else 'FAIL','attempts':trial['attemptedSteps'],'legacyLandings':trial['landedSteps'],'swingSidesObserved':sides,'minPelvis':trial['minimumPelvisHeight'],'finalPelvis':frames[-1]['pelvis']['y'],'peakFootCenterRise':trial['maxSwingClearance'],'liftoff':event('LIFTOFF'),'touchdown':event('TOUCHDOWN'),'balanceLoss':loss,'baselineEquivalent':baseline if data['name']=='Corrective step' else None,'peakSoleClearanceLeft':max(f['left']['minimumSoleY'] for f in frames),'peakSoleClearanceRight':max(f['right']['minimumSoleY'] for f in frames),'maxTorqueNm':trial['maxTorqueNm'],'estimatedPositiveWorkJ':trial['positiveWorkJ'],'frames':len(frames)}
        rows.append(row)
out=root/'Tools/HUMAN-002D/PHASE-COMPARISON.json';out.write_text(json.dumps(rows,indent=2))
for row in rows:print(row['run'],row['scenario'],row['legacyGate'],row['orderedStepAndRecoveryGate'],row['attempts'],row['legacyLandings'],round(row['minPelvis'],3),'lift',row['liftoff'],'touch',row['touchdown'])
