"""Compare measured Unity fixtures without changing the preregistered gates."""
import argparse
import importlib.util
import json
import math
from pathlib import Path
import statistics

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "Genesis/f166d44b478f/research/HUMAN-005"
PROFILE = ROOT / "Assets/HUMAN-005/Human005Profile.json"
parser=argparse.ArgumentParser()
parser.add_argument("editor",type=Path)
parser.add_argument("web",type=Path)
args=parser.parse_args()
protocol=json.loads((SOURCE/"HUMAN-005-VV-PROTOCOL.json").read_bytes())
gates=protocol["pre_registered_tolerances"]
profile=json.loads(PROFILE.read_bytes())
reference={entry["segment"]:entry["radii"] for entry in profile["inertias"]}
spec=importlib.util.spec_from_file_location("registered",SOURCE/"run_human005_validation.py")
original=importlib.util.module_from_spec(spec)
spec.loader.exec_module(original)

def state(path):
    return json.loads(path.read_bytes())

def anatomy(segments):
    rows=[]
    for segment in segments:
        name=segment["name"]
        kind=name.removesuffix("_L").removesuffix("_R")
        i=segment["inertia"]
        by_axis=[i["x"],i["y"],i["z"]] if kind=="foot" else [i["x"],i["z"],i["y"]]
        radius=[100*math.sqrt(value/segment["mass"])/segment["length"] for value in by_axis]
        base=original.DE_LEVA_MALE[kind]
        legacy=[base["r_sag"],base["r_fro"],base["r_tra"]]
        rows.append({"segment":name,"mass_error_pct":100*segment["mass"]/75-base["mass_pct"],
                     "radii_pct":radius,"corrected_error_pct_sl":[a-b for a,b in zip(radius,reference[kind])],
                     "as_exported_error_pct_sl":[a-b for a,b in zip(radius,legacy)]})
    def max_error(key):
        return max(abs(x) for row in rows for x in row[key])
    return {"rows":rows,"max_mass_pct":max(abs(row["mass_error_pct"]) for row in rows),
            "max_corrected_radius_pct_sl":max_error("corrected_error_pct_sl"),
            "max_as_exported_radius_pct_sl":max_error("as_exported_error_pct_sl"),
            "corrected_radius_pass":max_error("corrected_error_pct_sl")<=gates["T1_radius_of_gyration_pct_sl_abs_error_max"],
            "as_exported_radius_pass":max_error("as_exported_error_pct_sl")<=gates["T1_radius_of_gyration_pct_sl_abs_error_max"]}

def rom(segments):
    references=original.ANATOMICAL_ROM_DEG
    comparisons=[]
    for s in segments:
        part=s["name"]
        name=part.removesuffix("_L").removesuffix("_R")
        left=part.endswith("_L")
        checks={
            "thigh":[("thigh_0_sagittal","x",-1),("thigh_1_axial","y",1),("thigh_2_frontal","z",-1 if left else 1)],
            "shank":[("shank_0_knee","x",1)],
            "foot":[("foot_0_ankle_sag","x",-1),("foot_1_ankle_axial","y",1),("foot_2_ankle_inv","z",1 if left else -1)],
            "upper_arm":[("upper_arm_0_sag","x",-1)],
            "forearm":[("forearm_0_elbow","x",1)],
        }.get(name,[])
        for key,axis,sign in checks:
            native=s[axis]
            limit=sorted([sign*native["x"],sign*native["y"]])
            ref=references[key]
            error=max(abs(a-b) for a,b in zip(limit,ref))
            comparisons.append({"link":part,"clinical_limits_deg":limit,"registered_deg":ref,"max_error_deg":error,
                                "pass":error<=gates["T5_rom_limit_abs_error_max_deg"]})
    return comparisons

