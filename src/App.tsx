import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  Award,
  Brain,
  Cpu,
  Database,
  FlaskConical,
  GitBranch,
  Layers,
  ListChecks,
  LogIn,
  LogOut,
  Sparkles,
} from 'lucide-react';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './lib/firebase.ts';
import {
  deleteInvestigationRecord,
  ensureUserProfile,
  fetchAssociations,
  fetchBenchmarks,
  fetchDreams,
  fetchExperiments,
  fetchInvestigations,
  fetchPriorities,
  fetchStrategies,
  fetchUsageSummary,
  getBaselineStrategies,
  saveAssociationRecord,
  saveBenchmarkRecord,
  saveDreamRecord,
  saveExperimentRunRecord,
  saveInvestigationRecord,
  savePriorityRecord,
  saveStrategyRecord,
  saveUsageSummary,
  updateDreamStatus,
  updatePriorityStatus,
} from './lib/memoryStore.ts';
import { BrainArchitectureMap } from './components/BrainArchitectureMap.tsx';
import { ResearchLaboratory } from './components/ResearchLaboratory.tsx';
import { DiscoveryFeed } from './components/DiscoveryFeed.tsx';
import { ExperimentHistory } from './components/ExperimentHistory.tsx';
import { ResearchPriorities } from './components/ResearchPriorities.tsx';
import { GitHubExportModal } from './components/GitHubExportModal.tsx';
import { BenchmarkSuite } from './components/BenchmarkSuite.tsx';
import { MetacognitionLab } from './components/MetacognitionLab.tsx';
import { AssociativeGraph } from './components/AssociativeGraph.tsx';
import { DreamingConsole } from './components/DreamingConsole.tsx';
import { OmegaIntegritySuite } from './components/OmegaIntegritySuite.tsx';
import { FormalProofLab } from './components/FormalProofLab.tsx';
import { KnowledgeGraph } from './components/KnowledgeGraph.tsx';
import { CognitiveResearchLab } from './components/CognitiveResearchLab.tsx';
import type {
  AssociationLink,
  BenchmarkRun,
  CycleStage,
  DreamHypothesis,
  ExperimentRun,
  Investigation,
  KnowledgeSourceId,
  ResearchPriority,
  ResearchStrategy,
  SandboxExecutionResult,
  ServerSchedulerState,
  UsageSummary,
} from './types/genesis.ts';

type ActiveView =
  | 'dashboard'
  | 'laboratory'
  | 'cognitive'
  | 'discoveries'
  | 'proofs'
  | 'graph'
  | 'intelligence'
  | 'experiments'
  | 'priorities';

type IntelligenceTab =
  | 'omega'
  | 'benchmark'
  | 'metacognition'
  | 'associative'
  | 'dreaming';

const DEFAULT_SOURCES: KnowledgeSourceId[] = [
  'OpenAlex',
  'arXiv',
  'Crossref',
  'SemanticScholar',
  'PubMed',
  'Wikidata',
  'NASA',
  'DataCommons',
];

const EMPTY_USAGE = (ownerId: string): UsageSummary => ({
  ownerId,
  geminiCalls: 0,
  literatureQueries: 0,
  pythonExecutions: 0,
  investigationsCompleted: 0,
  verifiedDiscoveries: 0,
  refutedHypotheses: 0,
  estimatedTokens: 0,
  updatedAt: new Date().toISOString(),
});

