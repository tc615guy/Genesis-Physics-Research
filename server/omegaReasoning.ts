import { ThinkingLevel, Type } from '@google/genai';
import type {
  AgentRoleFinding,
  CanonicalAgentRoleId,
  CanonicalEvidenceLabel,
  Citation,
  CriticReport,
  DatasetProvenance,
  DiscoveryClassification,
  DiscoveryConfidenceBreakdown,
  EvidenceLabel,
  FinancialDiscoveryAudit,
  FinancialFocusArea,
  FormalProofWorkspace,
  FrozenExperimentSpec,
  HypothesisData,
  IntegrityAuditReport,
  Investigation,
  LabMode,
  MathematicalModelIntegrity,
  MultiAgentResolution,
  OriginalityReport,
  RecoveryAttemptRecord,
  SandboxExecutionResult,
  VerdictHistoryEntry,
} from '../src/types/genesis.ts';
import { normalizeEvidenceLabel } from '../src/types/genesis.ts';
import { detectExperimentCapability } from './capabilityAndBridge.ts';
import { generateWithFreeFallback } from './geminiClient.ts';
import { runRigorousPythonExperiment } from './pythonIntegrity.ts';

function normalizeWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3)
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) {
    if (b.has(w)) inter += 1;
  }
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

export interface MemoryAntiResurfaceResult {
  blocked: boolean;
  warning: string | null;
  matchedInvestigationId?: string;
  matchedTitle?: string;
  matchedVerdict?: EvidenceLabel | DiscoveryClassification;
  hasMaterialNewEvidence: boolean;
}

/**
 * Prevents rejected/falsified mechanisms from quietly reappearing as "new" discoveries
 * unless materially new external citations or dataset SHA-256 records are provided.
 */
export function checkMemoryAntiResurface(
  question: string,
  hypothesisStatement: string,
  existingInvestigations: Investigation[],
  newCitations: Citation[] = [],
  newDatasets: DatasetProvenance[] = []
): MemoryAntiResurfaceResult {
  const candidateTokens = normalizeWords(`${question} ${hypothesisStatement}`);

  for (const inv of existingInvestigations) {
    const normLabel = normalizeEvidenceLabel(inv.evidenceLabel);
    const isRejected =
      inv.classification === 'refuted' ||
      normLabel === 'FALSIFIED' ||
      (normLabel === 'INCONCLUSIVE' && inv.integrityReport?.passed === false);
    if (!isRejected) continue;

    const invTokens = normalizeWords(
      `${inv.question} ${inv.hypothesis?.statement || ''} ${inv.title}`
    );
    const sim = jaccardSimilarity(candidateTokens, invTokens);
    if (sim < 0.42) continue;

    const oldCiteIds = new Set((inv.citations || []).map((c) => c.id));
    const oldHashes = new Set((inv.datasetProvenance || []).map((d) => d.sha256));
    const addedCites = newCitations.filter((c) => !oldCiteIds.has(c.id));
    const addedDatasets = newDatasets.filter((d) => !oldHashes.has(d.sha256));
    const hasMaterialNewEvidence = addedCites.length > 0 || addedDatasets.length > 0;

    if (!hasMaterialNewEvidence) {
      return {
        blocked: true,
        warning: `Matches previously rejected/falsified record "${inv.title}" (${normLabel}) with ${(sim * 100).toFixed(0)}% conceptual overlap and zero materially new external evidence.`,
        matchedInvestigationId: inv.id,
        matchedTitle: inv.title,
        matchedVerdict: normLabel,
        hasMaterialNewEvidence: false,
      };
    }

    return {
      blocked: false,
      warning: `Re-evaluating previously ${normLabel} mechanism "${inv.title}" with ${addedCites.length} new citation(s) and ${addedDatasets.length} new dataset hash(es).`,
      matchedInvestigationId: inv.id,
      matchedTitle: inv.title,
      matchedVerdict: normLabel,
      hasMaterialNewEvidence: true,
    };
  }

  return {
    blocked: false,
    warning: null,
    hasMaterialNewEvidence: true,
  };
}

/**
 * Append-only verdict audit log (never overwrites prior determinations).
 */
export function appendVerdictHistory(
  investigation: Investigation,
  newVerdict: DiscoveryClassification,
  newEvidenceLabel: CanonicalEvidenceLabel | EvidenceLabel,
  reason: string,
  auditor = 'GENESIS Ω Verification Auditor'
): VerdictHistoryEntry[] {
  const existing = Array.isArray(investigation.verdictHistory)
    ? [...investigation.verdictHistory]
    : [];
  const last = existing[existing.length - 1];
  const entry: VerdictHistoryEntry = {
    timestamp: new Date().toISOString(),
    previousVerdict: last ? last.newVerdict : investigation.classification,
    previousEvidenceLabel: last ? last.newEvidenceLabel : investigation.evidenceLabel,
    newVerdict,
    newEvidenceLabel: normalizeEvidenceLabel(newEvidenceLabel),
    reason: reason.slice(0, 500),
    auditor,
  };
  return [...existing, entry].slice(-25);
}

