import type {
  CanonicalEvidenceLabel,
  DatasetProvenance,
  EvidenceLabel,
  ExperimentCapabilityCategory,
  ExperimentCapabilityReport,
  ExperimentRun,
  ExternalImportSubmission,
  ExternalResearchPackage,
  FrozenExperimentSpec,
  HypothesisData,
  IntegrityAuditReport,
  Investigation,
  MathematicalModelIntegrity,
  PreservedHypothesisSpec,
  SandboxExecutionResult,
} from '../src/types/genesis.ts';
import { SANDBOX_LIMITS } from './pythonSandbox.ts';
import {
  buildLean4ProofSpecification,
  buildSympyVerificationScript,
} from './formalProofEngine.ts';
import {
  auditCalculatedMetrics,
  checkFrozenSpecDrift,
  inspectPythonAst,
  scanUnicodeArtifacts,
} from './pythonIntegrity.ts';

const EXTERNAL_CRYPTO_KEYWORDS =
  /(post[- ]quantum|falcon[- ]?512|falcon[- ]?1024|dilithium|ml[- ]dsa|slh[- ]dsa|sphincs|kyber|ml[- ]kem|liboqs|pqcrypto|zk[- ]?snark|zk[- ]?stark|groth16|plonk|halo2|nova|arkworks|circom|gnark|bls12[- ]381|bn254|pairing|lattice[- ]based|zero[- ]knowledge proof.*(latency|throughput|benchmark|overhead|bandwidth|signature))/i;

const EXTERNAL_ML_OR_SCIENTIFIC_LIBS =
  /(pytorch|torch|tensorflow|jax|transformers|scikit-learn|sklearn|scipy|numpy|pandas|networkx|sympy|cvxpy|web3|eth_abi|solana|rust|cuda|gpu|opencl)/i;

const BLOCKED_HARDWARE_OR_MAINNET =
  /(mainnet archive node|live mempool latency|hardware enclave|fpga|asic|quantum computer|qpu|clinical trial|wet lab|patient cohort)/i;

/**
 * §4 Experimental Capability Detection
 * Determines whether the hypothesis can be validly tested inside the isolated stdlib Python sandbox
 * or whether specialized external libraries/hardware/datasets are required.
 * Never substitutes simulated performance numbers for real implementation benchmarks.
 */
