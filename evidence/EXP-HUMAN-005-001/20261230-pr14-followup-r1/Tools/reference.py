"""Preserve the published RK4 reference and add work-integrated RK4 checks."""
import argparse
import importlib.util
import json
import math
from pathlib import Path

ROOT=Path(__file__).resolve().parents[3]
REVIEW=ROOT/"Genesis/26883f27d2c3"
HISTORY=ROOT/"Genesis/f166d44b478f/research"
PR14=REVIEW/"research/evidence/EXP-HUMAN-005-001/20261230-passive-ab-r1"
G=9.80665

def import_script(name,path):
    spec=importlib.util.spec_from_file_location(name,path)
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

def rk4_with_work(elastic,m,r,I,hz,damping):
    """Integrate q, v, prescribed work and viscous loss with the same RK4 stages."""
    dt=1/hz
    hip,pitch=math.radians(45),math.radians(-62)
    initial=(math.radians(45),0.,0.,0.)
    state=initial
    def reference_energy(s):
        q,v,_,_=s
        return .5*I*v*v+m*G*r*(1-math.cos(pitch+q))+elastic(q,hip)[1]
    energy=reference_energy(initial)
    previous=0.
    maximum=0.
    maximum_abs=0.
    low,high=state[0],state[0]
    for step in range(hz*8):
        applied=4. if step < hz//4 else 0.
        def f(s):
            q,v,_,_=s
            return (v,(-m*G*r*math.sin(pitch+q)+elastic(q,hip)[0]-damping*v+applied)/I,
                    applied*v,damping*v*v)
        def along(direction,h):
            return tuple(a+h*b for a,b in zip(state,direction))
        k1=f(state)
        k2=f(along(k1,.5*dt))
        k3=f(along(k2,.5*dt))
        k4=f(along(k3,dt))
        state=tuple(x+dt*(a+2*b+2*c+d)/6 for x,a,b,c,d in zip(state,k1,k2,k3,k4))
        low=min(low,state[0])
        high=max(high,state[0])
        residual=reference_energy(state)-energy-state[2]+state[3]
        maximum=max(maximum,residual-previous)
        maximum_abs=max(maximum_abs,abs(residual-previous))
        previous=residual
    return {"hz":hz,"b_Nms_rad":damping,"max_positive_step_error_J":maximum,"max_abs_step_error_J":maximum_abs,
            "final_residual_J":previous,"external_work_J":state[2],"viscous_loss_J":state[3],
            "minimum_deg":math.degrees(low),"maximum_deg":math.degrees(high)}
 
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("out",type=Path)
    out=parser.parse_args().out.resolve()
    out.mkdir(parents=True,exist_ok=False)
    source=HISTORY/"HUMAN-005/run_human005_validation.py"
    original=import_script("frozen_human005_validator",source)
    original.OUT_JSON=out/"original-t1-t7.json"
    original.ROOT=ROOT
    original.main()
    protocol=json.loads((HISTORY/"HUMAN-005/HUMAN-005-VV-PROTOCOL.json").read_bytes())
    g=protocol["pre_registered_tolerances"]
    old=json.loads((HISTORY/"HUMAN-005/HUMAN-005-RESULTS.json").read_bytes())
    got=json.loads(original.OUT_JSON.read_bytes())
    assert old==got,"Frozen results differ semantically"
    diagnostic=import_script("pr14_diagnostic",REVIEW/"research/HUMAN-005/diagnose_pr14_energy_pendulum.py")
    model=json.loads((PR14/"Source/Assets/HUMAN-005/Human005Profile.json").read_bytes())
    parameters=json.loads((PR14/"Runs/unity-editor-r6/fixtures.json").read_bytes())["swings"][6]
    elastic=diagnostic.make_elastic_fn(model)
    checks=[rk4_with_work(elastic,parameters["mass"],parameters["radius"],parameters["pivotInertia"],hz,b)
            for hz in (120,480,960,2400) for b in (0.,model["kneeDamping"])]
    gate=g["T6_damped_energy_excess_max_J"]
    for check in checks:
        check["strict_positive_step_limit_J"]=gate
        check["strict_positive_step_pass"]=check["max_positive_step_error_J"]<=gate
    (out/"reference.json").write_text(json.dumps({"original_suite_semantically_identical":True,
        "frozen_thresholds":g,"reference_pulse_release":checks},indent=2)+"\n",encoding="utf-8")

if __name__=="__main__":
    main()
