"""Single attempt inside an already bounded pod. No provisioning or cloud credentials."""
import csv,hashlib,json,os,platform,subprocess,sys,time,threading
from pathlib import Path
from pilot_guards import validate_cuda,require
def run():
    validate_cuda()
    root=Path('/workspace/h3-b0')
    root.mkdir(parents=True,exist_ok=False)
    header=['name','driver_version','compute_cap','memory.total','memory.used']
    def sample():
        s=subprocess.check_output(['nvidia-smi','--query-gpu='+','.join(header),'--format=csv,noheader,nounits'],text=True,timeout=5)
        rows=list(csv.reader(s.splitlines(),skipinitialspace=True))
        require(len(rows)==1,'One GPU required')
        return dict(zip(header,rows[0]))
    meta=sample()
    require(int(meta['driver_version'].split('.')[0])>=580 and float(meta['compute_cap'])>=7.5,'CUDA compatibility check failed')
    trace=root/'gpu-memory.csv'
    timed_out=False
    code=None
    started=time.time()
    report={'device':meta,'memory_units':'MiB GPU-wide sample, includes unrelated use','started_epoch':started,
            'quoted_hourly_upper_usd':os.environ['H3_MAX_HOURLY_USD'],'actual_billed_rate_usd_h':None,
            'actual_billed_duration_s':None,'actual_billed_usd':None,'invoice_required':True}
    bill=root/'actual_billed_rate_and_duration_log.json'
    bill.write_text(json.dumps(report,indent=2))
    try:
        with trace.open('x') as out:
            out.write('epoch_s,used_MiB\n')
            cmd=['timeout','--kill-after=5s','600s',sys.executable,'-B','warp_candidate.py','.',str(root/'run'),'--device','cuda']
            proc=subprocess.Popen(cmd)
            try:
                while proc.poll() is None:
                    out.write(str(time.time())+','+sample()['memory.used']+'\n')
                    out.flush()
                    time.sleep(.4)
            finally:
                if proc.poll() is None: proc.terminate()
                code=proc.wait(timeout=10)
    finally:
        report.update(local_process_end_epoch=time.time(),exit=code)
        bill.write_text(json.dumps(report,indent=2))
    return code
if __name__=='__main__':sys.exit(run())
