import { ThinkingLevel, Type } from '@google/genai';
import type {
  Citation,
  CriticReport,
  DatasetProvenance,
  EvidenceLabel,
  ExperimentCapabilityReport,
  FrozenExperimentSpec,
  HypothesisBranch,
  HypothesisData,
  IntegrityAuditReport,
  LabMode,
  MathematicalModelIntegrity,
  ObservationBreakdown,
  OriginalityReport,
  PreservedHypothesisSpec,
  VerificationResult,
} from '../src/types/genesis.ts';
import { normalizeEvidenceLabel } from '../src/types/genesis.ts';
import type { SandboxExecutionResult } from './pythonSandbox.ts';
import { detectExperimentCapability } from './capabilityAndBridge.ts';
import { generateWithFreeFallback } from './geminiClient.ts';
import { auditMathematicalModelDeterministic } from './mathematicalIntegrity.ts';

export interface TokenUsage {
  tokens: number;
}

export async function runCuriosityObserve(
  question: string,
  domains: string[],
  citations: Citation[],
  datasets: DatasetProvenance[] = [],
  labMode: LabMode = 'general'
): Promise<{
  title: string;
  observationSummary: string;
  observationBreakdown: ObservationBreakdown;
  detectedDomains: string[];
  usage: TokenUsage;
}> {
  const citationContext = citations
    .map(
      (c) =>
        `[${c.id}] (${c.year ?? 'n.d.'}) "${c.title}" — ${c.abstractExcerpt}`
    )
    .join('\n\n');

  const datasetContext = datasets.length > 0
    ? datasets
        .map(
          (d) =>
            `[DATASET:${d.id}] "${d.name}" (source=${d.sourceType}, rows=${d.rowCount}, missing=${d.missingObservationCount}, sha256=${d.sha256.slice(0, 12)}, columns=${d.columns.join(', ')}) — ${d.coverageNotes}`
        )
        .join('\n')
    : 'No external primary datasets attached yet (literature metadata only).';

  const modeNote =
    labMode === 'financial_discovery'
      ? '\nLAB MODE: Financial Discovery Laboratory (Read-Only Historical/Protocol Analysis). Distinguish verified on-chain/protocol observations from unmeasured demand or missing counterparty data.'
      : '';

  const response = await generateWithFreeFallback({
    contents: `Research Question: ${question}
Target Disciplines: ${domains.join(', ') || 'Auto-detect'}${modeNote}

Attached Primary Datasets:
${datasetContext}

Real Literature Retrieved (Abstracts / Metadata):
${citationContext || 'No matching literature returned.'}

Synthesize a strictly factual scientific observation separating primary dataset observations from bibliographic metadata, listing verified facts, unknowns, assumptions, and limitations. Never invent papers, demand figures, or synthetic observations.`,
    config: {
      systemInstruction:
        'You are the OBSERVATION ENGINE of GENESIS BRAIN Ω. Strictly separate primary empirical data from metadata, and explicitly list facts, unknowns, assumptions, and limitations.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Concise scientific investigation title (max 120 chars).',
          },
          observationSummary: {
            type: Type.STRING,
            description: 'Grounded synthesis citing paper/dataset IDs inline.',
          },
          verifiedFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
          unknowns: { type: Type.ARRAY, items: { type: Type.STRING } },
          assumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
          limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
          detectedDomains: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 to 4 scientific disciplines connected by this inquiry.',
          },
        },
        required: [
          'title',
          'observationSummary',
          'verifiedFacts',
          'unknowns',
          'assumptions',
          'limitations',
          'detectedDomains',
        ],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{}') as {
    title?: string;
    observationSummary?: string;
    verifiedFacts?: string[];
    unknowns?: string[];
    assumptions?: string[];
    limitations?: string[];
    detectedDomains?: string[];
  };

  return {
    title: (parsed.title || question).slice(0, 220),
    observationSummary: (parsed.observationSummary || '').slice(0, 3800),
    observationBreakdown: {
      primaryDataSources: datasets.map((d) => `${d.name} (${d.sourceType}, sha256:${d.sha256.slice(0, 10)})`),
      metadataOnlySources: citations.map((c) => `[${c.id}] ${c.title.slice(0, 90)}`),
      verifiedFacts: (parsed.verifiedFacts || []).slice(0, 8),
      unknowns: (parsed.unknowns || []).slice(0, 8),
      assumptions: (parsed.assumptions || []).slice(0, 8),
      limitations: (parsed.limitations || []).slice(0, 8),
    },
    detectedDomains: (parsed.detectedDomains || domains).slice(0, 6),
    usage: { tokens: response.usageMetadata?.totalTokenCount || 0 },
  };
}

