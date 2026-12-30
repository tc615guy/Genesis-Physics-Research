"""Verify the source data and fit a single passive potential from calibration postures."""
from argparse import ArgumentParser
import csv
import hashlib
import importlib.util
import json
from pathlib import Path

import numpy as np
from scipy.io import loadmat
from scipy.optimize import least_squares

ROOT = Path(__file__).resolve().parents[2]
INPUT = ROOT / "Genesis/f166d44b478f/research"
JOINTS = ("hip", "knee", "ankle")
# de Leva, Table 4, Male. Values are {sagittal, transverse, longitudinal}
# percentages. Head and upper trunk use the cervicale rows. The shank uses AJC.
INERTIA = {
    "head_neck": [30.3,31.5,26.1], "upper_trunk": [50.5,32.0,46.5],
    "middle_trunk": [48.2,38.3,46.8], "pelvis": [61.5,55.1,58.7],
    "upper_arm": [28.5,26.9,15.8], "forearm": [27.6,26.5,12.1],
    "hand": [62.8,51.3,40.1], "thigh": [32.9,32.9,14.9],
    "shank": [25.1,24.6,10.2], "foot": [25.7,24.5,12.4],
}

def read_inputs():
    source = INPUT / "HUMAN-005/external/stanfordnmbl"
    provenance = json.loads((source / "PROVENANCE.json").read_bytes())
    for path, spec in provenance["files"].items():
        data = (source / path).read_bytes()
        assert len(data) == spec["bytes"] and hashlib.sha256(data).hexdigest() == spec["sha256"], path
    raw = loadmat(source / "DigitizedPassiveMoments_Silder2007.mat")
    rows = {}
    for j, joint in enumerate(JOINTS):
        with (source / f"silder2007_csv/silder2007_{joint}.csv").open(encoding="utf8") as stream:
            names = ("col0_deg", "col1_deg", "col2_deg", "col3_deg", "moment_Nm")
            values = np.array([[float(row[n]) for n in names] for row in csv.DictReader(stream)])
        assert np.array_equal(values[:, :4], raw["JAngles"][0, j][:, :4])
        moments = raw["PassiveM"][0, j][:, 0]
        assert np.max(np.abs(values[:, 4] - moments)) <= 5.001e-6
        rows[joint] = np.column_stack((values[:, [0, 2, 3]], moments))
    return rows