export function detectExperimentCapability(params: {
  question: string;
  hypothesis?: HypothesisData;
  domains?: string[];
  datasets?: DatasetProvenance[];
  proposedCode?: string;
}): ExperimentCapabilityReport {
  const { question, hypothesis, domains = [], datasets = [], proposedCode = '' } = params;
  const combined = `${question}\n${domains.join(' ')}\n${hypothesis?.statement || ''}\n${
    hypothesis?.mathematicalForm || ''
  }\n${(hypothesis?.predictions || []).join(' ')}`;

  const hasDataset = datasets.length > 0;
  const missingCapabilities: string[] = [];
  const requiredLibraries: string[] = [];

  if (BLOCKED_HARDWARE_OR_MAINNET.test(combined) && !hasDataset) {
    missingCapabilities.push(
      'Direct access to specialized hardware / live telemetry / non-public empirical cohort unavailable in isolated sandbox.'
    );
    return {
      category: 'blocked_resources',
      canRunInSandbox: false,
      requiredLibraries: [],
      missingCapabilities,
      datasetRequired: true,
      rationale:
        'Empirical test requires external telemetry, hardware instrumentation, or restricted datasets not attached to this investigation.',
      recommendedExternalEnvironment: 'External workstation or VS Code with authenticated data connectors',
    };
  }

  if (EXTERNAL_CRYPTO_KEYWORDS.test(combined)) {
    requiredLibraries.push('oqs-python (liboqs)', 'pycryptodome / cryptography', 'arkworks / halo2 / circom (for real SNARK prover benchmarks)');
    missingCapabilities.push(
      'Standard Python 3.11 sandbox lacks post-quantum cryptographic primitives (Falcon-512, ML-DSA/Dilithium, SLH-DSA) and elliptic-curve / ZKP prover libraries (Groth16, Halo2, Nova).'
    );
    return {
      category: 'external_execution_required',
      canRunInSandbox: false,
      requiredLibraries,
      missingCapabilities,
      datasetRequired: false,
      rationale:
        'Benchmarking real zero-knowledge proving/verification latency and proof sizes against post-quantum signature schemes requires genuine cryptographic libraries rather than synthetic RNG approximations.',
      recommendedExternalEnvironment: 'Local VS Code + Python 3.11+ (liboqs) or Rust/Arkworks + Claude Research Bridge',
    };
  }

  if (EXTERNAL_ML_OR_SCIENTIFIC_LIBS.test(combined) || /import\s+(numpy|scipy|pandas|torch|networkx|sympy|oqs|cryptography)/.test(proposedCode)) {
    const matchedLibs = ['numpy', 'scipy', 'pandas', 'torch', 'networkx', 'sympy', 'cryptography', 'oqs'].filter(
      (lib) =>
        combined.toLowerCase().includes(lib) ||
        new RegExp(`\\b${lib}\\b`).test(proposedCode)
    );
    requiredLibraries.push(...(matchedLibs.length > 0 ? matchedLibs : ['numpy', 'scipy']));
    missingCapabilities.push(
      `Sandbox allowlist omits third-party packages (${requiredLibraries.join(', ')}).`
    );
    return {
      category: 'external_execution_required',
      canRunInSandbox: false,
      requiredLibraries,
      missingCapabilities,
      datasetRequired: false,
      rationale:
        'Investigation explicitly calls for external numerical, symbolic, or cryptographic packages outside the minimal Python stdlib sandbox.',
      recommendedExternalEnvironment: 'Local VS Code + virtual environment (.venv) + Claude Research Bridge',
    };
  }

  if (hasDataset) {
    return {
      category: 'real_world_empirical',
      canRunInSandbox: true,
      requiredLibraries: ['python3-stdlib (json, math, statistics)'],
      missingCapabilities: [],
      datasetRequired: true,
      rationale: `${datasets.length} external SHA-256 dataset(s) attached and ready for reproducible sandbox evaluation.`,
    };
  }

  const isPureMathOrFormal =
    /(theorem|conjecture|inequality|identity|closed[- ]form|analytic|eigenvalue|prime|divisor|euler|entropy|bound|proof|graph|kuramoto|lotka[- ]volterra|algorithm)/i.test(
      combined
    );

  if (isPureMathOrFormal) {
    const isAlgorithmic = /(algorithm|sorting|hashing|merkle|graph|kuramoto|scheduler|routing)/.test(
      combined.toLowerCase()
    );
    const category: ExperimentCapabilityCategory = isAlgorithmic
      ? 'actual_algorithm_execution'
      : 'mathematical_verification';
    return {
      category,
      canRunInSandbox: true,
      requiredLibraries: ['python3-stdlib (math, cmath, fractions, decimal, statistics, collections, heapq)'],
      missingCapabilities: [],
      datasetRequired: false,
      rationale:
        category === 'actual_algorithm_execution'
          ? 'Testable directly via deterministic stdlib Python algorithm implementation inside the isolated sandbox.'
          : 'Testable directly via deterministic algebraic/numerical verification inside the isolated sandbox.',
    };
  }

  // Fallback: sandbox can run controlled synthetic exploration ONLY labeled SYNTHETIC_SIMULATION_RESULT
  return {
    category: 'synthetic_simulation',
    canRunInSandbox: true,
    requiredLibraries: ['python3-stdlib (random, math, statistics)'],
    missingCapabilities: [
      'No external empirical dataset attached; sandbox execution is strictly a synthetic model check (never empirical proof).',
    ],
    datasetRequired: false,
    rationale:
      'Only synthetic model behavior can be probed internally without an empirical dataset; results will be labeled SYNTHETIC_SIMULATION_RESULT.',
  };
}

