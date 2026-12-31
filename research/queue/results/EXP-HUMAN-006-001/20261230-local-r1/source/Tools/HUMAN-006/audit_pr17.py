"""Read the exact PR #17 repeat windows, keeping the two event selections distinct."""
from hashlib import sha256
from pathlib import Path
import argparse
import json

parser = argparse.ArgumentParser()
parser.add_argument("reference", type=Path)
parser.add_argument("output", type=Path)
opts = parser.parse_args()
summary = json.loads((opts.reference / "summary.json").read_text(encoding="utf-8"))
rows = {}
for limb in ("ankle", "wrist", "torso"):
    name = f"F-{limb}-repeat-120"
    source = (opts.reference / (name + ".json")).read_bytes()
    trace = json.loads(source)
    row = summary[name]["physics"]
    add = row["maxAdditionTick"]
    largest_k = row["maxPostReleaseStep"]["tick"]
    end = trace["frames"][add]
    window = round(trace["hz"]/60)
    samples = trace["frames"][add-window+1:add+1]
    assert end["tick"] == add and all(f["appliedGripLink"] < 0 for f in samples)
    fields = ("energyDelta","workGrab","workStaticContact","workPropContact","workSelfContact",
              "energyResidualAfterKnownWork","elasticHoldDefect")
    rows[limb] = {
        "source": name, "sourceSha256": sha256(source).hexdigest(),
        "maxAdditionTick": add,"maxPostReleaseKineticIncreaseTick": largest_k,
        "reportedE16J": row["maxPostReleaseMechanicalAddition16ms_J"],
        "sumAtMaxAddition": {field:sum(f[field] for f in samples) for field in fields},
        "samplesAtMaxAddition": samples,
    }
opts.output.parent.mkdir(parents=True,exist_ok=True)
opts.output.write_text(json.dumps(rows,indent=2)+"\n",encoding="utf-8")
