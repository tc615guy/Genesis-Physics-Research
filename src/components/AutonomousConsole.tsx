import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  Clock,
  FastForward,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Server,
  ShieldCheck,
  Square,
} from 'lucide-react';
import type {
  CycleStage,
  ServerSchedulerState,
} from '../types/genesis.ts';

interface Props {
  schedulerState: ServerSchedulerState | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onStart: (config?: {
    cycleIntervalSeconds?: number;
    maxCyclesPerRun?: number;
    dailyGeminiCap?: number;
    dailySandboxCap?: number;
  }) => Promise<void>;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onStop: () => Promise<void>;
  onSaveConfig: (config: {
    cycleIntervalSeconds?: number;
    maxCyclesPerRun?: number;
    dailyGeminiCap?: number;
    dailySandboxCap?: number;
  }) => Promise<void>;
  onTriggerTick: (completeCycle: boolean) => Promise<void>;
  onOpenDiscoveries?: () => void;
}

const CYCLE_ORDER: CycleStage[] = [
  'observe',
  'hypothesize',
  'criticize',
  'experiment',
  'verify',
  'remember',
];

function formatTimestamp(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function statusDisplay(status: ServerSchedulerState['status']): {
  label: string;
  colorClass: string;
} {
  switch (status) {
    case 'running':
      return { label: 'Running Autonomously', colorClass: 'text-emerald-700' };
    case 'paused':
      return { label: 'Paused (Checkpoint Saved)', colorClass: 'text-amber-700' };
    case 'quota_paused':
      return { label: 'Auto-Paused (Free Quota Guard)', colorClass: 'text-amber-700' };
    case 'error':
      return { label: 'Paused After Error', colorClass: 'text-rose-700' };
    default:
      return { label: 'Stopped', colorClass: 'text-slate-600' };
  }
}

export const AutonomousConsole: React.FC<Props> = ({
  schedulerState,
  loading,
  onRefresh,
  onStart,
  onPause,
  onResume,
  onStop,
  onSaveConfig,
  onTriggerTick,
  onOpenDiscoveries,
}) => {
  const [intervalSec, setIntervalSec] = useState(45);
  const [maxCycles, setMaxCycles] = useState(0);
  const [geminiCap, setGeminiCap] = useState(120);
  const [sandboxCap, setSandboxCap] = useState(60);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [selectedDate, setSelectedDate] = useState<string>('');

  useEffect(() => {
    if (!schedulerState) return;
    setIntervalSec(schedulerState.cycleIntervalSeconds);
    setMaxCycles(schedulerState.maxCyclesPerRun);
    setGeminiCap(schedulerState.quota.dailyGeminiCap);
    setSandboxCap(schedulerState.quota.dailySandboxCap);
    const dates = Object.keys(schedulerState.dailyReports).sort().reverse();
    if (dates.length > 0 && (!selectedDate || !schedulerState.dailyReports[selectedDate])) {
      setSelectedDate(dates[0]);
    }
  }, [schedulerState, selectedDate]);

  const runAction = async (name: string, fn: () => Promise<void>) => {
    setBusyAction(name);
    setActionError('');
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Scheduler request failed.');
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !schedulerState) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 flex items-center justify-center gap-3 text-sm text-slate-600">
        <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
        Connecting to persistent server scheduler...
      </div>
    );
  }

  if (!schedulerState) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
        <div className="text-sm font-semibold text-slate-900">
          Server Scheduler Unavailable
        </div>
        <p className="text-xs text-slate-600">
          Unable to read /api/scheduler/state. Ensure the Express server is running.
        </p>
        <button
          type="button"
          onClick={() => void onRefresh()}
          className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] text-xs font-medium text-white bg-slate-900 rounded-xl"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry Connection
        </button>
      </div>
    );
  }

  const st = statusDisplay(schedulerState.status);
  const { quota, lifetimeStats, activeCheckpoint, timeline, dailyReports } =
    schedulerState;
  const geminiPct = Math.min(
    100,
    Math.round((quota.remainingGeminiCalls / Math.max(1, quota.dailyGeminiCap)) * 100)
  );
  const sandboxPct = Math.min(
    100,
    Math.round((quota.remainingSandboxRuns / Math.max(1, quota.dailySandboxCap)) * 100)
  );

  const reportDates = Object.keys(dailyReports).sort().reverse();
  const activeReport =
    (selectedDate && dailyReports[selectedDate]) ||
    (reportDates[0] ? dailyReports[reportDates[0]] : undefined);

  const isRunning = schedulerState.status === 'running';
  const isPaused =
    schedulerState.status === 'paused' || schedulerState.status === 'quota_paused';

  return (
    <div className="space-y-6">
      {/* Control Header & State */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono">
              <span className={`font-semibold ${st.colorClass}`}>{st.label}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <ShieldCheck className="w-3.5 h-3.5" />
                Zero Paid Usage (allowPaidServices = false)
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
              Persistent Autonomous Cognition
            </h1>
            <p className="text-sm text-slate-600 max-w-3xl">
              Runs server-side independently of browser sessions: mines open-science questions, formulates and critiques hypotheses, executes isolated Python verification, links memories, and revisits failed experiments when new evidence arrives.
            </p>
          </div>

          <button
            type="button"
            onClick={() => runAction('refresh', onRefresh)}
            disabled={busyAction !== null}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[44px] text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-xl whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${busyAction === 'refresh' ? 'animate-spin' : ''}`}
            />
            Sync Server State
          </button>
        </div>

        {/* Status Message & Timestamps */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
          <div className="text-sm text-slate-800 font-medium">
            {schedulerState.lastMessage}
          </div>
          {schedulerState.lastError && (
            <div className="text-xs text-rose-700 font-mono break-words">
              Last error: {schedulerState.lastError}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono text-slate-500 tabular-nums">
            <span>Last Tick: {formatTimestamp(schedulerState.lastTickAt)}</span>
            <span>Next Scheduled Step: {formatTimestamp(schedulerState.nextTickAt)}</span>
            <span>Queued Server Priorities: {schedulerState.priorities.filter((p) => p.status === 'queued').length}</span>
          </div>
        </div>

        {/* Primary Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {!isRunning && !isPaused && (
            <button
              type="button"
              onClick={() =>
                runAction('start', () =>
                  onStart({
                    cycleIntervalSeconds: intervalSec,
                    maxCyclesPerRun: maxCycles,
                    dailyGeminiCap: geminiCap,
                    dailySandboxCap: sandboxCap,
                  })
                )
              }
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-xl whitespace-nowrap"
            >
              {busyAction === 'start' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              Start Autonomous Mode
            </button>
          )}

          {isPaused && (
            <button
              type="button"
              onClick={() => runAction('resume', onResume)}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-xl whitespace-nowrap"
            >
              {busyAction === 'resume' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              Resume From Checkpoint
            </button>
          )}

          {isRunning && (
            <button
              type="button"
              onClick={() => runAction('pause', onPause)}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 rounded-xl whitespace-nowrap"
            >
              {busyAction === 'pause' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Pause className="w-4 h-4" />
              )}
              Pause & Preserve Checkpoint
            </button>
          )}

          {(isRunning || isPaused) && (
            <button
              type="button"
              onClick={() => runAction('stop', onStop)}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-50 rounded-xl whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5" />
              Stop Scheduler
            </button>
          )}

          <button
            type="button"
            onClick={() => runAction('tick', () => onTriggerTick(true))}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-xl whitespace-nowrap"
          >
            {busyAction === 'tick' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FastForward className="w-4 h-4 text-[#0891B2]" />
            )}
            Run 1 Full Cycle Now
          </button>
        </div>

        {actionError && (
          <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
            {actionError}
          </div>
        )}
      </section>

      {/* Remaining Free API Quota Indicator + Scheduler Limits */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Remaining Free API Quota ({quota.date})
            </h2>
            <span className="text-xs font-mono text-slate-500">
              Daily UTC reset
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs font-mono mb-1 tabular-nums">
                <span className="text-slate-700">Gemini Free-Tier Calls Left Today</span>
                <span className="font-semibold text-slate-900">
                  {quota.remainingGeminiCalls} / {quota.dailyGeminiCap}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-lg overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    geminiPct > 25 ? 'bg-[#2563EB]' : 'bg-amber-600'
                  }`}
                  style={{ width: `${geminiPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-mono mb-1 tabular-nums">
                <span className="text-slate-700">Isolated Python Sandbox Runs Left</span>
                <span className="font-semibold text-slate-900">
                  {quota.remainingSandboxRuns} / {quota.dailySandboxCap}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-lg overflow-hidden">
                <div
                  className="h-full bg-[#0891B2] transition-all"
                  style={{ width: `${sandboxPct}%` }}
                />
              </div>
            </div>
          </div>

          {quota.cooldownUntil && (
            <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="font-mono tabular-nums">
                Upstream rate-limit cooldown active until {formatTimestamp(quota.cooldownUntil)}. Scheduler auto-paused cleanly with zero charges.
              </span>
            </div>
          )}
        </div>

        {/* Budget & Interval Configuration */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Free-Tier Execution Limits
            </h2>
            <button
              type="button"
              onClick={() =>
                runAction('config', () =>
                  onSaveConfig({
                    cycleIntervalSeconds: intervalSec,
                    maxCyclesPerRun: maxCycles,
                    dailyGeminiCap: geminiCap,
                    dailySandboxCap: sandboxCap,
                  })
                )
              }
              disabled={busyAction !== null}
              className="px-3 py-1.5 min-h-[36px] text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg"
            >
              Save Limits
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[11px] text-slate-500 block">
                Cycle Interval (sec, 15–3600)
              </span>
              <input
                type="number"
                min={15}
                max={3600}
                value={intervalSec}
                onChange={(e) => setIntervalSec(Number(e.target.value) || 45)}
                className="mt-1 w-full px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-500 block">
                Max Cycles/Run (0 = continuous)
              </span>
              <input
                type="number"
                min={0}
                max={50}
                value={maxCycles}
                onChange={(e) => setMaxCycles(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-500 block">
                Daily Gemini Call Cap (5–500)
              </span>
              <input
                type="number"
                min={5}
                max={500}
                value={geminiCap}
                onChange={(e) => setGeminiCap(Number(e.target.value) || 120)}
                className="mt-1 w-full px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-500 block">
                Daily Sandbox Cap (5–200)
              </span>
              <input
                type="number"
                min={5}
                max={200}
                value={sandboxCap}
                onChange={(e) => setSandboxCap(Number(e.target.value) || 60)}
                className="mt-1 w-full px-3 py-2 min-h-[40px] text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Lifetime Knowledge Counter */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Lifetime Knowledge Counter
          </h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            Updated {formatTimestamp(schedulerState.updatedAt)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-slate-50 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">Cycles Completed</div>
            <div className="text-xl font-mono font-semibold text-slate-900 mt-1 tabular-nums">
              {lifetimeStats.totalCyclesCompleted}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">Verified Discoveries</div>
            <div className="text-xl font-mono font-semibold text-emerald-700 mt-1 tabular-nums">
              {lifetimeStats.verifiedDiscoveries}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">Refuted Hypotheses</div>
            <div className="text-xl font-mono font-semibold text-rose-700 mt-1 tabular-nums">
              {lifetimeStats.refutedHypotheses}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">Sandbox Experiments</div>
            <div className="text-xl font-mono font-semibold text-slate-900 mt-1 tabular-nums">
              {lifetimeStats.experimentsExecuted}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">Memory Associations</div>
            <div className="text-xl font-mono font-semibold text-[#2563EB] mt-1 tabular-nums">
              {lifetimeStats.associationsLinked}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">Failed Revisits</div>
            <div className="text-xl font-mono font-semibold text-[#0891B2] mt-1 tabular-nums">
              {lifetimeStats.failedExperimentsRevisited}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">Questions Generated</div>
            <div className="text-xl font-mono font-semibold text-slate-900 mt-1 tabular-nums">
              {lifetimeStats.questionsGenerated}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">Lifetime Tokens</div>
            <div className="text-xl font-mono font-semibold text-slate-900 mt-1 tabular-nums">
              {lifetimeStats.totalTokens.toLocaleString()}
            </div>
          </div>
        </div>
      </section>

      {/* Persistent Checkpoint Status */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Active Disk Checkpoint
          </h2>
          <span className="text-xs font-mono text-slate-500">
            .genesis-brain-state/scheduler-state.json
          </span>
        </div>

        {activeCheckpoint ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-600 tabular-nums">
              <span className="text-slate-900 font-semibold">
                {activeCheckpoint.investigationId}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#2563EB] font-semibold uppercase">
                Stage: {activeCheckpoint.stage}
              </span>
              {activeCheckpoint.isRevisit && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#0891B2]">Failed-Experiment Revisit</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>Saved {formatTimestamp(activeCheckpoint.updatedAt)}</span>
            </div>

            <div className="text-sm font-medium text-slate-900">
              {activeCheckpoint.title || activeCheckpoint.question}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {CYCLE_ORDER.map((stage) => {
                const idx = CYCLE_ORDER.indexOf(stage);
                const curIdx = CYCLE_ORDER.indexOf(activeCheckpoint.stage);
                const isDone = idx < curIdx;
                const isCurrent = idx === curIdx;
                return (
                  <div
                    key={stage}
                    className={`px-2.5 py-2 rounded-lg text-center text-xs font-mono capitalize ${
                      isCurrent
                        ? 'bg-[#2563EB] text-white font-semibold'
                        : isDone
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {stage}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            No mid-cycle checkpoint active. Next autonomous tick will select a queued priority, revisit an inconclusive/failed experiment, or mine new questions.
          </p>
        )}
      </section>

      {/* Daily Discovery Report & Research Activity Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Discovery Report */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#2563EB]" />
              <h2 className="text-base font-semibold text-slate-900">
                Daily Discovery Report
              </h2>
            </div>

            {reportDates.length > 0 && (
              <select
                value={activeReport?.date || reportDates[0]}
                onChange={(e) => setSelectedDate(e.target.value)}
                aria-label="Select daily report date"
                className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg"
              >
                {reportDates.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            )}
          </div>

          {activeReport ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                <div className="bg-slate-50 rounded-xl p-2.5">
                  <div className="text-slate-500">Completed</div>
                  <div className="text-base font-semibold text-slate-900 mt-0.5">
                    {activeReport.investigationsCompleted}
                  </div>
                </div>
                <div className="bg-slate-50 rounded-xl p-2.5">
                  <div className="text-slate-500">Verified</div>
                  <div className="text-base font-semibold text-emerald-700 mt-0.5">
                    {activeReport.verifiedDiscoveries}
                  </div>
                </div>
                <div className="bg-slate-50 rounded-xl p-2.5">
                  <div className="text-slate-500">Refuted</div>
                  <div className="text-base font-semibold text-rose-700 mt-0.5">
                    {activeReport.refutedHypotheses}
                  </div>
                </div>
                <div className="bg-slate-50 rounded-xl p-2.5">
                  <div className="text-slate-500">Revisits</div>
                  <div className="text-base font-semibold text-[#0891B2] mt-0.5">
                    {activeReport.failedRevisits}
                  </div>
                </div>
                <div className="bg-slate-50 rounded-xl p-2.5">
                  <div className="text-slate-500">Memory Links</div>
                  <div className="text-base font-semibold text-slate-900 mt-0.5">
                    {activeReport.newAssociations}
                  </div>
                </div>
                <div className="bg-slate-50 rounded-xl p-2.5">
                  <div className="text-slate-500">Gemini / Python</div>
                  <div className="text-base font-semibold text-slate-900 mt-0.5">
                    {activeReport.geminiCallsUsed} / {activeReport.sandboxRunsUsed}
                  </div>
                </div>
              </div>

              {activeReport.highlights.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No completed background investigations recorded for {activeReport.date} yet.
                </p>
              ) : (
                <div className="space-y-3 divide-y divide-slate-100">
                  {activeReport.highlights.map((h) => (
                    <div key={h.investigationId} className="pt-3 first:pt-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
                        <span
                          className={`uppercase font-semibold ${
                            h.classification === 'verified'
                              ? 'text-emerald-700'
                              : h.classification === 'refuted'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {h.classification}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-slate-500">
                          {formatTimestamp(h.timestamp)}
                        </span>
                      </div>
                      <div className="text-sm font-medium text-slate-900">
                        {h.title}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {h.summary}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {onOpenDiscoveries && activeReport.highlights.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenDiscoveries}
                  className="text-xs font-medium text-[#2563EB] hover:underline"
                >
                  Inspect full evidence in Discovery Feed
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No daily reports yet.</p>
          )}
        </section>

        {/* Research Activity Timeline */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0891B2]" />
              <h2 className="text-base font-semibold text-slate-900">
                Research Activity Timeline
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {timeline.length} event(s)
            </span>
          </div>

          {timeline.length === 0 ? (
            <p className="text-xs text-slate-500">
              No server events logged yet. Start autonomous mode or run a tick to record live timestamps.
            </p>
          ) : (
            <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 pr-1">
              {timeline.map((item) => (
                <div key={item.id} className="py-2.5 first:pt-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span className="text-slate-500">
                      {formatTimestamp(item.timestamp)}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="uppercase text-slate-700 font-semibold">
                      {item.stage}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span
                      className={
                        item.outcome === 'ok'
                          ? 'text-emerald-700'
                          : item.outcome === 'warning'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                      }
                    >
                      {item.outcome}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900">
                    {item.action}
                  </div>
                  <div className="text-xs text-slate-600 leading-relaxed break-words">
                    {item.detail}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Hosting & Scale-to-Zero Architecture Note */}
      <section className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Server className="w-4 h-4 text-[#2563EB]" />
          Server Execution & Free-Tier Deployment Requirements
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          While the Node.js server is active, autonomous cycles execute continuously even when your browser is closed and your phone is off. Because serverless Cloud Run containers scale to zero after prolonged HTTP inactivity, 24/7 wake-ups across idle periods use the free scheduled endpoint{' '}
          <code className="font-mono text-slate-900">POST /api/scheduler/tick</code>{' '}
          protected by{' '}
          <code className="font-mono text-slate-900">SCHEDULER_CRON_SECRET</code>. Export the pre-configured{' '}
          <code className="font-mono text-slate-900">.github/workflows/genesis-autonomous-cycle.yml</code>{' '}
          cron via <strong>Export to GitHub</strong> (or add a free Google Cloud Scheduler job) so wake-up ticks never incur charges.
        </p>
      </section>
    </div>
  );
};