/**
 * §9 External Research Bridge — Export Complete Package for Claude & VS Code
 */
export function generateExternalResearchPackage(params: {
  investigation: Investigation;
  preservedHypothesis?: PreservedHypothesisSpec;
  capabilityReport?: ExperimentCapabilityReport;
  mathIntegrity?: MathematicalModelIntegrity;
}): ExternalResearchPackage {
  const { investigation } = params;
  const now = new Date().toISOString();
  const packageId = `pkg_${investigation.id}_${Date.now()}`;

  const preservedHypothesis: PreservedHypothesisSpec =
    params.preservedHypothesis ||
    investigation.preservedHypothesis || {
      originalQuestionVerbatim: investigation.question,
      fundamentalAssumptions: investigation.hypothesis.assumptions || [],
      keyVariables: [],
      intendedMechanism: investigation.hypothesis.statement,
      preservationStatus: 'faithful',
      driftAlerts: [],
      branches: [],
    };

  const capabilityReport =
    params.capabilityReport ||
    investigation.capabilityReport ||
    detectExperimentCapability({
      question: investigation.question,
      hypothesis: investigation.hypothesis,
      domains: investigation.domains,
      datasets: investigation.datasetProvenance || [],
    });

  const preRegisteredProtocol: FrozenExperimentSpec = investigation.frozenSpec || {
    researchQuestion: investigation.question,
    hypothesisStatement: investigation.hypothesis.statement,
    nullHypothesisStatement:
      investigation.hypothesis.nullHypothesis ||
      'Observed mechanism provides zero measurable improvement over standard baseline.',
    primaryMetrics: ['sample_size', 'null_baseline', 'effect_delta', 'criterion_met'],
    baselineDefinition: 'Standard state-of-the-art benchmark baseline measured identically on the same inputs.',
    measurementMethodology: 'Controlled reproducible wall-clock, memory, and payload/communication measurement across deterministic seeds/inputs.',
    sampleSize: 'Minimum N >= 100 independent trials or deterministic test vectors',
    successCriteria: 'Measurable positive effect_delta relative to null_baseline with verified invariants.',
    falsificationThreshold:
      investigation.criticReport?.falsificationCriteria ||
      'If measured overhead exceeds baseline or any security invariant fails, hypothesis is VALIDLY_FALSIFIED.',
    requiredResources: capabilityReport.requiredLibraries,
    invariants: investigation.hypothesis.invariants || [],
    frozenAt: now,
  };

  const deps =
    capabilityReport.requiredLibraries.length > 0
      ? capabilityReport.requiredLibraries
      : ['pytest>=8.0', 'numpy>=1.26'];

  const requirementsTxt = [
    '# External execution dependencies for GENESIS Omega Research Bridge',
    ...deps.map((d) =>
      d.includes('liboqs')
        ? '# Install liboqs C library first, then: liboqs-python>=0.10.0'
        : d.includes('arkworks')
        ? '# Optional Rust ZKP comparison crate: ark-groth16 / halo2_proofs'
        : d.replace(/\s*\(.*\)/, '').trim()
    ),
  ].join('\n');

  const outputSchemaObj = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'GenesisOmegaExternalImportSubmission',
    type: 'object',
    required: ['investigationId', 'packageId', 'title', 'code', 'rawStdout', 'parsedMetrics', 'environment'],
    properties: {
      investigationId: { const: investigation.id },
      packageId: { const: packageId },
      title: { type: 'string' },
      code: { type: 'string' },
      rawStdout: { type: 'string', description: 'Must contain METRICS_JSON: {...}' },
      rawStderr: { type: 'string' },
      parsedMetrics: {
        type: 'object',
        required: ['sample_size', 'null_baseline', 'effect_delta', 'criterion_met'],
        properties: {
          sample_size: { type: 'number', minimum: 1 },
          null_baseline: { type: 'number' },
          effect_delta: { type: 'number' },
          criterion_met: { type: 'boolean' },
        },
      },
      environment: {
        type: 'object',
        required: ['pythonOrRuntime', 'os', 'libraries', 'executedAt'],
        properties: {
          pythonOrRuntime: { type: 'string' },
          os: { type: 'string' },
          libraries: { type: 'array', items: { type: 'string' } },
          hardwareNotes: { type: 'string' },
          datasetSha256: { type: 'string' },
          executedAt: { type: 'string' },
        },
      },
    },
  };

  const runExperimentPy = `"""
GENESIS OMEGA — External Reproducible Experiment Scaffold
Investigation ID: ${investigation.id}
Package ID: ${packageId}
Original Question: ${preservedHypothesis.originalQuestionVerbatim}
Pre-registered Falsification Criterion: ${preRegisteredProtocol.falsificationThreshold}

STRICT SCIENTIFIC INTEGRITY RULES:
1. NEVER hardcode outcome constants (no alpha=5.0, no reduction=0.48, no invented probabilities).
2. NEVER synthesize fake timings with random.gauss / random.uniform to represent real algorithms.
3. Measure actual algorithm/cryptographic execution or empirical dataset rows directly.
4. Emit finite metrics via 'METRICS_JSON: <json>' and print full environment provenance.
"""

import json
import platform
import time

def run_benchmark():
    raise NotImplementedError(
        "Implement genuine measurement against real libraries (${capabilityReport.requiredLibraries.join(', ') || 'external libs'}) "
        "comparing proposed mechanism vs null baseline: ${preRegisteredProtocol.baselineDefinition.replace(/"/g, '\\"')}"
    )

if __name__ == "__main__":
    t0 = time.perf_counter()
    metrics = run_benchmark()
    metrics["runtime_sec"] = round(time.perf_counter() - t0, 6)
    print("ENVIRONMENT:", json.dumps({"python": platform.python_version(), "os": platform.platform()}))
    print("METRICS_JSON:", json.dumps(metrics))
`;

  const claudePromptMd = `# Claude & VS Code External Research Execution Brief

## Original Research Question (Preserve Verbatim)
> ${preservedHypothesis.originalQuestionVerbatim}

## Intended Mechanism & Core Assumptions
- Intended Mechanism: ${preservedHypothesis.intendedMechanism}
- Assumptions: ${preservedHypothesis.fundamentalAssumptions.map((a) => `\n  - ${a}`).join('') || 'None listed'}

## Pre-Registered Protocol (FROZEN — Do NOT alter criteria post-hoc)
- Null Hypothesis: ${preRegisteredProtocol.nullHypothesisStatement}
- Baseline: ${preRegisteredProtocol.baselineDefinition}
- Primary Metrics: ${preRegisteredProtocol.primaryMetrics.join(', ')}
- Falsification Threshold: ${preRegisteredProtocol.falsificationThreshold}

## Why Internal Sandbox Could Not Execute Directly
- Capability Category: \`${capabilityReport.category}\`
- Missing Capabilities: ${capabilityReport.missingCapabilities.join('; ') || 'External libraries required'}

## Strict Validation Requirements for Import Back Into GENESIS Ω
1. Implement real measurements in \`run_experiment.py\` (or Rust/C++ harness invoked from Python) — NO synthetic \`random.gauss\` substitutes or hardcoded constants.
2. Capture raw stdout including \`METRICS_JSON: {"sample_size": ..., "null_baseline": ..., "effect_delta": ..., "criterion_met": ...}\`.
3. Record exact OS, runtime version, and installed library versions.
4. Submit JSON payload matching \`OUTPUT_SCHEMA.json\` to GENESIS Ω's **Import Audited External Result** bridge endpoint (\`/api/bridge/import\`). Every imported script undergoes AST anti-circularity, pre-registration drift, and calculation audits before updating the verdict history.
`;

  const readmeMd = `# GENESIS Ω External Research Package (${investigation.id})

- **Package ID**: \`${packageId}\`
- **Investigation**: ${investigation.title}
- **Capability Classification**: \`${capabilityReport.category}\`
- **Exported At**: ${now}

## Files Included
1. \`CLAUDE_PROMPT.md\` — Prompt & scientific constraints for Claude Code / VS Code Copilot
2. \`requirements.txt\` — External packages required outside GENESIS sandbox
3. \`run_experiment.py\` — Reproducible harness template emitting \`METRICS_JSON\`
4. \`OUTPUT_SCHEMA.json\` — JSON schema expected by GENESIS Ω External Bridge import

## Relevant Filtered Literature (${investigation.citations.length})
${investigation.citations.map((c) => `- [${c.id}] ${c.title} (${c.year ?? 'n.d.'}) — ${c.url}`).join('\n') || '- No domain-relevant citations passed abstract filtering (search status incomplete).'}
`;

  const sympyVerifyPy = buildSympyVerificationScript({
    title: investigation.title,
    question: investigation.question,
    hypothesis: investigation.hypothesis,
  });
  const leanBundle = buildLean4ProofSpecification({
    title: investigation.title,
    hypothesis: investigation.hypothesis,
  });

  return {
    packageVersion: '2.0',
    packageId,
    investigationId: investigation.id,
    exportedAt: now,
    originalHypothesis: preservedHypothesis,
    hypothesisStatement: investigation.hypothesis.statement,
    mathematicalModel: params.mathIntegrity || investigation.mathIntegrity,
    preRegisteredProtocol,
    capabilityReport,
    relevantLiterature: investigation.citations || [],
    dependencies: deps,
    files: {
      readmeMd,
      claudePromptMd,
      requirementsTxt,
      runExperimentPy,
      outputSchemaJson: JSON.stringify(outputSchemaObj, null, 2),
      sympyVerifyPy,
      leanProofSpec: leanBundle.lean4Spec,
      leanLakefile: leanBundle.lakefileLean,
    },
    verificationRequirements: [
      'Must pass AST anti-circularity audit (no hardcoded outcome constants, invented probabilities, or synthetic demand assumptions).',
      'Must adhere to pre-registered primaryMetrics and falsificationThreshold without post-hoc drift.',
      'Must include raw stdout containing finite METRICS_JSON and full environment metadata (runtime, OS, libraries).',
      'Lean 4 submissions must contain ZERO sorry/admit/TODO placeholders and ZERO unapproved axioms.',
      'If RNG/Monte Carlo is used without external empirical dataset/measurements, verdict is capped at SPECULATIVE_HYPOTHESIS.',
    ],
  };
}

