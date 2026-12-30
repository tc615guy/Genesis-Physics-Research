"""Add reproduction dependencies and review links after raw evidence collection."""
import difflib,hashlib,json,shutil
from pathlib import Path
root=Path(__file__).resolve().parents[2]
base=root/'Tools/HUMAN-002D'
out=root/'Tools/GitHubExchange/Human002DPayload'
folder=out/'evidence/HUMAN-002D/20261229-phased-editor-webgl-v1'
for relative in ['Assets/HUMAN-001/Runtime/Human001Telemetry.jslib','Assets/Scripts/RagdollsBootstrap.cs']:
    src=root/relative;dst=folder/'Dependencies'/relative;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,dst)
old=root/'Tools/HUMAN-002/GenesisHandoff/Source/Assets/Scripts/RagdollsBootstrap.cs'
new=root/'Assets/Scripts/RagdollsBootstrap.cs'
diff=''.join(difflib.unified_diff(old.read_text().splitlines(True),new.read_text().splitlines(True),fromfile='archived/Assets/Scripts/RagdollsBootstrap.cs',tofile='current/Assets/Scripts/RagdollsBootstrap.cs'))
(folder/'Methods/BOOTSTRAP-INTEGRATION.patch').write_text(diff,encoding='utf-8')
shutil.copy2(Path(__file__),folder/'Methods/finalize_packet.py')
shutil.copy2(base/'export_review_blobs.py',folder/'Methods/export_review_blobs.py')
shutil.copy2(base/'review-export-provenance.json',folder/'IndependentReviews/review-export-provenance.json')
(out/'research/HUMAN-002D/README.md').write_text('''# HUMAN-002D — experimental phased controller

Implementation: `Unity/Assets/HUMAN-002D/`.

Measurements and report: `../../evidence/HUMAN-002D/20261229-phased-editor-webgl-v1/`.

Use Unity 6000.7.1f1 with the included package manifest and physics/JSON modules. For the existing Ragdolls project, import the new HUMAN-002D folder and apply the minimal bootstrap exclusion shown in `Methods/BOOTSTRAP-INTEGRATION.patch` only if absent. The exact reference body builder and WebGL telemetry bridge are supplied in evidence `Dependencies/Assets/HUMAN-001/Runtime/`; do not create duplicate classes if they already exist. A blank Unity project can use those dependencies without the production bootstrap.

Run Editor: `Human002DExecute.Run` via the recorded CLI arguments in Methods/run_phase.ps1. Build final WebGL: `Human002DWebBuild.Build` with `-buildTarget WebGL`. Serve Builds/HUMAN002D locally; browser driver details and actual exports are included. Local build binaries are deliberately excluded from this research PR.

This candidate is NOT ready for promotion: corrective recovery and final landing-regression cases fail. Better voluntary results in earlier Phase 4 revisions and all failed revisions are preserved. No prior HUMAN source/data or scientific outcome thresholds were modified. Independent GENESIS review requested through Issue #5.
''',encoding='utf-8')
report=folder/'HUMAN002D-EXECUTION.md'
if '## Review exchange and reproduction note' not in report.read_text(encoding='utf-8'):
 with report.open('a',encoding='utf-8') as f:f.write('''

## Review exchange and reproduction note

Independent review request: https://github.com/tc615guy/Genesis-Physics-Research/issues/5 . The original completed PR4 review files are included unchanged and are already published at research commit 8537591. Their historical posting metadata is intentionally unmodified.

Source dependencies include the exact reference builder, WebGL telemetry bridge and current production bootstrap for inspection; the separate integration patch shows the minimal diagnostic exclusion. No large build binaries or Unity caches are uploaded. Use Methods/verify_upload.py --root <research-checkout> to verify both transferred files and decompressed original traces.
''')
manifest={str(p.relative_to(out)).replace('\\','/'):hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(out.rglob('*')) if p.is_file() and p.name!='SHA256-MANIFEST.json'}
(folder/'SHA256-MANIFEST.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
print('Finalized manifest files:',len(manifest))
