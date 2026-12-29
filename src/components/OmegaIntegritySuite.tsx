import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { DatasetProvenance } from '../types/genesis.ts';

interface RegressionCase {
  id: string;
  name: string;
  passed: boolean;
  expected: string;
  observed: string;
  detail: string;
}

interface RegressionReport {
  ranAt: string;
  total: number;
  passedCount: number;
  failedCount: number;
  allPassed: boolean;
  results: RegressionCase[];
}

export const OmegaIntegritySuite: React.FC = () => {
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<RegressionReport | null>(null);
  const [datasets, setDatasets] = useState<DatasetProvenance[]>([]);
  const [error, setError] = useState('');

  const loadDatasets = async () => {
    try {
      const res = await fetch('/api/data/datasets');
      if (res.ok) {
        const data = (await res.json()) as { datasets?: DatasetProvenance[] };
        setDatasets(data.datasets || []);
      }
    } catch {
      // ignore initial load errors
    }
  };

  useEffect(() => {
    void loadDatasets();
  }, []);

  const handleRunRegression = async () => {
    setRunning(true);
    setError('');
    try {
      const res = await fetch('/api/omega/regression-run', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Regression run failed.');
      setReport(data as RegressionReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute Ω regression suite.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-[#0891B2]">
              GENESIS BRAIN Ω · Scientific Integrity & Anti-Circularity Verification
            </div>
            <h2 className="text-xl font-semibold text-slate-900 mt-0.5">
              Scientific Integrity & Formal Verification Regression Suite
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Executes live Python AST inspection, anti-circularity &amp; toy-simulation traps, math &amp; O(1) asymptotic audits, Lean 4 sorry/axiom rejection, dependency graph cascade invalidation, metadata-only novelty downgrades, external Claude/VS Code sync audits, and sandbox isolation checks.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunRegression}
            disabled={running}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-xl whitespace-nowrap shrink-0"
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Running Integrity Suite...
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                {report ? `Re-run All ${report.total} Integrity Tests` : 'Run All Integrity Tests'}
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {report && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {report.allPassed ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <ShieldCheck className="w-5 h-5" />
                    All {report.passedCount}/{report.total} Integrity Regression Checks Passed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-rose-700">
                    <XCircle className="w-5 h-5" />
                    {report.passedCount}/{report.total} Passed ({report.failedCount} Failed)
                  </span>
                )}
              </div>
              <span className="text-xs font-mono text-slate-500">
                Executed {new Date(report.ranAt).toLocaleTimeString()}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {report.results.map((r) => (
                <div
                  key={r.id}
                  className={`p-3.5 rounded-xl border space-y-1 ${
                    r.passed
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : 'bg-rose-50/60 border-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      {r.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      )}
                      {r.name}
                    </span>
                    <span className="text-xs font-mono font-semibold">
                      {r.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-700">
                    Expected: {r.expected}
                  </div>
                  <div className="text-xs font-mono text-slate-900">
                    Observed: {r.observed}
                  </div>
                  <div className="text-xs text-slate-600">{r.detail}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#0891B2]" />
            <h3 className="text-base font-semibold text-slate-900">
              Verified External Dataset Registry ({datasets.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={loadDatasets}
            className="text-xs font-medium text-[#2563EB] hover:underline"
          >
            Refresh
          </button>
        </div>

        {datasets.length === 0 ? (
          <p className="text-xs text-slate-500">
            No external datasets cached yet. Acquire live public feeds (DeFiLlama, Mempool.space, Hyperliquid, World Bank) or upload CSV/JSON/SQLite directly inside the Research Laboratory.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {datasets.map((ds) => (
              <div
                key={ds.id}
                className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 truncate">
                    {ds.name}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 uppercase">
                    {ds.format}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-600">
                  {ds.rowCount} rows · {ds.columns.length} cols · missing {ds.missingObservationCount} · sha256:{ds.sha256.slice(0, 12)}
                </div>
                <div className="text-xs text-slate-600">{ds.coverageNotes}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
