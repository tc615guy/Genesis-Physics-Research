"""Minimal Warp API changes only. Frozen v0.1 scientific logic retained to reveal remaining failures."""
import sys, pathlib, hashlib, subprocess
src=pathlib.Path(sys.argv[1]).resolve()/'research/HUMAN-003/runpod_h3_b0_deformable_bench.py'
out=pathlib.Path(sys.argv[2]).resolve()
text=src.read_bytes()
assert hashlib.sha256(text).hexdigest()=='b0c062c8a3b5c79d048fa4d9bdfe6785c4fd76b46083d026a4bf9131d30b8417'
path=out/'compatibility-only/research/HUMAN-003'
path.mkdir(parents=True,exist_ok=False)
(path/src.name).write_bytes(text.replace(b'wp.mat33(',b'wp.matrix_from_cols(').replace(b'wp.get_mempool_used(',b'wp.get_mempool_used_mem_current('))
subprocess.run([sys.executable,'-B',str(pathlib.Path(__file__).with_name("audit_original.py")),str(out/'compatibility-only'),str(out/'diagnostic')],check=True)
