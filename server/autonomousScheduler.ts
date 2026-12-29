import fs from 'fs';
import path from 'path';
import { runSemanticLiteratureRetrieval } from './semanticRetrieval.ts';
import { runRigorousPythonExperiment } from './pythonIntegrity.ts';
import { runOriginalityAssessment } from './originalityEngine.ts';
import { buildFormalProofFromInvestigation } from './formalProofEngine.ts';
import {
  buildDiscoveryDependencyGraph,
  propagateDependencyInvalidation,
} from './dependencyGraphEngine.ts';
import { computeDiscoveryDashboard } from './discoveryDashboard.ts';
import { decomposeInvestigation } from './cognitiveDecompositionEngine.ts';
import { generateAlternativeRepresentations } from './mathematicalRepresentationEngine.ts';
import { advanceProofSearchTree, initializeProofSearchTree } from './adaptiveProofSearch.ts';
import { runAdversarialCounterexampleSuite } from './counterexampleLab.ts';
import { buildDefaultStrategyLedger, updateStrategyEffectiveness } from './strategyEvolution.ts';
import { exportToCollectivePacket } from './collectiveProtocol.ts';
import { createInitialAntiLoopState, detectCognitiveStuckness } from './cognitiveAntiLoop.ts';
import { DEFAULT_MODEL_ROLE_CONFIGS, executeBlindMultiModelEvaluation } from './multiModelOrchestrator.ts';
import {
  auditFinancialDiscovery,
  buildConfidenceBreakdown,
  checkMemoryAntiResurface,
  runAdversarialMultiAgent,
  runAutonomousExperimentRecovery,
} from './omegaReasoning.ts';
import {
  computeDiscoveryPriorityComposite,
  runCriticChallenge,
  runCuriosityObserve,
  runExperimentDesign,
  runReasoningHypothesize,
  runVerifyAndPrioritize,
} from './geminiEngines.ts';
import {
  discoverAssociations,
  mineAutonomousCuriosityQuestions,
} from './phase2Engines.ts';
import type {
  DailyDiscoveryReport,
  DiscoveryClassification,
  DiscoveryDependencyGraph,
  EvidenceLabel,
  ExperimentRun,
  ExternalSyncImportRecord,
  FormalProofWorkspace,
  IntegrityAuditReport,
  Investigation,
  KnowledgeSourceId,
  LabMode,
  RecoveryAttemptRecord,
  ResearchPriority,
  SandboxExecutionResult,
  SchedulerActivityItem,
  ServerCheckpoint,
  ServerSchedulerState,
  VerdictHistoryEntry,
  AdaptiveProofSearchTree,
  CognitiveDecomposition,
  CollectiveResearchPacket,
  CounterexampleSuite,
  ModelRoleConfig,
  StrategyEffectivenessRecord,
} from '../src/types/genesis.ts';
import { normalizeEvidenceLabel } from '../src/types/genesis.ts';

const STATE_DIR = path.resolve(process.cwd(), '.genesis-brain-state');
const STATE_FILE = path.join(STATE_DIR, 'scheduler-state.json');

const DEFAULT_SOURCES: KnowledgeSourceId[] = [
  'OpenAlex',
  'arXiv',
  'Crossref',
  'PubMed',
  'Wikidata',
  'NASA',
];

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function createEmptyReport(date: string): DailyDiscoveryReport {
  return {
    date,
    investigationsCompleted: 0,
    verifiedDiscoveries: 0,
    refutedHypotheses: 0,
    inconclusiveCount: 0,
    failedRevisits: 0,
    newAssociations: 0,
    questionsGenerated: 0,
    geminiCallsUsed: 0,
    sandboxRunsUsed: 0,
    highlights: [],
    updatedAt: new Date().toISOString(),
  };
}

function createInitialState(): ServerSchedulerState {
  const date = todayIsoDate();
  return {
    status: 'stopped',
    cycleIntervalSeconds: 45,
    maxCyclesPerRun: 0,
    cyclesCompletedInRun: 0,
    enabledSources: [...DEFAULT_SOURCES],
    lifetimeStats: {
      totalCyclesCompleted: 0,
      verifiedDiscoveries: 0,
      refutedHypotheses: 0,
      inconclusiveInvestigations: 0,
      experimentsExecuted: 0,
      associationsLinked: 0,
      failedExperimentsRevisited: 0,
      questionsGenerated: 0,
      totalTokens: 0,
    },
    activeCheckpoint: null,
    priorities: [],
    investigations: [],
    experiments: [],
    associations: [],
    proofWorkspaces: [],
    revisitedInvestigationIds: [],
    timeline: [],
    dailyReports: {
      [date]: createEmptyReport(date),
    },
    quota: {
      date,
      dailyGeminiCap: 120,
      geminiCallsToday: 0,
      remainingGeminiCalls: 120,
      dailySandboxCap: 60,
      sandboxRunsToday: 0,
      remainingSandboxRuns: 60,
      allowPaidServices: false,
    },
    lastMessage:
      'Autonomous scheduler ready. Start autonomous mode to run independent research cycles in the background.',
    allowPaidServices: false,
    strategyEffectivenessRecords: buildDefaultStrategyLedger(),
    modelRoleConfigs: [...DEFAULT_MODEL_ROLE_CONFIGS],
    updatedAt: new Date().toISOString(),
  };
}

class AutonomousSchedulerService {
  private state: ServerSchedulerState;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stepInFlight = false;
  private pauseRequested = false;
  private stopRequested = false;

  constructor() {
    this.state = this.loadState();
    this.rolloverQuotaDay();
  }

