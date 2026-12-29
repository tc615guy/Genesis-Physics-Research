import { spawn } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import type {
  ResourceLimits,
  SandboxExecutionResult,
} from '../src/types/genesis.ts';

export type { SandboxExecutionResult };

export const SANDBOX_LIMITS: ResourceLimits = {
  timeoutMs: 4500,
  memoryMb: 128,
  maxOutputBytes: 14000,
  networkDisabled: true,
  allowedModules: [
    'math',
    'cmath',
    'statistics',
    'random',
    'fractions',
    'decimal',
    'itertools',
    'functools',
    'collections',
    'json',
    're',
    'heapq',
    'bisect',
    'time',
  ],
};

const RUNNER_PREAMBLE = `
import ast
import json
import resource
import sys

ALLOWED_MODULES = {
    "math", "cmath", "statistics", "random", "fractions",
    "decimal", "itertools", "functools", "collections",
    "json", "re", "heapq", "bisect", "time"
}

FORBIDDEN_NAMES = {
    "open", "eval", "exec", "compile", "__import__",
    "breakpoint", "input", "globals", "locals", "vars", "dir", "getattr"
}

def validate_ast(source: str) -> None:
    tree = ast.parse(source, mode="exec")
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root = alias.name.split(".")[0]
                if root not in ALLOWED_MODULES:
                    raise PermissionError(f"Module '{root}' is blocked in isolated sandbox.")
        elif isinstance(node, ast.ImportFrom):
            root = (node.module or "").split(".")[0]
            if root not in ALLOWED_MODULES:
                raise PermissionError(f"Module '{root}' is blocked in isolated sandbox.")
        elif isinstance(node, ast.Name):
            if node.id in FORBIDDEN_NAMES:
                raise PermissionError(f"Builtin '{node.id}' is blocked in isolated sandbox.")
        elif isinstance(node, ast.Attribute):
            if node.attr.startswith("__") and node.attr.endswith("__"):
                raise PermissionError(f"Dunder attribute '{node.attr}' is blocked in isolated sandbox.")

def apply_limits() -> None:
    mem_bytes = 128 * 1024 * 1024
    try:
        resource.setrlimit(resource.RLIMIT_CPU, (4, 4))
    except Exception:
        pass
    try:
        resource.setrlimit(resource.RLIMIT_AS, (mem_bytes, mem_bytes))
    except Exception:
        pass
    try:
        resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
    except Exception:
        pass

with open("experiment.py", "r", encoding="utf-8") as f:
    code = f.read()

dataset_rows = []
dataset_meta = None
try:
    with open("dataset.json", "r", encoding="utf-8") as df:
        payload = json.load(df)
        dataset_rows = payload.get("rows", [])
        dataset_meta = payload.get("meta", None)
except FileNotFoundError:
    pass

validate_ast(code)
apply_limits()

safe_builtins = {
    "abs": abs, "all": all, "any": any, "bin": bin, "bool": bool,
    "complex": complex, "dict": dict, "divmod": divmod, "enumerate": enumerate,
    "filter": filter, "float": float, "format": format, "frozenset": frozenset,
    "hex": hex, "int": int, "isinstance": isinstance, "len": len, "list": list,
    "map": map, "max": max, "min": min, "next": next, "oct": oct, "ord": ord,
    "pow": pow, "print": print, "range": range, "repr": repr, "reversed": reversed,
    "round": round, "set": set, "slice": slice, "sorted": sorted, "str": str,
    "sum": sum, "tuple": tuple, "type": type, "zip": zip,
    "Exception": Exception, "ValueError": ValueError, "ZeroDivisionError": ZeroDivisionError,
}

def controlled_import(name, globals=None, locals=None, fromlist=(), level=0):
    root = name.split(".")[0]
    if root not in ALLOWED_MODULES:
        raise PermissionError(f"Module '{root}' is blocked in isolated sandbox.")
    return __import__(name, globals, locals, fromlist, level)

safe_builtins["__import__"] = controlled_import
exec_globals = {
    "__builtins__": safe_builtins,
    "__name__": "__main__",
    "GENESIS_DATASET": dataset_rows,
    "GENESIS_DATASET_META": dataset_meta,
}
exec(compile(code, "experiment.py", "exec"), exec_globals)
`;