export function auditFinancialDiscovery(params: {
  question: string;
  hypothesis: HypothesisData;
  pythonCode: string;
  sandboxResult: SandboxExecutionResult;
  focusAreas?: FinancialFocusArea[];
}): FinancialDiscoveryAudit {
  const combined = `${params.question}\n${params.hypothesis.statement}\n${params.hypothesis.assumptions.join(' ')}\n${params.pythonCode}`.toLowerCase();
  const metrics = params.sandboxResult.parsedMetrics || {};
  const metricKeys = Object.keys(metrics).map((k) => k.toLowerCase());

  const inferredFocus: FinancialFocusArea[] =
    params.focusAreas && params.focusAreas.length > 0 ? params.focusAreas : [];
  if (inferredFocus.length === 0) {
    if (/(graph|dependency|circular|network|central)/.test(combined)) inferredFocus.push('graph_theory');
    if (/(collateral|credit|ltv|borrow|margin|debt)/.test(combined)) inferredFocus.push('credit_collateral');
    if (/(liquidity|withdrawal|redemption|vault|pool|depth)/.test(combined)) inferredFocus.push('liquidity_dependencies');
    if (/(microstructure|orderflow|mev|spread|slippage|funding)/.test(combined)) inferredFocus.push('market_microstructure');
    if (/(flash_loan|flash loan|atomic)/.test(combined)) inferredFocus.push('flash_loan_economics');
    if (/(hyperliquid|hyperevm)/.test(combined)) inferredFocus.push('hyperliquid_hyperevm');
    if (inferredFocus.length === 0) inferredFocus.push('mechanism_design');
  }

  const hasLiabilityCheck =
    /(fee|gas|interest|borrow_cost|flash_fee|liability|repay|slippage|funding)/.test(combined) ||
    metricKeys.some((k) => /(fee|cost|gas|liability|slippage|interest)/.test(k));

  const hasConservationCheck =
    /(conserve|conservation|inflow|outflow|balance|net_flow|asset|inventory|arbitrage)/.test(combined);

  const hasAuthCheck =
    /(consent|authorization|permission|vault|collateral|escrow|margin|contract|rule|read_only|readonly)/.test(combined) &&
    !/(exploit|steal|drain|unauthorized|private_key|sign_tx)/.test(combined);

  const hasTimingCheck =
    /(latency|block|epoch|settlement|window|slot|maturity|duration|timestamp|replay)/.test(combined);

  const riskBearers: string[] = [];
  if (/(lp|liquidity provider|depositor|lender)/.test(combined)) riskBearers.push('Liquidity providers / lenders');
  if (/(borrower|trader|taker|vault user)/.test(combined)) riskBearers.push('Borrowers / leveraged position holders');
  if (/(validator|sequencer|proposer|builder)/.test(combined)) riskBearers.push('Validators / block builders');
  if (/(arbitrageur|liquidator|keeper|solver)/.test(combined)) riskBearers.push('Solvers / keepers / arbitrageurs');
  if (riskBearers.length === 0) {
    riskBearers.push('Unspecified (risk-bearer allocation not explicitly modeled)');
  }

  return {
    focusAreas: inferredFocus,
    conservationOfAssets: {
      passed: hasConservationCheck,
      note: hasConservationCheck
        ? 'Asset inflows/outflows or balance conservation invariants are referenced in the model.'
        : 'No explicit conservation-of-assets accounting detected; cannot verify value is created rather than miscounted.',
    },
    repaymentOfLiabilities: {
      passed: hasLiabilityCheck,
      note: hasLiabilityCheck
        ? 'Borrowing costs, flash-loan fees, or repayment liabilities appear in the model.'
        : 'Explicit liability repayment schedule is missing or zeroed out.',
    },
    explicitAuthorization: {
      passed: hasAuthCheck,
      note: hasAuthCheck
        ? 'Operates within read-only / explicit contract authorization bounds.'
        : 'Explicit authorization boundaries for fund movements were not clearly specified.',
    },
    realisticTiming: {
      passed: hasTimingCheck,
      note: hasTimingCheck
        ? 'Block-time, settlement window, or historical timestamp sequencing was incorporated.'
        : 'Zero-latency / simultaneous execution assumed without settlement delay sensitivity.',
    },
    completeTransactionCosts: {
      passed: hasLiabilityCheck,
      note: hasLiabilityCheck
        ? 'Transaction fees, gas, or slippage deductions are modeled.'
        : 'Incomplete transaction cost accounting (omits gas, slippage, or borrow interest).',
    },
    riskBearersIdentified: riskBearers,
    readOnlyVerified: true,
  };
}

/**
 * Generates an isolated blind Phase 1 finding for an AI agent role without showing any other agent's output.
 */
