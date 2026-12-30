"""Check trace structure, release safety, rig parity and frozen build integrity."""
from hashlib import sha256
import json
from pathlib import Path

project=Path(".")
runs=project/"Tools/HUMAN-005/Final/Runs"
reference=project/"Tools/GitHubExchange/Human005FollowupVerification/evidence/EXP-HUMAN-005-001/20261230-pr14-followup-r1"
frozen=json.loads((reference/"FROZEN-BUILDS-SHA256.json").read_text())
frozen["HUMAN005Followup"]=json.loads((reference/"FOLLOWUP-WEBGL-SHA256.json").read_text())
comparison={}
for name,files in frozen.items():
    result={path:sha256((project/"Builds"/name/path).read_bytes()).hexdigest() for path in files}
    assert result==files, name
    comparison[name]={"matching":len(result),"files":result}

def read(file):
    return json.loads(file.read_text(encoding="utf-8"))

def physical_parameters(tr):
    return [{k:data[k] for k in ("name","start","dofs","mass","angularDamping","linearDamping","inertia",
                                "lowerRad","upperRad","anchor","parentAnchor")}
            for data in tr["links"]]

old=physical_parameters(read(runs/"screen-r1/B-ankle-240.json"))
structure={}
for metadata in sorted(runs.glob("*/*-browser.json")):
    source=metadata.with_name(metadata.name.replace("-browser.json",".json"))
    if not source.is_file():
        continue
    trace=read(source)
    if trace["failure"]:
        structure[source.relative_to(runs).as_posix()]={"failure":trace["failure"]}
        continue
    assert trace["mass"]==75
    assert max(entry["start"]+entry["dofs"] for entry in trace["links"])==37
    assert all(len(frame["q"])==len(frame["qd"])==37 and frame["tick"]==i
               for i,frame in enumerate(trace["frames"])),source
    on=[frame["tick"] for frame in trace["frames"] if frame["appliedGripLink"]>=0]
    assert on,source
    assert all(frame["workGrab"]==0 and not any(frame["forceOnLastStep"].values())
               for frame in trace["frames"] if frame["appliedGripLink"]<0),source
    parity=old==physical_parameters(trace)
    assert parity or trace["mode"].endswith("-no-stops"),source
    structure[source.relative_to(runs).as_posix()]={"frames":len(trace["frames"]),
        "samePhysicalParameters":parity,"firstForceTick":on[0],"lastForceTick":on[-1],
        "device":read(metadata)["device"]["gpu"]["renderer"]}
fixed_assets={}
for name in ("HUMAN005Final","HUMAN005Final-PGS","HUMAN005Final-CCD","HUMAN005FinalPlayable",
             "HUMAN005FinalPlayable-r2","HUMAN005Final-ContactAudit"):
    folder=project/"Builds"/name
    if (folder/"index.html").is_file():
        fixed_assets[name]={f.relative_to(folder).as_posix():sha256(f.read_bytes()).hexdigest()
                            for f in sorted(folder.rglob("*")) if f.is_file()}
(runs/"VERIFICATION.json").write_text(json.dumps({"frozenBuilds":comparison,"traceChecks":structure,
                                                "newBuildHashes":fixed_assets},indent=2)+"\n",encoding="utf-8")
print(f"{sum(x['matching'] for x in comparison.values())} frozen files match, {len(structure)} new traces checked")
