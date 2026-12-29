import { ThinkingLevel, Type } from '@google/genai';
import type {
  BenchmarkConfigResult,
  BenchmarkRun,
  Citation,
} from '../src/types/genesis.ts';
import { gatherRealLiterature } from './openScience.ts';
import { runIsolatedPython } from './pythonSandbox.ts';
import { generateWithFreeFallback } from './geminiClient.ts';

export interface BenchmarkTaskSpec {
  id: string;
  title: string;
  domain: string;
  prompt: string;
  functionSignature: string;
  harnessCode: string;
}

export const BENCHMARK_TASKS: BenchmarkTaskSpec[] = [
  {
    id: 'bench_logistic_chaos',
    title: 'Logistic Map Stability & Lyapunov Exponent',
    domain: 'Nonlinear Dynamics',
    prompt:
      'For the discrete logistic map x_{t+1} = r * x_t * (1 - x_t) with x_0 = 0.25, implement a Python 3 stdlib function predict_regime(r) returning a tuple (regime, lyapunov_exponent) where regime is one of "fixed_point", "period_2", "periodic_higher", or "chaotic", and lyapunov_exponent is a float for any r in (1.0, 4.0).',
    functionSignature: 'def predict_regime(r: float) -> tuple[str, float]:',
    harnessCode: `
import json, math

def _truth_logistic(r):
    x = 0.25
    for _ in range(2000):
        x = r * x * (1.0 - x)
    lyap_sum = 0.0
    traj = []
    for _ in range(3000):
        deriv = abs(r * (1.0 - 2.0 * x))
        lyap_sum += math.log(max(deriv, 1e-12))
        x = r * x * (1.0 - x)
        traj.append(round(x, 4))
    lyap = lyap_sum / 3000.0
    tail = sorted(set(traj[-250:]))
    if lyap > 0.02:
        regime = "chaotic"
    elif len(tail) == 1:
        regime = "fixed_point"
    elif len(tail) == 2:
        regime = "period_2"
    else:
        regime = "periodic_higher"
    return regime, lyap

_cases = [
    ("r=2.6 (fixed)", 2.6),
    ("r=3.2 (period-2)", 3.2),
    ("r=3.5 (period-4)", 3.5),
    ("r=3.75 (chaotic)", 3.75),
    ("r=3.95 (chaotic)", 3.95),
]
_results = []
_passed = 0
for _name, _r in _cases:
    _exp_reg, _exp_lyap = _truth_logistic(_r)
    try:
        _obs_reg, _obs_lyap = predict_regime(_r)
        _ok = (_obs_reg == _exp_reg) and (abs(float(_obs_lyap) - _exp_lyap) < 0.08)
        if _ok:
            _passed += 1
        _results.append({
            "caseName": _name,
            "expected": f"{_exp_reg}, lam={round(_exp_lyap,3)}",
            "observed": f"{_obs_reg}, lam={round(float(_obs_lyap),3)}",
            "passed": _ok,
        })
    except Exception as _e:
        _results.append({
            "caseName": _name,
            "expected": f"{_exp_reg}, lam={round(_exp_lyap,3)}",
            "observed": f"ERROR: {_e}",
            "passed": False,
        })
print("BENCHMARK_JSON:" + json.dumps({"passed": _passed, "total": len(_cases), "details": _results}))
`,
  },
  {
    id: 'bench_sir_threshold',
    title: 'SIR Epidemic Threshold & Final Infected Fraction',
    domain: 'Mathematical Epidemiology',
    prompt:
      'For a normalized closed-population SIR model dS/dt = -beta*S*I, dI/dt = beta*S*I - gamma*I, dR/dt = gamma*I with S(0)=0.999, I(0)=0.001, R(0)=0.0, implement a Python 3 stdlib function predict_epidemic(beta, gamma) returning a tuple (herd_immunity_threshold, final_infected_fraction) where herd_immunity_threshold is max(0.0, 1.0 - gamma/beta) and final_infected_fraction is 1 - S(infinity) in [0, 1].',
    functionSignature: 'def predict_epidemic(beta: float, gamma: float) -> tuple[float, float]:',
    harnessCode: `
import json, math

def _truth_sir(beta, gamma):
    r0 = beta / gamma
    hit = max(0.0, 1.0 - 1.0 / r0)
    s, i, r = 0.999, 0.001, 0.0
    dt = 0.05
    for _ in range(12000):
        ds = -beta * s * i
        di = beta * s * i - gamma * i
        dr = gamma * i
        s += ds * dt
        i += di * dt
        r += dr * dt
        if i < 1e-8 and _ > 50:
            break
    return hit, r

_cases = [
    ("R0=0.8 (subcritical)", 0.20, 0.25),
    ("R0=1.5 (moderate)", 0.45, 0.30),
    ("R0=3.0 (high)", 0.75, 0.25),
    ("R0=4.0 (severe)", 1.20, 0.30),
]
_results = []
_passed = 0
for _name, _b, _g in _cases:
    _eh, _er = _truth_sir(_b, _g)
    try:
        _oh, _or = predict_epidemic(_b, _g)
        _ok = abs(float(_oh) - _eh) < 0.02 and abs(float(_or) - _er) < 0.03
        if _ok:
            _passed += 1
        _results.append({
            "caseName": _name,
            "expected": f"HIT={round(_eh,3)}, R_inf={round(_er,3)}",
            "observed": f"HIT={round(float(_oh),3)}, R_inf={round(float(_or),3)}",
            "passed": _ok,
        })
    except Exception as _e:
        _results.append({
            "caseName": _name,
            "expected": f"HIT={round(_eh,3)}, R_inf={round(_er,3)}",
            "observed": f"ERROR: {_e}",
            "passed": False,
        })
print("BENCHMARK_JSON:" + json.dumps({"passed": _passed, "total": len(_cases), "details": _results}))
`,
  },
  {
    id: 'bench_er_percolation',
    title: 'Erdos-Renyi Giant Component Phase Transition',
    domain: 'Network Science',
    prompt:
      'In an Erdos-Renyi random graph G(n, p) in the large-n limit with mean degree c = p*(n-1), implement a Python 3 stdlib function predict_giant_fraction(c) returning the asymptotic fraction S in [0.0, 1.0] of vertices in the giant connected component (0.0 for c <= 1.0, and the positive root of S = 1 - exp(-c*S) for c > 1.0).',
    functionSignature: 'def predict_giant_fraction(c: float) -> float:',
    harnessCode: `
import json, math

def _truth_giant(c):
    if c <= 1.0:
        return 0.0
    s = 0.8
    for _ in range(200):
        s = 1.0 - math.exp(-c * s)
    return s

_cases = [
    ("c=0.6 (subcritical)", 0.6),
    ("c=1.2 (near threshold)", 1.2),
    ("c=2.0 (supercritical)", 2.0),
    ("c=3.5 (dense giant)", 3.5),
]
_results = []
_passed = 0
for _name, _c in _cases:
    _es = _truth_giant(_c)
    try:
        _os = float(predict_giant_fraction(_c))
        _ok = abs(_os - _es) < 0.015
        if _ok:
            _passed += 1
        _results.append({
            "caseName": _name,
            "expected": f"S={round(_es,4)}",
            "observed": f"S={round(_os,4)}",
            "passed": _ok,
        })
    except Exception as _e:
        _results.append({
            "caseName": _name,
            "expected": f"S={round(_es,4)}",
            "observed": f"ERROR: {_e}",
            "passed": False,
        })
print("BENCHMARK_JSON:" + json.dumps({"passed": _passed, "total": len(_cases), "details": _results}))
`,
  },
];

