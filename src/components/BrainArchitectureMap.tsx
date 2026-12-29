import React, { useState } from 'react';
import {
  ArrowRight,
  Brain,
  Cpu,
  Database,
  FlaskConical,
  Scale,
  Sparkles,
  Compass,
} from 'lucide-react';
import { normalizeEvidenceLabel } from '../types/genesis.ts';
import type {
  CycleStage,
  ExperimentRun,
  Investigation,
  ModuleId,
  ResearchPriority,
  ServerSchedulerState,
} from '../types/genesis.ts';

interface ModuleSpec {
  id: ModuleId;
  name: string;
  cortexAnalogue: string;
  cycleRole: CycleStage;
  summary: string;
  ioContract: string;
  targetView: 'laboratory' | 'discoveries' | 'intelligence' | 'experiments' | 'priorities' | 'cognitive' | 'proofs';
  actionLabel: string;
  x: number;
  y: number;
  icon: React.ComponentType<{ className?: string }>;
}

const MODULES: ModuleSpec[] = [
  {
    id: 'curiosity',
    name: 'Curiosity Engine',
    cortexAnalogue: 'Anterior Insula & Exploratory Drive',
    cycleRole: 'observe',
    summary:
      'Queries real open-science repositories and external datasets (DeFiLlama, Mempool.space, Hyperliquid, World Bank), strictly separating observed facts from unknowns and limitations.',
    ioContract: 'Input: Domain pair or dataset → Output: Grounded observations, facts vs. unknowns, citations',
    targetView: 'laboratory',
    actionLabel: 'Open Observation Lab',
    x: 200,
    y: 78,
    icon: Compass,
  },
  {
    id: 'reasoning',
    name: 'Reasoning Engine',
    cortexAnalogue: 'Dorsolateral Prefrontal Synthesis',
    cycleRole: 'hypothesize',
    summary:
      'Formulates falsifiable hypotheses alongside explicit null hypotheses, competing explanations, invariants, and anti-resurfacing memory checks.',
    ioContract: 'Input: Grounded observations → Output: Hypothesis, null baseline, equations, invariants',
    targetView: 'laboratory',
    actionLabel: 'Generate Hypothesis',
    x: 345,
    y: 168,
    icon: Brain,
  },
  {
    id: 'critic',
    name: 'Critic Engine',
    cortexAnalogue: 'Anterior Cingulate Error Detection',
    cycleRole: 'criticize',
    summary:
      'Adversarially audits candidate mechanisms across 8 blind specialist discovery agents for circular assumptions, prior-art overlap, financial invariants, and strict evidence classification.',
    ioContract: 'Input: Hypothesis → Output: Circularity risks, prior-art audit, falsification thresholds',
    targetView: 'discoveries',
    actionLabel: 'Review Verified Feed',
    x: 345,
    y: 322,
    icon: Scale,
  },
  {
    id: 'experiment',
    name: 'Experiment Engine',
    cortexAnalogue: 'Motor & Procedural Simulation Cortex',
    cycleRole: 'experiment',
    summary:
      'Compiles frozen experiment specs into Python 3, enforcing Unicode sanitization, AST anti-circularity audit, deterministic replay, and read-only GENESIS_DATASET binding.',
    ioContract: 'Input: Frozen spec + dataset hash → Output: Integrity audit, metrics, execution vs. verdict',
    targetView: 'experiments',
    actionLabel: 'Inspect Sandbox Logs',
    x: 200,
    y: 412,
    icon: FlaskConical,
  },
  {
    id: 'memory',
    name: 'Memory Engine',
    cortexAnalogue: 'Hippocampal & Neocortical Archive',
    cycleRole: 'remember',
    summary:
      'Preserves verified, synthetic, falsified, and invalid outcomes with append-only verdictHistory and blocks refuted mechanisms from resurfacing without new evidence.',
    ioContract: 'Input: Audited artifacts → Output: Persistent knowledge graph & anti-resurface guard',
    targetView: 'intelligence',
    actionLabel: 'Explore Intelligence & Ω Suite',
    x: 55,
    y: 322,
    icon: Database,
  },
  {
    id: 'executive',
    name: 'Executive Engine',
    cortexAnalogue: 'Orbitofrontal Triage & Planning',
    cycleRole: 'repeat',
    summary:
      'Synthesizes structured multi-dimensional confidence dashboards (no arbitrary % scores) and ranks follow-up empirical tests.',
    ioContract: 'Input: Open questions & contradictions → Output: Ranked priority queue',
    targetView: 'priorities',
    actionLabel: 'Open Priority Queue',
    x: 55,
    y: 168,
    icon: Cpu,
  },
];

