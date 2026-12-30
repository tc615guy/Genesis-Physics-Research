"""Check recorded HUMAN-004 acceptance observations without changing any run."""
import hashlib
import json
import math
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2]
archive = root / "Assets/HUMAN-004/Phase4Archive"
snapshot = root / "Tools/HUMAN-002D/Snapshots/20261229-phase4-v5"
expected = {
    "Human002DBalance.cs": "8e14f9e72ac6d3275927e6a49cefd4804047e42900cf9e2cbae072084c2eebe9",
    "Human002DPhases.cs": "f3c4c7506262113b07f40a4011abe3bf9e7896c64a2ed69f4237f34a490b71df",
}
for name, digest in expected.items():
    original = (snapshot/name).read_bytes()
    migrated = (archive/name).read_bytes()
    assert hashlib.sha256(original).hexdigest() == digest
    assert migrated.replace(b"namespace Phase4Archive {\n", b"", 1)[:-3] == original

def load(folder, key):
    return json.loads((folder/(key+".json")).read_bytes())

def vector(value, axes):
    return [value[axis] for axis in axes]

def angle(left, right):
    a, b = (vector(q, "xyzw") for q in (left, right))
    a = [v / math.hypot(*a) for v in a]
    b = [v / math.hypot(*b) for v in b]
    # Avoid loss of precision from acos(dot) near identical rotations.
    return math.degrees(4*math.atan2(math.dist(a,b),math.hypot(*(x+y for x,y in zip(a,b))))) if sum(x*y for x,y in zip(a,b)) >= 0 else angle(left,{k:-v for k,v in right.items()})

def platform_result(folder):
    on, off = load(folder,"on"), load(folder,"off")
    assert on["deformation"] and not off["deformation"]
    assert len(on["frames"]) == len(off["frames"]) == 480
    rotation, position, cap_difference = 0., 0., 0.
    for a,b in zip(on["frames"],off["frames"]):
        rotation=max(rotation, *(angle(x,y) for x,y in zip(a["rotation"],b["rotation"])))
        position=max(position, *(math.dist(vector(x,"xyz"),vector(y,"xyz")) for x,y in zip(a["position"],b["position"])))
        cap_difference=max(cap_difference, *(abs(x-y) for x,y in zip(a["caps"],b["caps"])))
        for i,name in enumerate(on["bones"]):
            cap=next((cap for prefix,cap in (("foot",100),("thigh",220),("shank",220),("middle_trunk",150),("upper_trunk",150)) if name.startswith(prefix)),35)
            assert max(a["caps"][3*i:3*i+3]) <= cap
    return {
        "INT-01": len(on["bones"])==16 and abs(on["mass"]-75)<1e-4,
        "INT-02": rotation<=1e-6 and position<=1e-8,
        "max_drive_limit_difference_Nm":cap_difference,
        "INT-03": abs(on["restHeight"]-1.75)<=.005,
        "INT-04_geometry": on["triangles"]<=35000 and on["renderers"]<=4,
        "INT-04_actual_draw_calls": None,
        "INT-06": max(on["residual"])<=.0001,
        "INT-07": on["meshColliders"]==0,
        "pose_rotation_max_deg":rotation,"pose_position_max_m":position,
        "visual_height_m":on["restHeight"],"physical_height_m":on["physicalRestHeight"],
        "mass_kg":on["mass"],"triangles":on["triangles"],"renderers":on["renderers"],
        "peaks_m":dict(zip(on["regions"],on["peak"])),"residuals_m":dict(zip(on["regions"],on["residual"])),
    }

editor, chrome = (platform_result(Path(path)) for path in sys.argv[1:])
peak_diff=max(abs(editor["peaks_m"][key]-chrome["peaks_m"][key]) for key in editor["peaks_m"])
print(json.dumps({"editor":editor,"chrome":chrome,"INT-05":peak_diff<=1e-6,"peak_difference_m":peak_diff},indent=2))
