"""Offline construction of exactly one pinned TRELLIS prediction body."""
import argparse
import base64
import hashlib
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parent
PIN="e8f6c45206993f297372f5436b90350817bd9b4a0d52d2a76df50c1c8afa2b3c"
p=argparse.ArgumentParser()
p.add_argument("--body",type=Path,help="Optionally write the JSON body locally for review")
args=p.parse_args()
image=(ROOT/"original-a-pose.png").read_bytes()
assert image.startswith(b"\x89PNG\r\n\x1a\n")
schema=json.loads((ROOT/"pin-schema.json").read_bytes())
params={"images":["data:image/png;base64,"+base64.b64encode(image).decode("ascii")],
        "seed":1750,"randomize_seed":False,"texture_size":2048,"mesh_simplify":.95,
        "generate_model":True,"generate_color":False,"generate_normal":False,
        "save_gaussian_ply":False,"return_no_background":False}
assert schema["version"]==PIN
assert set(params)<=set(schema["inputFields"]) and set(schema["required"])<=set(params)
assert schema["texture_size"]["minimum"]<=params["texture_size"]<=schema["texture_size"]["maximum"]
assert schema["mesh_simplify"]["minimum"]<=params["mesh_simplify"]<=schema["mesh_simplify"]["maximum"]
body=json.dumps({"version":PIN,"input":params},separators=(",",":")).encode()
if args.body:
    with args.body.open("xb") as f:f.write(body)
report={"experiment":"EXP-HUMAN-003-MESH-001","model":"firtoz/trellis","version":PIN,
        "method":"POST https://api.replicate.com/v1/predictions","status":"offline body prepared",
        "image_sha256":hashlib.sha256(image).hexdigest(),"image_bytes":len(image),
        "payload_sha256":hashlib.sha256(body).hexdigest(),"payload_bytes":len(body),
        "requested_output":"model_file (.glb)","paid_requests_sent":0,"actual_spend_usd":0}
print(json.dumps(report,indent=2))