const CONNECTIONS: Array<[ModuleId, ModuleId, string]> = [
  ['curiosity', 'reasoning', 'Observe → Hypothesize'],
  ['reasoning', 'critic', 'Hypothesize → Criticize'],
  ['critic', 'experiment', 'Criticize → Experiment'],
  ['experiment', 'memory', 'Verify → Remember'],
  ['memory', 'executive', 'Remember → Prioritize'],
  ['executive', 'curiosity', 'Repeat → Observe'],
  ['reasoning', 'memory', 'Assumptions link'],
  ['critic', 'executive', 'Refutation feedback'],
];

const CYCLE_STEPS: Array<{ stage: CycleStage; label: string; moduleId: ModuleId }> = [
  { stage: 'observe', label: 'Observe', moduleId: 'curiosity' },
  { stage: 'hypothesize', label: 'Hypothesize', moduleId: 'reasoning' },
  { stage: 'criticize', label: 'Criticize', moduleId: 'critic' },
  { stage: 'experiment', label: 'Experiment', moduleId: 'experiment' },
  { stage: 'verify', label: 'Verify', moduleId: 'critic' },
  { stage: 'remember', label: 'Remember', moduleId: 'memory' },
  { stage: 'repeat', label: 'Repeat', moduleId: 'executive' },
];

interface Props {
  investigations: Investigation[];
  experiments: ExperimentRun[];
  priorities: ResearchPriority[];
  activeCycleStage: CycleStage | null;
  serverScheduler?: ServerSchedulerState | null;
  onNavigate: (
    view: 'laboratory' | 'discoveries' | 'intelligence' | 'experiments' | 'priorities' | 'cognitive' | 'proofs'
  ) => void;
}