def direction(ratios):
    rf, hm, ga = ratios
    return np.array([[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[-1,rf,0],[1,-hm,0],[0,-ga,1]])

def torque(params, q):
    v = direction(params[-3:])
    f = np.exp(np.clip(params[:8] + q @ v.T * params[8:16], -65, 40))
    return -f @ v

def split_rows(rows, split):
    calibration, heldout = [], []
    for index, joint in enumerate(JOINTS):
        for h, k, a, t in rows[joint]:
            if joint == "knee":
                loc = [round(h), round(a)]
                cal_key, val_key = "knee_calibration_hip_ankle_deg", "knee_validation_hip_ankle_deg"
            else:
                loc = round(k)
                cal_key, val_key = joint+"_calibration_knee_deg", joint+"_validation_knee_deg"
            assert (loc in split[cal_key]) != (loc in split[val_key])
            (calibration if loc in split[cal_key] else heldout).append((h,k,a,t,index))
    return np.array(calibration), np.array(heldout)

def calibrate(rows, split):
    calibration, heldout = split_rows(rows, split)
    q, observed, indices = np.radians(calibration[:, :3]), calibration[:, 3], calibration[:, 4].astype(int)

    def residual(p):
        return torque(p, q)[np.arange(len(q)), indices] - observed

    initial = np.array([-2,1,-4,1,-1,-3,-3,0, 3,4,3,4,5,3,4,5, .65,.7,.4])
    lo = np.array([-20]*8+[.05]*8+[.05]*3)
    hi = np.array([6]*8+[20]*8+[1.5]*3)
    rng = np.random.default_rng(5001)
    candidates = []
    for run in range(12):
        start = initial if run == 0 else np.clip(initial + rng.normal(0,.8,19),lo+.001,hi-.001)
        candidates.append(least_squares(residual,start,bounds=(lo,hi),max_nfev=1400))
    best = min(candidates,key=lambda result: result.cost)
    return best, calibration, heldout

def empirical_rows(params, calibration, heldout, tolerance):
    output = {}
    for i, joint in enumerate(JOINTS):
        def describe(data):
            sample = data[data[:,4]==i]
            obs = sample[:,3]
            delta = torque(params,np.radians(sample[:,:3]))[:, i] - obs
            return {"n": len(sample), "rmse_Nm": float(np.sqrt(np.mean(delta**2))),
                    "max_abs_Nm": float(np.max(np.abs(delta))), "zero_torque_rmse_Nm": float(np.sqrt(np.mean(obs**2)))}
        c, v = describe(calibration), describe(heldout)
        output[joint] = {"calibration": c, "heldout": v, "threshold_Nm": tolerance[joint],
                         "pass": v["rmse_Nm"] <= tolerance[joint]}
    return output

def main():
    parser = ArgumentParser()
    parser.add_argument("evidence", type=Path)
    args = parser.parse_args()
    output = args.evidence
    output.mkdir(parents=True, exist_ok=False)
    protocol = json.loads((INPUT / "HUMAN-005/HUMAN-005-VV-PROTOCOL.json").read_bytes())
    tolerance = protocol["pre_registered_tolerances"]["T2_passive_moment_rmse_max_Nm"]
    rows = read_inputs()
    best, cal, held = calibrate(rows, protocol["experimental_datasets"]["silder_2007_via_stanfordnmbl"]["calibration_validation_split"])
    fit = empirical_rows(best.x, cal, held, tolerance)
    v = direction(best.x[-3:])
    # Use the observed angle envelope only for numerical continuation. No response
    # from held-out curves participates in the fit or the extension rule.
    observed_angles = np.radians(np.vstack([cal, held])[:, :3])
    stretch = observed_angles @ v.T
    terms = [{"axis": vector.tolist(), "logAmplitude": log_a, "slope": slope, "maxStretch": limit}
             for vector, log_a, slope, limit in zip(v, best.x[:8], best.x[8:16], stretch.max(axis=0))]
    unity_params = {"terms": terms, "inertias": [{"segment": k, "radii": x} for k,x in INERTIA.items()],
                    "kneeDamping": 1.0}
    (output / "fit.json").write_text(json.dumps({
        "formula":"potential exponential in signed joint combination, tangent continuation above observed stretch",
        "optimizerCost": best.cost, "optimizerEvaluations": best.nfev, "optimizerConverged": bool(best.success),
        "parameters": unity_params, "heldout": fit,
    }, indent=2)+"\n",encoding="utf8")
    params_path=ROOT/"Assets/HUMAN-005/Human005Profile.json"
    params_path.parent.mkdir(exist_ok=True)
    params_path.write_text(json.dumps(unity_params,indent=2)+"\n",encoding="utf8")
    with (output/"heldout.csv").open("w",newline="",encoding="utf8") as stream:
        writer=csv.writer(stream)
        writer.writerow(["hip_deg","knee_deg","ankle_deg","observed_Nm","joint","potential_Nm"])
        for h,k,a,y,j in held:
            writer.writerow([h,k,a,y,JOINTS[int(j)],torque(best.x,np.radians([[h,k,a]]))[0,int(j)]])
    print(json.dumps(fit,indent=2),flush=True)

    path=INPUT/"HUMAN-005/run_human005_validation.py"
    spec=importlib.util.spec_from_file_location("original_human005_validation",path)
    validation=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(validation)
    validation.OUT_JSON=(output/"original-suite-rerun.json").resolve()
    # The upstream reporter prints an output location relative to its root.
    # Imported paths were resolved on module load, so only the display root changes.
    validation.ROOT=ROOT
    validation.main()

if __name__=="__main__":
    main()
