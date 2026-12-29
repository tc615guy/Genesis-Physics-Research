"""Local NVRTC compilation without using a GPU. Output metadata only."""
import json,sys,tempfile,hashlib,time
from pathlib import Path
import warp as wp, warp_candidate as driver
out=Path(sys.argv[1])
out.mkdir(exist_ok=False,parents=True)
wp.init()
record={'warp':wp.__version__,'device_count':wp.get_cuda_device_count(),'source':hashlib.sha256(Path(driver.__file__).read_bytes()).hexdigest(),
        'gpu_runtime_tested':False,'compiled':[]}
for arch in [75,86,89]:
    row={'target':arch}
    start=time.monotonic()
    with tempfile.TemporaryDirectory() as tmp:
        try:
            paths=wp.compile_aot_module(driver,arch=arch,module_dir=tmp,use_ptx=True)
            files=list(Path(tmp).rglob('*.ptx'))
            if not files:raise ValueError('No PTX output')
            row.update(ptx=[{'bytes':f.stat().st_size,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()} for f in files])
        except Exception as exc:row.update(error=str(exc))
    row.update(elapsed=time.monotonic()-start)
    record['compiled'].append(row)
    (out/'aot.json').write_text(json.dumps(record,indent=2))
print(record)
