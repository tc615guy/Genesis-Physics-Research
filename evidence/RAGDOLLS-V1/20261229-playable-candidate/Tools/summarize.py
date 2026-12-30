"""Derive trial and performance summaries from the measured V1 files."""
import json
import math
import sys
from pathlib import Path

editor,web=map(Path,sys.argv[1:])
def load(path):return json.loads(path.read_bytes())
def compare(a,b):
    on,off=map(load,[a,b])
    assert on["deformation"] and not off["deformation"]
    assert all(abs(x["height"]-1.75)<1e-5 and abs(x["mass"]-75)<1e-4 and x["links"]==16 and x["coordinates"]==37 for x in [on,off])
    assert on["meshColliders"]==0
    assert on["anchorError"]<1e-6 and on["hip90AnchorError"]<1e-6 and on["knee90AnchorError"]<1e-6
    assert all(len(t["samples"])>100 and math.isfinite(t["minimumPelvisHeight"]) for t in on["trials"])
    rows=[]
    for i,t in enumerate(on["trials"]):
        last=t["samples"][-1]
        rows.append({"scenario":t["name"],"controller_status":t["status"],
            "minimum_pelvis_m":t["minimumPelvisHeight"],"end_pelvis_m":last["height"],
            "attempted":t["attemptedSteps"],"landed":t["landedSteps"],
            "sustained_step":bool(t["recoverySuccess"] and t["landedSteps"]>0) if "Voluntary" in t["name"] else None,
            "estimated_max_torque_Nm":t["maxTorqueNm"],"pose_equal_on_off":on["poseHashes"][i]==off["poseHashes"][i]})
    return {"platform":on["platform"],"quiet_standing_drift_mm":1000*on["quietDriftM"],
            "quiet_standing_pass":on["quietThreeSeconds"],"trials":rows,
            "height_m":on["height"],"com_m":on["comHeight"],"mass_kg":on["mass"],
            "rotational_coordinates":on["coordinates"],"hip90_pivot_error_m":on["hip90AnchorError"],
            "knee90_pivot_error_m":on["knee90AnchorError"],"visual_height":on["visualHeight"],
            "triangles":on["triangles"],"peak_depth_mm":[1000*x for x in on["peakDepth"]],
            "release_depth_mm":[1000*x for x in on["releaseDepth"]]}
result={"editor":compare(editor/"on.json",editor/"off.json")}
if (web/"web-on.json").exists() and (web/"web-off.json").exists():
    result["web"]=compare(web/"web-on.json",web/"web-off.json")
    result["peak_depth_max_platform_difference_m"]=max(abs(a-b)/1000 for a,b in zip(result["editor"]["peak_depth_mm"],result["web"]["peak_depth_mm"]))
for name in ["desktop","device","mobile","errors"]:
    path=web/(name+".json")
    if path.exists():result[name]=load(path)
print(json.dumps(result,indent=2))