function parseBenchmarkJson(stdout: string): {
  passed: number;
  total: number;
  details: Array<{
    caseName: string;
    expected: string;
    observed: string;
    passed: boolean;
  }>;
} | null {
  const lines = stdout.split('\n').map((l) => l.trim());
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].startsWith('BENCHMARK_JSON:')) {
      try {
        return JSON.parse(lines[i].slice('BENCHMARK_JSON:'.length));
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function runConfigA(
  task: BenchmarkTaskSpec
): Promise<BenchmarkConfigResult> {
  const started = Date.now();
  const response = await generateWithFreeFallback({
    contents: `Problem: ${task.prompt}
Required Python signature: ${task.functionSignature}
Write ONLY Python 3 stdlib code (math, cmath, statistics, random, fractions, decimal, json) implementing this function cleanly. Do NOT print anything outside the function or rely on external libraries.`,
    config: {
      systemInstruction: 'Solve the mathematical/scientific problem accurately in Python 3.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          predictionSummary: { type: Type.STRING },
          pythonCode: { type: Type.STRING },
        },
        required: ['predictionSummary', 'pythonCode'],
      },
    },
  });

  const tokensUsed = response.usageMetadata?.totalTokenCount || 0;
  const parsed = JSON.parse(response.text || '{}') as {
    predictionSummary?: string;
    pythonCode?: string;
  };
  const code = parsed.pythonCode || '';
  const evalRun = await runIsolatedPython(`${code}\n\n${task.harnessCode}`);
  const bench = parseBenchmarkJson(evalRun.stdout);
  const passed = bench?.passed ?? 0;
  const total = bench?.total ?? 4;
  const accuracyScore = Math.round((passed / Math.max(1, total)) * 100);

  return {
    configId: 'A_gemini_alone',
    label: 'A. Gemini Alone',
    predictionSummary: (parsed.predictionSummary || '').slice(0, 500),
    pythonCode: code,
    sandboxStatus: evalRun.status,
    exitCode: evalRun.exitCode,
    durationMs: Date.now() - started,
    tokensUsed,
    geminiCalls: 1,
    citationsUsed: 0,
    heldOutPassed: passed,
    heldOutTotal: total,
    accuracyScore,
    reproducible: evalRun.status === 'passed',
    failureReason:
      evalRun.status !== 'passed'
        ? evalRun.stderr || 'Sandbox execution failed'
        : passed < total
        ? `${total - passed} of ${total} held-out test cases failed`
        : undefined,
    rawStdout: evalRun.stdout.slice(0, 2000),
    rawStderr: evalRun.stderr.slice(0, 1000),
    heldOutDetails: bench?.details || [],
  };
}