export const BrainArchitectureMap: React.FC<Props> = ({
  investigations,
  experiments,
  priorities,
  activeCycleStage,
  serverScheduler,
  onNavigate,
}) => {
  const [selectedId, setSelectedId] = useState<ModuleId>('curiosity');

  const selectedModule = MODULES.find((m) => m.id === selectedId) || MODULES[0];

  const verifiedCount = investigations.filter((i) => i.classification === 'verified').length;
  const untestedOrInconclusive = investigations.filter(
    (i) => i.classification === 'untested' || i.classification === 'inconclusive'
  ).length;
  const refutedCount = investigations.filter((i) => i.classification === 'refuted').length;
  const queuedCount = priorities.filter((p) => p.status === 'queued').length;

  const empiricalVerifiedCount = investigations.filter((i) => {
    const norm = normalizeEvidenceLabel(i.evidenceLabel);
    return norm === 'EXPERIMENTALLY_SUPPORTED' || norm === 'INDEPENDENTLY_REPRODUCED';
  }).length;
  const mathProofCount = investigations.filter((i) => {
    const norm = normalizeEvidenceLabel(i.evidenceLabel);
    return norm === 'FORMALLY_VERIFIED' || norm === 'CONDITIONALLY_PROVEN';
  }).length;
  const syntheticCount = investigations.filter((i) => {
    const norm = normalizeEvidenceLabel(i.evidenceLabel);
    return norm === 'MATHEMATICALLY_CONSISTENT_CANDIDATE' || norm === 'SPECULATIVE_HYPOTHESIS';
  }).length;
  const invalidOrFalsifiedCount = investigations.filter((i) => {
    const norm = normalizeEvidenceLabel(i.evidenceLabel);
    return (
      norm === 'FALSIFIED' ||
      norm === 'BLOCKED_BY_MISSING_EVIDENCE' ||
      norm === 'INCONCLUSIVE'
    );
  }).length;

  const getModuleStat = (id: ModuleId): string => {
    switch (id) {
      case 'curiosity':
        return `${investigations.reduce((acc, i) => acc + i.citations.length, 0)} real citations`;
      case 'reasoning':
        return `${investigations.length} hypotheses`;
      case 'critic':
        return `${refutedCount} refuted`;
      case 'experiment':
        return `${experiments.length} sandbox runs`;
      case 'memory':
        return `${investigations.length + experiments.length} stored records`;
      case 'executive':
        return `${queuedCount} queued inquiries`;
    }
  };

  return (
    <div className="space-y-6">
      {/* Research Cycle Bar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 text-balance">
              GENESIS BRAIN Ω · Cognitive Research Architecture
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Falsification-first autonomous scientific discovery with anti-circularity auditing and evidence separation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('laboratory')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            Start New Investigation
          </button>
        </div>

        {/* 7-Step Cycle Ribbon */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CYCLE_STEPS.map((step, index) => {
            const isActive =
              activeCycleStage === step.stage || selectedModule.cycleRole === step.stage;
            return (
              <React.Fragment key={step.stage}>
                <button
                  type="button"
                  onClick={() => setSelectedId(step.moduleId)}
                  className={`px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                    isActive
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {index + 1}. {step.label}
                </button>
                {index < CYCLE_STEPS.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </section>

      {/* Main 2-Column Interactive Neural Circuit + Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left/Center Neural Map */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Interconnected Module Topology
            </h2>
            <span className="text-xs font-mono text-slate-500">
              Tap any module to inspect
            </span>
          </div>

          <div className="relative w-full aspect-[4/4.2] max-h-[460px] mx-auto select-none">
            <svg
              viewBox="0 0 400 490"
              className="w-full h-full"
              role="img"
              aria-label="Interactive diagram of the six GENESIS BRAIN modules and their connections"
            >
              <defs>
                <marker
                  id="arrow-muted"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
                </marker>
                <marker
                  id="arrow-active"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
                </marker>
              </defs>

              {/* Outer cortical ring */}
              <circle
                cx="200"
                cy="245"
                r="172"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <circle
                cx="200"
                cy="245"
                r="66"
                fill="#F8FAFC"
                stroke="#CBD5E1"
                strokeWidth="1"
              />
              <text
                x="200"
                y="240"
                textAnchor="middle"
                className="fill-slate-900 text-[11px] font-semibold"
              >
                DISCOVERY
              </text>
              <text
                x="200"
                y="256"
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-mono"
              >
                7-STEP LOOP
              </text>

              {/* Synaptic Connections */}
              {CONNECTIONS.map(([fromId, toId], idx) => {
                const from = MODULES.find((m) => m.id === fromId)!;
                const to = MODULES.find((m) => m.id === toId)!;
                const isConnected = fromId === selectedId || toId === selectedId;
                const isCross = idx >= 6;
                const dx = to.x - from.x;
                const dy = to.y - from.y;
                const dist = Math.hypot(dx, dy) || 1;
                const pad = 34;
                const x1 = from.x + (dx / dist) * pad;
                const y1 = from.y + (dy / dist) * pad;
                const x2 = to.x - (dx / dist) * pad;
                const y2 = to.y - (dy / dist) * pad;

                return (
                  <line
                    key={`${fromId}-${toId}`}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={isConnected ? '#2563EB' : '#CBD5E1'}
                    strokeWidth={isConnected ? 2 : 1.25}
                    strokeDasharray={isCross ? '4 3' : undefined}
                    markerEnd={isConnected ? 'url(#arrow-active)' : 'url(#arrow-muted)'}
                    className="transition-opacity duration-200"
                    opacity={isConnected ? 1 : 0.7}
                  />
                );
              })}

              {/* Module Nodes */}
              {MODULES.map((mod) => {
                const isSelected = mod.id === selectedId;
                const isCycleActive = activeCycleStage === mod.cycleRole;
                return (
                  <g
                    key={mod.id}
                    transform={`translate(${mod.x}, ${mod.y})`}
                    onClick={() => setSelectedId(mod.id)}
                    className="cursor-pointer"
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedId(mod.id);
                      }
                    }}
                  >
                    <circle
                      r={isSelected ? 34 : 30}
                      fill={isSelected ? '#2563EB' : '#FFFFFF'}
                      stroke={
                        isCycleActive
                          ? '#0891B2'
                          : isSelected
                          ? '#1D4ED8'
                          : '#94A3B8'
                      }
                      strokeWidth={isSelected || isCycleActive ? 2.5 : 1.5}
                    />
                    <text
                      y="-2"
                      textAnchor="middle"
                      className={`text-[10px] font-semibold ${
                        isSelected ? 'fill-white' : 'fill-slate-900'
                      }`}
                    >
                      {mod.name.replace(' Engine', '')}
                    </text>
                    <text
                      y="11"
                      textAnchor="middle"
                      className={`text-[8px] font-mono uppercase ${
                        isSelected ? 'fill-blue-100' : 'fill-slate-500'
                      }`}
                    >
                      {mod.cycleRole}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Mobile/Touch Quick Module Selector Strip */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mt-3 pt-3 border-t border-slate-100">
            {MODULES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedId(m.id)}
                className={`px-2 py-2 min-h-[44px] rounded-lg text-xs font-medium transition-colors truncate ${
                  selectedId === m.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {m.name.replace(' Engine', '')}
              </button>
            ))}
          </div>
        </div>

        {/* Right Module Inspector */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-[#0891B2]">
                  {selectedModule.cortexAnalogue}
                </p>
                <h2 className="text-xl font-semibold text-slate-900 mt-1">
                  {selectedModule.name}
                </h2>
              </div>
              <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
                <selectedModule.icon className="w-5 h-5" />
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              {selectedModule.summary}
            </p>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
              <div className="text-xs font-medium text-slate-500">
                Signal Contract
              </div>
              <div className="text-xs font-mono text-slate-800 leading-relaxed">
                {selectedModule.ioContract}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="text-xs font-medium text-slate-500">
                Connected Modules
              </div>
              <div className="space-y-1.5">
                {CONNECTIONS.filter(
                  ([a, b]) => a === selectedId || b === selectedId
                ).map(([a, b, label]) => {
                  const peerId = a === selectedId ? b : a;
                  const peer = MODULES.find((m) => m.id === peerId)!;
                  return (
                    <button
                      key={`${a}-${b}`}
                      type="button"
                      onClick={() => setSelectedId(peerId)}
                      className="w-full flex items-center justify-between px-3 py-2 min-h-[44px] rounded-lg bg-slate-50 hover:bg-slate-100 text-left transition-colors"
                    >
                      <span className="text-xs font-medium text-slate-800">
                        {peer.name}
                      </span>
                      <span className="text-xs font-mono text-slate-500">
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <span className="text-xs font-mono text-slate-600 tabular-nums">
              {getModuleStat(selectedModule.id)}
            </span>
            <button
              type="button"
              onClick={() => onNavigate(selectedModule.targetView)}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              {selectedModule.actionLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 4-Column Epistemic Telemetry Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('discoveries')}
          className="bg-white border border-slate-200 rounded-2xl p-4 text-left hover:border-slate-300 transition-colors"
        >
          <div className="text-xs text-slate-500">Verified Discoveries</div>
          <div className="text-2xl font-mono font-semibold text-emerald-700 mt-1 tabular-nums">
            {verifiedCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Simulation & evidence linked
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('discoveries')}
          className="bg-white border border-slate-200 rounded-2xl p-4 text-left hover:border-slate-300 transition-colors"
        >
          <div className="text-xs text-slate-500">Untested / Inconclusive</div>
          <div className="text-2xl font-mono font-semibold text-amber-700 mt-1 tabular-nums">
            {untestedOrInconclusive}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Requires experimental proof
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('experiments')}
          className="bg-white border border-slate-200 rounded-2xl p-4 text-left hover:border-slate-300 transition-colors"
        >
          <div className="text-xs text-slate-500">Sandbox Experiments</div>
          <div className="text-2xl font-mono font-semibold text-slate-900 mt-1 tabular-nums">
            {experiments.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Isolated Python 3 executions
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('priorities')}
          className="bg-white border border-slate-200 rounded-2xl p-4 text-left hover:border-slate-300 transition-colors"
        >
          <div className="text-xs text-slate-500">Priority Queue</div>
          <div className="text-2xl font-mono font-semibold text-[#2563EB] mt-1 tabular-nums">
            {queuedCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Ranked by Executive Engine
          </div>
        </button>
      </section>

      {/* Ω Evidence Classification Telemetry */}
      <section className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-slate-600">
        <span className="font-semibold text-slate-800">
          Ω Evidence Taxonomy
        </span>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 tabular-nums">
          <span>
            Empirical Verified: <strong className="text-emerald-700">{empiricalVerifiedCount}</strong>
          </span>
          <span>
            Math Proof: <strong className="text-blue-700">{mathProofCount}</strong>
          </span>
          <span>
            Synthetic Simulation: <strong className="text-cyan-700">{syntheticCount}</strong>
          </span>
          <span>
            Falsified / Invalid: <strong className="text-rose-700">{invalidOrFalsifiedCount}</strong>
          </span>
        </div>
      </section>

      {/* Cognitive Research Lab & Multi-Model Intelligence Banner */}
      <section className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-blue-500/20 text-blue-200 border border-blue-400/30 rounded-md">
              Ω Cognitive Layer Active
            </span>
            <span className="text-xs text-slate-300">
              Recursive Decomposition · Multi-Model Consensus · Counterexample Lab
            </span>
          </div>
          <h3 className="text-base font-semibold text-white">
            Advanced Cognitive Research Upgrade
          </h3>
          <p className="text-xs text-slate-300 max-w-2xl">
            Explore 9-field canonical representations, adaptive branching proof search with Lean 4 bridges, blind multi-model peer audit, and the frozen 6-case research benchmark.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('cognitive')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 rounded-xl whitespace-nowrap shadow-sm transition-colors"
          >
            Launch Cognitive Lab
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {serverScheduler && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
              <span className="font-semibold text-slate-900 uppercase">
                Server Scheduler: {serverScheduler.status}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-slate-600">
                Lifetime Cycles: <strong className="text-slate-900">{serverScheduler.lifetimeStats.totalCyclesCompleted}</strong>
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-slate-600">
                Free Gemini Quota Left: <strong className="text-slate-900">{serverScheduler.quota.remainingGeminiCalls}/{serverScheduler.quota.dailyGeminiCap}</strong>
              </span>
            </div>
            <p className="text-xs text-slate-600">
              {serverScheduler.lastMessage}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('priorities')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl whitespace-nowrap shrink-0"
          >
            Open Autonomous Console
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}
    </div>
  );
};
