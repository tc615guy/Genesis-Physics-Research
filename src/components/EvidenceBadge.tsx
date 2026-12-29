import React, { useState } from 'react';
import {
  AlertTriangle,
  Award,
  Ban,
  CheckCircle2,
  Cpu,
  FileWarning,
  GitBranch,
  HelpCircle,
  Scale,
  ShieldAlert,
  Wrench,
  XCircle,
} from 'lucide-react';
import { normalizeEvidenceLabel } from '../types/genesis.ts';
import type {
  CanonicalEvidenceLabel,
  ConfidenceDimension,
  DiscoveryConfidenceBreakdown,
  DiscoveryDashboardMetrics,
  EvidenceLabel,
  ExperimentCapabilityReport,
  FinancialDiscoveryAudit,
  MathematicalModelIntegrity,
  MultiAgentResolution,
  OriginalityClass,
  OriginalityReport,
  RecoveryAttemptRecord,
  SemanticRetrievalReport,
  VerdictHistoryEntry,
} from '../types/genesis.ts';

const LABEL_CONFIG: Record<
  CanonicalEvidenceLabel,
  {
    text: string;
    classes: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  FORMALLY_VERIFIED: {
    text: 'FORMALLY VERIFIED',
    classes: 'text-indigo-900 bg-indigo-50 border-indigo-300',
    icon: Award,
  },
  CONDITIONALLY_PROVEN: {
    text: 'CONDITIONALLY PROVEN',
    classes: 'text-blue-800 bg-blue-50 border-blue-200',
    icon: Award,
  },
  INDEPENDENTLY_REPRODUCED: {
    text: 'INDEPENDENTLY REPRODUCED',
    classes: 'text-teal-800 bg-teal-50 border-teal-200',
    icon: CheckCircle2,
  },
  EXPERIMENTALLY_SUPPORTED: {
    text: 'EXPERIMENTALLY SUPPORTED',
    classes: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    icon: CheckCircle2,
  },
  MATHEMATICALLY_CONSISTENT_CANDIDATE: {
    text: 'MATHEMATICALLY CONSISTENT CANDIDATE',
    classes: 'text-cyan-800 bg-cyan-50 border-cyan-200',
    icon: Cpu,
  },
  SPECULATIVE_HYPOTHESIS: {
    text: 'SPECULATIVE HYPOTHESIS',
    classes: 'text-slate-700 bg-slate-50 border-slate-200',
    icon: HelpCircle,
  },
  INCONCLUSIVE: {
    text: 'INCONCLUSIVE',
    classes: 'text-amber-800 bg-amber-50 border-amber-200',
    icon: AlertTriangle,
  },
  BLOCKED_BY_MISSING_EVIDENCE: {
    text: 'BLOCKED BY MISSING EVIDENCE',
    classes: 'text-orange-900 bg-orange-50 border-orange-200',
    icon: Ban,
  },
  FALSIFIED: {
    text: 'FALSIFIED',
    classes: 'text-rose-900 bg-rose-100/80 border-rose-300',
    icon: XCircle,
  },
};

export const EvidenceBadge: React.FC<{ label?: EvidenceLabel }> = ({ label }) => {
  const effective = normalizeEvidenceLabel(label);
  const cfg = LABEL_CONFIG[effective] || LABEL_CONFIG.SPECULATIVE_HYPOTHESIS;
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-mono font-semibold border rounded-md ${cfg.classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {cfg.text}
    </span>
  );
};

