"""Summarize hardware timing and compare the same fixed input sequence."""
import json
import math
from pathlib import Path
import statistics
import sys

run=Path(sys.argv[1])
data=json.loads((run/"browser.json").read_bytes())
def read(name):
    return json.loads((run/(name+".json")).read_bytes())
def position(vector):
    return [vector[axis] for axis in "xyz"]
def p95(values):
    return sorted(values)[math.ceil(.95*len(values))-1]

a,b=read("A-gesture"),read("B-gesture")
assert not a["experimental"] and b["experimental"]
assert a["dt"]==b["dt"] and a["origin"]==b["origin"]
assert len(a["frames"])==len(b["frames"])
assert all(x["step"]==y["step"] and x["pointer"]==y["pointer"] for x,y in zip(a["frames"],b["frames"]))
pairs=list(zip(a["frames"],b["frames"]))
result={"device":data["device"],"chrome":data["deviceVersion"],"fps_scope":"rAF intervals with WebGL draws",
        "fixed_gesture":{"same_inputs":True,"dt":a["dt"],"sample_count":len(pairs),
            "max_pelvis_position_difference_m":max(math.dist(position(x["pelvis"]),position(y["pelvis"])) for x,y in pairs),
            "max_right_foot_position_difference_m":max(math.dist(position(x["foot"]),position(y["foot"])) for x,y in pairs),
            "max_right_knee_angle_difference_deg":max(abs(x["rightClinicalDeg"]["y"]-y["rightClinicalDeg"]["y"]) for x,y in pairs)},
        "errors":data["errors"],"original_restored":data.get("originalRestored")}
for model,values in data["captures"].items():
    ms=[frame["ms"] for frame in values["drawnFrames"]]
    draws=[frame["draws"] for frame in values["drawnFrames"]]
    clicks=[entry["feedback"]["ms"] for entry in values["manual"] if entry["feedback"]]
    result[model]={"drawn_samples":len(ms),"median_frame_ms":statistics.median(ms),"p95_frame_ms":p95(ms),
                   "median_draw_commands":statistics.median(draws),"unity_allocated_bytes":values["allocated"],
                   "unity_reserved_bytes":values["reserved"],"js_heap_bytes":values["jsHeap"],
                   "mouse":values["manual"],"mouse_ui_feedback_median_ms":statistics.median(clicks) if clicks else None}
print(json.dumps(result,indent=2))