function extractParsedMetrics(stdout: string): Record<string, number | string | boolean> {
  const lines = stdout.split('\n').map((l) => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    const candidate = line.startsWith('METRICS_JSON:')
      ? line.slice('METRICS_JSON:'.length).trim()
      : line;
    if (candidate.startsWith('{') && candidate.endsWith('}')) {
      try {
        const parsed = JSON.parse(candidate) as Record<string, unknown>;
        const clean: Record<string, number | string | boolean> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (
            typeof v === 'number' ||
            typeof v === 'string' ||
            typeof v === 'boolean'
          ) {
            clean[k.slice(0, 64)] = typeof v === 'string' ? v.slice(0, 200) : v;
          }
        }
        return clean;
      } catch {
        // continue searching earlier lines
      }
    }
  }
  return {};
}

export interface SandboxDatasetInjection {
  rows: Array<Record<string, string | number | boolean | null>>;
  meta: {
    id: string;
    name: string;
    sha256: string;
    rowCount: number;
    columns: string[];
    sourceType: string;
  };
}

export async function runIsolatedPython(
  code: string,
  dataset?: SandboxDatasetInjection
): Promise<SandboxExecutionResult> {
  if (!code || typeof code !== 'string' || code.length > 20000) {
    return {
      exitCode: 1,
      timedOut: false,
      durationMs: 0,
      stdout: '',
      stderr: 'Code payload is empty or exceeds 20KB safety limit.',
      parsedMetrics: {},
      status: 'blocked',
      resourceLimits: SANDBOX_LIMITS,
    };
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'genesis-sandbox-'));
  const experimentPath = path.join(tempDir, 'experiment.py');
  const runnerPath = path.join(tempDir, 'runner.py');
  const datasetPath = path.join(tempDir, 'dataset.json');

  try {
    await fs.writeFile(experimentPath, code, 'utf8');
    await fs.writeFile(runnerPath, RUNNER_PREAMBLE, 'utf8');
    if (dataset) {
      const serialized = JSON.stringify({
        meta: dataset.meta,
        rows: dataset.rows.slice(0, 2500),
      });
      if (serialized.length <= 1024 * 1024) {
        await fs.writeFile(datasetPath, serialized, 'utf8');
      }
    }

    const start = Date.now();

    return await new Promise<SandboxExecutionResult>((resolve) => {
      const child = spawn('python3', ['-I', runnerPath], {
        cwd: tempDir,
        shell: false,
        env: {
          PATH: '/usr/bin:/bin',
          PYTHONNOUSERSITE: '1',
          PYTHONDONTWRITEBYTECODE: '1',
          PYTHONUNBUFFERED: '1',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, SANDBOX_LIMITS.timeoutMs);

      child.stdout.on('data', (chunk: Buffer) => {
        if (stdout.length < SANDBOX_LIMITS.maxOutputBytes) {
          stdout += chunk.toString('utf8');
          if (stdout.length > SANDBOX_LIMITS.maxOutputBytes) {
            stdout = stdout.slice(0, SANDBOX_LIMITS.maxOutputBytes) + '\n[Output truncated]';
          }
        }
      });

      child.stderr.on('data', (chunk: Buffer) => {
        if (stderr.length < 7500) {
          stderr += chunk.toString('utf8');
          if (stderr.length > 7500) {
            stderr = stderr.slice(0, 7500) + '\n[Stderr truncated]';
          }
        }
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        resolve({
          exitCode: 1,
          timedOut: false,
          durationMs: Date.now() - start,
          stdout: stdout.trim(),
          stderr: err.message,
          parsedMetrics: {},
          status: 'failed',
          resourceLimits: SANDBOX_LIMITS,
        });
      });

      child.on('close', (codeExit) => {
        clearTimeout(timer);
        const durationMs = Date.now() - start;
        const exitCode = typeof codeExit === 'number' ? codeExit : 1;
        const blocked = stderr.includes('PermissionError:') && stderr.includes('blocked in isolated sandbox');
        const status: SandboxExecutionResult['status'] = timedOut
          ? 'timeout'
          : blocked
          ? 'blocked'
          : exitCode === 0
          ? 'passed'
          : 'failed';

        resolve({
          exitCode,
          timedOut,
          durationMs,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          parsedMetrics: extractParsedMetrics(stdout),
          status,
          resourceLimits: SANDBOX_LIMITS,
        });
      });
    });
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