/**
 * §9 External Research Bridge — Import & Scientifically Audit External Results
 * Runs full anti-circularity, AST, pre-registration drift, and metric audits
 * without weakening any internal scientific standards.
 */
export async function validateAndImportExternalResult(
  submission: ExternalImportSubmission,
  investigation?: Investigation
): Promise<{
  experimentRun: ExperimentRun;
  integrityReport: IntegrityAuditReport;
  verdict: EvidenceLabel;
  classification: Investigation['classification'];
  rejectedReasons: string[];
}> {
  const now = new Date().toISOString();
  const rejectedReasons: string[] = [];

  if (!submission.code?.trim()) {
    rejectedReasons.push('Submitted external package lacks executable source code.');
  }
  if (!submission.rawStdout?.trim()) {
    rejectedReasons.push('Missing raw execution stdout log.');
  }
  if (!submission.environment?.pythonOrRuntime || !submission.environment?.os) {
    rejectedReasons.push('Missing execution environment metadata (pythonOrRuntime / os).');
  }

  // Extract METRICS_JSON from rawStdout if present to prevent tampered parsedMetrics mismatch
  let parsedFromStdout: Record<string, number | string | boolean> = {};
  const metricsLines = (submission.rawStdout || '')
    .split('\n')
    .filter((l) => l.includes('METRICS_JSON:'));
  if (metricsLines.length > 0) {
    const lastLine = metricsLines[metricsLines.length - 1];
    const jsonPart = lastLine.slice(lastLine.indexOf('METRICS_JSON:') + 'METRICS_JSON:'.length).trim();
    try {
      const obj = JSON.parse(jsonPart);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        parsedFromStdout = obj as Record<string, number | string | boolean>;
      }
    } catch {
      rejectedReasons.push('METRICS_JSON line in rawStdout is not valid JSON.');
    }
  } else {
    rejectedReasons.push('rawStdout does not contain a verifiable METRICS_JSON: line.');
  }

  const effectiveMetrics =
    Object.keys(parsedFromStdout).length > 0
      ? parsedFromStdout
      : submission.parsedMetrics || {};

  // Verify no mismatch between claimed parsedMetrics and rawStdout METRICS_JSON
  if (
    Object.keys(parsedFromStdout).length > 0 &&
    submission.parsedMetrics &&
    Object.keys(submission.parsedMetrics).length > 0 &&
    JSON.stringify(parsedFromStdout) !== JSON.stringify(submission.parsedMetrics)
  ) {
    rejectedReasons.push('Submitted parsedMetrics diverges from METRICS_JSON logged in rawStdout.');
  }

  const unicodeArtifacts = scanUnicodeArtifacts(submission.code || '');
  const astCheck = await inspectPythonAst(submission.code || '', {
    financialMode: investigation?.labMode === 'financial_discovery',
    hasExternalDataset: Boolean(submission.environment?.datasetSha256),
  });

  // Note: External script may import third-party packages like oqs/numpy/scipy/cryptography!
  // We ignore "Import of non-allowlisted module" ONLY for non-dangerous external science libs,
  // while keeping all dangerous ops (os/subprocess/eval/exec) and ALL circularity checks active!
  const DANGEROUS_MODULES_RE = /(os|sys|subprocess|socket|shutil|ctypes|importlib|eval|exec|compile|__import__)/;
  const securityBlocked = astCheck.blockedOps.filter((op) => DANGEROUS_MODULES_RE.test(op));
  if (securityBlocked.length > 0) {
    rejectedReasons.push(`Unsafe operation detected in external script: ${securityBlocked[0]}`);
  }
  if (!astCheck.syntaxValid) {
    rejectedReasons.push(`External code has syntax errors: ${astCheck.syntaxError}`);
  }

  const driftFlags = checkFrozenSpecDrift(
    submission.code || '',
    effectiveMetrics,
    investigation?.frozenSpec
  );
  const allFlags = [...astCheck.flags, ...driftFlags];
  const hasCriticalCircularity = allFlags.some(
    (f) => f.severity === 'critical' || f.severity === 'high'
  );

  const syntheticSandboxObj: SandboxExecutionResult = {
    exitCode: rejectedReasons.length === 0 ? 0 : 1,
    timedOut: false,
    durationMs: 0,
    stdout: (submission.rawStdout || '').slice(0, 16000),
    stderr: (submission.rawStderr || '').slice(0, 8000),
    parsedMetrics: effectiveMetrics,
    status: rejectedReasons.length === 0 ? 'passed' : 'failed',
    resourceLimits: SANDBOX_LIMITS,
  };

  const calcAudit = auditCalculatedMetrics(syntheticSandboxObj);

  const usesRandom = astCheck.usesRandomSimulation;
  const hasDatasetOrEmpiricalLibs =
    Boolean(submission.environment?.datasetSha256) ||
    (submission.environment?.libraries || []).some((lib) =>
      /(oqs|liboqs|cryptography|pycryptodome|arkworks|halo2|circom|falcon|dilithium|pandas|scipy|torch|web3)/i.test(
        lib
      )
    );

  let verdict: EvidenceLabel;
  if (rejectedReasons.length > 0 || !astCheck.syntaxValid || hasCriticalCircularity) {
    verdict = 'INCONCLUSIVE';
  } else if (!calcAudit.matchesReported) {
    verdict = 'INCONCLUSIVE';
  } else if (effectiveMetrics.criterion_met === false) {
    verdict = 'FALSIFIED';
  } else if (effectiveMetrics.criterion_met !== true) {
    verdict = 'INCONCLUSIVE';
  } else if (usesRandom && !hasDatasetOrEmpiricalLibs) {
    verdict = 'SPECULATIVE_HYPOTHESIS';
  } else if (hasDatasetOrEmpiricalLibs) {
    verdict = 'EXPERIMENTALLY_SUPPORTED';
  } else {
    verdict = 'CONDITIONALLY_PROVEN';
  }

  const passedImport =
    rejectedReasons.length === 0 &&
    astCheck.syntaxValid &&
    !hasCriticalCircularity &&
    calcAudit.matchesReported;

  const vStr = verdict as string;
  const classification: Investigation['classification'] =
    vStr === 'EXPERIMENTALLY_SUPPORTED' ||
    vStr === 'INDEPENDENTLY_REPRODUCED' ||
    vStr === 'CONDITIONALLY_PROVEN' ||
    vStr === 'FORMALLY_VERIFIED'
      ? 'verified'
      : vStr === 'FALSIFIED'
      ? 'refuted'
      : 'inconclusive';

  const summary =
    rejectedReasons.length > 0
      ? `External import rejected (${verdict}): ${rejectedReasons.join(' | ')}`
      : hasCriticalCircularity
      ? `External import failed anti-circularity audit (${allFlags.map((f) => f.code).join(', ')}): ${allFlags[0].message}`
      : `Audited external execution (${submission.environment.pythonOrRuntime} on ${submission.environment.os}) -> ${verdict}. ${calcAudit.summary}`;

  const integrityReport: IntegrityAuditReport = {
    executionStatus: !passedImport ? 'failed' : 'passed',
    scientificVerdict: verdict,
    unicodeArtifactsDetected: unicodeArtifacts,
    astSyntaxValid: astCheck.syntaxValid,
    circularityFlags: allFlags,
    usesExternalDataset: Boolean(submission.environment?.datasetSha256),
    usesRandomSimulation: usesRandom,
    repairAttempts: [],
    perturbationCheck: {
      ran: false,
      passed: false,
      summary: 'External run imported with raw stdout and environment provenance (not re-executed locally).',
    },
    negativeControlCheck: {
      ran: true,
      passed: 'null_baseline' in effectiveMetrics && !hasCriticalCircularity,
      summary:
        'null_baseline' in effectiveMetrics
          ? 'External output includes null_baseline metric.'
          : 'External output lacked explicit null_baseline metric.',
    },
    independentCalculationAudit: calcAudit,
    passed: passedImport,
    summary,
  };

  const expId = `exp_ext_${Date.now()}`;
  const experimentRun: ExperimentRun = {
    id: expId,
    ownerId: investigation?.ownerId || 'session',
    investigationId: submission.investigationId,
    title: `[External Bridge] ${submission.title.slice(0, 200)}`,
    language: 'python3',
    code: (submission.code || '').slice(0, 20000),
    resourceLimits: SANDBOX_LIMITS,
    exitCode: !passedImport ? 1 : 0,
    timedOut: false,
    durationMs: 0,
    stdout: (submission.rawStdout || '').slice(0, 16000),
    stderr: (submission.rawStderr || '').slice(0, 8000),
    parsedMetrics: effectiveMetrics,
    status: !passedImport ? 'failed' : 'passed',
    evidenceLabel: verdict,
    integrityReport,
    frozenSpec: investigation?.frozenSpec,
    externalEnvironment: submission.environment,
    createdAt: now,
  };

  return {
    experimentRun,
    integrityReport,
    verdict,
    classification,
    rejectedReasons,
  };
}
