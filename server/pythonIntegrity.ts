import { spawn } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { Type } from '@google/genai';
import type {
  CanonicalEvidenceLabel,
  CircularityFlag,
  CodeAttemptRecord,
  DatasetProvenance,
  FrozenExperimentSpec,
  IntegrityAuditReport,
  LabMode,
  SandboxExecutionResult,
} from '../src/types/genesis.ts';
import { generateWithFreeFallback } from './geminiClient.ts';
import {
  runIsolatedPython,
  SANDBOX_LIMITS,
  type SandboxDatasetInjection,
} from './pythonSandbox.ts';

const AST_INSPECTOR_SCRIPT = `
import ast
import json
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

with open("candidate.py", "r", encoding="utf-8") as f:
    src = f.read()

with open("config.json", "r", encoding="utf-8") as cf:
    cfg = json.load(cf)

financial_mode = bool(cfg.get("financialMode", False))
has_external_dataset = bool(cfg.get("hasExternalDataset", False))

result = {
    "syntaxValid": False,
    "syntaxError": None,
    "blockedOps": [],
    "flags": [],
    "usesRandomSimulation": False,
    "usesExternalDataset": False,
    "declaredMetricKeys": [],
    "isDeterministicPureMath": False,
}

try:
    tree = ast.parse(src, mode="exec")
    result["syntaxValid"] = True
except SyntaxError as e:
    result["syntaxError"] = f"{e.__class__.__name__}: {e.msg} (line {e.lineno}, col {e.offset})"
    print(json.dumps(result))
    sys.exit(0)

OUTCOME_VAR_HINTS = (
    "reduction", "capital_reduction", "savings", "alpha", "excess_return",
    "yield_boost", "net_yield", "roi", "sharpe", "win_rate", "success_prob",
    "success_probability", "accuracy", "effect_delta", "improvement", "criterion_met"
)
PROB_VAR_HINTS = (
    "success_prob", "success_probability", "prob_success", "win_prob",
    "adoption_prob", "conversion_prob", "p_success"
)
DEMAND_VAR_HINTS = (
    "demand", "paying_customers", "customer_count", "monthly_revenue",
    "willingness_to_pay", "wtp", "market_demand", "addressable_demand",
    "subscriber_count", "captured_volume"
)
BASELINE_HINTS = ("null_baseline", "baseline_cost", "baseline_return", "baseline_score", "baseline")
PRED_VAR_HINTS = ("pred", "c_pred", "predicted", "expected", "theoretical", "forecast", "model_out")
OBS_VAR_HINTS = ("obs", "c_invitro", "c_obs", "observed", "actual", "empirical", "historical", "measured")
COST_VAR_HINTS = ("fee", "fees", "gas", "slippage", "interest", "borrow_cost", "liability", "liabilities", "flash_fee", "cost", "tx_cost", "funding")
FIN_DOMAIN_HINTS = ("flash_loan", "borrow", "leverage", "collateral", "arbitrage", "liquidation", "vault", "yield", "margin", "swap", "lending")

assigned_constants = {}
used_names = set()
random_calls = 0
external_refs = 0
has_cost_var = False
has_financial_terms = False
saw_loops_or_funcs = False
top_assign_nodes = []

lower_src = src.lower()
for term in FIN_DOMAIN_HINTS:
    if term in lower_src:
        has_financial_terms = True
        break

def is_pure_constant(node):
    if isinstance(node, ast.Constant):
        return isinstance(node.value, (int, float, bool))
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
        return isinstance(node.operand, ast.Constant) and isinstance(node.operand.operand if hasattr(node.operand, "operand") else node.operand.value, (int, float))
    return False

def extract_const_value(node):
    if isinstance(node, ast.Constant):
        return node.value
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub) and isinstance(node.operand, ast.Constant):
        return -node.operand.value
    return None

def expr_contains_random(node):
    for sub in ast.walk(node):
        if isinstance(sub, ast.Call):
            if isinstance(sub.func, ast.Attribute) and isinstance(sub.func.value, ast.Name) and sub.func.value.id == "random":
                return True
            if isinstance(sub.func, ast.Name) and sub.func.id in ("gauss", "uniform", "normalvariate", "random", "randint", "triangular"):
                return True
    return False

def expr_names(node):
    names = set()
    for sub in ast.walk(node):
        if isinstance(sub, ast.Name):
            names.add(sub.id)
    return names

def add_flag(code, severity, message, lineno=None):
    for existing in result["flags"]:
        if existing["code"] == code and existing.get("lineNumber") == lineno:
            return
    result["flags"].append({
        "code": code,
        "severity": severity,
        "message": message,
        "lineNumber": lineno,
    })

for node in ast.walk(tree):
    if isinstance(node, ast.Import):
        for alias in node.names:
            root = alias.name.split(".")[0]
            if root == "random":
                result["usesRandomSimulation"] = True
            if root not in ALLOWED_MODULES:
                result["blockedOps"].append(f"Blocked import: {root}")
    elif isinstance(node, ast.ImportFrom):
        root = (node.module or "").split(".")[0]
        if root == "random":
            result["usesRandomSimulation"] = True
        if root not in ALLOWED_MODULES:
            result["blockedOps"].append(f"Blocked import-from: {root}")
    elif isinstance(node, ast.Name):
        used_names.add(node.id)
        if node.id in FORBIDDEN_NAMES:
            result["blockedOps"].append(f"Blocked builtin: {node.id}")
        if node.id == "GENESIS_DATASET":
            external_refs += 1
            result["usesExternalDataset"] = True
    elif isinstance(node, ast.Attribute):
        if node.attr.startswith("__") and node.attr.endswith("__"):
            result["blockedOps"].append(f"Blocked dunder: {node.attr}")
    elif isinstance(node, (ast.For, ast.While, ast.FunctionDef)):
        saw_loops_or_funcs = True

    if isinstance(node, ast.Call):
        if isinstance(node.func, ast.Attribute) and isinstance(node.func.value, ast.Name) and node.func.value.id == "random":
            if node.func.attr != "seed":
                random_calls += 1
                result["usesRandomSimulation"] = True
        if isinstance(node.func, ast.Name) and node.func.id in ("gauss", "uniform", "normalvariate", "randint"):
            random_calls += 1
            result["usesRandomSimulation"] = True

    if isinstance(node, ast.Assign):
        top_assign_nodes.append(node)
        for target in node.targets:
            if isinstance(target, ast.Name):
                tname = target.id.lower()
                for ch in COST_VAR_HINTS:
                    if ch in tname:
                        has_cost_var = True
                if is_pure_constant(node.value):
                    val = extract_const_value(node.value)
                    assigned_constants[target.id] = val
                    if tname == "criterion_met" and val is True:
                        add_flag("HARDCODED_OUTCOME", "critical", "Variable 'criterion_met' was directly assigned boolean literal True without quantitative evaluation.", node.lineno)
                    elif any(h == tname or tname.endswith("_" + h) or h in tname for h in PROB_VAR_HINTS):
                        if not has_external_dataset:
                            add_flag("INVENTED_PROBABILITY", "critical", f"Probability parameter '{target.id} = {val}' was assigned as an arbitrary constant without empirical calibration.", node.lineno)
                    elif any(h in tname for h in DEMAND_VAR_HINTS):
                        if not has_external_dataset:
                            add_flag("ASSUMED_DEMAND", "critical", f"Market demand/revenue variable '{target.id} = {val}' was assumed as a constant instead of measured from external records.", node.lineno)
                    elif any(h == tname or tname.endswith("_" + h) for h in OUTCOME_VAR_HINTS):
                        if isinstance(val, (int, float)) and not isinstance(val, bool) and val != 0:
                            add_flag("HARDCODED_OUTCOME", "critical", f"Outcome metric '{target.id} = {val}' was hardcoded as a constant instead of computed from simulation or data.", node.lineno)

                # Prediction-derived synthetic data check (e.g., c_invitro = c_pred * (1 + random...))
                if any(oh in tname for oh in OBS_VAR_HINTS):
                    rhs_names = {n.lower() for n in expr_names(node.value)}
                    uses_pred = any(any(ph in rn for ph in PRED_VAR_HINTS) for rn in rhs_names)
                    if uses_pred and expr_contains_random(node.value):
                        add_flag("PREDICTION_DERIVED_DATA", "critical", f"Observed variable '{target.id}' is synthetically generated from model prediction + noise.", node.lineno)

    # Check dict literals for METRICS_JSON output
    if isinstance(node, ast.Dict):
        keys_found = []
        kv = {}
        for k_node, v_node in zip(node.keys, node.values):
            if isinstance(k_node, ast.Constant) and isinstance(k_node.value, str):
                keys_found.append(k_node.value)
                kv[k_node.value] = v_node
        if "criterion_met" in keys_found or "effect_delta" in keys_found:
            result["declaredMetricKeys"] = keys_found
            crit_node = kv.get("criterion_met")
            if crit_node is not None and is_pure_constant(crit_node) and extract_const_value(crit_node) is True:
                add_flag("HARDCODED_OUTCOME", "critical", "Metrics dictionary sets 'criterion_met': True directly to a boolean literal.", crit_node.lineno)
            for mk, mv in kv.items():
                mkl = mk.lower()
                if mkl in ("capital_reduction", "savings_pct", "alpha", "excess_return", "effect_delta", "success_prob"):
                    if is_pure_constant(mv) and extract_const_value(mv) not in (0, 0.0, False):
                        add_flag("HARDCODED_OUTCOME", "critical", f"Metrics dictionary hardcodes '{mk}' to constant {extract_const_value(mv)}.", mv.lineno)

    # Check guaranteed-pass comparisons (comparing two constants or identical expressions)
    if isinstance(node, ast.Compare):
        if len(node.comparators) == 1:
            left_const = is_pure_constant(node.left)
            right_const = is_pure_constant(node.comparators[0])
            if left_const and right_const:
                add_flag("GUARANTEED_PASS_THRESHOLD", "high", "Comparison evaluates two fixed constants directly (tautological threshold).", node.lineno)
            elif isinstance(node.left, ast.Name) and isinstance(node.comparators[0], ast.Name):
                if node.left.id == node.comparators[0].id:
                    add_flag("GUARANTEED_PASS_THRESHOLD", "critical", f"Tautological self-comparison on '{node.left.id}'.", node.lineno)
                elif node.left.id in assigned_constants and node.comparators[0].id in assigned_constants:
                    add_flag("GUARANTEED_PASS_THRESHOLD", "high", f"Comparison checks two hardcoded constants ('{node.left.id}' vs '{node.comparators[0].id}').", node.lineno)

    # Check disadvantaged baseline (e.g. baseline = 0 compared with constant treatment > 0)
    if isinstance(node, ast.Compare) and isinstance(node.left, ast.Name):
        lname = node.left.id.lower()
        if any(bh == lname for bh in BASELINE_HINTS) and node.left.id in assigned_constants:
            bval = assigned_constants[node.left.id]
            if bval in (0, 0.0) and not saw_loops_or_funcs:
                add_flag("DISADVANTAGED_BASELINE", "high", f"Baseline '{node.left.id}' is fixed at 0 without running a null control model.", node.lineno)

    # Check train/eval leakage: calling a score/eval function with identical array twice or comparing slice to itself
    if isinstance(node, ast.Call) and len(node.args) >= 2:
        if isinstance(node.args[0], ast.Name) and isinstance(node.args[1], ast.Name):
            fname = node.func.id.lower() if isinstance(node.func, ast.Name) else ""
            if any(k in fname for k in ("eval", "score", "error", "mse", "mae", "r2", "compare", "accuracy")):
                if node.args[0].id == node.args[1].id:
                    add_flag("TRAIN_EVAL_LEAKAGE", "critical", f"Evaluation function '{fname}' compares identical argument '{node.args[0].id}' against itself.", node.lineno)

# Also check comprehension / list generation of synthetic data from prediction
for node in ast.walk(tree):
    if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
        tname = node.targets[0].id.lower()
        if any(oh in tname for oh in OBS_VAR_HINTS) and isinstance(node.value, ast.ListComp):
            elt_names = {n.lower() for n in expr_names(node.value.elt)}
            if any(any(ph in en for ph in PRED_VAR_HINTS) for en in elt_names) and expr_contains_random(node.value.elt):
                add_flag("PREDICTION_DERIVED_DATA", "critical", f"Synthetic list '{node.targets[0].id}' is derived directly from predicted values plus random noise.", node.lineno)

if (financial_mode or has_financial_terms) and not has_cost_var:
    # Only flag omitted liabilities if claiming positive financial outcomes/yield/reduction
    outcome_mentions = any(k in lower_src for k in ("reduction", "profit", "yield", "arbitrage", "surplus", "roi", "savings"))
    if outcome_mentions:
        add_flag("OMITTED_LIABILITIES", "high", "Financial claim omits explicit transaction costs, gas/flash-loan fees, borrow interest, or liquidation liabilities.", None)

if random_calls == 0 and not result["usesExternalDataset"] and not result["blockedOps"]:
    result["isDeterministicPureMath"] = True

print(json.dumps(result))
`;

