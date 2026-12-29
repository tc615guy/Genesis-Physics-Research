import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Compass,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { AutonomousConsole } from './AutonomousConsole.tsx';
import type {
  Investigation,
  KnowledgeSourceId,
  ResearchPriority,
  ServerSchedulerState,
} from '../types/genesis.ts';

interface Props {
  ownerId: string;
  priorities: ResearchPriority[];
  investigations: Investigation[];
  enabledSources: KnowledgeSourceId[];
  schedulerState: ServerSchedulerState | null;
  schedulerLoading: boolean;
  onAddPriority: (priority: ResearchPriority, tokensUsed: number) => Promise<void>;
  onAutonomousQuestionsMined: (
    questions: ResearchPriority[],
    tokensUsed: number,
    sourcesQueried: number
  ) => Promise<void>;
  onLaunchPriority: (priority: ResearchPriority) => void;
  onDismissPriority: (priorityId: string) => Promise<void>;
  onRefreshScheduler: () => Promise<void>;
  onStartScheduler: (config?: {
    cycleIntervalSeconds?: number;
    maxCyclesPerRun?: number;
    dailyGeminiCap?: number;
    dailySandboxCap?: number;
  }) => Promise<void>;
  onPauseScheduler: () => Promise<void>;
  onResumeScheduler: () => Promise<void>;
  onStopScheduler: () => Promise<void>;
  onSaveSchedulerConfig: (config: {
    cycleIntervalSeconds?: number;
    maxCyclesPerRun?: number;
    dailyGeminiCap?: number;
    dailySandboxCap?: number;
  }) => Promise<void>;
  onTriggerSchedulerTick: (completeCycle: boolean) => Promise<void>;
  onEnqueueToServer: (priority: ResearchPriority) => Promise<void>;
  onOpenDiscoveries: () => void;
}

