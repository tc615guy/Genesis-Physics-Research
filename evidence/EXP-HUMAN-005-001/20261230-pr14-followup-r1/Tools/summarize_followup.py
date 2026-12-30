"""Score follow-up diagnostics with the published tolerances kept separate."""
import argparse
import csv
import importlib.util
import json
import math
from pathlib import Path

ROOT=Path(__file__).resolve().parents[3]
IMPORT=ROOT/"Genesis/26883f27d2c3/research"
PACKET=IMPORT/"evidence/EXP-HUMAN-005-001/20261230-passive-ab-r1"
HERE=Path(__file__).resolve().parent
G=9.80665

def read(path):
    return json.loads(path.read_bytes())

spec=importlib.util.spec_from_file_location("independent_review",IMPORT/"HUMAN-005/diagnose_pr14_energy_pendulum.py")
diagnostic=importlib.util.module_from_spec(spec)
spec.loader.exec_module(diagnostic)
profile=read(PACKET/"Source/Assets/HUMAN-005/Human005Profile.json")
elastic=diagnostic.make_elastic_fn(profile)
thresholds=read(IMPORT/"HUMAN-005/HUMAN-005-VV-PROTOCOL.json")["pre_registered_tolerances"]
with (HERE/"de_leva_table4_male.csv").open(newline="",encoding="utf-8") as f:
    reference={row["segment"]:row for row in csv.DictReader(f)}
with (IMPORT/"HUMAN-005/external/stanfordnmbl/silder2007_csv/silder2007_knee.csv").open(newline="",encoding="utf-8") as f:
    measured={}
    for row in csv.DictReader(f):
        h,k,a,m=map(float,[row["col0_deg"],row["col2_deg"],row["col3_deg"],row["moment_Nm"]])
        measured.setdefault((h,a),{})[k]=m

def vector(v):
    return [v[k] for k in "xyz"]

def checked_inertia(rows):
    table=[]
    for s in rows:
        key=s["segment"].removesuffix("_L").removesuffix("_R")
        ref=reference[key]
        radius=[float(ref[k]) for k in ("r_sag_pct","r_transverse_pct","r_longitudinal_pct")]
        xyz=[radius[0],radius[1],radius[2]] if key=="foot" else [radius[0],radius[2],radius[1]]
        applied=vector(s["tensor"])
        pulse=vector(s["measuredTensor"])
        expected=[s["mass"]*(s["length"]*r/100)**2 for r in xyz]
        table.append({"name":s["segment"],"axes_xyz_radii_pct":xyz,"expected_kgm2":expected,
            "configured_kgm2":applied,"pulse_kgm2":pulse,
            "mass_pct_error":100*s["mass"]/75-float(ref["mass_pct"]),
            "max_radius_pct_point_error":max(abs(math.sqrt(a/s["mass"])*100/s["length"]-r) for a,r in zip(applied,xyz)),
            "max_pulse_relative_error":max(abs(m/x-1) for m,x in zip(pulse,expected))})
    return {"segment_count":len(table),"axes_probed":3*len(table),
            "max_radius_pct_point_error":max(s["max_radius_pct_point_error"] for s in table),
            "max_pulse_relative_error":max(s["max_pulse_relative_error"] for s in table),"segments":table}

def summarize_hip(t):
    start,end=t["frames"][0],t["frames"][-1]
    return {"name":t["name"],"axis_parent_local":t["parentLocalNativeTwistAxis"],"dof_count":t["dofCount"],
            "first_command_Nm":start["command"],"child_torque_Nm":start["childTorque"],"pelvis_torque_Nm":start["parentTorque"],
            "net_pair_Nm":math.dist(vector(start["childTorque"]),[-x for x in vector(start["parentTorque"])]),
            "legacy_local_quaternion_x":end["legacyLocalRotationX"],"clinical_rotation_deg":math.degrees(end["angle"]-start["angle"]),
            "native_twist_rotation_deg":math.degrees(end["reduced"]["x"]-start["reduced"]["x"])}

def live(path):
    d=read(path)
    f=d["steps"]
    return {"experimental":d["experimental"],"corrected":d["corrected"],"samples":len(f),
            "max_left_hip_moment_Nm":max(abs(x["calculatedMoments"]["x"]) for x in f),
            "max_left_thigh_torque_error_Nm":max(math.dist(vector(x["leftThighObserved"]),vector(x["leftThighExpected"])) for x in f),
            "max_right_thigh_torque_error_Nm":max(math.dist(vector(x["rightThighObserved"]),vector(x["rightThighExpected"])) for x in f),
            "max_pelvis_torque_error_Nm":max(math.dist(vector(x["pelvisObserved"]),vector(x["pelvisExpected"])) for x in f),
            "max_generalized_vs_world_power_error_W":max(abs(x.get("generalizedPower",0)-x.get("worldPairPower",0)) for x in f),
            "max_generalized_vs_native_accumulated_power_error_W":max(abs(x.get("generalizedPower",0)-x.get("accumulatedWorldPower",0)) for x in f),
            "left_hip_motion_span_deg":math.degrees(max(x["clinicalAngles"]["x"] for x in f)-min(x["clinicalAngles"]["x"] for x in f))}