def trace(test):
    rows=test["frames"]
    angles=[row["angle"] for row in rows]
    rest=statistics.mean(angles[-test["hz"]:])
    peaks=[(rows[i]["t"],angle-rest) for i,angle in enumerate(angles[1:-1],1)
           if angle>angles[i-1] and angle>=angles[i+1] and angle-rest>1e-6]
    energy=[row["energy"] for row in rows]
    summary={"peak_count_over_2deg":sum(value>=math.radians(2) for _,value in peaks),
             "last_second_mean_angle_deg":math.degrees(rest),"min_deg":math.degrees(min(angles)),
             "max_deg":math.degrees(max(angles)),"max_step_energy_excess_J":max(b-a for a,b in zip(energy,energy[1:])),
             "angle_at_4s_rad":rows[test["hz"]*4]["angle"]}
    summary["fixture_base_verified"]=bool(test.get("fixedBaseImmovable")) and test.get("fixedBaseMaxDriftM",float("inf"))<1e-5
    if not summary["fixture_base_verified"]:
        summary["classification"]="INVALID_FIXTURE_SETUP"
    if "small angle" in test["name"]:
        analytical=2*math.pi*math.sqrt(test["pivotInertia"]/(test["mass"]*9.80665*test["radius"]))
        simulated=(peaks[2][0]-peaks[0][0])/2 if len(peaks)>=3 else None
        error=abs(simulated/analytical-1) if simulated is not None else None
        drift=max(abs(value-energy[0]) for value in energy)/energy[0] if energy[0] else None
        summary.update({"analytical_period_s":analytical,"measured_period_s":simulated,"period_rel_error":error,
                        "period_pass":error is not None and error<=gates["T3_analytical_pendulum_period_rel_error_max"],
                        "relative_energy_drift":drift,"energy_pass":drift is not None and drift<=gates["T6_undamped_energy_drift_rel_max"]})
    elif "release" in test["name"]:
        decrem=math.log(peaks[0][1]/peaks[1][1]) if len(peaks)>=2 else None
        zeta=decrem/math.hypot(2*math.pi,decrem) if decrem is not None else None
        zlo,zhi=gates["T4_healthy_knee_damping_ratio_range"]
        slo,shi=gates["T4_healthy_knee_visible_swings_range"]
        n=summary["peak_count_over_2deg"]
        summary.update({"zeta_estimate":zeta,"range_pass":zeta is not None and zlo<=zeta<=zhi and slo<=n<=shi,
                        "step_energy_pass":summary["max_step_energy_excess_J"]<=gates["T6_damped_energy_excess_max_J"]})
    return summary

def summarize(path):
    data=state(path)
    result={"platform":data["platform"],"unity":data["unity"],"isolated_axis_positive_rotation_deg":data["angularMappingObserved"],
            "full_body_axis_check":data.get("fullBodyMappingObserved")}
    for name in ("original","candidate"):
        result[name]={"inertia":anatomy(data[name]),"rom":rom(data[name])}
    result["torque"]={}
    for i,(joint,axis) in enumerate(zip(data["jointOrder"],"xyz")):
        n=data["heldoutN"][axis]
        a=math.sqrt(data["baselineTorqueSquaredError"][axis]/n)
        b=math.sqrt(data["sourceTorqueSquaredError"][axis]/n)
        gate=gates["T2_passive_moment_rmse_max_Nm"][joint]
        result["torque"][joint]={"n":n,"original_rmse_Nm":a,"candidate_rmse_Nm":b,"gate_Nm":gate,"candidate_pass":b<=gate}
    runs={f"{test['name']} @ {test['hz']} Hz":trace(test) for test in data["swings"]}
    delta=abs(runs["B knee release @ 120 Hz"]["angle_at_4s_rad"]-runs["B knee release @ 480 Hz"]["angle_at_4s_rad"])
    result["runtime_convergence"]={"abs_angle_diff_120_vs_480_at_4s_rad":delta,
        "original_threshold_rad":gates["T7_rk4_temporal_convergence_120_to_480_max"],
        "compatible_with_threshold":delta<=gates["T7_rk4_temporal_convergence_120_to_480_max"]}
    result["fixtures"]=runs
    return result

print(json.dumps({"Editor":summarize(args.editor),"WebGL":summarize(args.web)},indent=2))
