import React, { useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Loader2,
  ShieldCheck,
  Sparkles,
  Swords,
  XCircle,
} from 'lucide-react';
import type { Investigation, ResearchStrategy } from '../types/genesis.ts';

interface Props {
  ownerId: string;
  strategies: ResearchStrategy[];
  investigations: Investigation[];
  onSaveStrategy: (strategy: ResearchStrategy) => Promise<void>;
  onIncrementUsage: (delta: {
    geminiCalls?: number;
    pythonExecutions?: number;
    estimatedTokens?: number;
  }) => Promise<void>;
}

export const MetacognitionLab: React.FC<Props> = ({
  ownerId,
  strategies,
  investigations,
  onSaveStrategy,
  onIncrementUsage,
}) => {
  const [proposing, setProposing] = useState(false);
  const [competingId, setCompetingId] = useState<string | null>(null);
  const [taskId, setTaskId] = useState('bench_sir_threshold');
  const [competitionLog, setCompetitionLog] = useState('');
  const [error, setError] = useState('');

  const champion =
    strategies.find((s) => s.status === 'adopted') ||
    strategies.find((s) => s.status === 'active') ||
    strategies[0];

  const handlePropose = async () => {
    setProposing(true);
    setError('');
    try {
      const res = await fetch('/api/metacognition/propose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerId, strategies, investigations }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Strategy proposal failed.');
      await onSaveStrategy(data.strategy as ResearchStrategy);
      await onIncrementUsage({
        geminiCalls: 1,
        estimatedTokens: data.tokensUsed || 0,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proposal failed.');
    } finally {
      setProposing(false);
    }
  };

  const handleCompete = async (challenger: ResearchStrategy) => {
    if (!champion || champion.id === challenger.id) return;
    setCompetingId(challenger.id);
    setError('');
    setCompetitionLog('');
    try {
      const res = await fetch('/api/metacognition/compete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId,
          champion,
          challenger,
          taskId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Head-to-head trial failed.');

      await onSaveStrategy(data.updatedChampion as ResearchStrategy);
      await onSaveStrategy(data.updatedChallenger as ResearchStrategy);
      await onIncrementUsage({
        geminiCalls: 4,
        pythonExecutions: 2,
        estimatedTokens:
          (data.championTokens || 0) + (data.challengerTokens || 0),
      });
      setCompetitionLog(data.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Competition failed.');
    } finally {
      setCompetingId(null);
    }
  };

  const renderStatus = (status: ResearchStrategy['status']) => {
    if (status === 'adopted' || status === 'active') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {status === 'adopted' ? 'Adopted Champion' : 'Active Baseline'}
        </span>
      );
    }
    if (status === 'retired') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
          <XCircle className="w-3.5 h-3.5" />
          Retired
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
        <FlaskConical className="w-3.5 h-3.5" />
        Candidate Challenger
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
              Metacognition & Cognitive Evolution
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Tracks which reasoning strategies yield independently verified results. Challenger strategies are only adopted if they outperform the active champion on identical deterministic benchmarks.
            </p>
          </div>
          <button
            type="button"
            onClick={handlePropose}
            disabled={proposing || competingId !== null}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-xl whitespace-nowrap shrink-0"
          >
            {proposing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            Propose Challenger Strategy
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="inline-flex items-center gap-2 text-slate-700">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              Safety Invariant: Strategy evolution modifies only reasoning directives—never sandbox isolation, execution permissions, or spending caps.
            </span>
          </div>
          <select
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
            className="px-3 py-2 min-h-[40px] text-xs bg-white border border-slate-300 rounded-lg shrink-0"
          >
            <option value="bench_logistic_chaos">Trial Task: Logistic Chaos</option>
            <option value="bench_sir_threshold">Trial Task: SIR Epidemic</option>
            <option value="bench_er_percolation">Trial Task: ER Percolation</option>
          </select>
        </div>

        {competitionLog && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-xs text-blue-950 font-medium">
            {competitionLog}
          </div>
        )}
        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800">
            {error}
          </div>
        )}
      </section>

      <div className="space-y-3">
        {strategies.map((strat) => {
          const isChamp = champion?.id === strat.id;
          return (
            <article
              key={strat.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    {renderStatus(strat.status)}
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{strat.origin}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Fitness {strat.fitnessScore}/100
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {strat.name}
                  </h2>
                </div>

                {!isChamp && strat.status !== 'retired' && (
                  <button
                    type="button"
                    onClick={() => handleCompete(strat)}
                    disabled={competingId !== null}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-xl whitespace-nowrap shrink-0"
                  >
                    {competingId === strat.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Swords className="w-3.5 h-3.5" />
                    )}
                    Compete vs Champion
                  </button>
                )}
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {strat.description}
              </p>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-mono text-slate-700">
                Directive: {strat.promptDirective}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono tabular-nums">
                <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-500 block text-[10px]">Trials</span>
                  <span className="font-semibold text-slate-900">{strat.trials}</span>
                </div>
                <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-500 block text-[10px]">Avg Accuracy</span>
                  <span className="font-semibold text-slate-900">{strat.avgAccuracy}%</span>
                </div>
                <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-500 block text-[10px]">Verified</span>
                  <span className="font-semibold text-emerald-700">{strat.verifiedCount}</span>
                </div>
                <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-500 block text-[10px]">Failed</span>
                  <span className="font-semibold text-rose-700">{strat.failedCount}</span>
                </div>
                <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-500 block text-[10px]">Avg Tokens</span>
                  <span className="font-semibold text-slate-900">{strat.avgTokens}</span>
                </div>
              </div>

              <div className="text-xs text-slate-500">
                Evidence: {strat.evidenceNote}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