async function runConfigB(
  task: BenchmarkTaskSpec,
  citations: Citation[]
): Promise<BenchmarkConfigResult> {
  const started = Date.now();
  const citeBlock = citations
    .slice(0, 4)
    .map((c) => `[${c.id}] ${c.title}: ${c.abstractExcerpt.slice(0, 240)}`)
    .join('\n');

  const response = await generateWithFreeFallback({
    contents: `Problem: ${task.prompt}
Required Python signature: ${task.functionSignature}

Retrieved Open-Science Context:
${citeBlock || 'None retrieved.'}

Write ONLY Python 3 stdlib code implementing the exact function cleanly.`,
    config: {
      systemInstruction:
        'Use the provided scientific literature context to derive and implement an exact Python 3 stdlib solution.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          predictionSummary: { type: Type.STRING },
          pythonCode: { type: Type.STRING },
        },
        required: ['predictionSummary', 'pythonCode'],
      },
    },
  });

  const tokensUsed = response.usageMetadata?.totalTokenCount || 0;
  const parsed = JSON.parse(response.text || '{}') as {
    predictionSummary?: string;
    pythonCode?: string;
  };
  const code = parsed.pythonCode || '';
  const evalRun = await runIsolatedPython(`${code}\n\n${task.harnessCode}`);
  const bench = parseBenchmarkJson(evalRun.stdout);
  const passed = bench?.passed ?? 0;
  const total = bench?.total ?? 4;
  const accuracyScore = Math.round((passed / Math.max(1, total)) * 100);

  return {
    configId: 'B_gemini_plus_research',
    label: 'B. Gemini + External Research',
    predictionSummary: (parsed.predictionSummary || '').slice(0, 500),
    pythonCode: code,
    sandboxStatus: evalRun.status,
    exitCode: evalRun.exitCode,
    durationMs: Date.now() - started,
    tokensUsed,
    geminiCalls: 1,
    citationsUsed: citations.length,
    heldOutPassed: passed,
    heldOutTotal: total,
    accuracyScore,
    reproducible: evalRun.status === 'passed',
    failureReason:
      evalRun.status !== 'passed'
        ? evalRun.stderr || 'Sandbox execution failed'
        : passed < total
        ? `${total - passed} of ${total} held-out test cases failed`
        : undefined,
    rawStdout: evalRun.stdout.slice(0, 2000),
    rawStderr: evalRun.stderr.slice(0, 1000),
    heldOutDetails: bench?.details || [],
  };
}