export default function App() {
  const [view, setView] = useState<ActiveView>('dashboard');
  const [intelTab, setIntelTab] = useState<IntelligenceTab>('benchmark');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [authError, setAuthError] = useState('');

  const [investigations, setInvestigations] = useState<Investigation[]>([]);
  const [experiments, setExperiments] = useState<ExperimentRun[]>([]);
  const [priorities, setPriorities] = useState<ResearchPriority[]>([]);
  const [usage, setUsage] = useState<UsageSummary>(() => EMPTY_USAGE('session'));
  const usageRef = useRef<UsageSummary>(EMPTY_USAGE('session'));

  // Phase II states
  const [strategies, setStrategies] = useState<ResearchStrategy[]>(() =>
    getBaselineStrategies('session')
  );
  const [associations, setAssociations] = useState<AssociationLink[]>([]);
  const [dreams, setDreams] = useState<DreamHypothesis[]>([]);
  const [benchmarks, setBenchmarks] = useState<BenchmarkRun[]>([]);
  const [serverScheduler, setServerScheduler] =
    useState<ServerSchedulerState | null>(null);
  const [schedulerLoading, setSchedulerLoading] = useState(true);
  const syncedServerIdsRef = useRef<Set<string>>(new Set());
  const firestoreLoadedUidRef = useRef<string | null>(null);
  const userUidRef = useRef<string | undefined>(undefined);
  const [enabledSources, setEnabledSources] =
    useState<KnowledgeSourceId[]>(DEFAULT_SOURCES);
  const [activeDreamId, setActiveDreamId] = useState<string | null>(null);

  const [activeCycleStage, setActiveCycleStage] = useState<CycleStage | null>(null);
  const [labSeed, setLabSeed] = useState<{
    question: string;
    domains: string[];
    priorityId?: string;
    origin?: Investigation['origin'];
  } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const ownerId = user?.uid || 'session';
  userUidRef.current = user?.uid;
  const activeStrategy =
    strategies.find((s) => s.status === 'adopted') ||
    strategies.find((s) => s.status === 'active') ||
    strategies[0];

  const mergeById = <T extends { id: string }>(incoming: T[], existing: T[]): T[] => {
    const map = new Map<string, T>();
    for (const item of existing) map.set(item.id, item);
    for (const item of incoming) map.set(item.id, item);
    return Array.from(map.values());
  };

  const applyServerSchedulerSnapshot = async (
    nextState: ServerSchedulerState,
    activeUid?: string
  ) => {
    setServerScheduler(nextState);
    if (nextState.status === 'running' && nextState.activeCheckpoint?.stage) {
      setActiveCycleStage(nextState.activeCheckpoint.stage);
    } else if (nextState.status !== 'running') {
      setActiveCycleStage((prev) => (prev ? prev : null));
    }

    if (nextState.investigations.length > 0) {
      setInvestigations((prev) => mergeById(nextState.investigations, prev));
    }
    if (nextState.experiments.length > 0) {
      setExperiments((prev) => mergeById(nextState.experiments, prev));
    }
    if (nextState.associations.length > 0) {
      setAssociations((prev) => mergeById(nextState.associations, prev));
    }
    if (nextState.priorities.length > 0) {
      setPriorities((prev) => mergeById(nextState.priorities, prev));
    }

    if (activeUid && firestoreLoadedUidRef.current === activeUid) {
      const unsyncedInvs = nextState.investigations.filter(
        (i) => !syncedServerIdsRef.current.has(i.id)
      );
      const unsyncedExps = nextState.experiments.filter(
        (e) => !syncedServerIdsRef.current.has(e.id)
      );
      const unsyncedAssocs = nextState.associations.filter(
        (a) => !syncedServerIdsRef.current.has(a.id)
      );

      for (const inv of unsyncedInvs) syncedServerIdsRef.current.add(inv.id);
      for (const exp of unsyncedExps) syncedServerIdsRef.current.add(exp.id);
      for (const assoc of unsyncedAssocs) syncedServerIdsRef.current.add(assoc.id);

      const syncTasks: Array<{ id: string; promise: Promise<unknown> }> = [
        ...unsyncedInvs.map((inv) => ({
          id: inv.id,
          promise: saveInvestigationRecord(activeUid, { ...inv, ownerId: activeUid }),
        })),
        ...unsyncedExps.map((exp) => ({
          id: exp.id,
          promise: saveExperimentRunRecord(activeUid, { ...exp, ownerId: activeUid }),
        })),
        ...unsyncedAssocs.map((assoc) => ({
          id: assoc.id,
          promise: saveAssociationRecord(activeUid, { ...assoc, ownerId: activeUid }),
        })),
      ];

      if (syncTasks.length > 0) {
        const results = await Promise.allSettled(syncTasks.map((t) => t.promise));
        results.forEach((result, index) => {
          if (result.status === 'rejected') {
            syncedServerIdsRef.current.delete(syncTasks[index].id);
            console.warn(
              'Deferred Firestore background sync for record:',
              syncTasks[index].id,
              result.reason
            );
          }
        });
      }
    }
  };

  const refreshSchedulerState = async (overrideUid?: string) => {
    try {
      const res = await fetch('/api/scheduler/state');
      if (!res.ok) return;
      const data = (await res.json()) as ServerSchedulerState;
      await applyServerSchedulerSnapshot(data, overrideUid ?? userUidRef.current);
    } finally {
      setSchedulerLoading(false);
    }
  };

  useEffect(() => {
    void refreshSchedulerState();
    const intervalMs = serverScheduler?.status === 'running' ? 4000 : 12000;
    const timer = setInterval(() => {
      void refreshSchedulerState();
    }, intervalMs);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverScheduler?.status, user?.uid]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      firestoreLoadedUidRef.current = null;
      userUidRef.current = nextUser?.uid;
      syncedServerIdsRef.current.clear();
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        setSyncing(true);
        setAuthError('');
        try {
          await ensureUserProfile(nextUser);
          const [invs, exps, pris, usg, strats, assocs, drm, bms] =
            await Promise.all([
              fetchInvestigations(nextUser.uid),
              fetchExperiments(nextUser.uid),
              fetchPriorities(nextUser.uid),
              fetchUsageSummary(nextUser.uid),
              fetchStrategies(nextUser.uid),
              fetchAssociations(nextUser.uid),
              fetchDreams(nextUser.uid),
              fetchBenchmarks(nextUser.uid),
            ]);

          if (userUidRef.current !== nextUser.uid) return;

          let resolvedStrats = strats;
          if (resolvedStrats.length === 0) {
            const defaults = getBaselineStrategies(nextUser.uid);
            resolvedStrats = await Promise.all(
              defaults.map((s) => saveStrategyRecord(nextUser.uid, s))
            );
          }

          if (userUidRef.current !== nextUser.uid) return;

          for (const inv of invs) syncedServerIdsRef.current.add(inv.id);
          for (const exp of exps) syncedServerIdsRef.current.add(exp.id);
          for (const assoc of assocs) syncedServerIdsRef.current.add(assoc.id);

          setInvestigations((prev) => mergeById(prev, invs));
          setExperiments((prev) => mergeById(prev, exps));
          setPriorities((prev) => mergeById(prev, pris));
          usageRef.current = usg;
          setUsage(usg);
          setStrategies(resolvedStrats);
          setAssociations((prev) => mergeById(prev, assocs));
          setDreams(drm);
          setBenchmarks(bms);

          firestoreLoadedUidRef.current = nextUser.uid;
          await refreshSchedulerState(nextUser.uid);
        } catch (err) {
          setAuthError(
            err instanceof Error
              ? err.message
              : 'Unable to load Memory Engine records.'
          );
        } finally {
          setSyncing(false);
        }
      } else {
        firestoreLoadedUidRef.current = null;
        const emptyUsage = EMPTY_USAGE('session');
        setInvestigations(serverScheduler?.investigations || []);
        setExperiments(serverScheduler?.experiments || []);
        setPriorities(serverScheduler?.priorities || []);
        usageRef.current = emptyUsage;
        setUsage(emptyUsage);
        setStrategies(getBaselineStrategies('session'));
        setAssociations(serverScheduler?.associations || []);
        setDreams([]);
        setBenchmarks([]);
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled.'
      );
    }
  };

  const handleSignOut = async () => {
    setAuthError('');
    await signOutUser();
  };

  const handleToggleSource = (source: KnowledgeSourceId) => {
    setEnabledSources((prev) => {
      if (prev.includes(source)) {
        if (prev.length === 1) return prev;
        return prev.filter((s) => s !== source);
      }
      return [...prev, source];
    });
  };

  const handleIncrementUsage = async (delta: {
    geminiCalls?: number;
    literatureQueries?: number;
    pythonExecutions?: number;
    investigationsCompleted?: number;
    verifiedDiscoveries?: number;
    refutedHypotheses?: number;
    estimatedTokens?: number;
  }) => {
    const prev = usageRef.current;
    const next: UsageSummary = {
      ownerId,
      geminiCalls: prev.geminiCalls + (delta.geminiCalls || 0),
      literatureQueries: prev.literatureQueries + (delta.literatureQueries || 0),
      pythonExecutions: prev.pythonExecutions + (delta.pythonExecutions || 0),
      investigationsCompleted:
        prev.investigationsCompleted + (delta.investigationsCompleted || 0),
      verifiedDiscoveries:
        prev.verifiedDiscoveries + (delta.verifiedDiscoveries || 0),
      refutedHypotheses:
        prev.refutedHypotheses + (delta.refutedHypotheses || 0),
      estimatedTokens: prev.estimatedTokens + (delta.estimatedTokens || 0),
      updatedAt: new Date().toISOString(),
    };
    usageRef.current = next;
    setUsage(next);
    if (user?.uid) {
      await saveUsageSummary(user.uid, next);
    }
  };

  const handleRecordSaved = async (
    inv: Investigation,
    runs: ExperimentRun[],
    followUpPriorities: ResearchPriority[]
  ) => {
    if (user?.uid) {
      const savedInv = await saveInvestigationRecord(user.uid, inv);
      const savedRuns = await Promise.all(
        runs.map((r) => saveExperimentRunRecord(user.uid, r))
      );
      const savedPris = await Promise.all(
        followUpPriorities.map((p) => savePriorityRecord(user.uid, p))
      );
      setInvestigations((prev) => [savedInv, ...prev]);
      setExperiments((prev) => [...savedRuns, ...prev]);
      setPriorities((prev) => [...savedPris, ...prev]);

      if (activeDreamId && (inv.classification === 'verified' || inv.classification === 'refuted')) {
        await updateDreamStatus(user.uid, activeDreamId, inv.classification, savedInv.id);
        setDreams((prev) =>
          prev.map((d) =>
            d.id === activeDreamId
              ? { ...d, classification: inv.classification as DreamHypothesis['classification'], linkedInvestigationId: savedInv.id }
              : d
          )
        );
        setActiveDreamId(null);
      }
    } else {
      setInvestigations((prev) => [inv, ...prev]);
      setExperiments((prev) => [...runs, ...prev]);
      setPriorities((prev) => [...followUpPriorities, ...prev]);
      if (activeDreamId && (inv.classification === 'verified' || inv.classification === 'refuted')) {
        setDreams((prev) =>
          prev.map((d) =>
            d.id === activeDreamId
              ? { ...d, classification: inv.classification as DreamHypothesis['classification'], linkedInvestigationId: inv.id }
              : d
          )
        );
        setActiveDreamId(null);
      }
    }
  };

  const handleDeleteInvestigation = async (id: string) => {
    if (user?.uid) {
      await deleteInvestigationRecord(user.uid, id);
    }
    setInvestigations((prev) => prev.filter((i) => i.id !== id));
  };

  const handleRerunExperiment = async (
    run: ExperimentRun
  ): Promise<SandboxExecutionResult> => {
    const res = await fetch('/api/research/execute-experiment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: run.code,
        frozenSpec: run.frozenSpec,
        datasetIds: run.datasetProvenance?.id ? [run.datasetProvenance.id] : undefined,
      }),
    });
    const data = (await res.json()) as SandboxExecutionResult & { error?: string };
    if (!res.ok) throw new Error(data.error || 'Sandbox execution failed.');
    await handleIncrementUsage({ pythonExecutions: 1 });
    return data;
  };

  const handleAddPriority = async (
    item: ResearchPriority,
    tokensUsed: number
  ) => {
    if (user?.uid) {
      const saved = await savePriorityRecord(user.uid, item);
      setPriorities((prev) => [saved, ...prev]);
    } else {
      setPriorities((prev) => [item, ...prev]);
    }
    await handleIncrementUsage({
      geminiCalls: 1,
      estimatedTokens: tokensUsed,
    });
  };

  const handleAutonomousQuestionsMined = async (
    questions: ResearchPriority[],
    tokensUsed: number,
    sourcesQueried: number
  ) => {
    if (user?.uid) {
      const saved = await Promise.all(
        questions.map((q) => savePriorityRecord(user.uid, q))
      );
      setPriorities((prev) => [...saved, ...prev]);
    } else {
      setPriorities((prev) => [...questions, ...prev]);
    }
    await handleIncrementUsage({
      geminiCalls: 1,
      literatureQueries: sourcesQueried,
      estimatedTokens: tokensUsed,
    });
  };

  const handlePriorityStatusChange = async (
    priorityId: string,
    status: ResearchPriority['status']
  ) => {
    if (user?.uid) {
      await updatePriorityStatus(user.uid, priorityId, status);
    }
    setPriorities((prev) =>
      prev.map((p) => (p.id === priorityId ? { ...p, status } : p))
    );
  };

  const handleLaunchPriority = async (item: ResearchPriority) => {
    if (item.status === 'queued') {
      await handlePriorityStatusChange(item.id, 'running');
    }
    setActiveDreamId(null);
    setLabSeed({
      question: item.question,
      domains: item.domains,
      priorityId: item.id,
      origin: 'laboratory',
    });
    setView('laboratory');
  };

  const handleDismissPriority = async (priorityId: string) => {
    await handlePriorityStatusChange(priorityId, 'dismissed');
  };

  const handleBenchmarkComplete = async (run: BenchmarkRun) => {
    if (user?.uid) {
      const saved = await saveBenchmarkRecord(user.uid, run);
      setBenchmarks((prev) => [saved, ...prev]);
    } else {
      setBenchmarks((prev) => [run, ...prev]);
    }
    const totalCalls = run.results.reduce((acc, r) => acc + r.geminiCalls, 0);
    const totalTokens = run.results.reduce((acc, r) => acc + r.tokensUsed, 0);
    const sandboxRuns = run.results.filter((r) => Boolean(r.pythonCode)).length;
    await handleIncrementUsage({
      geminiCalls: totalCalls,
      pythonExecutions: sandboxRuns,
      literatureQueries: 3,
      estimatedTokens: totalTokens,
    });
  };

  const handleSaveStrategy = async (strategy: ResearchStrategy) => {
    let saved = strategy;
    if (user?.uid) {
      saved = await saveStrategyRecord(user.uid, strategy);
    }
    setStrategies((prev) => {
      const exists = prev.some((s) => s.id === saved.id);
      if (exists) {
        return prev.map((s) => (s.id === saved.id ? saved : s));
      }
      return [saved, ...prev];
    });
  };

  const handleAssociationsDiscovered = async (
    links: AssociationLink[],
    tokensUsed: number
  ) => {
    if (user?.uid) {
      const saved = await Promise.all(
        links.map((l) => saveAssociationRecord(user.uid, l))
      );
      setAssociations((prev) => [...saved, ...prev]);
    } else {
      setAssociations((prev) => [...links, ...prev]);
    }
    await handleIncrementUsage({
      geminiCalls: 1,
      estimatedTokens: tokensUsed,
    });
  };

  const handleDreamsGenerated = async (
    newDreams: DreamHypothesis[],
    tokensUsed: number
  ) => {
    if (user?.uid) {
      const saved = await Promise.all(
        newDreams.map((d) => saveDreamRecord(user.uid, d))
      );
      setDreams((prev) => [...saved, ...prev]);
    } else {
      setDreams((prev) => [...newDreams, ...prev]);
    }
    await handleIncrementUsage({
      geminiCalls: 1,
      estimatedTokens: tokensUsed,
    });
  };

  const handleSendDreamToLab = async (dream: DreamHypothesis) => {
    setActiveDreamId(dream.id);
    setLabSeed({
      question: `${dream.statement} Falsification test: ${dream.falsificationTest}`,
      domains: dream.sourceDomains,
      origin: 'artificial_dreaming',
    });
    setView('laboratory');
  };

  const handleTestAssociationInLab = (link: AssociationLink) => {
    setActiveDreamId(null);
    setLabSeed({
      question: `Investigate whether "${link.sourceLabel}" (${link.sourceDomain}) ${link.relationship} "${link.targetLabel}" (${link.targetDomain}): ${link.rationale}`,
      domains: [link.sourceDomain, link.targetDomain],
      origin: 'laboratory',
    });
    setView('laboratory');
  };

  const handleStartScheduler = async (config?: {
    cycleIntervalSeconds?: number;
    maxCyclesPerRun?: number;
    dailyGeminiCap?: number;
    dailySandboxCap?: number;
  }) => {
    const res = await fetch('/api/scheduler/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...(config || {}), enabledSources }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to start autonomous scheduler.');
    await applyServerSchedulerSnapshot(data as ServerSchedulerState, user?.uid);
  };

  const handlePauseScheduler = async () => {
    const res = await fetch('/api/scheduler/pause', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to pause autonomous scheduler.');
    await applyServerSchedulerSnapshot(data as ServerSchedulerState, user?.uid);
  };

  const handleResumeScheduler = async () => {
    const res = await fetch('/api/scheduler/resume', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to resume autonomous scheduler.');
    await applyServerSchedulerSnapshot(data as ServerSchedulerState, user?.uid);
  };

  const handleStopScheduler = async () => {
    const res = await fetch('/api/scheduler/stop', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to stop autonomous scheduler.');
    await applyServerSchedulerSnapshot(data as ServerSchedulerState, user?.uid);
  };

  const handleSaveSchedulerConfig = async (config: {
    cycleIntervalSeconds?: number;
    maxCyclesPerRun?: number;
    dailyGeminiCap?: number;
    dailySandboxCap?: number;
  }) => {
    const res = await fetch('/api/scheduler/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...config, enabledSources }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to update scheduler limits.');
    await applyServerSchedulerSnapshot(data as ServerSchedulerState, user?.uid);
  };

  const handleTriggerSchedulerTick = async (completeCycle: boolean) => {
    const res = await fetch('/api/scheduler/tick', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-requested-with': 'GenesisBrainUI',
      },
      body: JSON.stringify({ completeCycle, force: true }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Tick execution failed.');
    if (data.state) {
      await applyServerSchedulerSnapshot(data.state as ServerSchedulerState, user?.uid);
    }
  };

  const handleEnqueueToServer = async (priority: ResearchPriority) => {
    const res = await fetch('/api/scheduler/enqueue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(priority),
    });
    if (res.ok) {
      const data = (await res.json()) as ServerSchedulerState;
      await applyServerSchedulerSnapshot(data, user?.uid);
    }
  };

  const desktopNav: Array<{ id: ActiveView; label: string }> = [
    { id: 'dashboard', label: 'Brain Map' },
    { id: 'laboratory', label: 'Laboratory' },
    { id: 'cognitive', label: 'Cognitive Lab' },
    { id: 'discoveries', label: 'Discoveries' },
    { id: 'proofs', label: 'Proof Lab' },
    { id: 'graph', label: 'Dependency Graph' },
    { id: 'intelligence', label: 'Intelligence' },
    { id: 'priorities', label: 'Priorities' },
  ];

  const mobileTabs: Array<{
    id: ActiveView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'Brain', icon: Brain },
    { id: 'laboratory', label: 'Lab', icon: FlaskConical },
    { id: 'discoveries', label: 'Feed', icon: Layers },
    { id: 'proofs', label: 'Proofs', icon: Award },
    { id: 'graph', label: 'Graph', icon: GitBranch },
  ];

  const intelSubTabs: Array<{ id: IntelligenceTab; label: string }> = [
    { id: 'omega', label: 'Ω Integrity & Regression' },
    { id: 'benchmark', label: 'Benchmark (A/B/C)' },
    { id: 'metacognition', label: 'Metacognition' },
    { id: 'associative', label: 'Associative Graph' },
    { id: 'dreaming', label: 'Artificial Dreaming' },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Desktop Top Bar (Strict 3-zone contract) */}
      <header className="hidden md:block bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className="text-base font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            GENESIS BRAIN
          </button>

          <nav className="flex items-center gap-6 text-sm font-medium text-slate-600">
            {desktopNav.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#2563EB] text-slate-900'
                      : 'border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setView('laboratory')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Run Investigation
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Top Bar (44px sticky height) */}
      <header className="md:hidden bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-30 pt-safe">
        <div className="px-4 h-11 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className="text-sm font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            GENESIS BRAIN
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setView('experiments')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap ${
                view === 'experiments'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 bg-slate-100'
              }`}
            >
              History
            </button>
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg whitespace-nowrap"
            >
              GitHub
            </button>
            {authReady && (
              <button
                type="button"
                onClick={user ? handleSignOut : handleSignIn}
                className="px-2.5 py-1.5 text-xs font-medium text-[#2563EB] bg-blue-50 rounded-lg whitespace-nowrap"
              >
                {user ? 'Sign Out' : 'Sign In'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Workspace Utility Strip: Usage Counter + Experiment History + GitHub Export + Memory Sync */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Visible Usage Counter */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
              <Activity className="w-3.5 h-3.5 text-[#0891B2]" />
              Usage
            </span>
            <span className="tabular-nums">
              Gemini: <strong className="text-slate-900">{usage.geminiCalls}</strong>
            </span>
            <span className="tabular-nums">
              Papers: <strong className="text-slate-900">{usage.literatureQueries}</strong>
            </span>
            <span className="tabular-nums">
              Python: <strong className="text-slate-900">{usage.pythonExecutions}</strong>
            </span>
            <span className="tabular-nums hidden sm:inline">
              Tokens: <strong className="text-slate-900">{usage.estimatedTokens}</strong>
            </span>
            {serverScheduler && (
              <button
                type="button"
                onClick={() => setView('priorities')}
                className="tabular-nums text-[#2563EB] hover:underline"
              >
                Auto: {serverScheduler.status} ({serverScheduler.quota.remainingGeminiCalls} free left)
              </button>
            )}
          </div>

          {/* Utility Actions */}
          <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={() => setView('experiments')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                view === 'experiments'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Experiment History ({experiments.length})
            </button>

            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <GitBranch className="w-3.5 h-3.5" />
              Export to GitHub
            </button>

            {authReady && (
              user ? (
                <div className="inline-flex items-center gap-2 pl-2 border-l border-slate-200">
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium max-w-[180px] truncate">
                    <Database className="w-3.5 h-3.5 shrink-0" />
                    {syncing ? 'Syncing...' : user.email}
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign in with Google
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {authError && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-4">
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800">
            {authError}
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 md:pb-10">
        {view === 'dashboard' && (
          <BrainArchitectureMap
            investigations={investigations}
            experiments={experiments}
            priorities={priorities}
            activeCycleStage={activeCycleStage}
            serverScheduler={serverScheduler}
            onNavigate={(target) => setView(target)}
          />
        )}

        {view === 'laboratory' && (
          <ResearchLaboratory
            ownerId={ownerId}
            isSignedIn={Boolean(user)}
            existingInvestigations={investigations}
            initialSeed={labSeed}
            activeStrategy={activeStrategy}
            enabledSources={enabledSources}
            onToggleSource={handleToggleSource}
            onClearSeed={() => setLabSeed(null)}
            onStageChange={setActiveCycleStage}
            onRecordSaved={handleRecordSaved}
            onIncrementUsage={handleIncrementUsage}
            onSignInRequest={handleSignIn}
          />
        )}

        {view === 'discoveries' && (
          <DiscoveryFeed
            investigations={investigations}
            experiments={experiments}
            onStartInvestigation={() => setView('laboratory')}
            onDeleteInvestigation={handleDeleteInvestigation}
          />
        )}

        {view === 'cognitive' && (
          <CognitiveResearchLab
            investigations={investigations}
            onSelectInvestigation={() => {}}
          />
        )}

        {view === 'proofs' && (
          <FormalProofLab
            ownerId={ownerId}
            investigations={investigations}
            onIncrementUsage={handleIncrementUsage}
          />
        )}

        {view === 'graph' && (
          <KnowledgeGraph
            investigations={investigations}
            experiments={experiments}
            onStartInvestigation={() => setView('laboratory')}
            onInvestigationsUpdated={(updated) => setInvestigations(updated)}
          />
        )}

        {view === 'intelligence' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white border border-slate-200 rounded-xl w-fit">
              {intelSubTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setIntelTab(tab.id)}
                  className={`px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    intelTab === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {intelTab === 'omega' && <OmegaIntegritySuite />}

            {intelTab === 'benchmark' && (
              <BenchmarkSuite
                ownerId={ownerId}
                benchmarks={benchmarks}
                activeStrategy={activeStrategy}
                onBenchmarkComplete={handleBenchmarkComplete}
              />
            )}

            {intelTab === 'metacognition' && (
              <MetacognitionLab
                ownerId={ownerId}
                strategies={strategies}
                investigations={investigations}
                onSaveStrategy={handleSaveStrategy}
                onIncrementUsage={handleIncrementUsage}
              />
            )}

            {intelTab === 'associative' && (
              <AssociativeGraph
                ownerId={ownerId}
                investigations={investigations}
                experiments={experiments}
                associations={associations}
                onAssociationsDiscovered={handleAssociationsDiscovered}
                onTestAssociationInLab={handleTestAssociationInLab}
                onStartInvestigation={() => setView('laboratory')}
              />
            )}

            {intelTab === 'dreaming' && (
              <DreamingConsole
                ownerId={ownerId}
                dreams={dreams}
                investigations={investigations}
                onDreamsGenerated={handleDreamsGenerated}
                onSendDreamToLab={handleSendDreamToLab}
              />
            )}
          </div>
        )}

        {view === 'experiments' && (
          <ExperimentHistory
            experiments={experiments}
            onRerunExperiment={handleRerunExperiment}
            onStartInvestigation={() => setView('laboratory')}
          />
        )}

        {view === 'priorities' && (
          <ResearchPriorities
            ownerId={ownerId}
            priorities={priorities}
            investigations={investigations}
            enabledSources={enabledSources}
            schedulerState={serverScheduler}
            schedulerLoading={schedulerLoading}
            onAddPriority={handleAddPriority}
            onAutonomousQuestionsMined={handleAutonomousQuestionsMined}
            onLaunchPriority={handleLaunchPriority}
            onDismissPriority={handleDismissPriority}
            onRefreshScheduler={refreshSchedulerState}
            onStartScheduler={handleStartScheduler}
            onPauseScheduler={handlePauseScheduler}
            onResumeScheduler={handleResumeScheduler}
            onStopScheduler={handleStopScheduler}
            onSaveSchedulerConfig={handleSaveSchedulerConfig}
            onTriggerSchedulerTick={handleTriggerSchedulerTick}
            onEnqueueToServer={handleEnqueueToServer}
            onOpenDiscoveries={() => setView('discoveries')}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb Navigation Bar (52px height) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        aria-label="Primary mobile navigation"
      >
        <div className="grid grid-cols-5 h-13 items-center">
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                  active ? 'text-[#2563EB]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium mt-0.5 leading-none">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* GitHub Export Modal */}
      <GitHubExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        investigations={investigations}
        experiments={experiments}
        priorities={priorities}
        usage={usage}
      />
    </div>
  );
}

