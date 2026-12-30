import argparse,gzip,hashlib,json
from pathlib import Path
parser=argparse.ArgumentParser();parser.add_argument('--root',type=Path,required=True);args=parser.parse_args();root=args.root.resolve()
folder=root/'evidence/HUMAN-002D/20261229-phased-editor-webgl-v1'
manifest=json.loads((folder/'SHA256-MANIFEST.json').read_text())
for relative,expected in manifest.items():
    path=(root/relative).resolve();assert path.is_relative_to(root);assert hashlib.sha256(path.read_bytes()).hexdigest()==expected,relative
raw=json.loads((folder/'RAW-TRACE-SHA256.json').read_text())
for relative,expected in raw.items():assert hashlib.sha256(gzip.decompress((folder/relative).read_bytes())).hexdigest()==expected,relative
print(json.dumps({'uploadedFilesVerified':len(manifest),'originalTracesVerifiedAfterDecompression':len(raw),'scientificAcceptance':'NOT REEVALUATED by integrity verifier'},indent=2))