const MECHANISM_ADDITION_MARKERS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(constraint system mutation|mutating the underlying constraint)\b/i, label: 'epoch constraint-system mutation' },
  { pattern: /\b(cryptographic accumulator|dynamic accumulator)\b/i, label: 'cryptographic accumulator mechanism' },
  { pattern: /\b(batching threshold|batch size)\b/i, label: 'batching-threshold constraint' },
  { pattern: /\b(pairing[- ]friendly|bn254|bls12)\b/i, label: 'pairing-friendly elliptic curve assumption' },
  { pattern: /\b(flash[- ]?loan)\b/i, label: 'flash-loan leverage mechanism' },
  { pattern: /\b(homomorphic encryption)\b/i, label: 'homomorphic encryption mechanism' },
  { pattern: /\b(falcon[- ]?512|dilithium|kyber)\b/i, label: 'specific baseline scheme assumption (e.g., Falcon-512/Dilithium)' },
];

/**
 * §1 Hypothesis Preservation Engine
 * Preserves the user's original question verbatim, extracts assumptions/variables/intended mechanism,
 * detects silent additions or constraint drift, and isolates modified forms into explicit research branches.
 */
export function preserveAndAuditHypothesis(params: {
  originalQuestion: string;
  hypothesis: HypothesisData;
  declaredMechanisms?: string[];
  declaredConstraints?: string[];
  departureJustification?: string;
}): PreservedHypothesisSpec {
  const {
    originalQuestion,
    hypothesis,
    declaredMechanisms = [],
    declaredConstraints = [],
    departureJustification = '',
  } = params;
  const qLower = originalQuestion.toLowerCase();
  const hLower = `${hypothesis.statement} ${hypothesis.mathematicalForm} ${hypothesis.noveltyRationale}`.toLowerCase();

  const driftAlerts: string[] = [];
  const introducedMechanisms: string[] = [...declaredMechanisms];
  for (const m of MECHANISM_ADDITION_MARKERS) {
    if (m.pattern.test(hLower) && !m.pattern.test(qLower)) {
      if (!introducedMechanisms.includes(m.label)) {
        introducedMechanisms.push(m.label);
      }
      if (!departureJustification.trim()) {
        driftAlerts.push(
          `Hypothesis silently introduced "${m.label}" which was not specified in the verbatim research question.`
        );
      }
    }
  }

  // Extract variable summary from mathForm + question
  const mathTokens = Array.from(
    new Set((hypothesis.mathematicalForm.match(/\b[A-Za-z][A-Za-z0-9_]*\b/g) || []).slice(0, 8))
  );
  const keyVariables: PreservedHypothesisSpec['keyVariables'] = mathTokens.map((sym) => ({
    name: sym,
    role: /^(alpha|beta|gamma|k|c_\d)$/i.test(sym) ? 'parameter' : 'dependent',
  }));

  const branches: HypothesisBranch[] = [];
  let preservationStatus: PreservedHypothesisSpec['preservationStatus'] = 'faithful';

  if (introducedMechanisms.length > 0 || declaredConstraints.length > 0) {
    if (departureJustification.trim() && driftAlerts.length === 0) {
      preservationStatus = 'branched_with_justification';
    } else {
      preservationStatus = 'silent_drift_detected';
    }
    branches.push({
      branchId: `branch_${Date.now()}`,
      title: 'Operationalized / Modified Hypothesis Branch',
      modifiedStatement: hypothesis.statement,
      introducedMechanisms,
      introducedConstraints: declaredConstraints,
      departureJustification:
        departureJustification.trim() ||
        'UNJUSTIFIED SILENT DEPARTURE: Agent introduced additional mechanism/constraints beyond verbatim user prompt.',
      createdAt: new Date().toISOString(),
    });
  }

  return {
    originalQuestionVerbatim: originalQuestion,
    fundamentalAssumptions: (hypothesis.assumptions || []).slice(0, 8),
    keyVariables,
    intendedMechanism: hypothesis.statement,
    preservationStatus,
    driftAlerts,
    branches,
  };
}