  private loadState(): ServerSchedulerState {
    try {
      if (fs.existsSync(STATE_FILE)) {
        const raw = fs.readFileSync(STATE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<ServerSchedulerState>;
        const base = createInitialState();
        const merged: ServerSchedulerState = {
          ...base,
          ...parsed,
          lifetimeStats: { ...base.lifetimeStats, ...(parsed.lifetimeStats || {}) },
          strategyEffectivenessRecords: {
            ...base.strategyEffectivenessRecords,
            ...(parsed.strategyEffectivenessRecords || {}),
          },
          modelRoleConfigs: parsed.modelRoleConfigs || base.modelRoleConfigs,
          quota: {
            ...base.quota,
            ...(parsed.quota || {}),
            allowPaidServices: false,
          },
          allowPaidServices: false,
        };
        return merged;
      }
    } catch {
      // Fall through to clean state if state file is absent or unreadable
    }
    return createInitialState();
  }

  private persistState(): void {
    try {
      if (!fs.existsSync(STATE_DIR)) {
        fs.mkdirSync(STATE_DIR, { recursive: true });
      }
      this.state.allowPaidServices = false;
      this.state.quota.allowPaidServices = false;
      this.state.updatedAt = new Date().toISOString();

      // Bound stored arrays so disk snapshot remains compact
      this.state.investigations = this.state.investigations.slice(0, 60);
      this.state.experiments = this.state.experiments.slice(0, 80);
      this.state.associations = this.state.associations.slice(0, 80);
      this.state.proofWorkspaces = (this.state.proofWorkspaces || []).slice(0, 60);
      this.state.priorities = this.state.priorities.slice(0, 60);
      this.state.timeline = this.state.timeline.slice(0, 100);

      const reportDates = Object.keys(this.state.dailyReports).sort().reverse();
      if (reportDates.length > 30) {
        const keep = new Set(reportDates.slice(0, 30));
        for (const k of reportDates) {
          if (!keep.has(k)) delete this.state.dailyReports[k];
        }
      }

      const tmpPath = `${STATE_FILE}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
      fs.renameSync(tmpPath, STATE_FILE);
    } catch (err) {
      console.error('Failed to persist scheduler state:', err);
    }
  }

  private rolloverQuotaDay(): void {
    const today = todayIsoDate();
    if (this.state.quota.date !== today) {
      this.state.quota.date = today;
      this.state.quota.geminiCallsToday = 0;
      this.state.quota.sandboxRunsToday = 0;
      this.state.quota.remainingGeminiCalls = this.state.quota.dailyGeminiCap;
      this.state.quota.remainingSandboxRuns = this.state.quota.dailySandboxCap;
      this.state.quota.cooldownUntil = undefined;
    } else {
      this.state.quota.remainingGeminiCalls = Math.max(
        0,
        this.state.quota.dailyGeminiCap - this.state.quota.geminiCallsToday
      );
      this.state.quota.remainingSandboxRuns = Math.max(
        0,
        this.state.quota.dailySandboxCap - this.state.quota.sandboxRunsToday
      );
    }
    if (!this.state.dailyReports[today]) {
      this.state.dailyReports[today] = createEmptyReport(today);
    }
  }

  private addTimeline(
    stage: string,
    action: string,
    detail: string,
    outcome: SchedulerActivityItem['outcome'],
    investigationId?: string
  ): void {
    const item: SchedulerActivityItem = {
      id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      stage,
      action,
      detail: detail.slice(0, 500),
      outcome,
      investigationId,
    };
    this.state.timeline = [item, ...this.state.timeline].slice(0, 100);
  }

  private recordGeminiUsage(tokens: number): void {
    this.rolloverQuotaDay();
    const today = this.state.quota.date;
    this.state.quota.geminiCallsToday += 1;
    this.state.quota.remainingGeminiCalls = Math.max(
      0,
      this.state.quota.dailyGeminiCap - this.state.quota.geminiCallsToday
    );
    this.state.lifetimeStats.totalTokens += Math.max(0, Math.trunc(tokens));
    const rep = this.state.dailyReports[today];
    rep.geminiCallsUsed += 1;
    rep.updatedAt = new Date().toISOString();
  }

  private recordSandboxUsage(): void {
    this.rolloverQuotaDay();
    const today = this.state.quota.date;
    this.state.quota.sandboxRunsToday += 1;
    this.state.quota.remainingSandboxRuns = Math.max(
      0,
      this.state.quota.dailySandboxCap - this.state.quota.sandboxRunsToday
    );
    this.state.lifetimeStats.experimentsExecuted += 1;
    const rep = this.state.dailyReports[today];
    rep.sandboxRunsUsed += 1;
    rep.updatedAt = new Date().toISOString();
  }

  private hasQuotaFor(geminiNeeded: number, sandboxNeeded: number): boolean {
    this.rolloverQuotaDay();
    if (this.state.quota.cooldownUntil) {
      if (Date.now() < new Date(this.state.quota.cooldownUntil).getTime()) {
        return false;
      }
      this.state.quota.cooldownUntil = undefined;
    }
    if (this.state.quota.remainingGeminiCalls < geminiNeeded) return false;
    if (this.state.quota.remainingSandboxRuns < sandboxNeeded) return false;
    return true;
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.state.nextTickAt = undefined;
  }

  private scheduleNext(delayMs: number): void {
    this.clearTimer();
    if (this.state.status !== 'running') return;
    this.state.nextTickAt = new Date(Date.now() + delayMs).toISOString();
    this.persistState();
    this.timer = setTimeout(() => {
      void this.executeNextStepLoop();
    }, delayMs);
  }

  public initOnBoot(): void {
    if (this.state.status === 'running') {
      const msg = this.state.activeCheckpoint
        ? `Server restarted; resuming checkpoint at stage "${this.state.activeCheckpoint.stage}".`
        : 'Server restarted; resuming autonomous research loop.';
      this.state.lastMessage = msg;
      this.addTimeline(
        'system',
        'Auto-Resumed After Restart',
        msg,
        'ok',
        this.state.activeCheckpoint?.investigationId
      );
      this.scheduleNext(1500);
    } else {
      this.persistState();
    }
  }

  public getState(): ServerSchedulerState {
    this.rolloverQuotaDay();
    return this.state;
  }

  public updateConfig(patch: {
    cycleIntervalSeconds?: number;
    maxCyclesPerRun?: number;
    dailyGeminiCap?: number;
    dailySandboxCap?: number;
    enabledSources?: KnowledgeSourceId[];
  }): ServerSchedulerState {
    if (typeof patch.cycleIntervalSeconds === 'number') {
      this.state.cycleIntervalSeconds = Math.min(
        3600,
        Math.max(15, Math.trunc(patch.cycleIntervalSeconds))
      );
    }
    if (typeof patch.maxCyclesPerRun === 'number') {
      this.state.maxCyclesPerRun = Math.min(
        50,
        Math.max(0, Math.trunc(patch.maxCyclesPerRun))
      );
    }
    if (typeof patch.dailyGeminiCap === 'number') {
      this.state.quota.dailyGeminiCap = Math.min(
        500,
        Math.max(5, Math.trunc(patch.dailyGeminiCap))
      );
    }
    if (typeof patch.dailySandboxCap === 'number') {
      this.state.quota.dailySandboxCap = Math.min(
        200,
        Math.max(5, Math.trunc(patch.dailySandboxCap))
      );
    }
    if (Array.isArray(patch.enabledSources) && patch.enabledSources.length > 0) {
      this.state.enabledSources = patch.enabledSources.slice(0, 8);
    }
    this.rolloverQuotaDay();
    this.persistState();
    return this.state;
  }

  public enqueuePriority(priority: ResearchPriority): ServerSchedulerState {
    const exists = this.state.priorities.some(
      (p) => p.question.toLowerCase() === priority.question.toLowerCase()
    );
    if (!exists) {
      this.state.priorities = [priority, ...this.state.priorities].slice(0, 60);
      this.addTimeline(
        'executive',
        'Queued Priority Investigation',
        priority.title,
        'ok'
      );
      this.persistState();
    }
    return this.state;
  }

  public getInvestigationById(id: string): Investigation | undefined {
    return this.state.investigations.find((inv) => inv.id === id);
  }

  public commitManualInvestigation(params: {
    investigation: Investigation;
    experiments?: ExperimentRun[];
    priorities?: ResearchPriority[];
  }): ServerSchedulerState {
    const inv = params.investigation;
    if (!this.state.investigations.some((existing) => existing.id === inv.id)) {
      this.state.investigations = [inv, ...this.state.investigations].slice(0, 60);
    }
    if (Array.isArray(params.experiments)) {
      for (const exp of params.experiments) {
        if (!this.state.experiments.some((e) => e.id === exp.id)) {
          this.state.experiments = [exp, ...this.state.experiments].slice(0, 80);
        }
      }
    }
    if (Array.isArray(params.priorities)) {
      for (const pri of params.priorities) {
        if (!this.state.priorities.some((p) => p.id === pri.id)) {
          this.state.priorities = [pri, ...this.state.priorities].slice(0, 60);
        }
      }
    }
    this.addTimeline(
      'remember',
      `Lab Investigation Committed (${inv.classification})`,
      `${inv.title} — ${inv.evidenceLabel || inv.classification}`,
      inv.classification === 'verified' ? 'ok' : 'warning',
      inv.id
    );
    this.persistState();
    return this.state;
  }

  public getProofWorkspaces(): FormalProofWorkspace[] {
    return this.state.proofWorkspaces || [];
  }

  public saveProofWorkspace(ws: FormalProofWorkspace): FormalProofWorkspace {
    const existing = this.state.proofWorkspaces || [];
    const idx = existing.findIndex((p) => p.id === ws.id);
    if (idx >= 0) {
      const updated = [...existing];
      updated[idx] = ws;
      this.state.proofWorkspaces = updated;
    } else {
      this.state.proofWorkspaces = [ws, ...existing].slice(0, 60);
    }
    if (ws.investigationId) {
      this.state.investigations = this.state.investigations.map((inv) =>
        inv.id === ws.investigationId ? { ...inv, formalProofWorkspace: ws } : inv
      );
    }
    this.persistState();
    return ws;
  }

  public recordExternalSyncImport(params: {
    investigationId: string;
    record: ExternalSyncImportRecord;
    classification: DiscoveryClassification;
    evidenceLabel: EvidenceLabel;
    reason: string;
  }): { updatedInvestigation?: Investigation; state: ServerSchedulerState } {
    const nowIso = new Date().toISOString();
    let updatedInv: Investigation | undefined;
    this.state.investigations = this.state.investigations.map((inv) => {
      if (inv.id !== params.investigationId) return inv;
      const historyEntry: VerdictHistoryEntry = {
        timestamp: nowIso,
        previousVerdict: inv.classification,
        previousEvidenceLabel: inv.evidenceLabel,
        newVerdict: params.classification,
        newEvidenceLabel: normalizeEvidenceLabel(params.evidenceLabel),
        reason: params.reason.slice(0, 450),
        auditor: 'GENESIS Ω External Research Sync',
      };
      const next: Investigation = {
        ...inv,
        classification: params.classification,
        evidenceLabel: params.evidenceLabel,
        externalSyncImports: [...(inv.externalSyncImports || []), params.record].slice(-12),
        verdictHistory: [...(inv.verdictHistory || []), historyEntry],
        updatedAt: nowIso,
      };
      next.dependencyGraph = buildDiscoveryDependencyGraph(next, this.state.investigations);
      next.discoveryDashboard = computeDiscoveryDashboard({
        question: next.question,
        domains: next.domains,
        evidenceLabel: next.evidenceLabel,
        integrityReport: next.integrityReport,
        mathIntegrity: next.mathIntegrity,
        formalProofWorkspace: next.formalProofWorkspace,
        originalityReport: next.originalityReport,
        agentResolution: next.agentResolution,
        criticReport: next.criticReport,
      });
      updatedInv = next;
      return next;
    });
    this.addTimeline(
      'sync',
      `External Sync (${params.record.sourcePlatform}: ${params.record.independentAuditVerdict})`,
      params.reason.slice(0, 200),
      params.record.acceptedConclusion ? 'ok' : 'warning',
      params.investigationId
    );
    this.persistState();
    return { updatedInvestigation: updatedInv, state: this.state };
  }

  public applyDependencyInvalidation(params: {
    graph: DiscoveryDependencyGraph;
    triggerNodeId: string;
    reason: string;
  }) {
    const res = propagateDependencyInvalidation({
      graph: params.graph,
      triggerNodeId: params.triggerNodeId,
      reason: params.reason,
      allInvestigations: this.state.investigations,
    });
    this.state.investigations = res.updatedInvestigations.map((inv) =>
      inv.id === res.graph.investigationId ? { ...inv, dependencyGraph: res.graph } : inv
    );
    this.addTimeline(
      'dependency',
      `Dependency Invalidation Cascade (${res.invalidatedNodeIds.length} node(s))`,
      params.reason.slice(0, 200),
      'warning',
      res.graph.investigationId
    );
    this.persistState();
    return res;
  }

  public recordExternalBridgeImport(params: {
    investigationId: string;
    packageId?: string;
    experimentRun: ExperimentRun;
    integrityReport: IntegrityAuditReport;
    verdict: EvidenceLabel;
    classification: DiscoveryClassification;
    reason: string;
    runtime: string;
  }): { updatedInvestigation?: Investigation; state: ServerSchedulerState } {
    const nowIso = new Date().toISOString();
    this.state.experiments = [params.experimentRun, ...this.state.experiments].slice(0, 80);

    let updatedInv: Investigation | undefined;
    this.state.investigations = this.state.investigations.map((inv) => {
      if (inv.id !== params.investigationId) return inv;
      const historyEntry: VerdictHistoryEntry = {
        timestamp: nowIso,
        previousVerdict: inv.classification,
        previousEvidenceLabel: inv.evidenceLabel,
        newVerdict: params.classification,
        newEvidenceLabel: normalizeEvidenceLabel(params.verdict),
        reason: params.reason.slice(0, 450),
        auditor: 'GENESIS Ω External Research Bridge',
      };
      const next: Investigation = {
        ...inv,
        classification: params.classification,
        evidenceLabel: params.verdict,
        integrityReport: params.integrityReport,
        experimentIds: [...inv.experimentIds, params.experimentRun.id],
        verdictHistory: [...(inv.verdictHistory || []), historyEntry],
        externalBridgeImports: [
          ...(inv.externalBridgeImports || []),
          {
            importedAt: nowIso,
            experimentId: params.experimentRun.id,
            packageId: params.packageId,
            runtime: params.runtime,
            verdict: params.verdict,
          },
        ],
        updatedAt: nowIso,
      };
      updatedInv = next;
      return next;
    });

    this.addTimeline(
      'bridge',
      `External Bridge Import (${params.verdict})`,
      `${params.experimentRun.title} — ${params.reason.slice(0, 180)}`,
      params.integrityReport.passed ? 'ok' : 'warning',
      params.investigationId
    );
    this.persistState();
    return { updatedInvestigation: updatedInv, state: this.state };
  }

  public start(config?: {
    cycleIntervalSeconds?: number;
    maxCyclesPerRun?: number;
    dailyGeminiCap?: number;
    dailySandboxCap?: number;
  }): ServerSchedulerState {
    if (config) this.updateConfig(config);
    this.rolloverQuotaDay();
    this.state.quota.cooldownUntil = undefined;

    if (!this.hasQuotaFor(1, 0)) {
      this.state.status = 'quota_paused';
      this.state.lastMessage =
        'Cannot start: daily free-tier Gemini call cap reached.';
      this.persistState();
      return this.state;
    }

    this.pauseRequested = false;
    this.stopRequested = false;
    this.state.status = 'running';
    if (!this.state.activeCheckpoint) {
      this.state.cyclesCompletedInRun = 0;
    }
    this.state.lastError = undefined;
    this.state.lastMessage = this.state.activeCheckpoint
      ? `Resumed autonomous loop from checkpoint stage "${this.state.activeCheckpoint.stage}".`
      : 'Autonomous cognition started. Running independently on server.';
    this.addTimeline(
      'control',
      'Autonomous Mode Started',
      this.state.lastMessage,
      'ok',
      this.state.activeCheckpoint?.investigationId
    );
    this.scheduleNext(300);
    return this.state;
  }

  public pause(): ServerSchedulerState {
    this.pauseRequested = true;
    this.clearTimer();
    this.state.status = 'paused';
    this.state.lastMessage = this.stepInFlight
      ? 'Pausing cleanly after current step completes (checkpoint preserved)...'
      : `Paused with checkpoint preserved (${
          this.state.activeCheckpoint?.stage || 'between cycles'
        }).`;
    this.addTimeline(
      'control',
      'Autonomous Mode Paused',
      this.state.lastMessage,
      'warning',
      this.state.activeCheckpoint?.investigationId
    );
    this.persistState();
    return this.state;
  }

  public resume(): ServerSchedulerState {
    return this.start();
  }

  public stop(): ServerSchedulerState {
    this.stopRequested = true;
    this.pauseRequested = true;
    this.clearTimer();
    this.state.status = 'stopped';
    this.state.lastMessage = this.stepInFlight
      ? 'Stopping after active step completes...'
      : 'Autonomous cognition stopped. History and reports remain persisted.';
    this.addTimeline('control', 'Autonomous Mode Stopped', this.state.lastMessage, 'warning');
    this.persistState();
    return this.state;
  }

  public async runTick(
    completeOneFullCycle = false,
    force = false
  ): Promise<{
    executedSteps: number;
    skippedReason?: string;
    state: ServerSchedulerState;
  }> {
    if (this.stepInFlight) {
      return {
        executedSteps: 0,
        skippedReason: 'A research step is already executing.',
        state: this.state,
      };
    }
    this.rolloverQuotaDay();

    if (!force && (this.state.status === 'paused' || this.state.status === 'stopped')) {
      return {
        executedSteps: 0,
        skippedReason: `Scheduler is currently ${this.state.status}. Use Start/Resume or force=true.`,
        state: this.state,
      };
    }

    if (!this.hasQuotaFor(1, 0)) {
      this.state.status = 'quota_paused';
      this.state.lastMessage =
        'Tick skipped: daily free-tier cap or rate-limit cooldown reached.';
      this.persistState();
      return {
        executedSteps: 0,
        skippedReason: this.state.lastMessage,
        state: this.state,
      };
    }

    if (this.state.status === 'quota_paused') {
      this.state.status = 'running';
      this.addTimeline(
        'quota',
        'Auto-Recovered After Quota Cooldown',
        'Free-tier quota/cooldown window cleared; resuming autonomous tick.',
        'ok'
      );
    }

    let executedSteps = 0;
    if (!completeOneFullCycle) {
      const ok = await this.executeSingleStep();
      return { executedSteps: ok ? 1 : 0, state: this.state };
    }

    // Complete up to 7 stages for one full research cycle (used by external cron / verification)
    const startCycles = this.state.lifetimeStats.totalCyclesCompleted;
    for (let i = 0; i < 7; i++) {
      if (!this.hasQuotaFor(1, 0)) break;
      const ok = await this.executeSingleStep();
      if (!ok) break;
      executedSteps += 1;
      if (this.state.lifetimeStats.totalCyclesCompleted > startCycles) {
        break;
      }
    }
    return { executedSteps, state: this.state };
  }

  private async executeNextStepLoop(): Promise<void> {
    if (this.state.status !== 'running') return;
    await this.executeSingleStep();
    if (this.state.status !== 'running') return;

    const delayMs = this.state.activeCheckpoint
      ? 1200
      : this.state.cycleIntervalSeconds * 1000;
    this.scheduleNext(delayMs);
  }

  private async selectOrGenerateCheckpoint(): Promise<ServerCheckpoint | null> {
    // 1. Check for failed or inconclusive experiments worth revisiting with new evidence
    const candidateRevisit = this.state.investigations.find((inv) => {
      if (this.state.revisitedInvestigationIds.includes(inv.id)) return false;
      if (inv.classification === 'refuted' || inv.classification === 'inconclusive') {
        return true;
      }
      return inv.experimentIds.some((eid) => {
        const exp = this.state.experiments.find((e) => e.id === eid);
        return exp && exp.status !== 'passed';
      });
    });

    if (
      candidateRevisit &&
      (this.state.lifetimeStats.totalCyclesCompleted % 3 === 2 ||
        this.state.priorities.every((p) => p.status !== 'queued'))
    ) {
      const lit = await runSemanticLiteratureRetrieval({
        question: candidateRevisit.question,
        domains: candidateRevisit.domains,
        enabledSources: this.state.enabledSources,
        useGeminiRefinement: false,
      });
      const oldIds = new Set(candidateRevisit.citations.map((c) => c.id));
      const newCites = lit.citations.filter((c) => !oldIds.has(c.id));
      if (newCites.length > 0 || this.state.investigations.length > 1) {
        this.state.revisitedInvestigationIds.push(candidateRevisit.id);
        const invId = `inv_${Date.now()}`;
        const cp: ServerCheckpoint = {
          investigationId: invId,
          stage: 'observe',
          question: `Revisit unresolved hypothesis with new evidence (${newCites.length} new citations) and stricter null baselines: ${candidateRevisit.question}`,
          domains: candidateRevisit.domains,
          isRevisit: true,
          revisitTargetId: candidateRevisit.id,
          startedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        this.addTimeline(
          'revisit',
          'Selected Failed/Inconclusive Experiment for Revisit',
          `Re-evaluating "${candidateRevisit.title}" (${newCites.length} newly discovered citations).`,
          'ok',
          invId
        );
        return cp;
      }
    }

    // 2. Pick highest-priority queued investigation
    const queued = this.state.priorities
      .filter((p) => p.status === 'queued')
      .sort((a, b) => b.compositePriority - a.compositePriority);

    if (queued.length > 0) {
      const top = queued[0];
      this.state.priorities = this.state.priorities.map((p) =>
        p.id === top.id
          ? { ...p, status: 'running', updatedAt: new Date().toISOString() }
          : p
      );
      const invId = `inv_${Date.now()}`;
      this.addTimeline(
        'executive',
        'Selected Promising Investigation',
        `Score ${top.compositePriority}/100: ${top.title}`,
        'ok',
        invId
      );
      return {
        investigationId: invId,
        priorityId: top.id,
        stage: 'observe',
        question: top.question,
        domains: top.domains,
        isRevisit: false,
        startedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }

    // 3. Independently generate new computationally testable research questions
    if (!this.hasQuotaFor(1, 0)) {
      this.state.status = 'quota_paused';
      this.state.lastMessage =
        'Daily free Gemini quota exhausted before generating new questions.';
      return null;
    }

    const mined = await mineAutonomousCuriosityQuestions(
      'server_autonomous',
      this.state.investigations,
      this.state.enabledSources
    );
    this.recordGeminiUsage(mined.tokensUsed);

    const today = this.state.quota.date;
    this.state.lifetimeStats.questionsGenerated += mined.priorities.length;
    this.state.dailyReports[today].questionsGenerated += mined.priorities.length;

    const top = [...mined.priorities].sort(
      (a, b) => b.compositePriority - a.compositePriority
    )[0];

    const stored = mined.priorities.map((q) =>
      top && q.id === top.id ? { ...q, status: 'running' as const } : q
    );
    this.state.priorities = [...stored, ...this.state.priorities].slice(0, 60);

    this.addTimeline(
      'curiosity',
      'Independently Generated Research Questions',
      `Synthesized ${mined.priorities.length} testable question(s) from ${mined.sourcesQueried} open-science sources.`,
      'ok'
    );

    if (!top) return null;
    const invId = `inv_${Date.now()}`;
    return {
      investigationId: invId,
      priorityId: top.id,
      stage: 'observe',
      question: top.question,
      domains: top.domains,
      isRevisit: false,
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private async executeSingleStep(): Promise<boolean> {
    if (this.stepInFlight) return false;
    this.stepInFlight = true;
    this.state.lastTickAt = new Date().toISOString();

    try {
      this.rolloverQuotaDay();
      if (this.stopRequested) {
        this.state.status = 'stopped';
        this.persistState();
        return false;
      }
      if (this.pauseRequested) {
        this.state.status = 'paused';
        this.persistState();
        return false;
      }

      if (!this.state.activeCheckpoint) {
        if (!this.hasQuotaFor(1, 0)) {
          this.state.status = 'quota_paused';
          this.state.lastMessage =
            'Auto-paused: free-tier daily quota exhausted or cooldown active.';
          this.addTimeline('quota', 'Free Quota Exhausted', this.state.lastMessage, 'warning');
          this.persistState();
          return false;
        }
        const cp = await this.selectOrGenerateCheckpoint();
        if (!cp) {
          this.persistState();
          return false;
        }
        this.state.activeCheckpoint = cp;
        this.state.lastMessage = `Checkpoint created at "observe" for ${cp.investigationId}.`;
        this.persistState();
        return true;
      }

      const cp = this.state.activeCheckpoint;
      const stage = cp.stage;

      if (stage === 'observe') {
        if (!this.hasQuotaFor(1, 0)) {
          this.state.status = 'quota_paused';
          this.state.lastMessage = 'Auto-paused at "observe" due to free-tier cap.';
          this.persistState();
          return false;
        }
        const detectedFinMode: LabMode =
          cp.labMode ||
          (/(defi|flash|collateral|liquidity|mev|hyperliquid|vault|arbitrage|lending|yield|financial)/i.test(
            cp.question
          )
            ? 'financial_discovery'
            : 'general');
        cp.labMode = detectedFinMode;

        const lit = await runSemanticLiteratureRetrieval({
          question: cp.question,
          domains: cp.domains,
          enabledSources: this.state.enabledSources,
          useGeminiRefinement: true,
        });
        const obs = await runCuriosityObserve(
          cp.question,
          cp.domains,
          lit.citations,
          cp.datasetProvenance || [],
          detectedFinMode
        );
        this.recordGeminiUsage(obs.usage.tokens);

        cp.title = obs.title;
        cp.observationSummary = obs.observationSummary;
        cp.observationBreakdown = obs.observationBreakdown;
        cp.citations = lit.citations;
        cp.semanticRetrieval = lit.report;
        if (obs.detectedDomains.length > 0) {
          cp.domains = obs.detectedDomains;
        }
        cp.stage = 'hypothesize';
        cp.updatedAt = new Date().toISOString();
        this.state.lastMessage = `Observed ${lit.citations.length} relevant record(s) (${lit.report.rejectedTangential.length} tangential filtered; status: ${lit.report.retrievalStatus}); checkpoint saved at "hypothesize".`;
        this.addTimeline(
          'observe',
          'Semantic Literature & Data Observation',
          `Accepted ${lit.citations.length} relevant citations, rejected ${lit.report.rejectedTangential.length} tangential (${lit.report.retrievalStatus}) for "${cp.title}".`,
          lit.report.retrievalStatus === 'complete' ? 'ok' : 'warning',
          cp.investigationId
        );
      } else if (stage === 'hypothesize') {
        if (!this.hasQuotaFor(1, 0)) {
          this.state.status = 'quota_paused';
          this.state.lastMessage = 'Auto-paused at "hypothesize" due to free-tier cap.';
          this.persistState();
          return false;
        }
        const res = await runReasoningHypothesize(
          cp.question,
          cp.observationSummary || '',
          cp.citations || [],
          undefined,
          cp.datasetProvenance || [],
          cp.labMode || 'general'
        );
        this.recordGeminiUsage(res.usage.tokens);

        const antiResurface = checkMemoryAntiResurface(
          cp.question,
          res.hypothesis.statement,
          this.state.investigations,
          cp.citations || [],
          cp.datasetProvenance || []
        );
        if (antiResurface.blocked) {
          this.addTimeline(
            'memory',
            'Blocked Resurfacing of Rejected Mechanism',
            antiResurface.warning || 'Duplicate falsified mechanism blocked.',
            'warning',
            cp.investigationId
          );
          this.state.activeCheckpoint = null;
          this.state.lastMessage =
            antiResurface.warning ||
            'Skipped duplicate rejected hypothesis without new evidence.';
          this.persistState();
          return true;
        }

        cp.hypothesis = res.hypothesis;
        cp.preservedHypothesis = res.preservedHypothesis;
        cp.mathIntegrity = res.mathIntegrity;
        cp.stage = 'criticize';
        cp.updatedAt = new Date().toISOString();
        this.state.lastMessage = `Hypothesis formulated (${res.preservedHypothesis.preservationStatus}; math: ${res.mathIntegrity.passed ? 'consistent' : 'issues flagged'}); checkpoint saved at "criticize".`;
        this.addTimeline(
          'hypothesize',
          `Generated Hypothesis (${res.preservedHypothesis.preservationStatus})`,
          `${res.hypothesis.statement.slice(0, 150)} | Math integrity: ${res.mathIntegrity.passed ? 'passed' : res.mathIntegrity.summary.slice(0, 80)}`,
          res.mathIntegrity.passed ? 'ok' : 'warning',
          cp.investigationId
        );
      } else if (stage === 'criticize') {
        if (!this.hasQuotaFor(1, 0)) {
          this.state.status = 'quota_paused';
          this.state.lastMessage = 'Auto-paused at "criticize" due to free-tier cap.';
          this.persistState();
          return false;
        }
        const res = await runCriticChallenge(cp.question, cp.hypothesis!);
        this.recordGeminiUsage(res.usage.tokens);
        cp.criticReport = res.criticReport;
        cp.stage = 'experiment';
        cp.updatedAt = new Date().toISOString();
        this.state.lastMessage = `Critic severity ${res.criticReport.severityScore}/100; checkpoint saved at "experiment".`;
        this.addTimeline(
          'criticize',
          'Adversarial Critic Challenge',
          `Severity ${res.criticReport.severityScore}/100 — ${res.criticReport.falsificationCriteria.slice(0, 160)}`,
          'ok',
          cp.investigationId
        );
      } else if (stage === 'experiment') {
        if (!this.hasQuotaFor(1, 1)) {
          this.state.status = 'quota_paused';
          this.state.lastMessage = 'Auto-paused at "experiment" due to free-tier cap.';
          this.persistState();
          return false;
        }
        const design = await runExperimentDesign(
          cp.question,
          cp.hypothesis!,
          cp.criticReport!,
          cp.datasetProvenance || [],
          cp.labMode || 'general'
        );
        if (design.usage.tokens > 0) {
          this.recordGeminiUsage(design.usage.tokens);
        }

        cp.capabilityReport = design.capabilityReport;
        cp.expTitle = design.title;
        cp.frozenSpec = design.frozenSpec;

        if (design.requiresExternalExecution) {
          const blockedIntegrity: IntegrityAuditReport = {
            executionStatus: 'blocked',
            scientificVerdict: 'BLOCKED_BY_MISSING_EVIDENCE',
            unicodeArtifactsDetected: [],
            astSyntaxValid: true,
            circularityFlags: [],
            usesExternalDataset: (cp.datasetProvenance || []).length > 0,
            usesRandomSimulation: false,
            repairAttempts: [],
            perturbationCheck: {
              ran: false,
              passed: false,
              summary: 'Skipped: requires external execution outside sandbox.',
            },
            negativeControlCheck: {
              ran: false,
              passed: false,
              summary: 'Skipped: requires external execution outside sandbox.',
            },
            independentCalculationAudit: {
              ran: false,
              matchesReported: false,
              summary: 'No synthetic simulation substituted for missing external libraries/datasets.',
            },
            passed: false,
            summary: `BLOCKED_BY_MISSING_EVIDENCE (${design.capabilityReport.category}): ${design.capabilityReport.rationale}`,
          };
          const blockedSandbox: SandboxExecutionResult = {
            exitCode: 1,
            timedOut: false,
            durationMs: 0,
            stdout: '',
            stderr: `BLOCKED_BY_MISSING_EVIDENCE: ${design.capabilityReport.missingCapabilities.join('; ')}`,
            parsedMetrics: {},
            status: 'blocked',
            resourceLimits: {
              timeoutMs: 0,
              memoryMb: 0,
              maxOutputBytes: 0,
              networkDisabled: true,
              allowedModules: [],
            },
            integrityReport: blockedIntegrity,
          };
          cp.pythonCode = '';
          cp.sandboxResult = blockedSandbox;
          cp.stage = 'verify';
          cp.updatedAt = new Date().toISOString();
          this.state.lastMessage = `Capability gate triggered BLOCKED_BY_MISSING_EVIDENCE (${design.capabilityReport.category}); export External Research Package instead of faking simulation.`;
          this.addTimeline(
            'experiment',
            `Capability Gate: BLOCKED (${design.capabilityReport.category})`,
            design.capabilityReport.rationale.slice(0, 200),
            'warning',
            cp.investigationId
          );
        } else {
          const rigorous = await runRigorousPythonExperiment(design.code, {
            labMode: cp.labMode || 'general',
            datasetProvenance: cp.datasetProvenance || [],
            frozenSpec: design.frozenSpec,
            allowGeminiSyntaxRepair: true,
            verifyReproducibility: true,
          });
          this.recordSandboxUsage();

          let finalCode = rigorous.finalCode;
          let finalSandbox = rigorous.sandboxResult;
          const recoveryAttempts: RecoveryAttemptRecord[] = [...(cp.recoveryAttempts || [])];

          if (
            !rigorous.integrityReport.passed &&
            rigorous.sandboxResult.status !== 'blocked' &&
            this.hasQuotaFor(1, 1)
          ) {
            const invalidId = `exp_inv_${Date.now()}`;
            const rec = await runAutonomousExperimentRecovery({
              question: cp.question,
              hypothesis: cp.hypothesis!,
              criticReport: cp.criticReport!,
              failedExperimentId: invalidId,
              failedCode: rigorous.finalCode,
              failedIntegrity: rigorous.integrityReport,
              frozenSpec: design.frozenSpec,
              labMode: cp.labMode || 'general',
              datasets: cp.datasetProvenance || [],
            });
            if (rec.tokensUsed > 0) this.recordGeminiUsage(rec.tokensUsed);
            recoveryAttempts.push(rec.recoveryRecord);

            if (rec.replacement) {
              this.recordSandboxUsage();
              // Preserve the original invalid run intact in experiments history
              const preservedInvalidRun: ExperimentRun = {
                id: invalidId,
                ownerId: 'server_autonomous',
                investigationId: cp.investigationId,
                title: `${design.title} (Original Invalid Run Preserved)`,
                language: 'python3',
                code: rigorous.finalCode,
                resourceLimits: rigorous.sandboxResult.resourceLimits,
                exitCode: rigorous.sandboxResult.exitCode,
                timedOut: rigorous.sandboxResult.timedOut,
                durationMs: rigorous.sandboxResult.durationMs,
                stdout: rigorous.sandboxResult.stdout,
                stderr: rigorous.sandboxResult.stderr,
                parsedMetrics: rigorous.sandboxResult.parsedMetrics,
                status: rigorous.sandboxResult.status,
                evidenceLabel: rigorous.integrityReport.scientificVerdict,
                integrityReport: rigorous.integrityReport,
                frozenSpec: design.frozenSpec,
                createdAt: new Date().toISOString(),
              };
              this.state.experiments = [preservedInvalidRun, ...this.state.experiments].slice(0, 80);
              finalCode = rec.replacement.code;
              finalSandbox = rec.replacement.sandboxResult;
              this.addTimeline(
                'recovery',
                `Autonomous Recovery (${rec.recoveryRecord.outcome})`,
                rec.recoveryRecord.failureDiagnosis.slice(0, 180),
                rec.recoveryRecord.outcome === 'recovered' ? 'ok' : 'warning',
                cp.investigationId
              );
            }
          }

          cp.recoveryAttempts = recoveryAttempts;
          cp.pythonCode = finalCode;
          cp.sandboxResult = finalSandbox;
          cp.stage = 'verify';
          cp.updatedAt = new Date().toISOString();
          const activeVerdict = finalSandbox.integrityReport?.scientificVerdict || rigorous.integrityReport.scientificVerdict;
          this.state.lastMessage = `Sandbox ${finalSandbox.status} -> ${activeVerdict}; checkpoint saved at "verify".`;
          this.addTimeline(
            'experiment',
            `Rigorous Python Audit (${activeVerdict})`,
            `${design.title} — ${(finalSandbox.integrityReport || rigorous.integrityReport).summary.slice(0, 180)}`,
            (finalSandbox.integrityReport || rigorous.integrityReport).passed ? 'ok' : 'warning',
            cp.investigationId
          );
        }
      } else if (stage === 'verify') {
        if (!this.hasQuotaFor(1, 0)) {
          this.state.status = 'quota_paused';
          this.state.lastMessage = 'Auto-paused at "verify" due to free-tier cap.';
          this.persistState();
          return false;
        }
        const integrityReport = cp.sandboxResult!.integrityReport!;
        const origRes = await runOriginalityAssessment(
          cp.question,
          cp.hypothesis!,
          cp.citations || []
        );
        const res = await runVerifyAndPrioritize(
          cp.question,
          cp.domains,
          cp.citations || [],
          cp.hypothesis!,
          cp.criticReport!,
          cp.sandboxResult!,
          integrityReport,
          {
            capabilityReport: cp.capabilityReport,
            originalityReport: origRes.report,
          }
        );
        this.recordGeminiUsage(res.usage.tokens + origRes.tokensUsed);

        const finAudit =
          cp.labMode === 'financial_discovery'
            ? auditFinancialDiscovery({
                question: cp.question,
                hypothesis: cp.hypothesis!,
                pythonCode: cp.pythonCode || '',
                sandboxResult: cp.sandboxResult!,
              })
            : undefined;

        const agentRes = await runAdversarialMultiAgent({
          question: cp.question,
          domains: cp.domains,
          hypothesis: cp.hypothesis!,
          criticReport: cp.criticReport!,
          sandboxResult: cp.sandboxResult!,
          integrityReport,
          originalityReport: origRes.report,
          citations: cp.citations || [],
          datasets: cp.datasetProvenance || [],
          mathIntegrity: cp.mathIntegrity,
          financialAudit: finAudit,
          labMode: cp.labMode || 'general',
        });
        this.recordGeminiUsage(agentRes.tokensUsed);

        const followUpStrings = res.followUpQuestions.map((f) => f.question);
        const confidenceBreakdown = buildConfidenceBreakdown({
          citations: cp.citations || [],
          datasets: cp.datasetProvenance || [],
          integrityReport,
          originalityReport: origRes.report,
          agentResolution: agentRes.resolution,
          financialAudit: finAudit,
          criticReport: cp.criticReport!,
          followUpQuestions: followUpStrings,
        });

        cp.originalityReport = origRes.report;
        cp.financialAudit = finAudit;
        cp.agentResolution = agentRes.resolution;
        cp.confidenceBreakdown = confidenceBreakdown;
        cp.verification = res.verification;
        cp.followUps = res.followUpQuestions;
        cp.stage = 'remember';
        cp.updatedAt = new Date().toISOString();
        this.state.lastMessage = `Audited verdict "${res.verification.verdict}" (${res.verification.evidenceLabel}); checkpoint saved at "remember".`;
        this.addTimeline(
          'verify',
          `Verification Verdict: ${res.verification.evidenceLabel || res.verification.verdict}`,
          res.verification.reasoning.slice(0, 200),
          res.verification.verdict === 'verified' ? 'ok' : 'warning',
          cp.investigationId
        );
      } else if (stage === 'remember' || stage === 'repeat') {
        const nowIso = new Date().toISOString();
        const recoveredRepId = (cp.recoveryAttempts || []).find(
          (r) => r.replacementExperimentId
        )?.replacementExperimentId;
        const expId = recoveredRepId || `exp_${Date.now()}`;
        const priorInvalidIds = this.state.experiments
          .filter((e) => e.investigationId === cp.investigationId)
          .map((e) => e.id);
        const sandbox = cp.sandboxResult!;
        const verif = cp.verification!;
        const classification: DiscoveryClassification = verif.verdict || 'inconclusive';
        const evidenceLabel: EvidenceLabel = normalizeEvidenceLabel(
          verif.evidenceLabel ||
            sandbox.integrityReport?.scientificVerdict ||
            'SPECULATIVE_HYPOTHESIS'
        );
        const nextQuestions = cp.followUps || [];

        const expRecord: ExperimentRun = {
          id: expId,
          ownerId: 'server_autonomous',
          investigationId: cp.investigationId,
          title: cp.expTitle || 'Autonomous Python Experiment',
          language: 'python3',
          code: cp.pythonCode || '',
          resourceLimits: sandbox.resourceLimits,
          exitCode: sandbox.exitCode,
          timedOut: sandbox.timedOut,
          durationMs: sandbox.durationMs,
          stdout: sandbox.stdout,
          stderr: sandbox.stderr,
          parsedMetrics: sandbox.parsedMetrics,
          status: sandbox.status,
          evidenceLabel,
          integrityReport: sandbox.integrityReport,
          frozenSpec: cp.frozenSpec,
          createdAt: nowIso,
        };

        const invRecord: Investigation = {
          id: cp.investigationId,
          ownerId: 'server_autonomous',
          title: cp.title || cp.question.slice(0, 140),
          question: cp.question,
          domains: cp.domains,
          status: 'completed',
          classification,
          evidenceLabel,
          labMode: cp.labMode || 'general',
          observationSummary: cp.observationSummary || '',
          observationBreakdown: cp.observationBreakdown,
          citations: cp.citations || [],
          semanticRetrieval: cp.semanticRetrieval,
          datasetProvenance: cp.datasetProvenance,
          preservedHypothesis: cp.preservedHypothesis,
          hypothesis: cp.hypothesis!,
          mathIntegrity: cp.mathIntegrity,
          criticReport: cp.criticReport!,
          capabilityReport: cp.capabilityReport,
          frozenSpec: cp.frozenSpec,
          integrityReport: sandbox.integrityReport,
          recoveryAttempts: cp.recoveryAttempts,
          originalityReport: cp.originalityReport,
          agentResolution: cp.agentResolution,
          financialAudit: cp.financialAudit,
          confidenceBreakdown: cp.confidenceBreakdown,
          verdictHistory: [
            {
              timestamp: nowIso,
              newVerdict: classification,
              newEvidenceLabel: evidenceLabel,
              reason: verif.reasoning.slice(0, 450),
              auditor: 'GENESIS Ω Autonomous Scheduler',
            },
          ],
          verification: verif,
          followUpQuestions: nextQuestions.map((f) => f.question),
          experimentIds: [...priorInvalidIds, expId],
          origin: 'autonomous_curiosity',
          createdAt: cp.startedAt,
          updatedAt: nowIso,
        };

        // Attach Formal Proof Workspace, Discovery Dependency Graph, and Discovery Dashboard
        const proofWs = buildFormalProofFromInvestigation(invRecord);
        invRecord.formalProofWorkspace = proofWs;
        invRecord.dependencyGraph = buildDiscoveryDependencyGraph(
          invRecord,
          this.state.investigations
        );
        invRecord.discoveryDashboard = computeDiscoveryDashboard({
          question: invRecord.question,
          domains: invRecord.domains,
          evidenceLabel: invRecord.evidenceLabel,
          integrityReport: invRecord.integrityReport,
          mathIntegrity: invRecord.mathIntegrity,
          formalProofWorkspace: proofWs,
          originalityReport: invRecord.originalityReport,
          agentResolution: invRecord.agentResolution,
          criticReport: invRecord.criticReport,
        });

        // Attach Cognitive Decomposition, Representation Engine, Proof Search Tree, Counterexample Suite, and Collective Packet
        invRecord.cognitiveDecomposition = decomposeInvestigation(invRecord);
        invRecord.representationTransformations = generateAlternativeRepresentations({
          question: invRecord.question,
          hypothesis: invRecord.hypothesis,
          obstruction: invRecord.mathIntegrity?.summary,
        });
        const initTree = initializeProofSearchTree({
          investigationId: invRecord.id,
          rootConjecture: invRecord.hypothesis.statement,
          hypothesis: invRecord.hypothesis,
          formalProofWorkspace: proofWs,
        });
        invRecord.proofSearchTree = advanceProofSearchTree(initTree, invRecord);
        invRecord.counterexampleSuite = runAdversarialCounterexampleSuite({
          investigationId: invRecord.id,
          question: invRecord.question,
          hypothesis: invRecord.hypothesis,
        });
        invRecord.collectivePacket = exportToCollectivePacket({
          investigation: invRecord,
        });

        // Update Strategy Evolution Metrics
        this.state.strategyEffectivenessRecords = updateStrategyEffectiveness(
          this.state.strategyEffectivenessRecords || buildDefaultStrategyLedger(),
          invRecord
        );

        this.state.proofWorkspaces = [proofWs, ...(this.state.proofWorkspaces || [])].slice(0, 60);
        this.state.experiments = [expRecord, ...this.state.experiments].slice(0, 80);
        this.state.investigations = [invRecord, ...this.state.investigations].slice(0, 60);

        if (cp.priorityId) {
          this.state.priorities = this.state.priorities.map((p) =>
            p.id === cp.priorityId ? { ...p, status: 'completed', updatedAt: nowIso } : p
          );
        }

        // Enqueue follow-up questions automatically using §10 multi-factor scoring
        const followUpPriorities: ResearchPriority[] = nextQuestions.map((f, idx) => {
          const sig = f.scientificSignificance ?? f.impactScore;
          const test = f.testability ?? f.testabilityScore;
          const ev = f.evidenceQuality ?? 60;
          const util = f.practicalUtility ?? 65;
          const gaps = f.unresolvedResearchGaps ?? f.noveltyScore;
          const cost = f.verificationCost ?? f.computationalCostScore;
          const composite = computeDiscoveryPriorityComposite({
            scientificSignificance: sig,
            testability: test,
            evidenceQuality: ev,
            practicalUtility: util,
            unresolvedResearchGaps: gaps,
            verificationCost: cost,
          });
          return {
            id: `pri_${Date.now()}_${idx}`,
            ownerId: 'server_autonomous',
            title: f.title,
            question: f.question,
            domains: f.domains.length > 0 ? f.domains : cp.domains,
            noveltyScore: gaps,
            testabilityScore: test,
            impactScore: sig,
            computationalCostScore: cost,
            scientificSignificance: sig,
            testability: test,
            evidenceQuality: ev,
            practicalUtility: util,
            unresolvedResearchGaps: gaps,
            verificationCost: cost,
            compositePriority: composite,
            rationale: f.rationale,
            status: 'queued',
            sourceInvestigationId: cp.investigationId,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
        });
        this.state.priorities = [
          ...followUpPriorities,
          ...this.state.priorities,
        ].slice(0, 60);

        // Connect new finding to existing memories if >= 2 investigations and quota permits
        let newAssocCount = 0;
        if (this.state.investigations.length >= 2 && this.hasQuotaFor(1, 0)) {
          try {
            const assoc = await discoverAssociations(
              'server_autonomous',
              this.state.investigations.slice(0, 6),
              this.state.experiments.slice(0, 6)
            );
            this.recordGeminiUsage(assoc.tokensUsed);
            if (assoc.links.length > 0) {
              newAssocCount = assoc.links.length;
              this.state.associations = [
                ...assoc.links,
                ...this.state.associations,
              ].slice(0, 80);
              this.state.lifetimeStats.associationsLinked += newAssocCount;
            }
          } catch {
            // Do not fail completed investigation commit if association discovery hits rate limit
          }
        }

        // Update lifetime stats & daily discovery report
        const today = this.state.quota.date;
        const rep = this.state.dailyReports[today];
        this.state.lifetimeStats.totalCyclesCompleted += 1;
        this.state.cyclesCompletedInRun += 1;
        rep.investigationsCompleted += 1;
        rep.newAssociations += newAssocCount;
        rep.questionsGenerated += followUpPriorities.length;
        this.state.lifetimeStats.questionsGenerated += followUpPriorities.length;

        if (classification === 'verified') {
          this.state.lifetimeStats.verifiedDiscoveries += 1;
          rep.verifiedDiscoveries += 1;
        } else if (classification === 'refuted') {
          this.state.lifetimeStats.refutedHypotheses += 1;
          rep.refutedHypotheses += 1;
        } else {
          this.state.lifetimeStats.inconclusiveInvestigations += 1;
          rep.inconclusiveCount += 1;
        }

        if (cp.isRevisit) {
          this.state.lifetimeStats.failedExperimentsRevisited += 1;
          rep.failedRevisits += 1;
        }

        rep.highlights = [
          {
            investigationId: invRecord.id,
            title: invRecord.title,
            classification,
            evidenceLabel,
            summary: verif.reasoning.slice(0, 260),
            timestamp: nowIso,
          },
          ...rep.highlights,
        ].slice(0, 15);
        rep.updatedAt = nowIso;

        this.state.activeCheckpoint = null;
        this.state.lastMessage = `Committed investigation "${invRecord.title}" (${classification}); linked ${newAssocCount} memory connection(s).`;
        this.addTimeline(
          'remember',
          `Committed Investigation (${classification})`,
          `${invRecord.title} — ${followUpPriorities.length} follow-up(s) queued, ${newAssocCount} memory link(s).`,
          classification === 'verified' ? 'ok' : 'warning',
          invRecord.id
        );

        if (
          this.state.status === 'running' &&
          this.state.maxCyclesPerRun > 0 &&
          this.state.cyclesCompletedInRun >= this.state.maxCyclesPerRun
        ) {
          this.clearTimer();
          this.state.status = 'paused';
          this.state.cyclesCompletedInRun = 0;
          this.state.lastMessage = `Completed target batch of ${this.state.maxCyclesPerRun} cycle(s). Ready to resume.`;
        }
      }

      if (this.stopRequested) {
        this.clearTimer();
        this.state.status = 'stopped';
      } else if (this.pauseRequested && this.state.status === 'running') {
        this.clearTimer();
        this.state.status = 'paused';
      }

      this.persistState();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.state.lastError = msg.slice(0, 400);
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota')) {
        const cooldown = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        this.state.quota.lastRateLimitAt = new Date().toISOString();
        this.state.quota.cooldownUntil = cooldown;
        this.state.status = 'quota_paused';
        this.clearTimer();
        this.state.lastMessage =
          'Automatically paused: Gemini free-tier quota/rate limit reached. Checkpoint preserved.';
        this.addTimeline(
          'quota',
          'Auto-Paused on Free-Tier Quota Limit',
          this.state.lastError,
          'warning',
          this.state.activeCheckpoint?.investigationId
        );
      } else {
        this.state.lastMessage = `Step error at "${
          this.state.activeCheckpoint?.stage || 'selection'
        }" (checkpoint preserved): ${this.state.lastError}`;
        this.addTimeline(
          this.state.activeCheckpoint?.stage || 'scheduler',
          'Step Failed (Checkpoint Preserved)',
          this.state.lastError,
          'error',
          this.state.activeCheckpoint?.investigationId
        );
      }
      this.persistState();
      return false;
    } finally {
      this.stepInFlight = false;
      this.pauseRequested = false;
      this.stopRequested = false;
    }
  }

  public getInvestigation(id: string): Investigation | undefined {
    return this.state.investigations.find((i) => i.id === id);
  }

  public getCognitiveDecomposition(id: string): CognitiveDecomposition | undefined {
    const inv = this.getInvestigation(id);
    if (!inv) return undefined;
    if (!inv.cognitiveDecomposition) {
      inv.cognitiveDecomposition = decomposeInvestigation(inv);
    }
    return inv.cognitiveDecomposition;
  }

  public getProofSearchTree(id: string): AdaptiveProofSearchTree | undefined {
    const inv = this.getInvestigation(id);
    if (!inv) return undefined;
    if (!inv.proofSearchTree) {
      inv.proofSearchTree = initializeProofSearchTree({
        investigationId: inv.id,
        rootConjecture: inv.hypothesis.statement,
        hypothesis: inv.hypothesis,
        formalProofWorkspace: inv.formalProofWorkspace,
      });
    }
    return inv.proofSearchTree;
  }

  public advanceProofSearch(id: string, newAssumption?: string): AdaptiveProofSearchTree | undefined {
    const inv = this.getInvestigation(id);
    if (!inv) return undefined;
    const tree = this.getProofSearchTree(id)!;
    const updated = advanceProofSearchTree(tree, inv, newAssumption);
    inv.proofSearchTree = updated;
    this.persistState();
    return updated;
  }

  public getCounterexampleSuite(id: string): CounterexampleSuite | undefined {
    const inv = this.getInvestigation(id);
    if (!inv) return undefined;
    if (!inv.counterexampleSuite) {
      inv.counterexampleSuite = runAdversarialCounterexampleSuite({
        investigationId: inv.id,
        question: inv.question,
        hypothesis: inv.hypothesis,
      });
    }
    return inv.counterexampleSuite;
  }

  public getStrategyEffectiveness(): Record<string, StrategyEffectivenessRecord> {
    if (!this.state.strategyEffectivenessRecords || Object.keys(this.state.strategyEffectivenessRecords).length === 0) {
      this.state.strategyEffectivenessRecords = buildDefaultStrategyLedger();
    }
    return this.state.strategyEffectivenessRecords;
  }

  public getModelRoleConfigs(): ModelRoleConfig[] {
    if (!this.state.modelRoleConfigs || this.state.modelRoleConfigs.length === 0) {
      this.state.modelRoleConfigs = [...DEFAULT_MODEL_ROLE_CONFIGS];
    }
    return this.state.modelRoleConfigs;
  }

  public updateModelRoleConfigs(configs: ModelRoleConfig[]): ModelRoleConfig[] {
    this.state.modelRoleConfigs = configs;
    this.persistState();
    return this.state.modelRoleConfigs;
  }

  public getCollectivePacket(id: string): CollectiveResearchPacket | undefined {
    const inv = this.getInvestigation(id);
    if (!inv) return undefined;
    if (!inv.collectivePacket) {
      inv.collectivePacket = exportToCollectivePacket({ investigation: inv });
    }
    return inv.collectivePacket;
  }
}

export const autonomousScheduler = new AutonomousSchedulerService();
