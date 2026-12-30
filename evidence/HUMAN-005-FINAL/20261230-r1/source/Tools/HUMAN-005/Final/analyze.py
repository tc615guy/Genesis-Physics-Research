"""Compare actual capture rates without replacing archived acceptance criteria."""
import argparse
import json
from math import degrees, isfinite, sqrt
from pathlib import Path
from statistics import mean, median


def length(v):
    return sqrt(sum(x*x for x in v.values()))


def percentile(values, fraction):
    ordered = sorted(values)
    return ordered[round((len(ordered)-1)*fraction)] if ordered else None


def browser_metrics(data):
    if not data:
        return {}
    profile = data.get("perf") or {}
    frames = [f for f in profile.get("frames", []) if f["ms"] > 0]
    intervals = [f["ms"] for f in frames]
    return {
        "failure": data.get("failure"), "consoleErrors": data.get("errors", []),
        "renderer": (data.get("device") or {}).get("gpu", {}).get("renderer"),
        "frames": len(frames), "meanFps": 1000/mean(intervals) if intervals else None,
        "medianMs": median(intervals) if intervals else None, "p95Ms": percentile(intervals,.95),
        "medianDraws": median(f["draws"] for f in frames) if frames else None,
        "unityAllocatedBytes": profile.get("allocated"), "unityReservedBytes": profile.get("reserved"),
        "jsHeapBytes": profile.get("jsHeapBytes",profile.get("jsHeap")),
    }


def assess(trace):
    hz, frames = trace["hz"], trace["frames"]
    dt, mass = trace["dt"], trace["mass"]
    window = round(hz/60)
    released = []
    intervals = []
    start = last_grab = None
    for i, f in enumerate(frames):
        if f["appliedGripLink"] >= 0:
            if start is None:
                start = i
            last_grab = i
        elif start is not None:
            intervals.append((start,last_grab))
            start = None
    if start is not None:
        intervals.append((start,last_grab))
    for run, (_,stop) in enumerate(intervals):
        finish = intervals[run+1][0] if run+1<len(intervals) else len(frames)
        released.extend(range(stop+1,finish))
    release_set = set(released)
    source = [i for i in released if i-window+1 in release_set]
    peaks = []
    for i in source:
        a, b = frames[i-window], frames[i]
        inside = frames[i-window+1:i+1]
        # For the human-body control volume, a moving prop can do positive
        # work. A static passive room and internal contact cannot be power sources.
        transfer = sum(f["workPropContact"] for f in inside)
        mechanical = b["k"]+b["u"]+b["g"]-a["k"]-a["u"]-a["g"]
        peaks.append((mechanical-max(0,transfer), i))
    peak, tick = max(peaks,default=(None,None))
    k_tick = max(released,key=lambda i: frames[i]["k"]-frames[i-1]["k"],default=None)
    event = None
    if k_tick is not None:
        a,b = frames[k_tick-1],frames[k_tick]
        lookup = {x["name"]:x["start"] for x in trace["links"]}
        event = {
            "tick": k_tick, "t_s": b["t"], "dK_J": b["k"]-a["k"], "dU_J": b["u"]-a["u"],
            "dGravity_J":b["g"]-a["g"], "grabWork_J":b["workGrab"], "passiveWork_J":b["workElastic"],
            "exactKneeLossEstimate_J":b["lossKneeHeld"], "engineDampingEstimate_J":b["lossEngine"],
            "contactStaticEstimate_J":b["workStaticContact"], "contactSelfEstimate_J":b["workSelfContact"],
            "contactPropEstimate_J":b["workPropContact"],"propReactionEstimate_J":b["workPropReceived"],
            "elasticIntegrationDefect_J":b["elasticHoldDefect"],"unassignedWork_J":b["energyResidualAfterKnownWork"],
            "deltaCOMVel":{x:(b["momentum"][x]-a["momentum"][x])/mass for x in "xyz"},
            "externalImpulse_N_s": b["externalContactImpulse"], "unassignedImpulse_N_s": b["unexplainedImpulse"],
            "contacts": b["contacts"],
            "anglesBeforeAfter": {name:[degrees(a["q"][lookup[name]]),degrees(b["q"][lookup[name]])]
                for name in ("forearm_L","forearm_R","shank_L","shank_R")},
            "axialAngularVelocityBeforeAfter":{name:[a["qd"][lookup[name]],b["qd"][lookup[name]]]
                for name in ("forearm_L","forearm_R","shank_L","shank_R")},
        }
    rest=frames[-round(.4*hz):]
    return dict(mode=trace["mode"],pattern=trace["pattern"],hz=hz,dt=dt,mass=mass,unity=trace["unity"],
        finite=all(isfinite(f[k]) for f in frames for k in ("k","g","u","workGrab")) and not trace["failure"],
        failure=trace["failure"],frames=len(frames),grips=[{
            "part":trace["links"][frames[a]["appliedGripLink"]]["name"],
            "firstForce_s":frames[a]["t"],"lastForce_s":frames[b]["t"],
            "maxClearancePelvis_m":max(f["pelvis"]["y"] for f in frames[a:b+1]),
            "grabWork_J":sum(f["workGrab"] for f in frames[a:b+1]),
            "trapezoidGrabWork_J":sum(f["workGrabWrenchApprox"] for f in frames[a:b+1]),
        } for a,b in intervals],
        maxBodyLinear_m_s=max(f["maxLinear"] for f in frames),
        maxBodyAngular_rad_s=max(f["maxAngular"] for f in frames),
        finalWindowMaxCOM_m_s=max(length(f["momentum"])/mass for f in rest),
        finalWindowMaxLink_m_s=max(f["maxLinear"] for f in rest),
        maxPostReleaseMechanicalAddition16ms_J=peak, maxAdditionTick=tick,
        maxPostReleaseStep=event, postReleaseFrames=len(released), motionSpanDeg={
            item["name"]:round(degrees(max(f["q"][item["start"]] for f in frames)-
                min(f["q"][item["start"]] for f in frames)),2)
            for item in trace["links"] if item["name"] in ("forearm_L","forearm_R","shank_L","shank_R")
        })


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("directory",type=Path)
    args=parser.parse_args()
    out={}
    for file in sorted(args.directory.glob("*-browser.json")):
        name=file.stem.removesuffix("-browser")
        browser=json.loads(file.read_text(encoding="utf-8"))
        trace=args.directory/(name+".json")
        out[name]={"browser":browser_metrics(browser),"result":browser.get("result")}
        if trace.exists():
            data=json.loads(trace.read_text(encoding="utf-8"))
            out[name]["physics"]=assess(data)
    (args.directory/"summary.json").write_text(json.dumps(out,indent=2)+"\n",encoding="utf-8")
    for name,item in out.items():
        r=item.get("physics",{})
        if r:
            print(name, "K+ %.2f E+16ms %.2f peakV %.2f rest %.3f" % (
                (r["maxPostReleaseStep"] or {}).get("dK_J",float("nan")),
                r["maxPostReleaseMechanicalAddition16ms_J"] or 0,
                r["maxBodyLinear_m_s"],r["finalWindowMaxCOM_m_s"]),
              "grips", [p["part"] for p in r["grips"]],r["failure"])

if __name__=="__main__":
    main()