def audit_coordinates(coordinates):
    if coordinates is None:
        return None
    def dot(a,b):
        return sum(x*y for x,y in zip(a,b))
    def error_angle(a,b):
        x=dot(a,b)/(math.sqrt(dot(a,a)*dot(b,b)))
        return math.degrees(math.acos(max(-1,min(1,x))))
    def norm(a):
        return math.sqrt(dot(a,a))
    by_name={item["name"]:item for item in coordinates}
    table=[]
    mirror=[]
    for item in coordinates:
        expected=vector(item["expectedParentAxis"])
        pulses=[]
        for name,sign in (("positive",1),("negative",-1)):
            pulse=item[name]
            motion=vector(pulse["relativeRotationDeg"])
            axial=dot(motion,expected)
            wanted=[pulse["command"]*x for x in expected]
            child=vector(pulse["appliedChildTorque"])
            parent=vector(pulse["appliedParentTorque"])
            pulses.append({"label":name,"rotation_parent_deg":motion,"signed_axial_deg":axial,
                "sign_verified":sign*axial>0,"off_axis_deg":norm([m-axial*x for m,x in zip(motion,expected)]),
                "child_torque_error_Nm":math.dist(child,wanted),"net_torque_Nm":norm([x+y for x,y in zip(child,parent)]),
                "frame_energy_difference_J":pulse["physicalFrameEnergyDifferenceJ"],
                "work_residual_J":pulse["cartesianEnergyDeltaJ"]-pulse["workJ"]})
            if "_L_" in item["name"]:
                other=by_name[item["name"].replace("_L_","_R_")]
                counterpart=name if item["axis"]==0 else "negative" if name=="positive" else "positive"
                mirrored=[motion[0],-motion[1],-motion[2]]
                right=vector(other[counterpart]["relativeRotationDeg"])
                mirror.append({"left":item["name"],"right":other["name"],"left_pulse":name,"right_pulse":counterpart,
                    "difference_deg":math.dist(mirrored,right),"reference_rotation_deg":max(norm(mirrored),norm(right))})
        table.append({"name":item["name"],"expected_parent_axis":expected,
            "historical_frame_error_deg":error_angle(expected,vector(item["historicalParentAxis"])),
            "corrected_frame_error_deg":error_angle(expected,vector(item["correctedParentAxis"])),"pulses":pulses})
    all_pulses=[p for row in table for p in row["pulses"]]
    return {"coordinates":len(table),"historical_aligned_within_0_01_deg":sum(x["historical_frame_error_deg"]<.01 for x in table),
        "corrected_aligned_within_0_01_deg":sum(x["corrected_frame_error_deg"]<.01 for x in table),
        "positive_and_negative_signs_verified":sum(x["sign_verified"] for x in all_pulses),
        "max_child_torque_error_Nm":max(x["child_torque_error_Nm"] for x in all_pulses),
        "max_frame_reexpression_energy_error_J":max(x["frame_energy_difference_J"] for x in all_pulses),
        "max_off_axis_motion_deg":max(x["off_axis_deg"] for x in all_pulses),
        "mirrored_pairs":len(mirror),"max_mirror_error_deg":max(m["difference_deg"] for m in mirror),
        "rows":table,"mirror":mirror}

def equilibrium(spec,m,r):
    left,right=map(math.radians,(spec["min"],spec["max"]))
    pitch=math.radians(spec["pitch"])
    hip=math.radians(spec["hip"])
    def moment(q):
        return -m*G*r*math.sin(pitch+q)+(elastic(q,hip)[0] if spec["elastic"] else 0)
    assert moment(left)>0 and moment(right)<0
    for _ in range(55):
        q=(left+right)*.5
        if moment(q)>0:
            left=q
        else:
            right=q
    return (left+right)*.5