async function runSingleBlindAgentCall(params: {
  role: CanonicalAgentRoleId;
  brief: string;
  question: string;
  hypothesis: HypothesisData;
  criticReport: CriticReport;
  sandboxResult: SandboxExecutionResult;
  integrityReport: IntegrityAuditReport;
  mathIntegrity?: MathematicalModelIntegrity;
  availableEvidenceIds: string[];
}): Promise<{ finding: AgentRoleFinding; tokensUsed: number } | null> {
  if (!process.env.GEMINI_API_KEY) return null;

  const {
    role,
    brief,
    question,
    hypothesis,
    criticReport,
    sandboxResult,
    integrityReport,
    mathIntegrity,
    availableEvidenceIds,
  } = params;

  try {
    const response = await generateWithFreeFallback(
      {
        contents: `PHASE 1 BLIND ASSESSMENT — You are ONLY the "${role}". You have NOT seen any other agent's output.
ROLE MANDATE: ${brief}

QUESTION: ${question}
HYPOTHESIS: ${hypothesis.statement}
MATHEMATICAL FORM: ${hypothesis.mathematicalForm}
ASSUMPTIONS: ${(hypothesis.assumptions || []).join('; ')}
MATH INTEGRITY: ${mathIntegrity ? `${mathIntegrity.passed ? 'PASSED' : 'FAILED'} — ${mathIntegrity.summary}` : 'Not audited'}
CRITIC FLAWS: ${criticReport.vulnerabilities.join('; ')}
SANDBOX STATUS: ${sandboxResult.status} | METRICS: ${JSON.stringify(sandboxResult.parsedMetrics)}
AVAILABLE EVIDENCE IDS: ${availableEvidenceIds.join(', ')}

Produce ONLY your own independent assessment strictly grounded in primary facts and mathematics.`,
        config: {
          systemInstruction: `You are ${role} performing an isolated Blind Phase 1 scientific assessment. Never reference other agents.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              stance: {
                type: Type.STRING,
                enum: ['supports', 'challenges', 'inconclusive'],
              },
              claim: { type: Type.STRING },
              evidenceCited: { type: Type.ARRAY, items: { type: Type.STRING } },
              objections: { type: Type.ARRAY, items: { type: Type.STRING } },
              establishedFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
              mathematicalDeductions: { type: Type.ARRAY, items: { type: Type.STRING } },
              assumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
              predictions: { type: Type.ARRAY, items: { type: Type.STRING } },
              measuredResults: { type: Type.ARRAY, items: { type: Type.STRING } },
              unresolvedQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'stance',
              'claim',
              'evidenceCited',
              'objections',
              'establishedFacts',
              'assumptions',
              'unresolvedQuestions',
            ],
          },
        },
      },
      20000
    );

    const parsed = JSON.parse(response.text || '{}') as Omit<AgentRoleFinding, 'role'>;
    const agentNamesRe =
      /\b(first-principles mathematician|cross-disciplinary inventor|prior-art investigator|formal proof engineer|experimental scientist|independent skeptic|reproducibility auditor|commercial applications analyst)\b/i;

    const enforcedStance: AgentRoleFinding['stance'] =
      !integrityReport.passed && parsed.stance === 'supports'
        ? 'inconclusive'
        : parsed.stance;

    return {
      finding: {
        role,
        stance: enforcedStance,
        claim: String(parsed.claim || '').slice(0, 600),
        evidenceCited: (parsed.evidenceCited || []).filter((e) => !agentNamesRe.test(e)).slice(0, 6),
        objections: (parsed.objections || []).slice(0, 5),
        establishedFacts: (parsed.establishedFacts || []).slice(0, 5),
        mathematicalDeductions: (parsed.mathematicalDeductions || []).slice(0, 4),
        assumptions: (parsed.assumptions || []).slice(0, 5),
        predictions: (parsed.predictions || []).slice(0, 4),
        measuredResults: (parsed.measuredResults || []).slice(0, 5),
        unresolvedQuestions: (parsed.unresolvedQuestions || []).slice(0, 5),
        blindPhase: true,
        blindAssessmentTimestamp: new Date().toISOString(),
      },
      tokensUsed: response.usageMetadata?.totalTokenCount || 0,
    };
  } catch {
    return null;
  }
}

/**
 * §4 8 Independent Discovery Agents — Blind Phase 1 followed by Phase 2 Evidence Resolution.
 * Multi-agent agreement NEVER substitutes for empirical or formal proof evidence.
 */
export async function runAdversarialMultiAgent(params: {
  question: string;
  domains: string[];
  hypothesis: HypothesisData;
  criticReport: CriticReport;
  sandboxResult: SandboxExecutionResult;
  integrityReport: IntegrityAuditReport;
  originalityReport: OriginalityReport;
  citations?: Citation[];
  datasets?: DatasetProvenance[];
  mathIntegrity?: MathematicalModelIntegrity;
  formalProofWorkspace?: FormalProofWorkspace;
  financialAudit?: FinancialDiscoveryAudit;
  labMode?: LabMode;
  useBlindLlmCalls?: boolean;
}): Promise<{ resolution: MultiAgentResolution; tokensUsed: number }> {
  const {
    question,
    hypothesis,
    criticReport,
    sandboxResult,
    integrityReport,
    originalityReport,
    citations = [],
    datasets = [],
    mathIntegrity,
    formalProofWorkspace,
    financialAudit,
    useBlindLlmCalls = true,
  } = params;

  const normVerdict = normalizeEvidenceLabel(integrityReport.scientificVerdict);
  const availableEvidenceIds = [
    ...citations.slice(0, 6).map((c) => `[${c.id}]`),
    ...datasets.slice(0, 3).map((d) => `[DS:${d.id}]`),
    '[EXP:SANDBOX]',
    '[MATH:FORM]',
    '[CRITIC:AUDIT]',
    ...(formalProofWorkspace ? [`[PROOF:${formalProofWorkspace.id}]`] : []),
  ];

  // Phase 1 Blind Deterministic Audits for the 3 evidentiary anchor agents (always independent)
  const ts = new Date().toISOString();

  const priorArtFinding: AgentRoleFinding = {
    role: 'Prior-art investigator',
    stance:
      originalityReport.classification === 'Established knowledge' ||
      originalityReport.classification === 'Independent rediscovery'
        ? 'challenges'
        : originalityReport.classification === 'Potentially original mechanism' &&
          originalityReport.retrievalStatus === 'complete'
        ? 'supports'
        : 'inconclusive',
    claim: `Blind Prior-Art Audit: "${originalityReport.classification}" (retrieval=${
      originalityReport.retrievalStatus || 'complete'
    }, uncertainty=${originalityReport.noveltyUncertainty || 'moderate'}, metadata_only=${
      originalityReport.inaccessibleSourceCount || 0
    }). ${originalityReport.rationale}`,
    evidenceCited: [
      ...originalityReport.literatureMatches.slice(0, 3).map((m) => `[LIT:${m.source}] ${m.title}`),
      ...originalityReport.openSourceMatches.slice(0, 2).map((m) => `[OSS] ${m.title}`),
      ...(originalityReport.standardsMatches || []).slice(0, 2).map((m) => `[STD] ${m.title}`),
    ],
    objections: originalityReport.searchScopeLimitations,
    establishedFacts: originalityReport.literatureMatches
      .slice(0, 3)
      .map((m) => `Prior art retrieved [${m.readDepth || 'abstract_only'}]: ${m.title}`),
    unresolvedQuestions:
      originalityReport.retrievalStatus === 'incomplete'
        ? ['Prior-art search incomplete after off-topic abstract filtering; novelty cannot be confirmed.']
        : (originalityReport.inaccessibleSourceCount || 0) > 0
        ? [`${originalityReport.inaccessibleSourceCount} source(s) only had metadata_only access.`]
        : [],
    blindPhase: true,
    blindAssessmentTimestamp: ts,
  };

  const formalProofFinding: AgentRoleFinding = {
    role: 'Formal proof engineer',
    stance:
      formalProofWorkspace?.overallStatus === 'externally_verified'
        ? 'supports'
        : formalProofWorkspace?.overallStatus === 'rejected_placeholder' ||
          (mathIntegrity && !mathIntegrity.passed)
        ? 'challenges'
        : 'inconclusive',
    claim: formalProofWorkspace
      ? `Blind Proof Audit: Lean 4 status=${formalProofWorkspace.overallStatus} (placeholders=${formalProofWorkspace.placeholderCount}, unapprovedAxioms=${formalProofWorkspace.unapprovedAxiomCount}, obligations=${formalProofWorkspace.unresolvedObligationCount}).`
      : mathIntegrity && !mathIntegrity.passed
      ? `Mathematical model rejected prior to formalization: ${mathIntegrity.summary}`
      : 'AI proof sketch exported for external Lean 4 / SymPy verification; not yet externally machine-checked.',
    evidenceCited: formalProofWorkspace
      ? [`[PROOF:${formalProofWorkspace.id}]`, '[MATH:FORM]']
      : ['[MATH:FORM]'],
    objections: [
      ...(mathIntegrity?.unexplainedCoefficients || []),
      ...(mathIntegrity?.asymptoticComplexityAudit?.issues || []),
      ...(mathIntegrity?.probabilityAudit?.issues || []),
      ...(mathIntegrity?.contradictoryEstimates || []),
    ],
    establishedFacts: mathIntegrity?.applicableTheorems || [],
    mathematicalDeductions: mathIntegrity?.derivations || [],
    assumptions: mathIntegrity?.assumptions || [],
    unresolvedQuestions: formalProofWorkspace
      ? formalProofWorkspace.overallStatus === 'externally_verified'
        ? []
        : ['Run `lake build` externally with zero `sorry` warnings and zero unapproved axioms.']
      : ['Lean 4 specification not yet externally compiled.'],
    blindPhase: true,
    blindAssessmentTimestamp: ts,
  };

  const reproducibilityAuditorFinding: AgentRoleFinding = {
    role: 'Reproducibility auditor',
    stance: !integrityReport.passed
      ? 'audit_failed'
      : normVerdict === 'FALSIFIED'
      ? 'challenges'
      : normVerdict === 'INDEPENDENTLY_REPRODUCED' ||
        normVerdict === 'EXPERIMENTALLY_SUPPORTED' ||
        normVerdict === 'CONDITIONALLY_PROVEN' ||
        normVerdict === 'FORMALLY_VERIFIED'
      ? 'supports'
      : 'inconclusive',
    claim: integrityReport.summary,
    evidenceCited: [
      `[EXP:STATUS=${integrityReport.executionStatus}]`,
      `[EXP:VERDICT=${normVerdict}]`,
      `[EXP:FLAGS=${integrityReport.circularityFlags.length}]`,
      `[EXP:REPLAY=${integrityReport.perturbationCheck.passed ? 'MATCHED' : 'UNVERIFIED'}]`,
    ],
    objections: integrityReport.circularityFlags.map((f) => `[${f.code}] ${f.message}`),
    establishedFacts: [
      `Sandbox status: ${integrityReport.executionStatus}`,
      `Canonical evidence label: ${normVerdict}`,
    ],
    measuredResults: Object.entries(sandboxResult.parsedMetrics || {}).map(
      ([k, v]) => `${k}=${String(v)}`
    ),
    unresolvedQuestions: integrityReport.passed
      ? []
      : ['Resolve methodological integrity failure without circular rigging or acquire empirical data.'],
    blindPhase: true,
    blindAssessmentTimestamp: ts,
  };

  // Phase 1 Parallel Blind Calls for the remaining 5 independent discovery agents
  const blindRoleSpecs: Array<{ role: CanonicalAgentRoleId; brief: string }> = [
    {
      role: 'First-principles mathematician',
      brief:
        'Audit variable domains, necessary vs sufficient conditions, algebraic identities, boundary cases, and asymptotic complexity bounds.',
    },
    {
      role: 'Cross-disciplinary inventor',
      brief:
        'Evaluate whether structural analogies from adjacent mathematical/physical domains hold rigorously without handwaving.',
    },
    {
      role: 'Experimental scientist',
      brief:
        'Verify empirical data provenance, null baselines, confounder isolation, and out-of-sample protocol fidelity.',
    },
    {
      role: 'Independent skeptic',
      brief:
        'Actively search for counterexamples, circular assumptions, invalid probability/unit claims, or hidden failure modes.',
    },
    {
      role: 'Commercial applications analyst',
      brief:
        'Evaluate transaction costs, asset conservation, counterparty risk-bearers, and whether real economic demand is empirically measured vs assumed.',
    },
  ];

  let tokensUsed = 0;
  const blindFindings: AgentRoleFinding[] = [];

  if (useBlindLlmCalls && process.env.GEMINI_API_KEY) {
    const blindSettled = await Promise.allSettled(
      blindRoleSpecs.map((spec) =>
        runSingleBlindAgentCall({
          role: spec.role,
          brief: spec.brief,
          question,
          hypothesis,
          criticReport,
          sandboxResult,
          integrityReport,
          mathIntegrity,
          availableEvidenceIds,
        })
      )
    );
    blindSettled.forEach((res, idx) => {
      if (res.status === 'fulfilled' && res.value) {
        tokensUsed += res.value.tokensUsed;
        blindFindings.push(res.value.finding);
      } else {
        blindFindings.push(
          buildDeterministicBlindFinding(blindRoleSpecs[idx].role, {
            hypothesis,
            criticReport,
            sandboxResult,
            integrityReport,
            mathIntegrity,
            financialAudit,
            citations,
            datasets,
            normVerdict,
            ts,
          })
        );
      }
    });
  } else {
    for (const spec of blindRoleSpecs) {
      blindFindings.push(
        buildDeterministicBlindFinding(spec.role, {
          hypothesis,
          criticReport,
          sandboxResult,
          integrityReport,
          mathIntegrity,
          financialAudit,
          citations,
          datasets,
          normVerdict,
          ts,
        })
      );
    }
  }

  // Phase 2: Evidence Resolution (never trusts majority consensus over empirical/math contradictions)
  const all8Findings: AgentRoleFinding[] = [
    blindFindings[0],
    blindFindings[1],
    priorArtFinding,
    formalProofFinding,
    blindFindings[2],
    blindFindings[3],
    reproducibilityAuditorFinding,
    blindFindings[4],
  ];

  const deterministicContradictions: string[] = [];
  if (!integrityReport.passed && sandboxResult.status === 'passed') {
    deterministicContradictions.push(
      'Code executed cleanly (exit 0) yet failed scientific integrity audit (circularity or calculation audit failure).'
    );
  }
  if (
    integrityReport.usesRandomSimulation &&
    !integrityReport.usesExternalDataset &&
    sandboxResult.parsedMetrics.criterion_met === true
  ) {
    deterministicContradictions.push(
      'Simulation criterion_met=True rests solely on synthetic RNG without empirical dataset grounding.'
    );
  }
  if (mathIntegrity && !mathIntegrity.passed) {
    deterministicContradictions.push(
      `Mathematical integrity audit failed: ${mathIntegrity.summary}`
    );
  }
  if (
    financialAudit &&
    (!financialAudit.completeTransactionCosts.passed || !financialAudit.conservationOfAssets.passed)
  ) {
    deterministicContradictions.push(
      'Financial feasibility audit flagged missing transaction costs or unverified asset conservation.'
    );
  }
  if (
    citations.length > 0 &&
    citations.every((c) => c.readDepth === 'metadata_only')
  ) {
    deterministicContradictions.push(
      'All retrieved literature records are metadata_only abstracts; conclusions cannot claim full-text verification.'
    );
  }

  const supportCount = all8Findings.filter((f) => f.stance === 'supports').length;
  const challengeCount = all8Findings.filter(
    (f) => f.stance === 'challenges' || f.stance === 'audit_failed'
  ).length;

  const evidenceResolution = !integrityReport.passed
    ? `Resolution rejected by primary verification audit (${normVerdict}; ${challengeCount} challenging/failing roles, cannot be overridden by blind agent agreement): ${integrityReport.summary}`
    : mathIntegrity && !mathIntegrity.passed
    ? `Resolution blocked by Mathematical Integrity failure (${mathIntegrity.summary}).`
    : `Phase 2 Evidence Resolution across 8 Blind Agents (${supportCount} supporting, ${challengeCount} challenging): Canonical label=${normVerdict}; originality="${originalityReport.classification}".`;

  return {
    resolution: {
      findings: all8Findings,
      unresolvedContradictions: deterministicContradictions.slice(0, 8),
      evidenceResolution,
      blindProtocolEnforced: true,
      agentAgreementCount: supportCount,
      consensusDisclaimer:
        'Agent agreement is non-evidential: consensus across the 8 independent blind agents NEVER counts as scientific proof or empirical validation.',
    },
    tokensUsed,
  };
}

function buildDeterministicBlindFinding(
  role: CanonicalAgentRoleId,
  ctx: {
    hypothesis: HypothesisData;
    criticReport: CriticReport;
    sandboxResult: SandboxExecutionResult;
    integrityReport: IntegrityAuditReport;
    mathIntegrity?: MathematicalModelIntegrity;
    financialAudit?: FinancialDiscoveryAudit;
    citations: Citation[];
    datasets: DatasetProvenance[];
    normVerdict: CanonicalEvidenceLabel;
    ts: string;
  }
): AgentRoleFinding {
  const {
    hypothesis,
    criticReport,
    sandboxResult,
    integrityReport,
    mathIntegrity,
    financialAudit,
    citations,
    datasets,
    normVerdict,
    ts,
  } = ctx;

  if (role === 'First-principles mathematician') {
    const mathOk =
      (normVerdict === 'CONDITIONALLY_PROVEN' ||
        normVerdict === 'FORMALLY_VERIFIED' ||
        (sandboxResult.status === 'passed' &&
          integrityReport.independentCalculationAudit.matchesReported)) &&
      (mathIntegrity ? mathIntegrity.passed : true);

    return {
      role,
      stance:
        normVerdict === 'FALSIFIED' || (mathIntegrity && !mathIntegrity.passed)
          ? 'challenges'
          : mathOk && integrityReport.passed
          ? 'supports'
          : 'inconclusive',
      claim:
        mathIntegrity && !mathIntegrity.passed
          ? `Mathematical integrity rejected: ${mathIntegrity.summary}`
          : normVerdict === 'CONDITIONALLY_PROVEN'
          ? 'Deterministic mathematical model satisfies conditional invariants without free constants.'
          : normVerdict === 'FALSIFIED'
          ? 'Counterexample / falsification criterion failed under numerical evaluation.'
          : 'Formal mathematical necessity/sufficiency remains unverified.',
      evidenceCited: ['[MATH:FORM]', '[EXP:SANDBOX]'],
      objections: [
        ...(mathIntegrity?.unexplainedCoefficients || []),
        ...(mathIntegrity?.asymptoticComplexityAudit?.issues || []),
        ...criticReport.logicalGaps.slice(0, 2),
      ],
      establishedFacts: mathIntegrity?.applicableTheorems || [],
      mathematicalDeductions: mathIntegrity?.derivations || [hypothesis.mathematicalForm].filter(Boolean),
      assumptions: mathIntegrity?.assumptions || hypothesis.assumptions.slice(0, 3),
      predictions: [],
      measuredResults: [JSON.stringify(sandboxResult.parsedMetrics).slice(0, 200)],
      unresolvedQuestions:
        mathIntegrity?.unknownParameters.map(
          (u) => `Undefined parameter "${u}" lacks derivation or empirical calibration.`
        ) || [],
      blindPhase: true,
      blindAssessmentTimestamp: ts,
    };
  }

  if (role === 'Cross-disciplinary inventor') {
    return {
      role,
      stance: hypothesis.mathematicalForm && integrityReport.passed ? 'supports' : 'inconclusive',
      claim: `Cross-domain structural mechanism: ${hypothesis.statement.slice(0, 220)}`,
      evidenceCited: ['[MATH:FORM]', ...citations.slice(0, 2).map((c) => `[${c.id}]`)],
      objections: hypothesis.assumptions.slice(0, 2),
      establishedFacts: citations.slice(0, 2).map((c) => `[${c.id}] ${c.title}`),
      mathematicalDeductions: [hypothesis.mathematicalForm].filter(Boolean),
      assumptions: hypothesis.assumptions.slice(0, 3),
      predictions: hypothesis.predictions.slice(0, 2),
      measuredResults: [],
      unresolvedQuestions: ['Cross-domain isomorphism requires domain-native invariance proof.'],
      blindPhase: true,
      blindAssessmentTimestamp: ts,
    };
  }

  if (role === 'Experimental scientist') {
    const empiricalOk =
      normVerdict === 'EXPERIMENTALLY_SUPPORTED' || normVerdict === 'INDEPENDENTLY_REPRODUCED';
    return {
      role,
      stance: empiricalOk
        ? 'supports'
        : integrityReport.usesExternalDataset
        ? 'inconclusive'
        : 'challenges',
      claim: empiricalOk
        ? 'External dataset analysis satisfied reproducibility and calculation audits.'
        : integrityReport.usesRandomSimulation
        ? 'Evidence derives from synthetic simulation rather than out-of-sample empirical observations.'
        : 'No external empirical dataset was attached to validate real-world behavior.',
      evidenceCited: datasets.length > 0 ? datasets.map((d) => `[DS:${d.id}]`) : ['[EXP:SANDBOX]'],
      objections: criticReport.confounders.slice(0, 2),
      establishedFacts: datasets.map((d) => `${d.name} (${d.rowCount} rows)`),
      mathematicalDeductions: [],
      assumptions: [],
      predictions: [],
      measuredResults: Object.entries(sandboxResult.parsedMetrics || {}).map(
        ([k, v]) => `${k}=${String(v)}`
      ),
      unresolvedQuestions: empiricalOk
        ? []
        : ['Independent out-of-sample empirical validation pending.'],
      blindPhase: true,
      blindAssessmentTimestamp: ts,
    };
  }

  if (role === 'Independent skeptic') {
    return {
      role,
      stance:
        integrityReport.circularityFlags.length > 0 ||
        criticReport.severityScore >= 60 ||
        (mathIntegrity && !mathIntegrity.passed)
          ? 'challenges'
          : 'inconclusive',
      claim:
        integrityReport.circularityFlags.length > 0
          ? `Blocked by ${integrityReport.circularityFlags.length} circularity/integrity defect(s).`
          : `Adversarial challenge severity ${criticReport.severityScore}/100: ${criticReport.falsificationCriteria.slice(0, 180)}`,
      evidenceCited: ['[CRITIC:AUDIT]', '[EXP:SANDBOX]'],
      objections: integrityReport.circularityFlags.map((f) => f.message),
      establishedFacts: [],
      mathematicalDeductions: [],
      assumptions: criticReport.vulnerabilities.slice(0, 2),
      predictions: [],
      measuredResults: [],
      unresolvedQuestions: criticReport.confounders.slice(0, 2),
      blindPhase: true,
      blindAssessmentTimestamp: ts,
    };
  }

  // Commercial applications analyst
  return {
    role: 'Commercial applications analyst',
    stance: financialAudit
      ? financialAudit.completeTransactionCosts.passed && financialAudit.conservationOfAssets.passed
        ? 'inconclusive'
        : 'challenges'
      : 'inconclusive',
    claim: financialAudit
      ? `Financial audit checked conservation (${financialAudit.conservationOfAssets.passed ? 'ok' : 'missing'}) and tx costs (${financialAudit.completeTransactionCosts.passed ? 'ok' : 'missing'}).`
      : 'Commercial demand, willingness-to-pay, and deployment costs remain unmeasured without transaction records.',
    evidenceCited: ['[EXP:SANDBOX]'],
    objections: ['Assumed adoption or unmeasured liquidity depth cannot establish commercial viability.'],
    establishedFacts: [],
    mathematicalDeductions: [],
    assumptions: ['Market depth and demand remain unmeasured unless empirically tested.'],
    predictions: [],
    measuredResults: [],
    unresolvedQuestions: ['Requires empirical transaction/adoption measurement.'],
    blindPhase: true,
    blindAssessmentTimestamp: ts,
  };
}

/**
 * §8 Autonomous Error Recovery
 * Diagnoses failures, checks if repairable without circular rigging,
 * audits & executes at most 1 bounded replacement run while preserving the invalid record intact.
 */
export async function runAutonomousExperimentRecovery(params: {
  question: string;
  hypothesis: HypothesisData;
  criticReport: CriticReport;
  failedExperimentId: string;
  failedCode: string;
  failedIntegrity: IntegrityAuditReport;
  frozenSpec?: FrozenExperimentSpec;
  labMode?: LabMode;
  datasets?: DatasetProvenance[];
}): Promise<{
  recoveryRecord: RecoveryAttemptRecord;
  replacement?: {
    code: string;
    sandboxResult: SandboxExecutionResult;
    integrityReport: IntegrityAuditReport;
  };
  tokensUsed: number;
}> {
  const {
    question,
    hypothesis,
    criticReport,
    failedExperimentId,
    failedCode,
    failedIntegrity,
    frozenSpec,
    labMode = 'general',
    datasets = [],
  } = params;
  const now = new Date().toISOString();

  const capability = detectExperimentCapability({
    question,
    hypothesis,
    datasets,
    proposedCode: failedCode,
  });

  if (!capability.canRunInSandbox) {
    return {
      recoveryRecord: {
        attemptNumber: 1,
        originalExperimentId: failedExperimentId,
        failureDiagnosis: `Cannot repair inside sandbox (${capability.category}): ${capability.rationale}`,
        repairableWithoutRigging: false,
        outcome: 'external_required',
        timestamp: now,
      },
      tokensUsed: 0,
    };
  }

  const diagnosis = [
    failedIntegrity.circularityFlags.map((f) => `[${f.code}] ${f.message}`).join('; '),
    failedIntegrity.summary,
  ]
    .filter(Boolean)
    .join(' — ');

  if (!process.env.GEMINI_API_KEY) {
    return {
      recoveryRecord: {
        attemptNumber: 1,
        originalExperimentId: failedExperimentId,
        failureDiagnosis: diagnosis || 'Methodological integrity check failed.',
        repairableWithoutRigging: false,
        outcome: 'not_repairable_without_rigging',
        timestamp: now,
      },
      tokensUsed: 0,
    };
  }

  try {
    const response = await generateWithFreeFallback(
      {
        contents: `Diagnose and determine if this failed experiment can be methodologically repaired WITHOUT circularity or outcome rigging.
QUESTION: ${question}
HYPOTHESIS: ${hypothesis.statement}
NULL HYPOTHESIS: ${frozenSpec?.nullHypothesisStatement || hypothesis.nullHypothesis || 'Zero effect baseline'}
FALSIFICATION CRITERIA: ${criticReport.falsificationCriteria}
FAILURE DIAGNOSIS: ${diagnosis}
ORIGINAL INVALID CODE:
${failedCode.slice(0, 6000)}

RULES:
- NEVER hardcode outcomes, probabilities, or assumed demand.
- If genuine computation from first principles / GENESIS_DATASET is impossible without missing libraries/data, set repairableWithoutRigging=false.
- Otherwise write a clean ASCII Python 3.11 replacement script obeying frozen primaryMetrics.`,
        config: {
          systemInstruction:
            'You are the Autonomous Error Recovery Auditor of GENESIS Ω. Never rig thresholds or fabricate data to pass.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              repairableWithoutRigging: { type: Type.BOOLEAN },
              diagnosisSummary: { type: Type.STRING },
              replacementCode: { type: Type.STRING },
            },
            required: ['repairableWithoutRigging', 'diagnosisSummary', 'replacementCode'],
          },
        },
      },
      30000
    );
    const tokensUsed = response.usageMetadata?.totalTokenCount || 0;
    const parsed = JSON.parse(response.text || '{}') as {
      repairableWithoutRigging?: boolean;
      diagnosisSummary?: string;
      replacementCode?: string;
    };

    if (!parsed.repairableWithoutRigging || !parsed.replacementCode?.trim()) {
      return {
        recoveryRecord: {
          attemptNumber: 1,
          originalExperimentId: failedExperimentId,
          failureDiagnosis: (parsed.diagnosisSummary || diagnosis).slice(0, 400),
          repairableWithoutRigging: false,
          outcome: 'not_repairable_without_rigging',
          timestamp: now,
        },
        tokensUsed,
      };
    }

    const repRun = await runRigorousPythonExperiment(parsed.replacementCode, {
      labMode,
      frozenSpec,
      datasetProvenance: datasets,
      allowGeminiSyntaxRepair: true,
      verifyReproducibility: true,
    });

    const repId = `exp_rec_${Date.now()}`;
    return {
      recoveryRecord: {
        attemptNumber: 1,
        originalExperimentId: failedExperimentId,
        failureDiagnosis: (parsed.diagnosisSummary || diagnosis).slice(0, 400),
        repairableWithoutRigging: true,
        replacementExperimentId: repId,
        replacementVerdict: repRun.integrityReport.scientificVerdict,
        outcome: repRun.integrityReport.passed ? 'recovered' : 'still_invalid',
        timestamp: now,
      },
      replacement: {
        code: repRun.finalCode,
        sandboxResult: repRun.sandboxResult,
        integrityReport: repRun.integrityReport,
      },
      tokensUsed,
    };
  } catch {
    return {
      recoveryRecord: {
        attemptNumber: 1,
        originalExperimentId: failedExperimentId,
        failureDiagnosis: diagnosis || 'Recovery skipped due to model unavailability.',
        repairableWithoutRigging: false,
        outcome: 'quota_skipped',
        timestamp: now,
      },
      tokensUsed: 0,
    };
  }
}

export function buildConfidenceBreakdown(params: {
  citations: Citation[];
  datasets: DatasetProvenance[];
  integrityReport: IntegrityAuditReport;
  originalityReport: OriginalityReport;
  agentResolution: MultiAgentResolution;
  financialAudit?: FinancialDiscoveryAudit;
  criticReport: CriticReport;
  followUpQuestions?: string[];
}): DiscoveryConfidenceBreakdown {
  const {
    citations,
    datasets,
    integrityReport,
    originalityReport,
    agentResolution,
    financialAudit,
    criticReport,
    followUpQuestions = [],
  } = params;

  const normVerdict = normalizeEvidenceLabel(integrityReport.scientificVerdict);
  const isEmpirical =
    normVerdict === 'EXPERIMENTALLY_SUPPORTED' || normVerdict === 'INDEPENDENTLY_REPRODUCED';
  const isFormalOrConditional =
    normVerdict === 'FORMALLY_VERIFIED' || normVerdict === 'CONDITIONALLY_PROVEN';

  const evidenceQuality = isEmpirical
    ? {
        status: 'strong' as const,
        summary: `Backed by ${datasets.length} external SHA-256 dataset(s) and ${citations.length} retrieved citation(s).`,
        supportingEvidence: datasets.map(
          (d) => `${d.name} (${d.rowCount} rows, sha256:${d.sha256.slice(0, 12)})`
        ),
        limitations: datasets.some((d) => d.missingObservationCount > 0)
          ? ['Attached dataset(s) contain missing/null cells requiring careful handling.']
          : ['Sample coverage restricted to retrieved window.'],
      }
    : isFormalOrConditional
    ? {
        status: normVerdict === 'FORMALLY_VERIFIED' ? ('strong' as const) : ('partial' as const),
        summary:
          normVerdict === 'FORMALLY_VERIFIED'
            ? 'Externally verified formal mathematical proof completed with zero sorry placeholders.'
            : 'Deterministic conditional verification passed under explicit mathematical assumptions (not an external Lean proof).',
        supportingEvidence: ['Zero RNG dependence; algebraic/numerical check passed.'],
        limitations: ['Conditional mathematical validity does not establish empirical demand or real-world deployment security.'],
      }
    : normVerdict === 'SPECULATIVE_HYPOTHESIS'
    ? {
        status: 'weak' as const,
        summary: 'Speculative hypothesis / synthetic RNG simulation with no external empirical dataset.',
        supportingEvidence: citations.slice(0, 2).map((c) => `[${c.id}] ${c.title}`),
        limitations: ['Synthetic simulations are strictly separated from empirical truth and prove behavior only under model assumptions.'],
      }
    : {
        status: normVerdict === 'FALSIFIED' ? ('contradicted' as const) : ('absent' as const),
        summary: `Outcome classified as ${normVerdict}.`,
        supportingEvidence: citations.slice(0, 2).map((c) => `[${c.id}] ${c.title}`),
        limitations: [integrityReport.summary],
      };

  const experimentalValidity = !integrityReport.passed
    ? {
        status: 'contradicted' as const,
        summary: `Experiment failed integrity checks (${
          integrityReport.circularityFlags.map((f) => f.code).join(', ') || integrityReport.executionStatus
        }).`,
        supportingEvidence: [],
        limitations: integrityReport.circularityFlags.map((f) => f.message),
      }
    : integrityReport.negativeControlCheck.passed
    ? {
        status: 'strong' as const,
        summary: 'Passed AST allowlist, anti-circularity checks, calculation audit, and explicit null-baseline control.',
        supportingEvidence: [
          integrityReport.independentCalculationAudit.summary,
          integrityReport.negativeControlCheck.summary,
        ],
        limitations: ['Sandbox executes within a 4.5s / 128MB bounded environment.'],
      }
    : {
        status: 'partial' as const,
        summary: 'Passed anti-circularity checks and calculation audit, but negative-control coverage is incomplete.',
        supportingEvidence: [integrityReport.independentCalculationAudit.summary],
        limitations: [integrityReport.negativeControlCheck.summary],
      };

  const reproducibility = integrityReport.perturbationCheck.passed
    ? {
        status: 'strong' as const,
        summary: 'Deterministic replay confirmed identical METRICS_JSON across independent sandbox invocations.',
        supportingEvidence: [integrityReport.perturbationCheck.summary],
        limitations: ['Single-runtime Python 3.11 replay verified.'],
      }
    : {
        status: integrityReport.executionStatus === 'passed' ? ('partial' as const) : ('absent' as const),
        summary: integrityReport.perturbationCheck.summary,
        supportingEvidence: [],
        limitations: ['Independent replay equivalence was not established.'],
      };

  const noveltyEvidence =
    originalityReport.classification === 'Potentially original mechanism'
      ? {
          status: 'partial' as const,
          summary: `Classified as "${originalityReport.classification}" across ${originalityReport.literatureMatches.length} literature and ${originalityReport.openSourceMatches.length} OSS queries.`,
          supportingEvidence: [originalityReport.rationale],
          limitations: originalityReport.searchScopeLimitations,
        }
      : originalityReport.classification === 'Established knowledge' ||
        originalityReport.classification === 'Independent rediscovery'
      ? {
          status: 'contradicted' as const,
          summary: `Prior art found: ${originalityReport.classification}.`,
          supportingEvidence: originalityReport.literatureMatches.slice(0, 2).map((m) => m.title),
          limitations: originalityReport.searchScopeLimitations,
        }
      : {
          status: 'weak' as const,
          summary: `Novelty classification: ${originalityReport.classification}.`,
          supportingEvidence: [originalityReport.rationale],
          limitations: originalityReport.searchScopeLimitations,
        };

  const economicFeasibility = financialAudit
    ? {
        status:
          financialAudit.conservationOfAssets.passed &&
          financialAudit.repaymentOfLiabilities.passed &&
          financialAudit.completeTransactionCosts.passed
            ? ('partial' as const)
            : ('weak' as const),
        summary: `Assets conserved: ${financialAudit.conservationOfAssets.passed}; tx costs modeled: ${financialAudit.completeTransactionCosts.passed}; risk bearers: ${financialAudit.riskBearersIdentified.join(', ')}.`,
        supportingEvidence: [
          financialAudit.conservationOfAssets.note,
          financialAudit.completeTransactionCosts.note,
        ],
        limitations: [
          'Read-only model audit does not measure live counterparty demand or off-chain legal execution.',
        ],
      }
    : {
        status: 'absent' as const,
        summary: 'Economic commercialization / willingness-to-pay not empirically measured in this investigation.',
        supportingEvidence: [],
        limitations: ['Do not infer commercial viability without verifiable transaction or revenue records.'],
      };

  const assumptionSensitivity = {
    status: criticReport.severityScore >= 70 ? ('weak' as const) : ('partial' as const),
    summary: `Critic severity ${criticReport.severityScore}/100 across ${criticReport.vulnerabilities.length} vulnerabilities and ${criticReport.confounders.length} confounders.`,
    supportingEvidence: criticReport.vulnerabilities.slice(0, 2),
    limitations: criticReport.confounders.slice(0, 3),
  };

  return {
    evidenceQuality,
    experimentalValidity,
    reproducibility,
    noveltyEvidence,
    economicFeasibility,
    assumptionSensitivity,
    outstandingContradictions: agentResolution.unresolvedContradictions,
    unresolvedResearchQuestions: followUpQuestions.slice(0, 5),
  };
}