export const ResearchPriorities: React.FC<Props> = ({
  ownerId,
  priorities,
  investigations,
  enabledSources,
  schedulerState,
  schedulerLoading,
  onAddPriority,
  onAutonomousQuestionsMined,
  onLaunchPriority,
  onDismissPriority,
  onRefreshScheduler,
  onStartScheduler,
  onPauseScheduler,
  onResumeScheduler,
  onStopScheduler,
  onSaveSchedulerConfig,
  onTriggerSchedulerTick,
  onEnqueueToServer,
  onOpenDiscoveries,
}) => {
  const [subTab, setSubTab] = useState<'autonomous' | 'queue'>('autonomous');
  const [question, setQuestion] = useState('');
  const [domains, setDomains] = useState('');
  const [scoring, setScoring] = useState(false);
  const [mining, setMining] = useState(false);
  const [error, setError] = useState('');

  const handleScoreAndQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setScoring(true);
    setError('');
    try {
      const domainList = domains
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean)
        .slice(0, 6);

      const res = await fetch('/api/research/prioritize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: question.trim(), domains: domainList }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Executive scoring failed.');

      const composite =
        typeof data.compositePriority === 'number'
          ? Math.min(100, Math.max(0, Math.round(data.compositePriority)))
          : Math.round(
              (data.scientificSignificance ?? data.impactScore) * 0.25 +
                (data.testability ?? data.testabilityScore) * 0.22 +
                (data.evidenceQuality ?? 65) * 0.15 +
                (data.practicalUtility ?? 70) * 0.15 +
                (data.unresolvedResearchGaps ?? data.noveltyScore) * 0.13 +
                (100 - (data.verificationCost ?? data.computationalCostScore)) * 0.1
            );

      const now = new Date().toISOString();
      const item: ResearchPriority = {
        id: `pri_${Date.now()}`,
        ownerId,
        title: data.title,
        question: question.trim(),
        domains: domainList.length > 0 ? domainList : ['General Science'],
        noveltyScore: data.unresolvedResearchGaps ?? data.noveltyScore,
        testabilityScore: data.testability ?? data.testabilityScore,
        impactScore: data.scientificSignificance ?? data.impactScore,
        computationalCostScore: data.verificationCost ?? data.computationalCostScore,
        scientificSignificance: data.scientificSignificance ?? data.impactScore,
        testability: data.testability ?? data.testabilityScore,
        evidenceQuality: data.evidenceQuality ?? 65,
        practicalUtility: data.practicalUtility ?? 70,
        unresolvedResearchGaps: data.unresolvedResearchGaps ?? data.noveltyScore,
        verificationCost: data.verificationCost ?? data.computationalCostScore,
        compositePriority: Math.min(100, Math.max(0, composite)),
        rationale: data.rationale,
        status: 'queued',
        createdAt: now,
        updatedAt: now,
      };

      await onAddPriority(item, data.usage?.tokens || 0);
      await onEnqueueToServer(item);
      setQuestion('');
      setDomains('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prioritization error.');
    } finally {
      setScoring(false);
    }
  };

  const handleMineAutonomousCuriosity = async () => {
    setMining(true);
    setError('');
    try {
      const res = await fetch('/api/curiosity/autonomous', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerId, investigations, enabledSources }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Autonomous curiosity mining failed.');
      const mined = (data.priorities || data.questions || []) as ResearchPriority[];
      await onAutonomousQuestionsMined(
        mined,
        data.tokensUsed || 0,
        data.sourcesQueried || enabledSources.length
      );
      for (const q of mined) {
        await onEnqueueToServer(q);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Autonomous curiosity error.');
    } finally {
      setMining(false);
    }
  };

  const activeQueue = priorities
    .filter((p) => p.status !== 'dismissed')
    .sort((a, b) => b.compositePriority - a.compositePriority);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-white border border-slate-200 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setSubTab('autonomous')}
            className={`px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'autonomous'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            Autonomous Scheduler
          </button>
          <button
            type="button"
            onClick={() => setSubTab('queue')}
            className={`px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'queue'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            Priority Queue ({activeQueue.length})
          </button>
        </div>

        {schedulerState && (
          <div className="text-xs font-mono text-slate-600 tabular-nums">
            Server: <strong className="text-slate-900 uppercase">{schedulerState.status}</strong> · Remaining Gemini Today:{' '}
            <strong className="text-slate-900">
              {schedulerState.quota.remainingGeminiCalls}/{schedulerState.quota.dailyGeminiCap}
            </strong>
          </div>
        )}
      </div>

      {subTab === 'autonomous' ? (
        <AutonomousConsole
          schedulerState={schedulerState}
          loading={schedulerLoading}
          onRefresh={onRefreshScheduler}
          onStart={onStartScheduler}
          onPause={onPauseScheduler}
          onResume={onResumeScheduler}
          onStop={onStopScheduler}
          onSaveConfig={onSaveSchedulerConfig}
          onTriggerTick={onTriggerSchedulerTick}
          onOpenDiscoveries={onOpenDiscoveries}
        />
      ) : (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
                  Research Priorities & Autonomous Curiosity
                </h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  Executive Engine ranks candidate investigations by Scientific Significance, Testability, Evidence Quality, Practical Utility, Research Gaps, and Verification Cost.
                </p>
              </div>
              <button
                type="button"
                onClick={handleMineAutonomousCuriosity}
                disabled={mining}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-xl whitespace-nowrap shrink-0"
              >
                {mining ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Compass className="w-4 h-4 text-cyan-300" />
                )}
                Mine Autonomous Questions
              </button>
            </div>

            <form
              onSubmit={handleScoreAndQueue}
              className="space-y-3 pt-2 border-t border-slate-100"
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Propose a candidate scientific question to evaluate..."
                  className="md:col-span-7 px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
                <input
                  type="text"
                  value={domains}
                  onChange={(e) => setDomains(e.target.value)}
                  placeholder="Disciplines (e.g., Physics, Biology)"
                  className="md:col-span-3 px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
                <button
                  type="submit"
                  disabled={scoring || !question.trim()}
                  className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-xl whitespace-nowrap"
                >
                  {scoring ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  Score & Queue
                </button>
              </div>
              {error && (
                <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                  {error}
                </div>
              )}
            </form>
          </section>

          <section className="space-y-3">
            {activeQueue.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Priority Queue Empty
                </h2>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  Submit a candidate question above, click &ldquo;Mine Autonomous Questions&rdquo;, or let the Autonomous Scheduler synthesize its own questions.
                </p>
              </div>
            ) : (
              activeQueue.map((item) => (
                <article
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-[#2563EB] tabular-nums">
                          Priority {item.compositePriority}/100
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.domains.join(' / ')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{item.status}</span>
                      </div>
                      <h2 className="text-base font-semibold text-slate-900">
                        {item.title}
                      </h2>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {item.question}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 px-3 py-2">
                          <Check className="w-4 h-4" />
                          Completed
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onLaunchPriority(item)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl whitespace-nowrap"
                        >
                          Investigate in Lab
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDismissPriority(item.id)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        aria-label="Dismiss priority"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
                    <div className="bg-slate-50 rounded-xl px-3 py-2">
                      <div className="text-[11px] text-slate-500">Significance</div>
                      <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                        {item.scientificSignificance ?? item.impactScore}
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-xl px-3 py-2">
                      <div className="text-[11px] text-slate-500">Testability</div>
                      <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                        {item.testability ?? item.testabilityScore}
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-xl px-3 py-2">
                      <div className="text-[11px] text-slate-500">Evidence Quality</div>
                      <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                        {item.evidenceQuality ?? '—'}
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-xl px-3 py-2">
                      <div className="text-[11px] text-slate-500">Practical Utility</div>
                      <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                        {item.practicalUtility ?? '—'}
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-xl px-3 py-2">
                      <div className="text-[11px] text-slate-500">Research Gaps</div>
                      <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                        {item.unresolvedResearchGaps ?? item.noveltyScore}
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-xl px-3 py-2">
                      <div className="text-[11px] text-slate-500">Verif. Cost</div>
                      <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                        {item.verificationCost ?? item.computationalCostScore}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 leading-relaxed">
                    Executive Rationale: {item.rationale}
                  </p>
                </article>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
};
