"""Stage the measured PGS executable with the selected playable default."""
from pathlib import Path
import argparse
import shutil

parser=argparse.ArgumentParser()
parser.add_argument("source",type=Path)
parser.add_argument("destination",type=Path)
parser.add_argument("--hz",type=int,required=True,choices=(120,240,480))
args=parser.parse_args()

shutil.copytree(args.source,args.destination)
html=args.destination/"index.html"
text=html.read_text(encoding="utf-8")
labels={
    "HUMAN-005 follow-up</title>":"HUMAN-005 Passive Body Stability</title>",
    "A · Original V1</span>":"B · Passive stability</span>",
    "A · PR #15</button>":"A · Original grab</button>",
    "B · Stability</button>":"B · Stable grab</button>",
    'body==="B"?"A · PR #15":"B · Stability candidate"':
        '(body==="B"?"A · Original controls":"B · Passive stability")+" · "+Math.round(value.hz)+" Hz"',
}
for before,after in labels.items():
    if before not in text:
        raise ValueError(before)
    text=text.replace(before,after)
# Keep the floor and feet clear of the control bar. Pointer capture still
# delivers a grab's movement and release if the pointer crosses the bar.
text=text.replace("bottom:max(14px,env(safe-area-inset-bottom));left:50%",
                  "top:max(72px,calc(env(safe-area-inset-top) + 66px));left:50%")
text=text.replace("{#controls{right:16px;left:auto;transform:none}}",
                  "{#controls{top:max(14px,env(safe-area-inset-top));right:16px;left:auto;transform:none}}")
html.write_text(text,encoding="utf-8")
(args.destination/"stability-rate.js").write_text(
    f"window.passiveStabilityConfig={{hz:{args.hz},variant:'F'}};\n",encoding="utf-8"
)
