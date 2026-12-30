"""Derive the isolated V1 controller from the audited archive before applying the V1 patch."""
from pathlib import Path
root = Path(__file__).resolve().parents[2]
source = root/"Assets/HUMAN-004/Phase4Archive"
destination = root/"Assets/RagdollsV1"
for old,new in [("Human002DBalance.cs","BalanceController.cs"),("Human002DPhases.cs","BalancePhases.cs")]:
    data = (source/old).read_bytes().replace(b"namespace Phase4Archive",b"namespace RagdollsV1").replace(b"Human002DBalance",b"BalanceController")
    with (destination/new).open("xb") as out:
        out.write(data)