async function runConfigC(
  task: BenchmarkTaskSpec,
  citations: Citation[],
  strategyDirective?: string
): Promise<BenchmarkConfigResult> {
  const started = Date.now();
  let tokensUsed = 0;
  let geminiCalls = 0;

  const citeBlock = citations
    .slice(0, 4)
    .map((c) => `[${c.id}] ${c.title}: ${c.abstractExcerpt.slice(0, 240)}`)
    .join('\n');

  // Step 1: Reasoning + Critic mathematical specification
  const specRes = await generateWithFreeFallback({
    contents: `Problem: ${task.prompt}
Signature: ${task.functionSignature}
Literature Context:
${citeBlock || 'None'}
${strategyDirective ? `\nActive Metacognitive Strategy: ${strategyDirective}` : ''}

Derive the exact mathematical equations, edge cases (thresholds, zero-crossings, transient burn-in length, numerical stability), and a self-test script to verify the implementation before final submission.`,
    config: {
      systemInstruction:
        'You are the Reasoning + Critic Engines of GENESIS BRAIN. Identify numerical pitfalls, analytical thresholds, and boundary cases.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          predictionSummary: { type: Type.STRING },
          pythonCode: { type: Type.STRING },
          selfTestCode: {
            type: Type.STRING,
            description: 'Standalone Python snippet calling the function on boundary inputs and printing assertions.',
          },
        },
        required: ['predictionSummary', 'pythonCode', 'selfTestCode'],
      },
    },
  });
  geminiCalls += 1;
  tokensUsed += specRes.usageMetadata?.totalTokenCount || 0;

  const first = JSON.parse(specRes.text || '{}') as {
    predictionSummary?: string;
    pythonCode?: string;
    selfTestCode?: string;
  };
  let finalCode = first.pythonCode || '';
  let summary = first.predictionSummary || '';

  // Step 2: Internal sandbox self-verification + Critic repair if self-test fails
  const selfTest = await runIsolatedPython(
    `${finalCode}\n\n${first.selfTestCode || ''}`
  );
  if (selfTest.status !== 'passed' || selfTest.stderr) {
    const repairRes = await generateWithFreeFallback({
      contents: `Problem: ${task.prompt}
Signature: ${task.functionSignature}
Previous code failed internal sandbox verification:
CODE:
${finalCode}
STDERR:
${selfTest.stderr}
STDOUT:
${selfTest.stdout}

Fix the numerical/algorithmic error and return corrected Python 3 stdlib code.`,
      config: {
        systemInstruction:
          'You are the Critic + Experiment Refinement layer of GENESIS BRAIN.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            predictionSummary: { type: Type.STRING },
            pythonCode: { type: Type.STRING },
          },
          required: ['predictionSummary', 'pythonCode'],
        },
      },
    });
    geminiCalls += 1;
    tokensUsed += repairRes.usageMetadata?.totalTokenCount || 0;
    const repaired = JSON.parse(repairRes.text || '{}') as {
      predictionSummary?: string;
      pythonCode?: string;
    };
    if (repaired.pythonCode) {
      finalCode = repaired.pythonCode;
    }
    if (repaired.predictionSummary) {
      summary = repaired.predictionSummary;
    }
  }

  // Step 3: Evaluate against held-out deterministic verifier
  const evalRun = await runIsolatedPython(`${finalCode}\n\n${task.harnessCode}`);
  const bench = parseBenchmarkJson(evalRun.stdout);
  const passed = bench?.passed ?? 0;
  const total = bench?.total ?? 4;
  const accuracyScore = Math.round((passed / Math.max(1, total)) * 100);

  return {
    configId: 'C_genesis_brain',
    label: 'C. Full GENESIS BRAIN',
    predictionSummary: summary.slice(0, 500),
    pythonCode: finalCode,
    sandboxStatus: evalRun.status,
    exitCode: evalRun.exitCode,
    durationMs: Date.now() - started,
    tokensUsed,
    geminiCalls,
    citationsUsed: citations.length,
    heldOutPassed: passed,
    heldOutTotal: total,
    accuracyScore,
    reproducible: evalRun.status === 'passed',
    failureReason:
      evalRun.status !== 'passed'
        ? evalRun.stderr || 'Sandbox execution failed'
        : passed < total
        ? `${total - passed} of ${total} held-out test cases failed`
        : undefined,
    rawStdout: evalRun.stdout.slice(0, 2000),
    rawStderr: evalRun.stderr.slice(0, 1000),
    heldOutDetails: bench?.details || [],
  };
}

