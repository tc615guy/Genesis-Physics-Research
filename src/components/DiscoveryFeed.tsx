import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Search,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  EvidenceBadge,
  OmegaConfidencePanel,
  OriginalityBadge,
} from './EvidenceBadge.tsx';
import type {
  DiscoveryClassification,
  ExperimentRun,
  ExternalResearchPackage,
  Investigation,
} from '../types/genesis.ts';

interface Props {
  investigations: Investigation[];
  experiments: ExperimentRun[];
  onStartInvestigation: () => void;
  onDeleteInvestigation: (id: string) => Promise<void>;
}

type FilterTab = 'all' | 'verified' | 'untested' | 'refuted';

export const DiscoveryFeed: React.FC<Props> = ({
  investigations,
  experiments,
  onStartInvestigation,
  onDeleteInvestigation,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [bridgeBusyId, setBridgeBusyId] = useState<string | null>(null);
  const [bridgeError, setBridgeError] = useState<string>('');
  const [importOpenId, setImportOpenId] = useState<string | null>(null);
  const [importPayload, setImportPayload] = useState<string>('');
  const [importOutcome, setImportOutcome] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return investigations.filter((inv) => {
      if (filter === 'verified' && inv.classification !== 'verified') return false;
      if (
        filter === 'untested' &&
        inv.classification !== 'untested' &&
        inv.classification !== 'inconclusive'
      ) {
        return false;
      }
      if (filter === 'refuted' && inv.classification !== 'refuted') return false;

      if (!q) return true;
      return (
        inv.title.toLowerCase().includes(q) ||
        inv.question.toLowerCase().includes(q) ||
        inv.domains.some((d) => d.toLowerCase().includes(q)) ||
        (inv.evidenceLabel || '').toLowerCase().includes(q)
      );
    });
  }, [investigations, filter, query]);

  const handleExportBridgePackage = async (inv: Investigation) => {
    setBridgeBusyId(inv.id);
    setBridgeError('');
    try {
      const res = await fetch('/api/bridge/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ investigationId: inv.id, investigation: inv }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate external research package.');
      const pkg = data as ExternalResearchPackage;
      const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `genesis_bridge_${inv.id}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setBridgeError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBridgeBusyId(null);
    }
  };

  const handleImportBridgeResult = async (inv: Investigation) => {
    if (!importPayload.trim()) return;
    setBridgeBusyId(inv.id);
    setBridgeError('');
    try {
      const parsed = JSON.parse(importPayload);
      const submission = { ...parsed, investigationId: inv.id };
      const res = await fetch('/api/bridge/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submission, investigation: inv }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'External bridge import failed.');
      const reasons = Array.isArray(data.rejectedReasons) ? data.rejectedReasons : [];
      setImportOutcome((prev) => ({
        ...prev,
        [inv.id]:
          reasons.length > 0
            ? `Rejected (${data.verdict}): ${reasons.join('; ')}`
            : `Audited External Import → Verdict: ${data.verdict} (${data.classification}). ${data.integrityReport?.summary || ''}`,
      }));
      if (reasons.length === 0) {
        setImportOpenId(null);
        setImportPayload('');
      }
    } catch (err) {
      setBridgeError(err instanceof Error ? err.message : 'Invalid JSON or import error.');
    } finally {
      setBridgeBusyId(null);
    }
  };

  const renderClassification = (cls: DiscoveryClassification) => {
    if (cls === 'verified') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          Verified Discovery
        </span>
      );
    }
    if (cls === 'refuted') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
          <XCircle className="w-4 h-4 shrink-0" />
          Refuted Hypothesis
        </span>
      );
    }
    if (cls === 'inconclusive') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Inconclusive
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        Untested Hypothesis
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Controls */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
              Discovery Feed
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Strict epistemic separation across empirical verification, formal proofs, synthetic simulations, blocked studies, and validly falsified claims.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartInvestigation}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            New Investigation
          </button>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
            {(
              [
                ['all', 'All Records'],
                ['verified', 'Verified Discoveries'],
                ['untested', 'Untested / Inconclusive'],
                ['refuted', 'Refuted'],
              ] as Array<[FilterTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-3 py-2 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  filter === id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, labels, disciplines..."
              className="w-full pl-9 pr-3 py-2 min-h-[44px] text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
        </div>
      </section>

      {bridgeError && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800">
          External Bridge Error: {bridgeError}
        </div>
      )}

      {/* Empty State */}
      {investigations.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            No Recorded Investigations Yet
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            GENESIS BRAIN Ω never generates synthetic or pre-fabricated discoveries. Run a real investigation in the Research Laboratory to populate your discovery feed.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onStartInvestigation}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl"
            >
              Launch First Investigation
            </button>
          </div>
        </section>
      ) : filtered.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-600">
          No investigations match the current filter.
        </section>
      ) : (
        <div className="space-y-4">
          {filtered.map((inv) => {
            const isExpanded = expandedId === inv.id;
            const linkedExperiments = experiments.filter(
              (e) => e.investigationId === inv.id || inv.experimentIds.includes(e.id)
            );
            const primaryDataset =
              inv.datasetProvenance?.[0] ||
              linkedExperiments.find((e) => e.datasetProvenance)?.datasetProvenance;
            const latestIntegrity =
              inv.integrityReport ||
              linkedExperiments.find((e) => e.integrityReport)?.integrityReport;

            return (
              <article
                key={inv.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3"
              >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    {renderClassification(inv.classification)}
                    <EvidenceBadge label={inv.evidenceLabel} />
                    <OriginalityBadge classification={inv.originalityReport?.classification} />
                    <span aria-hidden="true">·</span>
                    <span>{inv.domains.join(' / ') || 'General Science'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      {new Date(inv.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onDeleteInvestigation(inv.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      aria-label="Delete investigation"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : inv.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                    >
                      {isExpanded ? 'Hide Evidence' : 'Inspect Evidence'}
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <h2 className="text-lg font-semibold text-slate-900 leading-snug">
                  {inv.title}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {inv.hypothesis.statement}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-500 pt-1">
                  <span>{inv.citations.length} literature citations</span>
                  <span>{linkedExperiments.length} experiment runs</span>
                  {primaryDataset && (
                    <span>
                      Dataset: {primaryDataset.name} (sha256:{primaryDataset.sha256.slice(0, 10)})
                    </span>
                  )}
                  {inv.labMode === 'financial_discovery' && (
                    <span className="text-emerald-700">Financial Read-Only Audit</span>
                  )}
                </div>

                {importOutcome[inv.id] && (
                  <div className="text-xs font-mono bg-blue-50 border border-blue-200 text-blue-900 rounded-xl p-2.5">
                    {importOutcome[inv.id]}
                  </div>
                )}

                {isExpanded && (
                  <div className="pt-4 mt-3 border-t border-slate-100 space-y-4">
                    {/* External Research Bridge Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                      <div className="text-xs text-slate-700">
                        <span className="font-semibold text-slate-900">
                          External Research Bridge:
                        </span>{' '}
                        Export protocol & CLAUDE_PROMPT package for VS Code / external benchmarking, or submit audited stdout results back.
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={bridgeBusyId === inv.id}
                          onClick={() => handleExportBridgePackage(inv)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:border-[#2563EB] rounded-lg"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Export Claude / VS Code Package
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setImportOpenId(importOpenId === inv.id ? null : inv.id)
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Import External Result
                        </button>
                      </div>
                    </div>

                    {importOpenId === inv.id && (
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                        <div className="text-xs font-semibold text-slate-900">
                          Submit Audited External Execution JSON (OUTPUT_SCHEMA.json)
                        </div>
                        <textarea
                          rows={6}
                          value={importPayload}
                          onChange={(e) => setImportPayload(e.target.value)}
                          placeholder='{"title":"External Benchmark","code":"...","rawStdout":"METRICS_JSON: {...}","parsedMetrics":{...},"environment":{"pythonOrRuntime":"Python 3.11","os":"Linux","libraries":["liboqs"],"executedAt":"..."}}'
                          className="w-full p-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={bridgeBusyId === inv.id || !importPayload.trim()}
                            onClick={() => handleImportBridgeResult(inv)}
                            className="px-3.5 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg"
                          >
                            Audit & Import Into Investigation
                          </button>
                          <button
                            type="button"
                            onClick={() => setImportOpenId(null)}
                            className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Hypothesis Preservation & Pre-registration */}
                    {inv.preservedHypothesis && (
                      <div
                        className={`border rounded-xl p-3.5 space-y-1.5 text-xs ${
                          inv.preservedHypothesis.preservationStatus === 'faithful'
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : 'bg-amber-50/60 border-amber-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                          <span className="font-semibold text-slate-900 uppercase">
                            Hypothesis Preservation ({inv.preservedHypothesis.preservationStatus})
                          </span>
                        </div>
                        <div className="text-slate-700">
                          <strong>Verbatim Question:</strong>{' '}
                          {inv.preservedHypothesis.originalQuestionVerbatim}
                        </div>
                        {inv.preservedHypothesis.driftAlerts.length > 0 && (
                          <ul className="list-disc pl-4 text-amber-900">
                            {inv.preservedHypothesis.driftAlerts.map((d, idx) => (
                              <li key={idx}>{d}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

                    <div>
                      <div className="text-xs font-medium text-slate-500 mb-1">
                        Verification Reasoning
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed">
                        {inv.verification.reasoning}
                      </p>
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                      <div className="text-xs font-medium text-slate-500">
                        Mathematical Formulation & Null Hypothesis
                      </div>
                      <div className="text-xs font-mono text-slate-800 whitespace-pre-wrap">
                        {inv.hypothesis.mathematicalForm}
                      </div>
                      {inv.hypothesis.nullHypothesis && (
                        <p className="text-xs text-slate-700">
                          <span className="font-semibold">Null Hypothesis:</span>{' '}
                          {inv.hypothesis.nullHypothesis}
                        </p>
                      )}
                      <p className="text-xs text-slate-600">
                        Falsification Criteria: {inv.criticReport.falsificationCriteria}
                      </p>
                      {inv.frozenSpec && (
                        <p className="text-[11px] font-mono text-slate-500 border-t border-slate-200 pt-1.5">
                          Pre-registered {new Date(inv.frozenSpec.frozenAt).toLocaleString()} · Baseline:{' '}
                          {inv.frozenSpec.baselineDefinition}
                        </p>
                      )}
                    </div>

                    {latestIntegrity && latestIntegrity.circularityFlags.length > 0 && (
                      <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 space-y-1">
                        <div className="text-xs font-semibold text-rose-900">
                          Anti-Circularity Audit Flags ({latestIntegrity.circularityFlags.length})
                        </div>
                        {latestIntegrity.circularityFlags.map((flag, idx) => (
                          <div key={idx} className="text-xs font-mono text-rose-800">
                            [{flag.severity.toUpperCase()}] {flag.code}: {flag.message}
                          </div>
                        ))}
                      </div>
                    )}

                    <OmegaConfidencePanel
                      confidence={inv.confidenceBreakdown}
                      originality={inv.originalityReport}
                      agentResolution={inv.agentResolution}
                      financialAudit={inv.financialAudit}
                      verdictHistory={inv.verdictHistory}
                      semanticRetrieval={inv.semanticRetrieval}
                      mathIntegrity={inv.mathIntegrity}
                      capabilityReport={inv.capabilityReport}
                      recoveryAttempts={inv.recoveryAttempts}
                    />

                    {linkedExperiments.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-slate-500">
                          Linked Experiment Evidence
                        </div>
                        {linkedExperiments.map((exp) => (
                          <div
                            key={exp.id}
                            className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-700">
                              <span className="flex items-center gap-2">
                                {exp.title}
                                {exp.evidenceLabel && <EvidenceBadge label={exp.evidenceLabel} />}
                              </span>
                              <span>
                                {exp.status.toUpperCase()} · {exp.durationMs}ms
                              </span>
                            </div>
                            <pre className="text-[11px] font-mono text-slate-600 overflow-x-auto whitespace-pre-wrap">
                              {exp.stdout.slice(0, 600)}
                            </pre>
                          </div>
                        ))}
                      </div>
                    )}

                    {inv.citations.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-slate-500">
                          Supporting Open-Science Citations
                        </div>
                        <div className="space-y-1.5">
                          {inv.citations.map((c) => (
                            <a
                              key={c.id}
                              href={c.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between gap-2 text-xs text-[#2563EB] hover:underline"
                            >
                              <span className="truncate">
                                [{c.id}] {c.title} ({c.year ?? 'n.d.'})
                              </span>
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};