export const OriginalityBadge: React.FC<{ classification?: OriginalityClass }> = ({
  classification,
}) => {
  if (!classification) return null;
  const style =
    classification === 'Potentially original mechanism'
      ? 'text-blue-800 bg-blue-50 border-blue-200'
      : classification === 'New application of existing principles'
      ? 'text-teal-800 bg-teal-50 border-teal-200'
      : classification === 'Established knowledge' ||
        classification === 'Independent rediscovery'
      ? 'text-amber-800 bg-amber-50 border-amber-200'
      : 'text-slate-700 bg-slate-100 border-slate-200';
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-medium border rounded-md ${style}`}
    >
      <Scale className="w-3 h-3 shrink-0" />
      {classification}
    </span>
  );
};

export const DiscoveryDashboardPanel: React.FC<{
  metrics: DiscoveryDashboardMetrics;
}> = ({ metrics }) => {
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-mono uppercase tracking-wider font-semibold text-slate-800">
          Discovery Dashboard · 8-Metric Epistemic Separation
        </span>
        <span className="text-[11px] font-mono text-slate-500">
          Impact strictly decoupled from Evidence Strength
        </span>
      </div>

      {/* Explicit Impact vs Evidence Separation Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase text-slate-500">
              1. Potential Scientific Impact (Not Evidence)
            </span>
            <span className="text-xs font-mono font-semibold text-[#2563EB] uppercase tabular-nums">
              {metrics.potentialScientificImpact.level} ({metrics.potentialScientificImpact.score}/100)
            </span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">
            {metrics.potentialScientificImpact.rationale}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase text-slate-500">
              2. Verified Evidence Strength
            </span>
            <span className="text-xs font-mono font-semibold uppercase text-slate-900">
              {metrics.evidenceStrength.level}
            </span>
          </div>
          <div className="pt-0.5">
            <EvidenceBadge label={metrics.evidenceStrength.label} />
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">
            {metrics.evidenceStrength.summary}
          </p>
        </div>
      </div>

      {/* Remaining 6 Structured Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1">
          <div className="text-[11px] font-mono uppercase text-slate-500">
            3. Math Verification Status
          </div>
          <div className="font-mono font-semibold text-slate-900 uppercase">
            {metrics.mathematicalVerificationStatus.replace(/_/g, ' ')}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase text-slate-500">
              4. Novelty Uncertainty
            </span>
            <span className="font-mono font-semibold text-amber-800 uppercase">
              {metrics.noveltyUncertainty.level}
            </span>
          </div>
          <p className="text-[11px] text-slate-600 leading-snug">
            {metrics.noveltyUncertainty.rationale}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase text-slate-500">
              5. Unresolved Proof Obligations
            </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {metrics.unresolvedProofObligations.count}
            </span>
          </div>
          {metrics.unresolvedProofObligations.items.length > 0 ? (
            <p className="text-[11px] text-slate-600 truncate">
              {metrics.unresolvedProofObligations.items[0]}
            </p>
          ) : (
            <p className="text-[11px] text-emerald-700">None open</p>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase text-slate-500">
              6. Contradictory Findings
            </span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                metrics.contradictoryFindings.count > 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {metrics.contradictoryFindings.count}
            </span>
          </div>
          {metrics.contradictoryFindings.items.length > 0 ? (
            <p className="text-[11px] text-rose-800 truncate">
              {metrics.contradictoryFindings.items[0]}
            </p>
          ) : (
            <p className="text-[11px] text-slate-500">No unresolved contradictions</p>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1">
          <div className="text-[11px] font-mono uppercase text-slate-500">
            7. Most Informative Next Experiment
          </div>
          <p className="text-[11px] text-slate-800 leading-snug">
            {metrics.mostInformativeNextExperiment}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1">
          <div className="text-[11px] font-mono uppercase text-slate-500">
            8. Estimated Research Cost
          </div>
          <div className="font-mono text-[11px] text-slate-900">
            {metrics.estimatedResearchCost.computeAndTime} ·{' '}
            {metrics.estimatedResearchCost.financialEstimateUsd}
          </div>
          {metrics.estimatedResearchCost.externalDependencies.length > 0 && (
            <div className="text-[10px] font-mono text-slate-500 truncate">
              Deps: {metrics.estimatedResearchCost.externalDependencies.join(', ')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const DIM_LABELS: Array<{
  key: keyof Pick<
    DiscoveryConfidenceBreakdown,
    | 'evidenceQuality'
    | 'experimentalValidity'
    | 'reproducibility'
    | 'noveltyEvidence'
    | 'economicFeasibility'
    | 'assumptionSensitivity'
  >;
  title: string;
}> = [
  { key: 'evidenceQuality', title: 'Evidence Quality' },
  { key: 'experimentalValidity', title: 'Experimental Validity' },
  { key: 'reproducibility', title: 'Reproducibility' },
  { key: 'noveltyEvidence', title: 'Novelty & Prior Art' },
  { key: 'economicFeasibility', title: 'Economic Feasibility' },
  { key: 'assumptionSensitivity', title: 'Assumption Sensitivity' },
];

const statusTextStyle = (status: ConfidenceDimension['status']) => {
  switch (status) {
    case 'strong':
      return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    case 'partial':
      return 'text-blue-700 bg-blue-50 border-blue-200';
    case 'weak':
      return 'text-amber-700 bg-amber-50 border-amber-200';
    case 'contradicted':
      return 'text-rose-700 bg-rose-50 border-rose-200';
    default:
      return 'text-slate-600 bg-slate-100 border-slate-200';
  }
};

export const OmegaConfidencePanel: React.FC<{
  confidence?: DiscoveryConfidenceBreakdown;
  originality?: OriginalityReport;
  agentResolution?: MultiAgentResolution;
  financialAudit?: FinancialDiscoveryAudit;
  verdictHistory?: VerdictHistoryEntry[];
  semanticRetrieval?: SemanticRetrievalReport;
  mathIntegrity?: MathematicalModelIntegrity;
  capabilityReport?: ExperimentCapabilityReport;
  recoveryAttempts?: RecoveryAttemptRecord[];
  discoveryDashboard?: DiscoveryDashboardMetrics;
}> = ({
  confidence,
  originality,
  agentResolution,
  financialAudit,
  verdictHistory,
  semanticRetrieval,
  mathIntegrity,
  capabilityReport,
  recoveryAttempts,
  discoveryDashboard,
}) => {
  const [showRejectedCites, setShowRejectedCites] = useState(false);

  if (
    !confidence &&
    !originality &&
    !agentResolution &&
    !financialAudit &&
    !semanticRetrieval &&
    !mathIntegrity &&
    !capabilityReport &&
    !discoveryDashboard &&
    !(recoveryAttempts && recoveryAttempts.length > 0)
  ) {
    return null;
  }

  return (
    <div className="space-y-4">
      {discoveryDashboard && <DiscoveryDashboardPanel metrics={discoveryDashboard} />}

      {semanticRetrieval && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase font-semibold text-slate-700">
              Semantic Literature Audit
            </span>
            <span
              className={`px-2 py-0.5 text-[11px] font-mono uppercase border rounded ${
                semanticRetrieval.retrievalStatus === 'complete'
                  ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                  : 'text-amber-800 bg-amber-50 border-amber-200'
              }`}
            >
              Retrieval: {semanticRetrieval.retrievalStatus} · {semanticRetrieval.acceptedCitations.length} kept /{' '}
              {semanticRetrieval.rejectedTangential.length} tangential rejected
            </span>
          </div>
          {semanticRetrieval.incompleteReason && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
              {semanticRetrieval.incompleteReason}
            </p>
          )}
          <div className="text-[11px] font-mono text-slate-600">
            Extracted terms: {semanticRetrieval.extractedTerms.join(', ') || 'General'}
          </div>
          {semanticRetrieval.rejectedTangential.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowRejectedCites((v) => !v)}
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                {showRejectedCites
                  ? 'Hide rejected off-topic abstracts'
                  : `Inspect ${semanticRetrieval.rejectedTangential.length} rejected tangential record(s)`}
              </button>
              {showRejectedCites && (
                <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto">
                  {semanticRetrieval.rejectedTangential.map((r, i) => (
                    <div
                      key={i}
                      className="text-[11px] font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2"
                    >
                      <span className="font-semibold text-slate-800">[{r.id}] {r.title}</span> — {r.reason}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {mathIntegrity && (
        <div
          className={`border rounded-xl p-4 space-y-2.5 ${
            mathIntegrity.passed
              ? 'bg-emerald-50/40 border-emerald-200'
              : 'bg-rose-50/50 border-rose-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase font-semibold text-slate-800">
              Mathematical Intelligence & Consistency Audit
            </span>
            <span
              className={`px-2 py-0.5 text-[11px] font-mono uppercase border rounded ${
                mathIntegrity.passed
                  ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                  : 'text-rose-800 bg-rose-50 border-rose-200'
              }`}
            >
              {mathIntegrity.passed ? 'CONSISTENT' : 'INTEGRITY ISSUES'}
            </span>
          </div>
          <p className="text-xs text-slate-700">{mathIntegrity.summary}</p>
          {(mathIntegrity.unknownParameters.length > 0 || mathIntegrity.unexplainedCoefficients.length > 0) && (
            <div className="text-[11px] font-mono text-rose-800">
              Unexplained / Assumed Symbols:{' '}
              {(mathIntegrity.unknownParameters.length > 0
                ? mathIntegrity.unknownParameters
                : mathIntegrity.unexplainedCoefficients
              ).join(', ')}
            </div>
          )}

          {/* Detailed Structured Checks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] font-mono">
            {mathIntegrity.asymptoticComplexityAudit && (
              <div
                className={`p-2 rounded-lg border ${
                  mathIntegrity.asymptoticComplexityAudit.passed
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <strong>Asymptotic Audit:</strong>{' '}
                {mathIntegrity.asymptoticComplexityAudit.passed
                  ? mathIntegrity.asymptoticComplexityAudit.claimedComplexity || 'Consistent'
                  : mathIntegrity.asymptoticComplexityAudit.issues.join('; ')}
              </div>
            )}

            {mathIntegrity.probabilityAudit && (
              <div
                className={`p-2 rounded-lg border ${
                  mathIntegrity.probabilityAudit.passed
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <strong>Probability Bounds:</strong>{' '}
                {mathIntegrity.probabilityAudit.passed
                  ? 'Valid [0, 1] measures'
                  : mathIntegrity.probabilityAudit.issues.join('; ')}
              </div>
            )}

            {mathIntegrity.counterexampleSearch?.ran && (
              <div
                className={`p-2 rounded-lg border ${
                  !mathIntegrity.counterexampleSearch.counterexampleFound
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <strong>Counterexample Search:</strong>{' '}
                {mathIntegrity.counterexampleSearch.summary}
              </div>
            )}

            {mathIntegrity.necessaryVsSufficient && (
              <div className="p-2 rounded-lg border bg-white border-slate-200 text-slate-700">
                <strong>Necessity/Sufficiency ({mathIntegrity.necessaryVsSufficient.claimedRelation}):</strong>{' '}
                {mathIntegrity.necessaryVsSufficient.notes}
              </div>
            )}
          </div>

          {mathIntegrity.dimensionalIssues.length > 0 && (
            <ul className="list-disc pl-4 text-xs text-rose-800 space-y-0.5">
              {mathIntegrity.dimensionalIssues.map((f, idx) => (
                <li key={idx}>{f}</li>
              ))}
            </ul>
          )}

          {mathIntegrity.contradictoryEstimates && mathIntegrity.contradictoryEstimates.length > 0 && (
            <ul className="list-disc pl-4 text-xs text-rose-800 space-y-0.5">
              {mathIntegrity.contradictoryEstimates.map((c, idx) => (
                <li key={idx}>Contradictory Estimate: {c}</li>
              ))}
            </ul>
          )}

          {mathIntegrity.circularReasoningAudit &&
            !mathIntegrity.circularReasoningAudit.passed &&
            mathIntegrity.circularReasoningAudit.flags.length > 0 && (
              <ul className="list-disc pl-4 text-xs text-rose-800 space-y-0.5">
                {mathIntegrity.circularReasoningAudit.flags.map((f, idx) => (
                  <li key={idx}>Circularity: {f}</li>
                ))}
              </ul>
            )}
        </div>
      )}

      {capabilityReport && (
        <div
          className={`border rounded-xl p-4 space-y-1.5 ${
            capabilityReport.canRunInSandbox
              ? 'bg-slate-50 border-slate-200'
              : 'bg-orange-50/60 border-orange-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase font-semibold text-slate-800">
              Experiment Capability Classification
            </span>
            <span className="text-[11px] font-mono font-semibold text-slate-700">
              {capabilityReport.category} · {capabilityReport.canRunInSandbox ? 'SANDBOX COMPATIBLE' : 'EXTERNAL REQUIRED'}
            </span>
          </div>
          <p className="text-xs text-slate-700">{capabilityReport.rationale}</p>
          {capabilityReport.requiredLibraries.length > 0 && (
            <div className="text-[11px] font-mono text-slate-600">
              Required stack: {capabilityReport.requiredLibraries.join(', ')}
            </div>
          )}
        </div>
      )}

      {recoveryAttempts && recoveryAttempts.length > 0 && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-mono uppercase font-semibold text-slate-700">
            <Wrench className="w-3.5 h-3.5 text-[#0891B2]" />
            Autonomous Error Recovery Log ({recoveryAttempts.length})
          </div>
          {recoveryAttempts.map((rec, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                <span className="font-semibold text-slate-900">
                  Attempt #{rec.attemptNumber} · {rec.outcome}
                </span>
                <span className="text-slate-500">
                  Original Invalid Run Preserved: {rec.originalExperimentId}
                </span>
              </div>
              <p className="text-slate-700">{rec.failureDiagnosis}</p>
              {rec.replacementExperimentId && (
                <div className="text-[11px] font-mono text-emerald-700">
                  Replacement Run: {rec.replacementExperimentId} → {normalizeEvidenceLabel(rec.replacementVerdict)}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {confidence && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-mono uppercase tracking-wider font-semibold text-slate-700">
              Discovery Confidence Breakdown (Structured Qualitative Audit)
            </h3>
            <span className="text-[11px] font-mono text-slate-500">
              Qualitative evidence audit · No arbitrary % certainty scores
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {DIM_LABELS.map(({ key, title }) => {
              const dim = confidence[key];
              return (
                <div
                  key={key}
                  className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {title}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono uppercase border rounded ${statusTextStyle(
                        dim.status
                      )}`}
                    >
                      {dim.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {dim.summary}
                  </p>
                  {dim.limitations.length > 0 && (
                    <div className="text-[11px] text-slate-500 border-t border-slate-100 pt-1">
                      Limit: {dim.limitations[0]}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {confidence.outstandingContradictions.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-1">
              <div className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                <FileWarning className="w-3.5 h-3.5" />
                Preserved Unresolved Contradictions
              </div>
              <ul className="list-disc pl-4 text-xs text-amber-950 space-y-0.5">
                {confidence.outstandingContradictions.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {originality && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase font-semibold text-slate-700">
              Novelty & Prior-Art Investigation
              {originality.retrievalStatus ? ` (${originality.retrievalStatus})` : ''}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {originality.noveltyUncertainty && (
                <span className="px-2 py-0.5 text-[10px] font-mono uppercase border border-amber-200 bg-amber-50 text-amber-900 rounded">
                  Uncertainty: {originality.noveltyUncertainty}
                </span>
              )}
              <OriginalityBadge classification={originality.classification} />
            </div>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">
            {originality.rationale}
          </p>
          {typeof originality.inaccessibleSourceCount === 'number' &&
            originality.inaccessibleSourceCount > 0 && (
              <div className="text-[11px] font-mono text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                {originality.inaccessibleSourceCount} prior-art record(s) had metadata-only / partial text access — novelty claims remain provisional until full-text inspection.
              </div>
            )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200">
              <div className="font-mono text-[11px] text-slate-500 mb-1">
                Literature ({originality.literatureMatches.length})
              </div>
              {originality.literatureMatches.slice(0, 3).map((m, idx) => (
                <div key={idx} className="truncate text-slate-800">
                  · {m.title}
                </div>
              ))}
              {originality.literatureMatches.length === 0 && (
                <div className="text-slate-400">No matches returned</div>
              )}
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200">
              <div className="font-mono text-[11px] text-slate-500 mb-1">
                Open Source ({originality.openSourceMatches.length})
              </div>
              {originality.openSourceMatches.slice(0, 3).map((m, idx) => (
                <div key={idx} className="truncate text-slate-800">
                  · {m.title}
                </div>
              ))}
              {originality.openSourceMatches.length === 0 && (
                <div className="text-slate-400">No repos returned</div>
              )}
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200">
              <div className="font-mono text-[11px] text-slate-500 mb-1">
                Protocols ({originality.productAndProtocolMatches.length})
              </div>
              {originality.productAndProtocolMatches.slice(0, 3).map((m, idx) => (
                <div key={idx} className="truncate text-slate-800">
                  · {m.title}
                </div>
              ))}
              {originality.productAndProtocolMatches.length === 0 && (
                <div className="text-slate-400">No protocol matches</div>
              )}
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200">
              <div className="font-mono text-[11px] text-slate-500 mb-1">
                Standards ({originality.standardsMatches?.length ?? 0})
              </div>
              {(originality.standardsMatches || []).slice(0, 3).map((m, idx) => (
                <div key={idx} className="truncate text-slate-800">
                  · {m.title}
                </div>
              ))}
              {(!originality.standardsMatches || originality.standardsMatches.length === 0) && (
                <div className="text-slate-400">None indexed</div>
              )}
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200">
              <div className="font-mono text-[11px] text-slate-500 mb-1">
                Patents ({originality.patentMatches?.length ?? 0})
              </div>
              {(originality.patentMatches || []).slice(0, 3).map((m, idx) => (
                <div key={idx} className="truncate text-slate-800">
                  · {m.title}
                </div>
              ))}
              {(!originality.patentMatches || originality.patentMatches.length === 0) && (
                <div className="text-slate-400">Not configured / none</div>
              )}
            </div>
          </div>
          {originality.searchScopeLimitations.length > 0 && (
            <div className="text-[11px] text-slate-500">
              Scope notice: {originality.searchScopeLimitations.join(' · ')}
            </div>
          )}
        </div>
      )}

      {agentResolution && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase font-semibold text-slate-700 flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 text-[#0891B2]" />
              8 Blind Discovery Agents (Phase 1 Isolated → Phase 2 Evidence Resolution)
            </span>
            {typeof agentResolution.agentAgreementCount === 'number' && (
              <span className="text-[11px] font-mono text-slate-500">
                Blind Support Count: {agentResolution.agentAgreementCount}/{agentResolution.findings.length}
              </span>
            )}
          </div>
          {agentResolution.consensusDisclaimer && (
            <div className="text-[11px] font-mono text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2">
              {agentResolution.consensusDisclaimer}
            </div>
          )}
          <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
            {agentResolution.evidenceResolution}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {agentResolution.findings.map((f, idx) => (
              <div
                key={idx}
                className="border border-slate-200 rounded-lg p-2.5 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{f.role}</span>
                  <div className="flex items-center gap-1.5">
                    {f.blindPhase && (
                      <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                        Phase 1 Blind
                      </span>
                    )}
                    <span
                      className={`font-mono text-[10px] uppercase px-1.5 py-0.5 rounded border ${
                        f.stance === 'supports'
                          ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                          : f.stance === 'challenges' || f.stance === 'audit_failed'
                          ? 'text-rose-700 bg-rose-50 border-rose-200'
                          : 'text-amber-700 bg-amber-50 border-amber-200'
                      }`}
                    >
                      {f.stance}
                    </span>
                  </div>
                </div>
                <p className="text-slate-700 leading-snug">{f.claim}</p>
                {f.evidenceCited && f.evidenceCited.length > 0 && (
                  <div className="text-[10px] font-mono text-slate-500">
                    Evidence: {f.evidenceCited.join(', ')}
                  </div>
                )}
                {(f.establishedFacts?.length ||
                  f.mathematicalDeductions?.length ||
                  f.measuredResults?.length ||
                  f.assumptions?.length ||
                  f.unresolvedQuestions?.length) ? (
                  <div className="text-[11px] text-slate-600 border-t border-slate-100 pt-1 space-y-0.5">
                    {f.establishedFacts && f.establishedFacts.length > 0 && (
                      <div><strong>Facts:</strong> {f.establishedFacts[0]}</div>
                    )}
                    {f.mathematicalDeductions && f.mathematicalDeductions.length > 0 && (
                      <div><strong>Deductions:</strong> {f.mathematicalDeductions[0]}</div>
                    )}
                    {f.measuredResults && f.measuredResults.length > 0 && (
                      <div><strong>Measured:</strong> {f.measuredResults[0]}</div>
                    )}
                    {f.assumptions && f.assumptions.length > 0 && (
                      <div><strong>Assumptions:</strong> {f.assumptions[0]}</div>
                    )}
                    {f.unresolvedQuestions && f.unresolvedQuestions.length > 0 && (
                      <div><strong>Open:</strong> {f.unresolvedQuestions[0]}</div>
                    )}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}

      {financialAudit && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase font-semibold text-slate-700">
              Financial Mechanism Invariants (Read-Only Analysis)
            </span>
            <span className="text-[11px] font-mono text-emerald-700">
              READ-ONLY VERIFIED · Focus: {financialAudit.focusAreas.join(', ')}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
            {[
              ['Conservation of Assets', financialAudit.conservationOfAssets],
              ['Liability Repayment', financialAudit.repaymentOfLiabilities],
              ['Explicit Authorization', financialAudit.explicitAuthorization],
              ['Realistic Timing', financialAudit.realisticTiming],
              ['Complete Tx Costs', financialAudit.completeTransactionCosts],
            ].map(([label, check]) => {
              const item = check as { passed: boolean; note: string };
              return (
                <div
                  key={label as string}
                  className={`p-2.5 rounded-lg border ${
                    item.passed
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-rose-50/50 border-rose-200'
                  }`}
                >
                  <div className="font-semibold text-slate-900 flex items-center justify-between">
                    <span>{label as string}</span>
                    <span className="font-mono text-[10px]">
                      {item.passed ? 'PASS' : 'MISSING'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">{item.note}</p>
                </div>
              );
            })}
            <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
              <div className="font-semibold text-slate-900">Risk Bearers</div>
              <p className="text-[11px] text-slate-600 mt-1">
                {financialAudit.riskBearersIdentified.join('; ')}
              </p>
            </div>
          </div>
        </div>
      )}

      {verdictHistory && verdictHistory.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2">
          <div className="text-xs font-mono uppercase font-semibold text-slate-600">
            Append-Only Verdict Audit Trail ({verdictHistory.length})
          </div>
          <div className="space-y-1.5">
            {verdictHistory.map((entry, idx) => (
              <div
                key={idx}
                className="text-[11px] font-mono text-slate-600 flex flex-wrap items-center gap-2 border-l-2 border-slate-300 pl-2.5"
              >
                <span>{new Date(entry.timestamp).toLocaleString()}</span>
                <span className="font-semibold text-slate-900">
                  {normalizeEvidenceLabel(entry.newEvidenceLabel)} ({entry.newVerdict})
                </span>
                <span className="text-slate-500">— {entry.auditor}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};


