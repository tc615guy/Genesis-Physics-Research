"""A second CPU run with sampled RSS and a separate process timeout."""
import subprocess,sys,psutil,time,os,json
from pathlib import Path
import csv,math
dest=Path(sys.argv[2])
if dest.exists(): raise FileExistsError(dest)
started=time.monotonic()
proc=subprocess.Popen([sys.executable,'-B',str(Path(__file__).with_name('warp_candidate.py')),sys.argv[1],str(dest)])
peak=0
pid=psutil.Process(proc.pid)
while proc.poll() is None:
    try: peak=max(peak,sum(p.memory_info().rss for p in [pid]+pid.children(recursive=True)))
    except psutil.NoSuchProcess: break
    if time.monotonic()-started>500:
        proc.kill()
        break
    time.sleep(.05)
code=proc.wait()
stats={'exit':code,'host_process_tree_peak_sampled_rss_sum_bytes':peak,'poll_s':.05,'wall_s':time.monotonic()-started}
def load(path): return json.loads(path.read_bytes())
previous=dest.parent/'candidate-r5'
measured=load(dest/'h3_b0_report.json')
baseline=load(previous/'h3_b0_report.json')
stats['same_source']=baseline['script_sha256']==measured['script_sha256']
stats['byte_identical_traces']=sum((previous/r['trace']).read_bytes()==(dest/r['trace']).read_bytes() for r in measured['runs'])
stats['complete_trials']=len(measured['runs'])
stats['all_timelines_finite']=True
for r in measured['runs']:
    with (dest/r['trace']).open() as f:
        rows=list(csv.DictReader(f))
        if not(len(rows)==r['steps']*r['substeps'] and all(all(math.isfinite(float(n)) for n in d.values()) and
            float(d['minJ'])>0 and abs(float(d['time_s'])-(i+1)/(r['hz']*r['substeps']))<1.e-9 for i,d in enumerate(rows))):
            stats['all_timelines_finite']=False
(dest/'repeat.json').write_text(json.dumps(stats,indent=2))
print(stats)
sys.exit(code)
