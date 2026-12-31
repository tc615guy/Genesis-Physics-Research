"""Compare HUMAN-006 passive runtime evidence to the pinned PR #17 captures."""
import argparse
import json
from math import dist
from pathlib import Path
from statistics import mean, median

parser = argparse.ArgumentParser()
parser.add_argument("h6", type=Path)
parser.add_argument("reference", type=Path)
parser.add_argument("--gesture", action="append")
options = parser.parse_args()


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def state_vector(tools_row, field):
    vector = tools_row[field]
    return vector["x"], vector["y"], vector["z"]


def release_scores(trace):
    frames = trace["frames"]
    grabs = [f["tick"] for f in frames if f["appliedGripLink"] >= 0]
    last = max(grabs)
    step_candidates = [i for i in range(min(grabs)+1,len(frames)) if frames[i]["appliedGripLink"]<0]
    # A normal difference in kinetic energy can come from gravity. Use
    # mechanical energy, allowing positive measured prop contact work.
    peak_kinetic_tick = max(step_candidates, key=lambda i: frames[i]["k"] - frames[i-1]["k"])
    window_ticks = round(trace["hz"] / 60)
    energy = lambda f: f["k"] + f["g"] + f["u"]
    def addition(i):
        estimated_prop_work = sum(f["workPropContact"] for f in frames[i-window_ticks+1:i+1])
        return energy(frames[i]) - energy(frames[i-window_ticks]) - max(0, estimated_prop_work)
    available=set(step_candidates)
    windows=[i for i in step_candidates if all(j in available for j in range(i-window_ticks+1,i+1))]
    tick = max(windows,key=addition)
    return {
        "lastForceTick": last,
        "maxReleaseKTick": peak_kinetic_tick,
        "maxAdditionTick": tick,
        "max16msMechanicalGainJ": addition(tick),
        "max16msResidualAtAdditionTickJ": sum(f["energyResidualAfterKnownWork"]
            for f in frames[tick-window_ticks+1:tick+1]),
        "settledCOMSpeedMps": max(dist(state_vector(f,"momentum"),(0,0,0))/trace["mass"]
            for f in frames[-round(trace["hz"]*.4):]),
    }


cases = {}
for name in options.gesture or ("ankle","ankle-fold","wrist-fold","torso"):
    previous = load(options.reference / f"F-{name}-120.json")
    trace = load(options.h6 / f"h6-passive-{name}.json")
    browser = load(options.h6 / f"h6-passive-{name}-browser.json")
    assert trace["mass"] == previous["mass"] == 75
    assert trace["hz"] == previous["hz"] == 120
    assert trace["dt"] == previous["dt"]
    iteration_fields = {"iterations", "velocityIterations"}
    anatomy = lambda run: [{k:v for k,v in link.items() if k not in iteration_fields} for link in run["links"]]
    assert anatomy(trace) == anatomy(previous)
    assert len(trace["frames"]) == len(previous["frames"])
    frames = list(zip(previous["frames"], trace["frames"]))
    cases[name] = {
        "sameArticulationMetadata": True, "frames": len(frames),
        "grip": trace["grip"], "sameGrip": trace["grip"] == previous["grip"],
        "sameQFrames": sum(a["q"] == b["q"] for a,b in frames),
        "maxCoMPathDistanceM": max(dist(state_vector(a,"com"),state_vector(b,"com")) for a,b in frames),
        "previousGlobalIterations": [previous["globalIterations"],previous["globalVelocityIterations"]],
        "h6GlobalIterations": [trace["globalIterations"],trace["globalVelocityIterations"]],
        "previousLinkIterations": sorted({(link["iterations"],link["velocityIterations"]) for link in previous["links"]}),
        "h6LinkIterations": sorted({(link["iterations"],link["velocityIterations"]) for link in trace["links"]}),
        "previous": release_scores(previous), "h6": release_scores(trace),
        "browserErrors": browser["errors"],
    }
result = {"cases": cases}
ui_source=options.h6 / "h6-passive-ui-browser.json"
if ui_source.exists():
    ui = load(ui_source)
    intervals = [f["ms"] for f in ui["stats"]["frames"]]
    result["ui"] = {
        "targets": ui["outcomes"], "renderer": ui["device"]["gpu"]["renderer"], "chrome": ui["chrome"],
        "fps": 1000/mean(intervals), "p95Ms": sorted(intervals)[round(.95*(len(intervals)-1))],
        "drawMedian": median(f["draws"] for f in ui["stats"]["frames"]),
        "unityAllocated": ui["stats"]["allocated"], "unityReserved": ui["stats"]["reserved"],
        "jsHeap": ui["stats"]["heap"], "errors": ui["errors"],
    }
(options.h6 / "comparison.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf-8")
print(json.dumps(result,indent=2))