def describe(t):
    s=t["settings"]
    rows=t["frames"]
    support=measured.get((s["hip"],s["ankle"]))
    angles=[math.degrees(f["q"]) for f in rows]
    heldout_domain=bool(support and min(angles)>=min(support)-1e-4 and max(angles)<=max(support)+1e-4)
    raw=rows[-1]
    damped=bool(s["viscous"] or s["angular"])
    result={"settings":s,"implementation":t["implementation"],"dt":t["dt"],
            "angle_range_deg":[min(angles),max(angles)],"exact_sampled_knee_slice":bool(support),
            "entire_release_within_sampled_slice":heldout_domain,
            "max_raw_energy_increase_J":t["maxRawEnergyIncrease"],
            "max_absolute_step_balance_J":t["maxAbsSubstepResidual"],
            "max_positive_step_balance_J":t["maxPositiveSubstepResidual"],
            "max_positive_step_balance_away_from_tagged_stops_J":t["maxPositiveResidualAwayFromStops"],
            "max_elastic_hold_injection_J":t["maxElasticHoldError"],
            "max_cartesian_vs_reduced_energy_J":max(abs(f["energy"]-f["reducedEnergy"]) for f in rows),
            "native_base_drift_m":t["maxBaseDrift"],"max_native_applied_torque_error_Nm":t["maxNativeTorqueError"],
            "external_work_J":raw["externalWorkTotal"],"viscous_dissipation_J":raw["viscousLossTotal"],
            "angular_dissipation_J":raw["angularLossTotal"],"constraint_event_loss_J":raw["constraintLossTotal"],
            "resolved_stop_events":t["resolvedStopEvents"],"unresolved_native_stop_windows":t["unknownStopSteps"],
            "end_balance_J":raw["residual"],"damping_population_validation":"UNVALIDATED_NO_NORMATIVE_TRACES"}
    if len(rows)<10:
        return result
    resting=equilibrium(s,t["mass"],t["radius"])
    stops=[f["t"] for f in rows if f["stop"]]
    low,high=s["min"],s["max"]
    peaks=[]
    for i in range(1,len(rows)-1):
        a,b,c=rows[i-1:i+2]
        if a["q"]<b["q"] and b["q"]>=c["q"] and b["q"]>resting+1e-5:
            deg=angles[i]
            peaks.append({"t":b["t"],"angle_deg":deg,"relative_rad":b["q"]-resting,
                "clipped":deg>=high-.05 or deg<=low+.05 or any(abs(t-b["t"])<=2/s["hz"] for t in stops)})
    couples=[]
    for a,b in zip(peaks,peaks[1:]):
        if a["clipped"] or b["clipped"] or any(a["t"]<=stop<=b["t"] for stop in stops):
            continue
        # Only use pairs beginning above the historical visibility cutoff.
        if math.degrees(a["relative_rad"])<2:
            continue
        decrement=math.log(a["relative_rad"]/b["relative_rad"])
        couples.append({"start_s":a["t"],"end_s":b["t"],"zeta":decrement/math.hypot(math.tau,decrement)})
    result.update({"modeled_equilibrium_deg":math.degrees(resting),
        "visible_peaks":sum(math.degrees(p["relative_rad"])>=2 for p in peaks),
        "peaks":peaks,"unclipped_damping_pairs":couples,
        "release_relative_R2":(peaks[0]["angle_deg"]-angles[0])/(math.degrees(resting)-angles[0])
            if damped and peaks and abs(math.degrees(resting)-angles[0])>1e-4 else None})
    return result

def summarize(folder):
    data=read(folder/"fixtures.json")
    releases=[describe(t) for t in data["releases"]]
    matched=[r for r in releases if r["settings"]["name"].startswith("matched impulse")]
    pair=None
    if len(matched)==2:
        limited,control=[t for t in data["releases"] if t["settings"]["name"].startswith("matched impulse")]
        assert abs(limited["frames"][0]["energy"]-control["frames"][0]["energy"])<1e-7
        pair={"start_energy_J":limited["frames"][0]["energy"],"limited_final_energy_J":limited["frames"][-1]["energy"],
              "control_final_energy_J":control["frames"][-1]["energy"],
              "independent_one_step_stop_difference_J":control["frames"][-1]["energy"]-limited["frames"][-1]["energy"]}
    measured_moment=measured[(45.,0.)][0.]
    model_moment=elastic(0,math.radians(45))[0]
    return {"platform":data["platform"],"unity":data["unity"],"heldout_knee_boundary":{
        "hip_deg":45,"knee_deg":0,"ankle_deg":0,"observed_Nm":measured_moment,"modeled_Nm":model_moment,
        "error_Nm":model_moment-measured_moment},"hip_probes":[summarize_hip(t) for t in data["hipProbes"]],
        "live_runtime":{k:live(folder/f"live-{k}.json") for k in ("A","PR14-B","B")},
        "inertia":checked_inertia(data["inertias"]),"native_constraint_assay":pair,
        "coordinate_audit":audit_coordinates(data.get("coordinateAudit")),"releases":releases}

parser=argparse.ArgumentParser()
parser.add_argument("editor",type=Path)
parser.add_argument("web",type=Path,nargs="?")
args=parser.parse_args()
result={"historical_tolerances":thresholds,"editor":summarize(args.editor)}
if args.web:
    result["web"]=summarize(args.web)
print(json.dumps(result,indent=2))