interface AstInspectionRaw {
  syntaxValid: boolean;
  syntaxError: string | null;
  blockedOps: string[];
  flags: CircularityFlag[];
  usesRandomSimulation: boolean;
  usesExternalDataset: boolean;
  declaredMetricKeys: string[];
  isDeterministicPureMath: boolean;
}

export function scanUnicodeArtifacts(code: string): string[] {
  const artifacts: string[] = [];
  if (/[\u201C\u201D]/.test(code)) artifacts.push('Smart double quotes (“ ”)');
  if (/[\u2018\u2019]/.test(code)) artifacts.push('Smart single quotes (‘ ’)');
  if (/[\u200B-\u200F\uFEFF]/.test(code)) artifacts.push('Zero-width / BOM invisible characters');
  if (/[\uFF01-\uFF5E]/.test(code)) artifacts.push('Fullwidth ASCII punctuation/characters');
  if (/\u00A0/.test(code)) artifacts.push('Non-breaking spaces (U+00A0)');
  if (/[\u2212\u2013\u2014]/.test(code)) artifacts.push('Typographic minus/dash (U+2212 / U+2013 / U+2014)');
  if (/^```/m.test(code)) artifacts.push('Unstripped Markdown code fence');
  return artifacts;
}

export function sanitizeUnicodeInCode(code: string): string {
  let out = code
    .replace(/^```(?:python3?|py)?\s*\n?/i, '')
    .replace(/\n?```\s*$/i, '')
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2212\u2013\u2014]/g, '-');

  // Convert fullwidth ASCII block (U+FF01..U+FF5E) -> ASCII (U+0021..U+007E)
  out = out.replace(/[\uFF01-\uFF5E]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
  );
  return out;
}

export async function inspectPythonAst(
  code: string,
  options?: {
    financialMode?: boolean;
    hasExternalDataset?: boolean;
  }
): Promise<AstInspectionRaw> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'genesis-ast-'));
  try {
    await fs.writeFile(path.join(tempDir, 'candidate.py'), code, 'utf8');
    await fs.writeFile(
      path.join(tempDir, 'inspector.py'),
      AST_INSPECTOR_SCRIPT,
      'utf8'
    );
    await fs.writeFile(
      path.join(tempDir, 'config.json'),
      JSON.stringify({
        financialMode: Boolean(options?.financialMode),
        hasExternalDataset: Boolean(options?.hasExternalDataset),
      }),
      'utf8'
    );

    const stdout = await new Promise<string>((resolve, reject) => {
      const child = spawn('python3', ['-I', 'inspector.py'], {
        cwd: tempDir,
        shell: false,
        env: { PATH: '/usr/bin:/bin', PYTHONNOUSERSITE: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let out = '';
      let err = '';
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error('AST inspector timeout'));
      }, 2500);
      child.stdout.on('data', (c: Buffer) => {
        out += c.toString('utf8');
      });
      child.stderr.on('data', (c: Buffer) => {
        err += c.toString('utf8');
      });
      child.on('error', (e) => {
        clearTimeout(timer);
        reject(e);
      });
      child.on('close', (codeExit) => {
        clearTimeout(timer);
        if (codeExit !== 0 && !out.trim()) {
          reject(new Error(err || `Inspector exited ${codeExit}`));
        } else {
          resolve(out.trim());
        }
      });
    });

    return JSON.parse(stdout) as AstInspectionRaw;
  } catch (err) {
    return {
      syntaxValid: false,
      syntaxError: err instanceof Error ? err.message : 'AST inspection failed',
      blockedOps: [],
      flags: [],
      usesRandomSimulation: false,
      usesExternalDataset: false,
      declaredMetricKeys: [],
      isDeterministicPureMath: false,
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function repairSyntaxWithGemini(
  brokenCode: string,
  syntaxError: string
): Promise<string | null> {
  if (!process.env.GEMINI_API_KEY) return null;
  try {
    const response = await generateWithFreeFallback(
      {
        contents: `Fix ONLY the Python syntax / Unicode error in this script without altering any assertions, numerical constants, hypotheses, or test logic:

SYNTAX ERROR: ${syntaxError}

CODE:
${brokenCode.slice(0, 16000)}`,
        config: {
          systemInstruction:
            'You are a strict Python 3.11 syntax repair formatter. Fix only syntax/indentation/Unicode delimiters. Never change mathematical formulas, thresholds, or test pass/fail logic.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              repairedCode: { type: Type.STRING },
            },
            required: ['repairedCode'],
          },
        },
      },
      30000
    );
    const parsed = JSON.parse(response.text || '{}') as { repairedCode?: string };
    return parsed.repairedCode?.trim() ? parsed.repairedCode : null;
  } catch {
    return null;
  }
}

export function checkFrozenSpecDrift(
  code: string,
  parsedMetrics: Record<string, number | string | boolean>,
  frozenSpec?: FrozenExperimentSpec
): CircularityFlag[] {
  if (!frozenSpec) return [];
  const flags: CircularityFlag[] = [];
  const metricKeys = Object.keys(parsedMetrics);
  if (metricKeys.length > 0 && frozenSpec.primaryMetrics.length > 0) {
    const schemaMetrics = frozenSpec.primaryMetrics.filter((m) =>
      /^[a-z_][a-z0-9_]*$/i.test(m.trim())
    );
    const missingSchemaMetrics = schemaMetrics.filter(
      (m) => !metricKeys.includes(m.trim())
    );
    if (missingSchemaMetrics.length > 0) {
      flags.push({
        code: 'POST_HOC_THRESHOLD_DRIFT',
        severity: 'high',
        message: `Pre-registered primary metric(s) (${missingSchemaMetrics.join(', ')}) were omitted or replaced after experiment specification freeze.`,
      });
      return flags;
    }

    const missing = frozenSpec.primaryMetrics.filter(
      (m) => !metricKeys.includes(m) && !code.includes(m)
    );
    if (missing.length === frozenSpec.primaryMetrics.length) {
      flags.push({
        code: 'POST_HOC_THRESHOLD_DRIFT',
        severity: 'high',
        message: `Pre-registered primary metrics (${frozenSpec.primaryMetrics.join(', ')}) were omitted or replaced after experiment specification freeze.`,
      });
    }
  }
  return flags;
}

export function auditCalculatedMetrics(
  sandboxResult: SandboxExecutionResult
): { ran: boolean; matchesReported: boolean; summary: string } {
  const m = sandboxResult.parsedMetrics;
  if (sandboxResult.status !== 'passed') {
    return {
      ran: false,
      matchesReported: false,
      summary: 'Skipped calculation audit because sandbox did not exit cleanly.',
    };
  }
  if (Object.keys(m).length === 0) {
    return {
      ran: true,
      matchesReported: false,
      summary: 'No structured METRICS_JSON object emitted by script.',
    };
  }
  for (const [k, v] of Object.entries(m)) {
    if (typeof v === 'number' && !Number.isFinite(v)) {
      return {
        ran: true,
        matchesReported: false,
        summary: `Metric '${k}' is non-finite (NaN/Infinity).`,
      };
    }
  }
  if (
    typeof m.criterion_met === 'boolean' &&
    m.criterion_met === true &&
    typeof m.effect_delta === 'number' &&
    typeof m.null_baseline === 'number' &&
    m.effect_delta === 0 &&
    m.null_baseline === 0 &&
    !('exact_match' in m) &&
    !('invariant_error' in m)
  ) {
    return {
      ran: true,
      matchesReported: false,
      summary:
        'Reported criterion_met=True despite zero effect_delta and zero null_baseline.',
    };
  }
  return {
    ran: true,
    matchesReported: true,
    summary: `Validated ${Object.keys(m).length} finite structured metrics.`,
  };
}

export interface RigorousExperimentOptions {
  labMode?: LabMode;
  dataset?: SandboxDatasetInjection;
  datasetProvenance?: DatasetProvenance[];
  frozenSpec?: FrozenExperimentSpec;
  allowGeminiSyntaxRepair?: boolean;
  verifyReproducibility?: boolean;
}

export async function runRigorousPythonExperiment(
  rawCode: string,
  options: RigorousExperimentOptions = {}
): Promise<{
  finalCode: string;
  sandboxResult: SandboxExecutionResult;
  integrityReport: IntegrityAuditReport;
}> {
  const repairAttempts: CodeAttemptRecord[] = [];
  const initialArtifacts = scanUnicodeArtifacts(rawCode);
  const financialMode = options.labMode === 'financial_discovery';
  const hasExternalDataset = Boolean(
    options.dataset && options.dataset.rows.length > 0
  );

  // Step 1: Inspect initial code verbatim
  let currentCode = rawCode;
  let astCheck = await inspectPythonAst(currentCode, {
    financialMode,
    hasExternalDataset,
  });

  repairAttempts.push({
    attempt: 1,
    stage: 'initial',
    code: rawCode,
    syntaxValid: astCheck.syntaxValid,
    unicodeArtifacts: initialArtifacts,
    executionStatus: astCheck.syntaxValid ? 'passed' : 'syntax_invalid',
    errorMessage: astCheck.syntaxError || undefined,
    timestamp: new Date().toISOString(),
  });

  // Step 2: Deterministic Unicode & Markdown fence sanitization if needed
  if (!astCheck.syntaxValid || initialArtifacts.length > 0) {
    const sanitized = sanitizeUnicodeInCode(currentCode);
    if (sanitized !== currentCode) {
      currentCode = sanitized;
      astCheck = await inspectPythonAst(currentCode, {
        financialMode,
        hasExternalDataset,
      });
      repairAttempts.push({
        attempt: 2,
        stage: 'unicode_sanitize',
        code: currentCode,
        syntaxValid: astCheck.syntaxValid,
        unicodeArtifacts: scanUnicodeArtifacts(currentCode),
        executionStatus: astCheck.syntaxValid ? 'passed' : 'syntax_invalid',
        errorMessage: astCheck.syntaxError || undefined,
        timestamp: new Date().toISOString(),
      });
    }
  }

  // Step 3: Bounded LLM syntax repair (syntax ONLY, never logic)
  if (!astCheck.syntaxValid && options.allowGeminiSyntaxRepair !== false) {
    const repaired = await repairSyntaxWithGemini(
      currentCode,
      astCheck.syntaxError || 'SyntaxError'
    );
    if (repaired && repaired !== currentCode) {
      currentCode = sanitizeUnicodeInCode(repaired);
      astCheck = await inspectPythonAst(currentCode, {
        financialMode,
        hasExternalDataset,
      });
      repairAttempts.push({
        attempt: repairAttempts.length + 1,
        stage: 'syntax_repair',
        code: currentCode,
        syntaxValid: astCheck.syntaxValid,
        unicodeArtifacts: scanUnicodeArtifacts(currentCode),
        executionStatus: astCheck.syntaxValid ? 'passed' : 'syntax_invalid',
        errorMessage: astCheck.syntaxError || undefined,
        timestamp: new Date().toISOString(),
      });
    }
  }

  // If still syntactically invalid or blocked by sandbox AST guard -> INVALID_EXPERIMENT
  if (!astCheck.syntaxValid || astCheck.blockedOps.length > 0) {
    const blocked = astCheck.blockedOps.length > 0;
    const failedSandbox: SandboxExecutionResult = {
      exitCode: 1,
      timedOut: false,
      durationMs: 0,
      stdout: '',
      stderr: blocked
        ? astCheck.blockedOps.join('\n')
        : astCheck.syntaxError || 'Invalid Python syntax',
      parsedMetrics: {},
      status: blocked ? 'blocked' : 'failed',
      resourceLimits: SANDBOX_LIMITS,
    };

    const integrityReport: IntegrityAuditReport = {
      executionStatus: blocked ? 'blocked' : 'syntax_invalid',
      scientificVerdict: blocked && astCheck.blockedOps.length === 0 ? 'BLOCKED_BY_MISSING_EVIDENCE' : 'INCONCLUSIVE',
      unicodeArtifactsDetected: initialArtifacts,
      astSyntaxValid: astCheck.syntaxValid,
      circularityFlags: astCheck.flags,
      usesExternalDataset: astCheck.usesExternalDataset && hasExternalDataset,
      usesRandomSimulation: astCheck.usesRandomSimulation,
      repairAttempts,
      perturbationCheck: {
        ran: false,
        passed: false,
        summary: 'Skipped: code failed syntax or AST allowlist validation.',
      },
      negativeControlCheck: {
        ran: false,
        passed: false,
        summary: 'Skipped: code failed syntax or AST allowlist validation.',
      },
      independentCalculationAudit: {
        ran: false,
        matchesReported: false,
        summary: 'Skipped: no valid execution completed.',
      },
      passed: false,
      summary: blocked
        ? `Blocked by sandbox security guard: ${astCheck.blockedOps[0]}`
        : `Invalid Python syntax after bounded repair (${repairAttempts.length} attempt(s) logged): ${astCheck.syntaxError}`,
    };

    failedSandbox.integrityReport = integrityReport;
    return { finalCode: currentCode, sandboxResult: failedSandbox, integrityReport };
  }

  // Step 4: Execute inside isolated sandbox
  const sandboxResult = await runIsolatedPython(currentCode, options.dataset);

  // Record final execution attempt if different or as execution record
  repairAttempts.push({
    attempt: repairAttempts.length + 1,
    stage: 'final',
    code: currentCode,
    syntaxValid: true,
    unicodeArtifacts: scanUnicodeArtifacts(currentCode),
    executionStatus: sandboxResult.status,
    errorMessage: sandboxResult.stderr || undefined,
    timestamp: new Date().toISOString(),
  });

  // Step 5: Reproducibility deterministic replay check
  let replayMatched = false;
  let replaySummary = 'Replay skipped.';
  if (
    sandboxResult.status === 'passed' &&
    options.verifyReproducibility !== false &&
    sandboxResult.durationMs < 1800
  ) {
    const replay = await runIsolatedPython(currentCode, options.dataset);
    replayMatched =
      replay.status === 'passed' &&
      JSON.stringify(replay.parsedMetrics) ===
        JSON.stringify(sandboxResult.parsedMetrics);
    replaySummary = replayMatched
      ? 'Deterministic replay produced identical METRICS_JSON.'
      : 'Replay diverged or exited non-zero.';
  }

  // Step 6: Combine AST circularity flags + post-hoc drift + calculation audit
  const driftFlags = checkFrozenSpecDrift(
    currentCode,
    sandboxResult.parsedMetrics,
    options.frozenSpec
  );
  const allFlags: CircularityFlag[] = [...astCheck.flags, ...driftFlags];
  const calcAudit = auditCalculatedMetrics(sandboxResult);

  // Detect toy simulations masquerading as production validation
  const codeAndStdout = `${currentCode}\n${sandboxResult.stdout}`.toLowerCase();
  const claimsProductionValidation =
    /\b(production[- ]ready|production validation|mainnet[- ]ready|full[- ]scale benchmark|enterprise benchmark)\b/.test(
      codeAndStdout
    );
  const usesTinyTrial =
    /range\(\s*(?:[1-9]|[1-4]\d|50)\s*\)/.test(currentCode) ||
    (typeof sandboxResult.parsedMetrics.sample_size === 'number' &&
      sandboxResult.parsedMetrics.sample_size < 30);
  if (claimsProductionValidation && (astCheck.usesRandomSimulation || usesTinyTrial) && !hasExternalDataset) {
    allFlags.push({
      code: 'TOY_SIMULATION_AS_PRODUCTION',
      severity: 'high',
      message:
        'Script presents a synthetic or small-scale toy simulation (<50 trials / random data without external dataset) as production validation.',
    });
  }

  const usesExternal = Boolean(astCheck.usesExternalDataset && hasExternalDataset);
  const usesRandom = astCheck.usesRandomSimulation;
  const hasCriticalCircularity = allFlags.some(
    (f) => f.severity === 'critical' || f.severity === 'high'
  );

  // Step 7: Perturbation & Negative Control summaries
  const hasNullBaselineMetric =
    'null_baseline' in sandboxResult.parsedMetrics ||
    'control_metric' in sandboxResult.parsedMetrics ||
    currentCode.toLowerCase().includes('null') ||
    currentCode.toLowerCase().includes('control');

  const perturbationCheck = {
    ran: sandboxResult.status === 'passed',
    passed: replayMatched && !hasCriticalCircularity,
    summary: replayMatched
      ? replaySummary
      : sandboxResult.status === 'passed'
      ? 'Single execution passed; replay consistency not confirmed.'
      : 'Execution failed before perturbation check.',
  };

  const negativeControlCheck = {
    ran: sandboxResult.status === 'passed',
    passed: hasNullBaselineMetric && !hasCriticalCircularity,
    summary: hasNullBaselineMetric
      ? 'Experiment includes an explicit null/baseline reference.'
      : 'No explicit null/negative-control baseline detected in output metrics.',
  };

  // Step 8: Separate executionStatus from scientificVerdict (Strict 9 Canonical Evidence Labels)
  // NOTE: Working Python code NEVER grants FORMALLY_VERIFIED (Lean 4 external verification only).
  let scientificVerdict: CanonicalEvidenceLabel;
  if (sandboxResult.status === 'blocked') {
    scientificVerdict =
      astCheck.blockedOps.length > 0 ? 'INCONCLUSIVE' : 'BLOCKED_BY_MISSING_EVIDENCE';
  } else if (sandboxResult.status !== 'passed') {
    scientificVerdict = 'INCONCLUSIVE';
  } else if (hasCriticalCircularity) {
    scientificVerdict = 'INCONCLUSIVE';
  } else if (!calcAudit.matchesReported) {
    scientificVerdict = 'INCONCLUSIVE';
  } else if (sandboxResult.parsedMetrics.criterion_met === false) {
    scientificVerdict = 'FALSIFIED';
  } else if (sandboxResult.parsedMetrics.criterion_met !== true) {
    scientificVerdict = 'INCONCLUSIVE';
  } else if (usesExternal) {
    scientificVerdict =
      (options.datasetProvenance?.length || 0) >= 2 && replayMatched
        ? 'INDEPENDENTLY_REPRODUCED'
        : 'EXPERIMENTALLY_SUPPORTED';
  } else if (!usesExternal && !usesRandom && astCheck.isDeterministicPureMath) {
    scientificVerdict = 'CONDITIONALLY_PROVEN';
  } else if (usesRandom && !usesExternal) {
    // CRITICAL RULE: Synthetic simulations remain SPECULATIVE_HYPOTHESIS (never empirical!)
    scientificVerdict = 'SPECULATIVE_HYPOTHESIS';
  } else {
    scientificVerdict = 'INCONCLUSIVE';
  }

  const passedIntegrity =
    sandboxResult.status === 'passed' &&
    !hasCriticalCircularity &&
    calcAudit.matchesReported;

  const summaryParts: string[] = [];
  if (initialArtifacts.length > 0) {
    summaryParts.push(
      `Detected & sanitized Unicode artifacts: ${initialArtifacts.join(', ')}.`
    );
  }
  if (allFlags.length > 0) {
    summaryParts.push(
      `Rejected on methodological anti-circularity grounds (${allFlags.map((f) => f.code).join(', ')}): ${allFlags[0].message}`
    );
  } else if (sandboxResult.status !== 'passed') {
    summaryParts.push(`Execution ${sandboxResult.status}: ${sandboxResult.stderr.slice(0, 180)}`);
  } else {
    summaryParts.push(
      `Clean execution classified as ${scientificVerdict}. ${calcAudit.summary} ${replaySummary}`
    );
  }

  const integrityReport: IntegrityAuditReport = {
    executionStatus: sandboxResult.status,
    scientificVerdict,
    unicodeArtifactsDetected: initialArtifacts,
    astSyntaxValid: true,
    circularityFlags: allFlags,
    usesExternalDataset: usesExternal,
    usesRandomSimulation: usesRandom,
    repairAttempts,
    perturbationCheck,
    negativeControlCheck,
    independentCalculationAudit: calcAudit,
    passed: passedIntegrity,
    summary: summaryParts.join(' '),
  };

  sandboxResult.integrityReport = integrityReport;
  return { finalCode: currentCode, sandboxResult, integrityReport };
}
