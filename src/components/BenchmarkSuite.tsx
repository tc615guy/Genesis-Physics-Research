import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Play,
  XCircle,
} from 'lucide-react';
import type { BenchmarkRun, ResearchStrategy } from '../types/genesis.ts';

interface BenchmarkTaskSummary {
  id: string;
  title: string;
  domain: string;
  prompt: string;
  functionSignature: string;
}

interface Props {
  ownerId: string;
  benchmarks: BenchmarkRun[];
  activeStrategy?: ResearchStrategy;
  onBenchmarkComplete: (run: BenchmarkRun) => Promise<void>;
}

export const BenchmarkSuite: React.FC<Props> = ({
  ownerId,
  benchmarks,
  activeStrategy,
  onBenchmarkComplete,
}) => {
  const [tasks, setTasks] = useState<BenchmarkTaskSummary[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState('bench_logistic_chaos');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/benchmark/tasks')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.tasks) && d.tasks.length > 0) {
          setTasks(d.tasks);
          setSelectedTaskId(d.tasks[0].id);
        }
      })
      .catch(() => undefined);
  }, []);

  const handleRunBenchmark = async () => {
    setRunning(true);
    setError('');
    try {
      const res = await fetch('/api/benchmark/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId,
          taskId: selectedTaskId,
          strategyDirective: activeStrategy?.promptDirective,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Benchmark failed.');
      await onBenchmarkComplete(data as BenchmarkRun);
      setExpandedRunId(data.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Benchmark execution failed.');
    } finally {
      setRunning(false);
    }
  };

  const selectedTask = tasks.find((t) => t.id === selectedTaskId);

  const avgDelta =
    benchmarks.length > 0
      ? Math.round(
          benchmarks.reduce((acc, b) => acc + b.amplificationDelta, 0) /
            benchmarks.length
        )
      : null;

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
              Intelligence Benchmark (A vs B vs C)
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Compares Gemini Alone, Gemini + External Research, and Full GENESIS BRAIN against identical problems and deterministic held-out Python test suites.
            </p>
          </div>
          {avgDelta !== null && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-right shrink-0">
              <div className="text-[11px] text-slate-500">Mean Amplification (C - A)</div>
              <div
                className={`text-lg font-mono font-semibold tabular-nums ${
                  avgDelta > 0
                    ? 'text-emerald-700'
                    : avgDelta < 0
                    ? 'text-rose-700'
                    : 'text-slate-700'
                }`}
              >
                {avgDelta >= 0 ? '+' : ''}
                {avgDelta}%
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-2 border-t border-slate-100">
          <label className="md:col-span-8 block">
            <span className="text-xs font-medium text-slate-700">
              Deterministic Held-Out Benchmark Problem
            </span>
            <select
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              disabled={running}
              className="mt-1.5 w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-slate-300 rounded-xl"
            >
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.domain}: {t.title}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={handleRunBenchmark}
            disabled={running}
            className="md:col-span-4 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-xl whitespace-nowrap"
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Running A / B / C...
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Run Controlled Benchmark
              </>
            )}
          </button>
        </div>

        {selectedTask && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-700 space-y-1">
            <div className="font-mono text-slate-500">{selectedTask.functionSignature}</div>
            <p className="leading-relaxed">{selectedTask.prompt}</p>
          </div>
        )}

        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800">
            {error}
          </div>
        )}
      </section>

      {benchmarks.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            No Benchmark Runs Recorded
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Run a controlled benchmark above to empirically test whether GENESIS BRAIN outperforms a standalone Gemini session on held-out verification cases.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {benchmarks.map((run) => {
            const expanded = expandedRunId === run.id || benchmarks[0]?.id === run.id;
            return (
              <article
                key={run.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                        <Award className="w-3.5 h-3.5 text-[#2563EB]" />
                        Winner: {run.winner.replace(/_/g, ' ')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Delta (C - A): {run.amplificationDelta >= 0 ? '+' : ''}
                        {run.amplificationDelta}%
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">
                        {new Date(run.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <h2 className="text-base sm:text-lg font-semibold text-slate-900 mt-1">
                      {run.taskTitle}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedRunId(expandedRunId === run.id ? null : run.id)
                    }
                    className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg self-start sm:self-auto"
                  >
                    {expanded ? 'Collapse Details' : 'Inspect Held-Out Cases'}
                    {expanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{run.summary}</p>

                {/* 3-Column Comparison Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {run.results.map((cfg) => (
                    <div
                      key={cfg.configId}
                      className={`border rounded-xl p-3.5 space-y-2 ${
                        cfg.accuracyScore === 100
                          ? 'bg-emerald-50/50 border-emerald-200'
                          : cfg.accuracyScore === 0
                          ? 'bg-rose-50/50 border-rose-200'
                          : 'bg-amber-50/50 border-amber-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {cfg.label}
                        </span>
                        <span className="text-sm font-mono font-bold tabular-nums text-slate-900">
                          {cfg.accuracyScore}%
                        </span>
                      </div>

                      <div className="text-[11px] font-mono text-slate-600 space-y-0.5 tabular-nums">
                        <div>
                          Held-out: {cfg.heldOutPassed}/{cfg.heldOutTotal} passed
                        </div>
                        <div>
                          Calls: {cfg.geminiCalls} · Tokens: {cfg.tokensUsed} · {cfg.durationMs}ms
                        </div>
                        <div>Citations: {cfg.citationsUsed}</div>
                      </div>

                      {cfg.failureReason && (
                        <div className="text-[11px] text-rose-800 bg-rose-100/80 rounded-lg p-2 flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{cfg.failureReason}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {expanded && (
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    {run.results.map((cfg) => (
                      <div
                        key={cfg.configId}
                        className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2"
                      >
                        <div className="text-xs font-semibold text-slate-900">
                          {cfg.label} — Held-Out Test Cases
                        </div>
                        {cfg.heldOutDetails.length === 0 ? (
                          <p className="text-xs text-rose-700 font-mono">
                            {cfg.rawStderr || 'No test cases executed.'}
                          </p>
                        ) : (
                          <div className="space-y-1">
                            {cfg.heldOutDetails.map((tc, i) => (
                              <div
                                key={i}
                                className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono py-1 border-b border-slate-200/70 last:border-none"
                              >
                                <span className="inline-flex items-center gap-1.5 text-slate-800">
                                  {tc.passed ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <XCircle className="w-3.5 h-3.5 text-rose-600" />
                                  )}
                                  {tc.caseName}
                                </span>
                                <span className="text-slate-600">
                                  Expected: {tc.expected} | Observed: {tc.observed}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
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
