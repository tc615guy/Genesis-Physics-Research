"""Independent trace and preservation checks. No production settings modified."""
import csv, hashlib, json, math, statistics, sys
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[1]
runs=here/'Runs'
dest=runs/sys.argv[1]
dest.mkdir(exist_ok=False)
def sha(file):return hashlib.sha256(file.read_bytes()).hexdigest()
def write(name,d): (dest/name).write_text(json.dumps(d,indent=2,allow_nan=False))
def trace(path):
    rows=[{k:(v if k=='phase' else float(v)) for k,v in row.items()} for row in csv.DictReader(path.open())]
    assert len(rows)==480 and all(r['tick']==i+1 and abs(r['t_s']-(i+1)/120)<1e-5 for i,r in enumerate(rows))
    assert all(math.isfinite(v) for r in rows for k,v in r.items() if k!='phase')
    assert list(dict.fromkeys(r['phase'] for r in rows))==['REST','LOAD','HOLD','RELEASE','RECOVERY']
    assert 0<max(r['probe_depth_m'] for r in rows)<=.005001
    assert all(r['contact_N']>=0 and r['dissipated_step_J']>=0 for r in rows)
    assert all(r['contact_N']==0 for r in rows if r['phase']=='RECOVERY')
    return rows
metrics={}
for rev in (1,2):
    for material in ('soft','firm'):
        trials=[trace(runs/(env+'-r'+str(rev))/(material+'.csv')) for env in ('editor','chrome')]
        for env,rows in zip(('editor','chrome'),trials):
            def values(key):return [r[key] for r in rows]
            hold=[r['contact_N'] for r in rows if r['phase']=='HOLD']
            metrics[f'{env}-r{rev}-{material}']=dict(frames=len(rows),peak_mm=max(values('max_compression_m'))*1000,
                residual_mm=values('max_compression_m')[-1]*1000,peak_N=max(values('contact_N')),
                load_N_at_hold_start=hold[0],load_N_at_hold_end=hold[-1],
                solver_ms_mean=statistics.mean(values('solver_ms')),zero_clock_ticks=values('solver_ms').count(0),
                link_deg=[min(values('link_deg')),max(values('link_deg'))])
        metrics[f'platform-difference-r{rev}-{material}']={k:max(abs(a[k]-b[k]) for a,b in zip(*trials))
            for k in ['max_compression_m','contact_N','link_deg']}
        if rev==2:
            for env,rows in zip(('editor','chrome'),trials):
                ref=trace(runs/(env+'-r1')/(material+'.csv'))
                metrics[f'{env}-{material}-same_physics_before_after_display_change']=all(
                    all(a[k]==b[k] for k in a if k!='solver_ms') for a,b in zip(rows,ref))
for env in ('editor','chrome'):
    soft=metrics[env+'-r2-soft']
    firm=metrics[env+'-r2-firm']
    assert soft['peak_mm']>firm['peak_mm'] and firm['peak_N']>soft['peak_N']
write('lab-validation.json',metrics)
e0={}
for rev in (1,2):
    for trial in ('quiet_pd','passive_0.5deg'):
        rows=list(csv.DictReader((runs/f'e0-r{rev}'/(trial+'.csv')).open()))
        e0[f'r{rev}-{trial}']={'nonmonotone_ticks':sum(float(b['t_s'])<=float(a['t_s']) for a,b in zip(rows,rows[1:])),
            'final_s':float(rows[-1]['t_s']),'rows':len(rows)}
write('mjcf-timeline.json',e0)
saved={}
for name in ['EditorBuildSettings.asset','ProjectSettings.asset']:
    assert sha(here/'Baseline'/name)==sha(root/'ProjectSettings'/name)
    saved[name]=sha(here/'Baseline'/name)
for path in ['Assets/HUMAN-001/Runtime/Human001WebGLBenchmark.cs','Assets/Scripts/RagdollsBootstrap.cs','Assets/HUMAN-002D/Human002DBalance.cs','Assets/HUMAN-002D/Human002DPhases.cs']:
    saved[path]=sha(root/path)
assert saved['Assets/HUMAN-001/Runtime/Human001WebGLBenchmark.cs']=='ca68f0deba7bd212bbd720b6d83e16b815d75deac87800592b58128c5c808997'
old=(here/'Baseline/RagdollsBootstrap.cs').read_text().splitlines()
new=(root/'Assets/Scripts/RagdollsBootstrap.cs').read_text().splitlines()
assert [line for line in new if 'Human003Lab' not in line]==old
write('project-preservation.json',saved)
summary=[]
for path in sorted(runs.glob('candidate-*/h3_b0_report.json')):
    doc=json.loads(path.read_bytes())
    assert doc['status'] in ('COMPLETED_DIAGNOSTICS_ONLY','ABORTED')
    source=path.parent/'warp_candidate.py'
    if not source.exists():source=here/'warp_candidate.py'
    assert sha(source)==doc['script_sha256']
    for r in doc['runs']:
        data=list(csv.DictReader((path.parent/r['trace']).open()))
        assert len(data)==r['steps']*r['substeps']
        assert all(math.isfinite(float(v)) for row in data for v in row.values())
        assert min(float(row['minJ']) for row in data)==r['min_det_F']>0
        assert max(float(row['load_N']) for row in data)==r['peak_force_N']
        assert abs(max(0,max(float(row['excess_J']) for row in data))/r['work_J']-r['energy_excess_fraction'])<1e-9
    summary.append(dict(id=path.parent.name,complete_cases=len(doc['runs']),status=doc['status'],
        failure=doc.get('error'),active=doc['active'],minJ_completed=min(r['min_det_F'] for r in doc['runs']),
        worst_energy=max(r['energy_excess_fraction'] for r in doc['runs']),
        worst_hertz=max(r.get('work_rel_error',0) for r in doc['runs']),
        worst_sls=max(r.get('relaxation_max_rel_error',0) for r in doc['runs'])))
write('cpu-validation.json',summary)
print(metrics['editor-r2-soft'],metrics['chrome-r2-firm'],summary[-1])
