"""Read-only package integrity and extraction verification; no scientific pass/fail gates."""
import argparse
import csv
import hashlib
import json
import math
from pathlib import Path

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--package',type=Path,default=Path(__file__).resolve().parent)
    root=parser.parse_args().package.resolve()
    manifest=json.loads((root/'MANIFEST-SHA256.json').read_text())
    for relative,expected in manifest.items():
        target=(root/relative).resolve()
        assert target.is_relative_to(root),relative
        assert hashlib.sha256(target.read_bytes()).hexdigest()==expected,relative
    trials=0;samples=0
    for trial_file in (root/'SteppingExperiments').rglob('recorded-trial.json'):
        record=json.loads(trial_file.read_text())
        original=json.loads((root/'Evidence'/record['source_dataset']).read_text())
        trial=next(t for t in original['trials'] if t['name']==record['trial']['name'])
        assert record['trial']==trial,trial_file
        with (trial_file.parent/'recorded-and-derived-timeseries.csv').open(newline='') as f:
            rows=list(csv.DictReader(f))
        assert len(rows)==len(trial['samples'])
        for row,sample in zip(rows,trial['samples']):
            assert float(row['t_s'])==sample['t']
            assert float(row['com_x_m'])==sample['com']['x']
            assert row['leftContact']==str(sample['leftContact'])
            assert row['rightContact']==str(sample['rightContact'])
            omega=math.sqrt(9.80665/max(.25,sample['com']['y']))
            assert float(row['derived_xcom_x_m'])==sample['com']['x']+sample['velocity']['x']/omega
            assert float(row['derived_xcom_z_m'])==sample['com']['z']+sample['velocity']['z']/omega
        samples+=len(rows);trials+=1
    summary=json.loads((root/'all-trials-summary.json').read_text())
    assert len(summary)==30 and trials==10
    assert json.loads((root/'source-preservation.json').read_text())['unchanged']
    print(json.dumps({'integrity':'PASS','hashed_files':len(manifest),'extracted_trials_verified':trials,'timeseries_rows_verified':samples,'scenario_results_preserved':len(summary),'scientific_validation':'NOT PERFORMED; existing gate labels preserved'},indent=2))

if __name__=='__main__':main()