export async function runReasoningHypothesize(
  question: string,
  observationSummary: string,
  citations: Citation[],
  strategyDirective?: string,
  datasets: DatasetProvenance[] = [],
  labMode: LabMode = 'general'
): Promise<{
  hypothesis: HypothesisData;
  preservedHypothesis: PreservedHypothesisSpec;
  mathIntegrity: MathematicalModelIntegrity;
  usage: TokenUsage;
}> {
  const citationIds = citations.map((c) => `${c.id}: ${c.title}`).join('\n');
  const datasetSummary =
    datasets.length > 0
      ? `\nAttached Empirical Datasets:\n${datasets.map((d) => `- ${d.name} (${d.rowCount} rows, columns: ${d.columns.join(', ')})`).join('\n')}\n`
      : '';
  const directiveBlock = strategyDirective
    ? `\nActive Metacognitive Strategy Directive:\n${strategyDirective}\n`
    : '';
  const financialBlock =
    labMode === 'financial_discovery'
      ? '\nFINANCIAL DISCOVERY CONSTRAINTS: Explicitly enforce conservation of assets, liability repayment, full transaction costs (gas, slippage, borrow APR), and risk-bearer identification. Never assume unmeasured customer demand or fixed reduction percentages.\n'
      : '';

  const response = await generateWithFreeFallback({
    contents: `Verbatim Original Research Question (DO NOT ALTER MEANING OR SILENTLY INJECT UNREQUESTED MECHANISMS):
${question}

Observation Summary: ${observationSummary}
Available Domain-Relevant Evidence IDs:
${citationIds || 'None'}
${datasetSummary}${directiveBlock}${financialBlock}
Formulate ONE falsifiable hypothesis faithful to the verbatim research question. If operationalizing a concrete mechanism or constraint not explicitly stated in the question, declare it in introducedMechanisms + departureJustification so it is stored as a documented branch rather than silent drift.
MATHEMATICAL INTEGRITY RULE: Every variable and coefficient in mathematicalForm MUST be defined with units in assumptions; NEVER introduce unexplained coefficients like arbitrary alpha, beta, gamma without derivation.`,
    config: {
      systemInstruction:
        'You are the HYPOTHESIS & PRESERVATION ENGINE of GENESIS BRAIN Ω. Preserve the user’s exact research question and intended mechanism, enforce mathematical dimensional integrity, and pair every hypothesis with explicit null hypotheses and invariants.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          statement: { type: Type.STRING },
          mathematicalForm: {
            type: Type.STRING,
            description: 'Explicit equation, scaling law, or formal statement with defined units.',
          },
          nullHypothesis: { type: Type.STRING },
          competingHypotheses: { type: Type.ARRAY, items: { type: Type.STRING } },
          invariants: { type: Type.ARRAY, items: { type: Type.STRING } },
          assumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
          predictions: { type: Type.ARRAY, items: { type: Type.STRING } },
          noveltyRationale: { type: Type.STRING },
          introducedMechanisms: { type: Type.ARRAY, items: { type: Type.STRING } },
          introducedConstraints: { type: Type.ARRAY, items: { type: Type.STRING } },
          departureJustification: { type: Type.STRING },
        },
        required: [
          'statement',
          'mathematicalForm',
          'nullHypothesis',
          'competingHypotheses',
          'invariants',
          'assumptions',
          'predictions',
          'noveltyRationale',
        ],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{}') as Partial<HypothesisData> & {
    introducedMechanisms?: string[];
    introducedConstraints?: string[];
    departureJustification?: string;
  };
  const hypothesis: HypothesisData = {
    statement: parsed.statement || '',
    mathematicalForm: parsed.mathematicalForm || '',
    nullHypothesis: parsed.nullHypothesis || 'No measurable difference over null baseline.',
    competingHypotheses: (parsed.competingHypotheses || []).slice(0, 5),
    invariants: (parsed.invariants || []).slice(0, 6),
    assumptions: (parsed.assumptions || []).slice(0, 8),
    predictions: (parsed.predictions || []).slice(0, 8),
    noveltyRationale: parsed.noveltyRationale || '',
  };

  const preservedHypothesis = preserveAndAuditHypothesis({
    originalQuestion: question,
    hypothesis,
    declaredMechanisms: parsed.introducedMechanisms || [],
    declaredConstraints: parsed.introducedConstraints || [],
    departureJustification: parsed.departureJustification || '',
  });
  const mathIntegrity = auditMathematicalModelDeterministic({ question, hypothesis });

  return {
    hypothesis,
    preservedHypothesis,
    mathIntegrity,
    usage: { tokens: response.usageMetadata?.totalTokenCount || 0 },
  };
}

export async function runCriticChallenge(
  question: string,
  hypothesis: HypothesisData
): Promise<{ criticReport: CriticReport; usage: TokenUsage }> {
  const response = await generateWithFreeFallback({
    contents: `Question: ${question}
Hypothesis: ${hypothesis.statement}
Null Hypothesis: ${hypothesis.nullHypothesis || 'Baseline zero effect'}
Mathematical Form: ${hypothesis.mathematicalForm}
Assumptions: ${hypothesis.assumptions.join('; ')}
Predictions: ${hypothesis.predictions.join('; ')}

Adversarially challenge this hypothesis. Identify logical flaws, confounders, risks of circularity (e.g., hardcoded outcomes, assumed demand, prediction-derived synthetic data), prior-art overlap risks, and strict bidirectional falsification criteria.`,
    config: {
      systemInstruction:
        'You are the CRITIC ENGINE of GENESIS BRAIN Ω. Hunt ruthlessly for circularity, invented probabilities, omitted costs/liabilities, confounders, and prior art.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          vulnerabilities: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          logicalGaps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          confounders: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          circularityRisks: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          priorArtRisks: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          falsificationCriteria: {
            type: Type.STRING,
            description: 'Exact numerical/statistical threshold that proves OR refutes the hypothesis.',
          },
          severityScore: {
            type: Type.NUMBER,
            description: 'Risk severity from 0 to 100.',
          },
        },
        required: [
          'vulnerabilities',
          'logicalGaps',
          'confounders',
          'circularityRisks',
          'priorArtRisks',
          'falsificationCriteria',
          'severityScore',
        ],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{}') as Partial<CriticReport>;
  return {
    criticReport: {
      vulnerabilities: (parsed.vulnerabilities || []).slice(0, 8),
      logicalGaps: (parsed.logicalGaps || []).slice(0, 8),
      confounders: (parsed.confounders || []).slice(0, 8),
      circularityRisks: (parsed.circularityRisks || []).slice(0, 6),
      priorArtRisks: (parsed.priorArtRisks || []).slice(0, 6),
      falsificationCriteria: (parsed.falsificationCriteria || '').slice(0, 1800),
      severityScore: Math.min(100, Math.max(0, Number(parsed.severityScore) || 50)),
    },
    usage: { tokens: response.usageMetadata?.totalTokenCount || 0 },
  };
}

export async function runExperimentDesign(
  question: string,
  hypothesis: HypothesisData,
  criticReport: CriticReport,
  datasets: DatasetProvenance[] = [],
  labMode: LabMode = 'general'
): Promise<{
  title: string;
  code: string;
  frozenSpec: FrozenExperimentSpec;
  capabilityReport: ExperimentCapabilityReport;
  requiresExternalExecution: boolean;
  usage: TokenUsage;
}> {
  const capabilityReport = detectExperimentCapability({
    question,
    hypothesis,
    datasets,
  });

  const now = new Date().toISOString();
  const frozenSpec: FrozenExperimentSpec = {
    researchQuestion: question.slice(0, 900),
    hypothesisStatement: hypothesis.statement.slice(0, 400),
    nullHypothesisStatement: (
      hypothesis.nullHypothesis || 'Null baseline achieves zero differential benefit.'
    ).slice(0, 300),
    primaryMetrics: ['sample_size', 'null_baseline', 'effect_delta', 'criterion_met'],
    baselineDefinition:
      'Explicit null / negative control computed from first principles, genuine algorithm benchmark, or GENESIS_DATASET.',
    measurementMethodology: capabilityReport.canRunInSandbox
      ? `Isolated Python 3.11 deterministic evaluation (${capabilityReport.category})`
      : `External reproducible execution (${capabilityReport.recommendedExternalEnvironment || 'VS Code / Claude Bridge'})`,
    sampleSize: datasets[0] ? `${datasets[0].rowCount} empirical rows` : 'Minimum N >= 60 deterministic cases or trials',
    successCriteria:
      'Statistically or algebraically positive effect_delta relative to null_baseline with all invariants satisfied.',
    falsificationThreshold: criticReport.falsificationCriteria.slice(0, 400),
    requiredResources: capabilityReport.requiredLibraries,
    invariants: (hypothesis.invariants || ['Conservation and dimensional consistency']).slice(0, 5),
    datasetSha256: datasets[0]?.sha256,
    frozenAt: now,
    preRegistrationAudit: [
      {
        timestamp: now,
        field: 'full_protocol',
        action: 'frozen',
        detail: `Pre-registered prior to execution (${capabilityReport.category}). Post-hoc edits blocked.`,
      },
    ],
  };

  // §4 Gate: If specialized external libraries/hardware/datasets are required, NEVER fake benchmarks in sandbox!
  if (!capabilityReport.canRunInSandbox) {
    return {
      title: `Blocked / External Execution Required: ${capabilityReport.category}`,
      code: '',
      frozenSpec,
      capabilityReport,
      requiresExternalExecution: true,
      usage: { tokens: 0 },
    };
  }

  const datasetInfo =
    datasets.length > 0
      ? `\nREAL EXTERNAL DATASET INJECTED INTO SANDBOX AS \`GENESIS_DATASET\` (list of dicts) and \`GENESIS_DATASET_META\` (dict):
Name: ${datasets[0].name}
Row count: ${datasets[0].rowCount}
Columns: ${datasets[0].columns.join(', ')}
Sample first 2 rows: ${JSON.stringify(datasets[0].sampleRows.slice(0, 2))}
You MUST compute metrics directly from \`GENESIS_DATASET\` when empirical measurements are needed (never call open() or invent fake rows).\n`
      : '\nNO EXTERNAL DATASET ATTACHED: If testing a pure mathematical identity, avoid `random` entirely. If running a numerical simulation with `random`, it will be strictly labeled SYNTHETIC_SIMULATION_RESULT—never pretend simulated data is empirical historical data.\n';

  const financialRule =
    labMode === 'financial_discovery'
      ? '\nFINANCIAL INVARIANT RULE: Explicitly compute gas/transaction fees, borrow costs, slippage, or liabilities—never hardcode capital reduction percentages, success probabilities, or assumed market demand.\n'
      : '';

  const response = await generateWithFreeFallback({
    contents: `Question: ${question}
Hypothesis: ${hypothesis.statement}
Null Hypothesis: ${frozenSpec.nullHypothesisStatement}
Mathematical Form: ${hypothesis.mathematicalForm}
Pre-Registered Frozen Metrics: ${frozenSpec.primaryMetrics.join(', ')}
Measurement Methodology: ${frozenSpec.measurementMethodology}
Falsification Criteria: ${criticReport.falsificationCriteria}
${datasetInfo}${financialRule}
Write a clean ASCII Python 3.11 experiment to genuinely test this hypothesis against \`null_baseline\` (where criterion_met MUST evaluate False if the hypothesis fails!).
STRICT ANTI-CIRCULARITY & SANDBOX RULES:
1. ASCII characters ONLY (no smart quotes, no non-breaking spaces, no markdown code fences).
2. Use ONLY Python stdlib: math, cmath, statistics, random, fractions, decimal, itertools, functools, collections, json, re, heapq, bisect, time.
3. NEVER import numpy, scipy, os, sys, subprocess, socket, urllib, requests; NEVER use open(), eval(), exec().
4. NEVER hardcode outcome variables (e.g. capital_reduction = 0.48, alpha = 5.0, criterion_met = True), invented success probabilities, or fake prediction-derived noise observations (e.g. c_obs = c_pred * (1 + random...)).
5. On the final line print:
   METRICS_JSON: {"sample_size": ..., "null_baseline": ..., "effect_delta": ..., "criterion_met": computed_boolean}`,
    config: {
      systemInstruction:
        'You are the EXPERIMENT ENGINE of GENESIS BRAIN Ω. Write valid ASCII Python 3.11 code obeying frozen pre-run specs. Bidirectional truth only—do not rig outcomes to pass.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          code: { type: Type.STRING },
        },
        required: ['title', 'code'],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{}') as { title?: string; code?: string };
  return {
    title: (parsed.title || 'Numerical Verification Experiment').slice(0, 220),
    code: (parsed.code || '').slice(0, 19500),
    frozenSpec,
    capabilityReport,
    requiresExternalExecution: false,
    usage: { tokens: response.usageMetadata?.totalTokenCount || 0 },
  };
}

export function computeDiscoveryPriorityComposite(scores: {
  scientificSignificance: number;
  testability: number;
  evidenceQuality: number;
  practicalUtility: number;
  unresolvedResearchGaps: number;
  verificationCost: number;
}): number {
  const sig = Math.min(100, Math.max(0, scores.scientificSignificance));
  const test = Math.min(100, Math.max(0, scores.testability));
  const ev = Math.min(100, Math.max(0, scores.evidenceQuality));
  const util = Math.min(100, Math.max(0, scores.practicalUtility));
  const gaps = Math.min(100, Math.max(0, scores.unresolvedResearchGaps));
  const cost = Math.min(100, Math.max(0, scores.verificationCost));
  const composite = Math.round(
    sig * 0.25 +
      test * 0.22 +
      ev * 0.15 +
      util * 0.15 +
      gaps * 0.13 +
      (100 - cost) * 0.10
  );
  return Math.min(100, Math.max(0, composite));
}

export async function runVerifyAndPrioritize(
  question: string,
  domains: string[],
  citations: Citation[],
  hypothesis: HypothesisData,
  criticReport: CriticReport,
  sandboxResult: SandboxExecutionResult,
  integrityReport?: IntegrityAuditReport,
  context?: {
    capabilityReport?: ExperimentCapabilityReport;
    originalityReport?: OriginalityReport;
  }
): Promise<{
  verification: VerificationResult;
  followUpQuestions: Array<{
    title: string;
    question: string;
    domains: string[];
    noveltyScore: number;
    testabilityScore: number;
    impactScore: number;
    computationalCostScore: number;
    scientificSignificance: number;
    testability: number;
    evidenceQuality: number;
    practicalUtility: number;
    unresolvedResearchGaps: number;
    verificationCost: number;
    rationale: string;
  }>;
  usage: TokenUsage;
}> {
  const integritySummary = integrityReport
    ? `INTEGRITY & ANTI-CIRCULARITY AUDIT:
Scientific Verdict: ${integrityReport.scientificVerdict}
Passed Integrity Audit: ${integrityReport.passed}
Uses External Dataset: ${integrityReport.usesExternalDataset}
Uses Random Simulation: ${integrityReport.usesRandomSimulation}
Circularity Flags: ${integrityReport.circularityFlags.map((f) => `[${f.code}] ${f.message}`).join('; ') || 'None'}
Audit Summary: ${integrityReport.summary}`
    : 'Integrity audit not provided.';

  const response = await generateWithFreeFallback({
    contents: `Research Question: ${question}
Domains: ${domains.join(', ')}
Literature IDs: ${citations.map((c) => c.id).join(', ') || 'None'}
Hypothesis: ${hypothesis.statement}
Falsification Criteria: ${criticReport.falsificationCriteria}

REAL SANDBOX EXECUTION RESULT:
Status: ${sandboxResult.status}
Exit Code: ${sandboxResult.exitCode}
Timed Out: ${sandboxResult.timedOut}
Duration (ms): ${sandboxResult.durationMs}
Parsed Metrics: ${JSON.stringify(sandboxResult.parsedMetrics)}
STDOUT:
${sandboxResult.stdout.slice(0, 4000)}
STDERR:
${sandboxResult.stderr.slice(0, 1500)}

${integritySummary}

RULES:
- Clean code execution NEVER implies hypothesis verification.
- Deterministic replay MUST NOT imply independent reproducibility.
- INVALID_EXPERIMENT and BLOCKED NEVER count for ('verified') OR against ('refuted') a hypothesis — label 'inconclusive'.
- Synthetic simulations (SYNTHETIC_SIMULATION_RESULT) MUST NOT be labeled 'verified'; label 'inconclusive'.
- Only VALIDLY_FALSIFIED counts as 'refuted'.
Also generate 2 prioritized follow-up questions scored across scientificSignificance, testability, evidenceQuality, practicalUtility, unresolvedResearchGaps, and verificationCost (0-100).`,
    config: {
      systemInstruction:
        'You are the CRITIC + SCIENTIFIC VERDICT ENGINE of GENESIS Ω. Enforce strict epistemic separation across empirical verification, formal proofs, synthetic simulations, blocked capabilities, invalid experiments, and valid falsification.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          verdict: {
            type: Type.STRING,
            enum: ['verified', 'refuted', 'inconclusive', 'untested'],
          },
          confidenceLevel: {
            type: Type.STRING,
            enum: ['high', 'moderate', 'low', 'insufficient'],
          },
          reasoning: { type: Type.STRING },
          evidenceLinks: { type: Type.ARRAY, items: { type: Type.STRING } },
          limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
          followUpQuestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                question: { type: Type.STRING },
                domains: { type: Type.ARRAY, items: { type: Type.STRING } },
                scientificSignificance: { type: Type.NUMBER },
                testability: { type: Type.NUMBER },
                evidenceQuality: { type: Type.NUMBER },
                practicalUtility: { type: Type.NUMBER },
                unresolvedResearchGaps: { type: Type.NUMBER },
                verificationCost: { type: Type.NUMBER },
                rationale: { type: Type.STRING },
              },
              required: [
                'title',
                'question',
                'domains',
                'scientificSignificance',
                'testability',
                'evidenceQuality',
                'practicalUtility',
                'unresolvedResearchGaps',
                'verificationCost',
                'rationale',
              ],
            },
          },
        },
        required: [
          'verdict',
          'confidenceLevel',
          'reasoning',
          'evidenceLinks',
          'limitations',
          'followUpQuestions',
        ],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{}') as {
    verdict?: VerificationResult['verdict'];
    confidenceLevel?: VerificationResult['confidenceLevel'];
    reasoning?: string;
    evidenceLinks?: string[];
    limitations?: string[];
    followUpQuestions?: Array<{
      title: string;
      question: string;
      domains: string[];
      scientificSignificance: number;
      testability: number;
      evidenceQuality: number;
      practicalUtility: number;
      unresolvedResearchGaps: number;
      verificationCost: number;
      rationale: string;
    }>;
  };

  // §5 Strict Epistemic Verdict Enforcement (9 Canonical Labels)
  const effectiveAudit = integrityReport || sandboxResult.integrityReport;
  let safeVerdict = parsed.verdict || 'inconclusive';
  let safeConfidence = parsed.confidenceLevel || 'low';
  let evidenceLabel = normalizeEvidenceLabel(
    effectiveAudit?.scientificVerdict || 'SPECULATIVE_HYPOTHESIS'
  );

  if (
    context?.capabilityReport &&
    !context.capabilityReport.canRunInSandbox &&
    sandboxResult.status === 'blocked'
  ) {
    safeVerdict = 'inconclusive';
    safeConfidence = 'insufficient';
    evidenceLabel = 'BLOCKED_BY_MISSING_EVIDENCE';
  } else if (sandboxResult.status !== 'passed') {
    safeVerdict = 'inconclusive';
    safeConfidence = 'insufficient';
    evidenceLabel =
      sandboxResult.status === 'blocked' &&
      normalizeEvidenceLabel(effectiveAudit?.scientificVerdict) === 'BLOCKED_BY_MISSING_EVIDENCE'
        ? 'BLOCKED_BY_MISSING_EVIDENCE'
        : 'INCONCLUSIVE';
  } else if (effectiveAudit) {
    evidenceLabel = normalizeEvidenceLabel(effectiveAudit.scientificVerdict);
    if (
      !effectiveAudit.passed ||
      evidenceLabel === 'INCONCLUSIVE' ||
      evidenceLabel === 'BLOCKED_BY_MISSING_EVIDENCE'
    ) {
      safeVerdict = 'inconclusive';
      safeConfidence = 'insufficient';
    } else if (evidenceLabel === 'FALSIFIED') {
      safeVerdict = 'refuted';
    } else if (
      evidenceLabel === 'SPECULATIVE_HYPOTHESIS' ||
      evidenceLabel === 'MATHEMATICALLY_CONSISTENT_CANDIDATE'
    ) {
      if (safeVerdict === 'verified') safeVerdict = 'inconclusive';
      if (safeConfidence === 'high') safeConfidence = 'low';
    } else if (
      evidenceLabel === 'CONDITIONALLY_PROVEN' ||
      evidenceLabel === 'EXPERIMENTALLY_SUPPORTED' ||
      evidenceLabel === 'INDEPENDENTLY_REPRODUCED' ||
      evidenceLabel === 'FORMALLY_VERIFIED'
    ) {
      safeVerdict = 'verified';
    } else {
      if (safeVerdict === 'verified') safeVerdict = 'inconclusive';
    }
  }

  // Enforce metadata_only gate: never verify conclusions grounded solely on inaccessible metadata-only citations without empirical dataset
  const allCitationsMetadataOnly =
    citations.length > 0 &&
    citations.every((c) => (c.readDepth || 'abstract_only') === 'metadata_only');
  if (
    allCitationsMetadataOnly &&
    evidenceLabel !== 'FALSIFIED' &&
    !effectiveAudit?.usesExternalDataset
  ) {
    evidenceLabel = 'BLOCKED_BY_MISSING_EVIDENCE';
    if (safeVerdict === 'verified') safeVerdict = 'inconclusive';
    if (safeConfidence === 'high' || safeConfidence === 'moderate') safeConfidence = 'low';
  }

  // Known prior art classification override when established prior art is found and not an empirical replication
  if (
    context?.originalityReport?.classification === 'Established knowledge' &&
    evidenceLabel !== 'EXPERIMENTALLY_SUPPORTED' &&
    evidenceLabel !== 'INDEPENDENTLY_REPRODUCED' &&
    evidenceLabel !== 'FALSIFIED'
  ) {
    evidenceLabel = 'INCONCLUSIVE';
    if (safeVerdict === 'verified') safeVerdict = 'inconclusive';
  }

  const normalizedFollowUps = (parsed.followUpQuestions || []).slice(0, 3).map((q) => {
    const sig = Math.min(100, Math.max(0, Number(q.scientificSignificance) || 70));
    const test = Math.min(100, Math.max(0, Number(q.testability) || 75));
    const ev = Math.min(100, Math.max(0, Number(q.evidenceQuality) || 60));
    const util = Math.min(100, Math.max(0, Number(q.practicalUtility) || 65));
    const gaps = Math.min(100, Math.max(0, Number(q.unresolvedResearchGaps) || 75));
    const cost = Math.min(100, Math.max(0, Number(q.verificationCost) || 35));
    return {
      title: q.title,
      question: q.question,
      domains: q.domains,
      noveltyScore: gaps,
      testabilityScore: test,
      impactScore: sig,
      computationalCostScore: cost,
      scientificSignificance: sig,
      testability: test,
      evidenceQuality: ev,
      practicalUtility: util,
      unresolvedResearchGaps: gaps,
      verificationCost: cost,
      rationale: q.rationale,
    };
  });

  return {
    verification: {
      verdict: safeVerdict,
      evidenceLabel,
      confidenceLevel: safeConfidence,
      reasoning: parsed.reasoning || '',
      evidenceLinks: (parsed.evidenceLinks || []).slice(0, 12),
      limitations: (parsed.limitations || []).slice(0, 8),
    },
    followUpQuestions: normalizedFollowUps,
    usage: { tokens: response.usageMetadata?.totalTokenCount || 0 },
  };
}

export async function runCuriositySpark(
  disciplineA: string,
  disciplineB: string,
  citations: Citation[]
): Promise<{
  title: string;
  question: string;
  rationale: string;
  noveltyScore: number;
  testabilityScore: number;
  impactScore: number;
  computationalCostScore: number;
  usage: TokenUsage;
}> {
  const citationSummary = citations
    .map((c) => `[${c.id}] ${c.title} (${c.year ?? 'n.d.'})`)
    .join('\n');

  const response = await generateWithFreeFallback({
    contents: `Discipline A: ${disciplineA}
Discipline B: ${disciplineB}
Real Open-Science Papers Found:
${citationSummary || 'None'}

Identify an unanswered scientific question bridging ${disciplineA} and ${disciplineB} that can be numerically explored via mathematical modeling or discrete simulation in Python.`,
    config: {
      systemInstruction:
        'You are the CURIOSITY + EXECUTIVE ENGINES of GENESIS BRAIN. Propose concrete, testable cross-disciplinary questions grounded in real literature.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          question: { type: Type.STRING },
          rationale: { type: Type.STRING },
          noveltyScore: { type: Type.NUMBER },
          testabilityScore: { type: Type.NUMBER },
          impactScore: { type: Type.NUMBER },
          computationalCostScore: { type: Type.NUMBER },
        },
        required: [
          'title',
          'question',
          'rationale',
          'noveltyScore',
          'testabilityScore',
          'impactScore',
          'computationalCostScore',
        ],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{}') as {
    title?: string;
    question?: string;
    rationale?: string;
    noveltyScore?: number;
    testabilityScore?: number;
    impactScore?: number;
    computationalCostScore?: number;
  };

  return {
    title: (parsed.title || `${disciplineA} × ${disciplineB} Bridge`).slice(0, 220),
    question: (parsed.question || '').slice(0, 950),
    rationale: (parsed.rationale || '').slice(0, 1400),
    noveltyScore: Math.min(100, Math.max(0, Number(parsed.noveltyScore) || 70)),
    testabilityScore: Math.min(100, Math.max(0, Number(parsed.testabilityScore) || 75)),
    impactScore: Math.min(100, Math.max(0, Number(parsed.impactScore) || 70)),
    computationalCostScore: Math.min(100, Math.max(0, Number(parsed.computationalCostScore) || 25)),
    usage: { tokens: response.usageMetadata?.totalTokenCount || 0 },
  };
}

export async function runExecutiveScore(
  question: string,
  domains: string[]
): Promise<{
  title: string;
  noveltyScore: number;
  testabilityScore: number;
  impactScore: number;
  computationalCostScore: number;
  scientificSignificance: number;
  testability: number;
  evidenceQuality: number;
  practicalUtility: number;
  unresolvedResearchGaps: number;
  verificationCost: number;
  compositePriority: number;
  rationale: string;
  usage: TokenUsage;
}> {
  const response = await generateWithFreeFallback({
    contents: `Candidate Research Question: ${question}
Domains: ${domains.join(', ') || 'General Science'}

Score objectively (0-100) across:
- scientificSignificance: depth of fundamental theoretical or empirical importance
- testability: feasibility of rigorous falsification or direct empirical measurement
- evidenceQuality: availability of primary data, standards, or peer-reviewed baselines
- practicalUtility: concrete engineering or scientific utility (no speculative profit hype)
- unresolvedResearchGaps: extent of verified open questions or contradictions
- verificationCost: computational/resource difficulty (0=cheap, 100=expensive)`,
    config: {
      systemInstruction:
        'You are the DISCOVERY PRIORITIZATION ENGINE of GENESIS Ω. Rank strictly by scientific rigor, testability, evidence availability, and verification cost—eliminating sensationalism and speculative commercial hype.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          scientificSignificance: { type: Type.NUMBER },
          testability: { type: Type.NUMBER },
          evidenceQuality: { type: Type.NUMBER },
          practicalUtility: { type: Type.NUMBER },
          unresolvedResearchGaps: { type: Type.NUMBER },
          verificationCost: { type: Type.NUMBER },
          rationale: { type: Type.STRING },
        },
        required: [
          'title',
          'scientificSignificance',
          'testability',
          'evidenceQuality',
          'practicalUtility',
          'unresolvedResearchGaps',
          'verificationCost',
          'rationale',
        ],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{}') as {
    title?: string;
    scientificSignificance?: number;
    testability?: number;
    evidenceQuality?: number;
    practicalUtility?: number;
    unresolvedResearchGaps?: number;
    verificationCost?: number;
    rationale?: string;
  };

  const scientificSignificance = Math.min(100, Math.max(0, Number(parsed.scientificSignificance) || 68));
  const testability = Math.min(100, Math.max(0, Number(parsed.testability) || 72));
  const evidenceQuality = Math.min(100, Math.max(0, Number(parsed.evidenceQuality) || 60));
  const practicalUtility = Math.min(100, Math.max(0, Number(parsed.practicalUtility) || 65));
  const unresolvedResearchGaps = Math.min(100, Math.max(0, Number(parsed.unresolvedResearchGaps) || 70));
  const verificationCost = Math.min(100, Math.max(0, Number(parsed.verificationCost) || 35));
  const compositePriority = computeDiscoveryPriorityComposite({
    scientificSignificance,
    testability,
    evidenceQuality,
    practicalUtility,
    unresolvedResearchGaps,
    verificationCost,
  });

  return {
    title: (parsed.title || question).slice(0, 220),
    noveltyScore: unresolvedResearchGaps,
    testabilityScore: testability,
    impactScore: scientificSignificance,
    computationalCostScore: verificationCost,
    scientificSignificance,
    testability,
    evidenceQuality,
    practicalUtility,
    unresolvedResearchGaps,
    verificationCost,
    compositePriority,
    rationale: (parsed.rationale || '').slice(0, 1400),
    usage: { tokens: response.usageMetadata?.totalTokenCount || 0 },
  };
}
