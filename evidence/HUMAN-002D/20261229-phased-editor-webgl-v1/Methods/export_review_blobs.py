import hashlib,json,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[2];repo=root.parent/'Genesis-Physics-Research';base=root/'Tools/HUMAN-002D';records=[]
for name in ['PR4-INDEPENDENT-REVIEW.md','PR4-INDEPENDENT-REVIEW.json']:
    relative='research/queue/reviews/'+name
    content=subprocess.run(['git','show','8537591:'+relative],cwd=repo,capture_output=True,check=True).stdout
    target=base/'ReviewOriginals'/relative
    old=target.read_bytes() if target.exists() else None
    if old is not None and old!=content:
        backup=base/'ReviewTransferDiagnostics'/name;backup.parent.mkdir(parents=True,exist_ok=True);backup.write_bytes(old)
    target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(content)
    assert target.read_bytes()==content
    records.append({'commit':'8537591','path':relative,'sha256':hashlib.sha256(content).hexdigest(),'bytes':len(content),'note':'Exact Git blob bytes; prior CRLF-converted export preserved separately, not represented as original.'})
(base/'review-export-provenance.json').write_text(json.dumps(records,indent=2))
for p in ['Assets/HUMAN-001/Runtime/Human002Balance.cs','Assets/HUMAN-002C/Human002CObservation.cs','Assets/HUMAN-002C/Human002CTraceRecorder.cs']:
    archived=subprocess.run(['git','show','c4f64f46f819b3e12f992f0737ed79131f867073:evidence/HUMAN-002C/20261229-editor-three-repeats-v1/Source/'+p],cwd=repo,capture_output=True,check=True).stdout
    assert archived==(root/p).read_bytes(),p
print('Exact review blobs exported; historical HUMAN-002/C source byte checks passed')