export async function runThreeWayBenchmark(
  ownerId: string,
  taskId: string,
  strategyDirective?: string
): Promise<BenchmarkRun> {
  const task =
    BENCHMARK_TASKS.find((t) => t.id === taskId) || BENCHMARK_TASKS[0];

  const lit = await gatherRealLiterature(task.title, [task.domain], [
    'OpenAlex',
    'arXiv',
    'Crossref',
  ]);

  const fallbackErrorResult = (
    configId: BenchmarkConfigResult['configId'],
    label: string,
    err: unknown
  ): BenchmarkConfigResult => ({
    configId,
    label,
    predictionSummary: 'Execution failed before evaluation.',
    pythonCode: '',
    sandboxStatus: 'failed',
    exitCode: 1,
    durationMs: 0,
    tokensUsed: 0,
    geminiCalls: 0,
    citationsUsed: configId === 'A_gemini_alone' ? 0 : lit.citations.length,
    heldOutPassed: 0,
    heldOutTotal: 4,
    accuracyScore: 0,
    reproducible: false,
    failureReason: err instanceof Error ? err.message.slice(0, 220) : 'Upstream error',
    rawStdout: '',
    rawStderr: err instanceof Error ? err.message.slice(0, 500) : 'Upstream error',
    heldOutDetails: [],
  });

  const runSafe = async (
    configId: BenchmarkConfigResult['configId'],
    label: string,
    fn: () => Promise<BenchmarkConfigResult>
  ): Promise<BenchmarkConfigResult> => {
    try {
      return await fn();
    } catch (err) {
      return fallbackErrorResult(configId, label, err);
    }
  };

  const resA = await runSafe('A_gemini_alone', 'A. Gemini Alone', () =>
    runConfigA(task)
  );
  await new Promise((r) => setTimeout(r, 1500));
  const resB = await runSafe(
    'B_gemini_plus_research',
    'B. Gemini + External Research',
    () => runConfigB(task, lit.citations)
  );
  await new Promise((r) => setTimeout(r, 1500));
  const resC = await runSafe('C_genesis_brain', 'C. Full GENESIS BRAIN', () =>
    runConfigC(task, lit.citations, strategyDirective)
  );

  const results = [resA, resB, resC];
  const maxAcc = Math.max(resA.accuracyScore, resB.accuracyScore, resC.accuracyScore);
  const topConfigs = results.filter((r) => r.accuracyScore === maxAcc);

  let winner: BenchmarkRun['winner'] = 'none';
  if (maxAcc === 0) {
    winner = 'none';
  } else if (topConfigs.length === 1) {
    winner = topConfigs[0].configId;
  } else {
    winner = 'tie';
  }

  const amplificationDelta = resC.accuracyScore - resA.accuracyScore;
  const summary = `Config A scored ${resA.accuracyScore}% (${resA.heldOutPassed}/${resA.heldOutTotal}), Config B scored ${resB.accuracyScore}% (${resB.heldOutPassed}/${resB.heldOutTotal}), and Config C (GENESIS BRAIN) scored ${resC.accuracyScore}% (${resC.heldOutPassed}/${resC.heldOutTotal}). Intelligence amplification delta (C - A): ${amplificationDelta >= 0 ? '+' : ''}${amplificationDelta} percentage points.`;

  return {
    id: `bench_${Date.now()}`,
    ownerId,
    taskId: task.id,
    taskTitle: task.title,
    domain: task.domain,
    prompt: task.prompt,
    winner,
    amplificationDelta,
    summary,
    results,
    createdAt: new Date().toISOString(),
  };
}
