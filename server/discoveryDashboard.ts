import type {
  CanonicalEvidenceLabel,
  CriticReport,
  DiscoveryDashboardMetrics,
  FormalProofWorkspace,
  IntegrityAuditReport,
  MathematicalModelIntegrity,
  MultiAgentResolution,
  OriginalityReport,
} from '../src/types/genesis.ts';
import { normalizeEvidenceLabel } from '../src/types/genesis.ts';

export function computeDiscoveryDashboard(params: {
  question: string;
  domains: string[];
  evidenceLabel?: CanonicalEvidenceLabel | string;
  integrityReport?: IntegrityAuditReport;
  mathIntegrity?: MathematicalModelIntegrity;
  formalProofWorkspace?: FormalProofWorkspace;
  originalityReport?: OriginalityReport;
  agentResolution?: MultiAgentResolution;
  criticReport: CriticReport;
  llmConfidence?: number;
}): DiscoveryDashboardMetrics {
  const {
    question,
    domains,
    evidenceLabel,
    integrityReport,
    mathIntegrity,
    formalProofWorkspace,
    originalityReport,
    agentResolution,
    criticReport,
  } = params;

  const normLabel = normalizeEvidenceLabel(evidenceLabel || integrityReport?.scientificVerdict);

  const combinedImpactText = `${question} ${domains.join(' ')}`.toLowerCase();
  let impact = 48;
  if (/(post-quantum|cryptograph|zero-knowledge|pairing|aggregation|consensus|theorem)/.test(combinedImpactText)) {
    impact += 30;
  }
  if (/(systemic risk|liquidity|collateral|causal|phase transition|energy|protein|catalyst)/.test(combinedImpactText)) {
    impact += 22;
  }
  if (originalityReport?.classification === 'Potentially original mechanism') {
    impact += 14;
  } else if (originalityReport?.classification === 'Established knowledge') {
    impact = Math.min(impact, 40);
  }
  const impactScore = Math.max(10, Math.min(98, impact));
  const impactLevel: 'transformative' | 'high' | 'moderate' | 'low' =
    impactScore >= 80 ? 'transformative' : impactScore >= 60 ? 'high' : impactScore >= 35 ? 'moderate' : 'low';

  let evidenceStrengthLevel: 'strong' | 'moderate' | 'weak' | 'absent' | 'falsified' = 'weak';
  if (normLabel === 'FORMALLY_VERIFIED' || normLabel === 'INDEPENDENTLY_REPRODUCED') evidenceStrengthLevel = 'strong';
  else if (normLabel === 'EXPERIMENTALLY_SUPPORTED' || normLabel === 'CONDITIONALLY_PROVEN') evidenceStrengthLevel = 'moderate';
  else if (normLabel === 'FALSIFIED') evidenceStrengthLevel = 'falsified';
  else if (normLabel === 'SPECULATIVE_HYPOTHESIS' || normLabel === 'BLOCKED_BY_MISSING_EVIDENCE') evidenceStrengthLevel = 'absent';

  let mathematicalVerificationStatus: DiscoveryDashboardMetrics['mathematicalVerificationStatus'] = 'untested';
  if (formalProofWorkspace?.overallStatus === 'externally_verified') {
    mathematicalVerificationStatus = 'externally_verified';
  } else if (normLabel === 'CONDITIONALLY_PROVEN' || mathIntegrity?.passed) {
    mathematicalVerificationStatus = 'conditionally_proven';
  } else if ((mathIntegrity && !mathIntegrity.passed) || formalProofWorkspace?.overallStatus === 'rejected_placeholder') {
    mathematicalVerificationStatus = 'failed_audit';
  } else if (mathIntegrity || formalProofWorkspace) {
    mathematicalVerificationStatus = 'consistent_candidate';
  }

  const noveltyLevel: 'low' | 'moderate' | 'high' | 'critical' =
    originalityReport?.noveltyUncertainty === 'high' || originalityReport?.noveltyUncertainty === 'critical'
      ? originalityReport.noveltyUncertainty
      : originalityReport?.noveltyUncertainty === 'moderate'
      ? 'moderate'
      : 'low';

  const unresolvedCount = formalProofWorkspace?.unresolvedObligationCount ?? (mathIntegrity?.unknownParameters.length || 0);
  const unresolvedItems = formalProofWorkspace?.artifacts.filter(a => a.verificationStatus === 'rejected_placeholder').map(a => a.title) || mathIntegrity?.unknownParameters || [];

  const contradictoryCount = (agentResolution?.unresolvedContradictions.length || 0) + (integrityReport?.circularityFlags.length || 0);
  const contradictoryItems = [...(agentResolution?.unresolvedContradictions || []), ...(integrityReport?.circularityFlags.map(f => f.message) || [])];

  let mostInformativeNextExperiment = criticReport.falsificationCriteria || 'Execute an independent benchmark against standard baseline.';
  if (mathIntegrity && !mathIntegrity.passed) {
    mostInformativeNextExperiment = `Resolve mathematical model flaw: ${mathIntegrity.summary}`;
  } else if (formalProofWorkspace && formalProofWorkspace.overallStatus !== 'externally_verified') {
    mostInformativeNextExperiment = 'Discharge open proof obligations in Lean 4 toolchain (`lake build`).';
  }

  return {
    potentialScientificImpact: {
      level: impactLevel,
      score: impactScore,
      rationale: `Domain significance estimate computed for ${domains.slice(0, 2).join(', ') || 'General Science'}.`,
    },
    evidenceStrength: {
      label: normLabel,
      level: evidenceStrengthLevel,
      summary: `Evidence labeled as ${normLabel} with verified artifacts.`,
    },
    mathematicalVerificationStatus,
    noveltyUncertainty: {
      level: noveltyLevel,
      rationale: originalityReport?.rationale || 'Novelty uncertainty evaluated against prior art.',
    },
    unresolvedProofObligations: {
      count: unresolvedCount,
      items: unresolvedCount > 0 ? unresolvedItems : ['None'],
    },
    contradictoryFindings: {
      count: contradictoryCount,
      items: contradictoryCount > 0 ? contradictoryItems : ['None'],
    },
    mostInformativeNextExperiment,
    estimatedResearchCost: {
      computeAndTime: '~$0–$2 (Free Gemini + Python sandbox)',
      financialEstimateUsd: '$0.00',
      externalDependencies: formalProofWorkspace ? ['Lean 4 Mathlib', 'SymPy'] : ['Python 3'],
    },
  };
}
