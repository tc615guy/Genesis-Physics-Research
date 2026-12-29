import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  db,
  handleFirestoreError,
  OperationType,
} from './firebase.ts';
import type {
  AssociationLink,
  AutonomyState,
  BenchmarkRun,
  DreamHypothesis,
  ExperimentRun,
  FormalProofWorkspace,
  Investigation,
  ResearchPriority,
  ResearchStrategy,
  UsageSummary,
} from '../types/genesis.ts';

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  return clean || `rec_${Date.now()}`;
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function clampStringArray(arr: string[], maxItems: number, maxItemLen = 280): string[] {
  return arr
    .filter((s) => typeof s === 'string' && s.trim().length > 0)
    .map((s) => s.trim().slice(0, maxItemLen))
    .slice(0, maxItems);
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function getBaselineStrategies(ownerId: string): ResearchStrategy[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'strat_falsification_first',
      ownerId,
      name: 'Falsification-First Critique',
      description:
        'Requires explicit analytical threshold bounds and boundary-value self-tests before final verification.',
      promptDirective:
        'Check all edge cases (subcritical vs supercritical thresholds, burn-in convergence, floating-point stability) and verify against a self-test script.',
      criticWeight: 85,
      crossDomainWeight: 40,
      origin: 'baseline',
      status: 'active',
      trials: 0,
      verifiedCount: 0,
      refutedCount: 0,
      failedCount: 0,
      avgAccuracy: 0,
      avgTokens: 0,
      fitnessScore: 0,
      evidenceNote: 'Initial baseline strategy (no benchmark trials executed yet).',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'strat_ablation_control',
      ownerId,
      name: 'Null-Baseline Ablation',
      description:
        'Pairs every mechanism claim against an explicit null control or analytical asymptotic limit.',
      promptDirective:
        'Always compare numerical predictions against closed-form asymptotes or null randomized baselines in Python before outputting final equations.',
      criticWeight: 70,
      crossDomainWeight: 55,
      origin: 'baseline',
      status: 'candidate',
      trials: 0,
      verifiedCount: 0,
      refutedCount: 0,
      failedCount: 0,
      avgAccuracy: 0,
      avgTokens: 0,
      fitnessScore: 0,
      evidenceNote: 'Baseline challenger awaiting head-to-head comparison.',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function getDefaultAutonomyState(ownerId: string): AutonomyState {
  return {
    ownerId,
    status: 'idle',
    maxCycles: 2,
    completedCycles: 0,
    maxApiCallsPerRun: 15,
    apiCallsUsedInRun: 0,
    maxSandboxRunsPerRun: 6,
    sandboxRunsUsedInRun: 0,
    allowPaidServices: false,
    lastMessage: 'Idle. Ready for user-authorized autonomous cycles.',
    updatedAt: new Date().toISOString(),
  };
}

export async function ensureUserProfile(user: User): Promise<void> {
  if (!user.uid || !user.email) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || 'Researcher').slice(0, 120),
        email: user.email.slice(0, 254),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: (user.displayName || 'Researcher').slice(0, 120),
        email: user.email.slice(0, 254),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchInvestigations(uid: string): Promise<Investigation[]> {
  const path = `users/${uid}/investigations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'investigations'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<Investigation, 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchExperiments(uid: string): Promise<ExperimentRun[]> {
  const path = `users/${uid}/experiments`;
  try {
    const q = query(
      collection(db, 'users', uid, 'experiments'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<ExperimentRun, 'createdAt'>),
        id: d.id,
        createdAt: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPriorities(uid: string): Promise<ResearchPriority[]> {
  const path = `users/${uid}/priorities`;
  try {
    const q = query(
      collection(db, 'users', uid, 'priorities'),
      where('ownerId', '==', uid),
      orderBy('compositePriority', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<ResearchPriority, 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUsageSummary(uid: string): Promise<UsageSummary> {
  const path = `users/${uid}/usage/summary`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'usage', 'summary'));
    if (!snap.exists()) {
      return {
        ownerId: uid,
        geminiCalls: 0,
        literatureQueries: 0,
        pythonExecutions: 0,
        investigationsCompleted: 0,
        verifiedDiscoveries: 0,
        refutedHypotheses: 0,
        estimatedTokens: 0,
        updatedAt: new Date().toISOString(),
      };
    }
    const data = snap.data();
    return {
      ownerId: uid,
      geminiCalls: Number(data.geminiCalls) || 0,
      literatureQueries: Number(data.literatureQueries) || 0,
      pythonExecutions: Number(data.pythonExecutions) || 0,
      investigationsCompleted: Number(data.investigationsCompleted) || 0,
      verifiedDiscoveries: Number(data.verifiedDiscoveries) || 0,
      refutedHypotheses: Number(data.refutedHypotheses) || 0,
      estimatedTokens: Number(data.estimatedTokens) || 0,
      updatedAt: toIso(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchStrategies(uid: string): Promise<ResearchStrategy[]> {
  const path = `users/${uid}/strategies`;
  try {
    const q = query(
      collection(db, 'users', uid, 'strategies'),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<ResearchStrategy, 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAssociations(uid: string): Promise<AssociationLink[]> {
  const path = `users/${uid}/associations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'associations'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<AssociationLink, 'createdAt'>),
        id: d.id,
        createdAt: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchDreams(uid: string): Promise<DreamHypothesis[]> {
  const path = `users/${uid}/dreams`;
  try {
    const q = query(
      collection(db, 'users', uid, 'dreams'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<DreamHypothesis, 'createdAt'>),
        id: d.id,
        createdAt: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchBenchmarks(uid: string): Promise<BenchmarkRun[]> {
  const path = `users/${uid}/benchmarks`;
  try {
    const q = query(
      collection(db, 'users', uid, 'benchmarks'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<BenchmarkRun, 'createdAt'>),
        id: d.id,
        createdAt: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAutonomyState(uid: string): Promise<AutonomyState> {
  const path = `users/${uid}/autonomy/state`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'autonomy', 'state'));
    if (!snap.exists()) {
      return getDefaultAutonomyState(uid);
    }
    const data = snap.data();
    return {
      ...(data as Omit<AutonomyState, 'updatedAt'>),
      ownerId: uid,
      allowPaidServices: false,
      updatedAt: toIso(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveInvestigationRecord(
  uid: string,
  inv: Investigation
): Promise<Investigation> {
  const id = sanitizeId(inv.id);
  const path = `users/${uid}/investigations/${id}`;
  const docRef = doc(db, 'users', uid, 'investigations', id);
  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    title: inv.title.slice(0, 240) || 'Untitled Investigation',
    question: inv.question.slice(0, 4000) || 'Scientific Investigation',
    domains: clampStringArray(inv.domains, 10, 100),
    status: inv.status,
    classification: inv.classification,
    observationSummary: inv.observationSummary.slice(0, 4000),
    citations: stripUndefined(inv.citations.slice(0, 12)),
    hypothesis: stripUndefined(inv.hypothesis),
    criticReport: stripUndefined(inv.criticReport),
    verification: stripUndefined(inv.verification),
    followUpQuestions: clampStringArray(inv.followUpQuestions, 6, 280),
    experimentIds: clampStringArray(inv.experimentIds, 10, 128),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (inv.evidenceLabel) payload.evidenceLabel = inv.evidenceLabel;
  if (inv.labMode) payload.labMode = inv.labMode;
  if (inv.observationBreakdown) payload.observationBreakdown = stripUndefined(inv.observationBreakdown);
  if (inv.semanticRetrieval) payload.semanticRetrieval = stripUndefined(inv.semanticRetrieval);
  if (inv.datasetProvenance && inv.datasetProvenance.length > 0) {
    payload.datasetProvenance = stripUndefined(inv.datasetProvenance.slice(0, 6));
  }
  if (inv.preservedHypothesis) payload.preservedHypothesis = stripUndefined(inv.preservedHypothesis);
  if (inv.mathIntegrity) payload.mathIntegrity = stripUndefined(inv.mathIntegrity);
  if (inv.capabilityReport) payload.capabilityReport = stripUndefined(inv.capabilityReport);
  if (inv.frozenSpec) payload.frozenSpec = stripUndefined(inv.frozenSpec);
  if (inv.integrityReport) payload.integrityReport = stripUndefined(inv.integrityReport);
  if (inv.recoveryAttempts && inv.recoveryAttempts.length > 0) {
    payload.recoveryAttempts = stripUndefined(inv.recoveryAttempts.slice(0, 6));
  }
  if (inv.externalBridgeImports && inv.externalBridgeImports.length > 0) {
    payload.externalBridgeImports = stripUndefined(inv.externalBridgeImports.slice(0, 10));
  }
  if (inv.originalityReport) payload.originalityReport = stripUndefined(inv.originalityReport);
  if (inv.agentResolution) payload.agentResolution = stripUndefined(inv.agentResolution);
  if (inv.financialAudit) payload.financialAudit = stripUndefined(inv.financialAudit);
  if (inv.confidenceBreakdown) payload.confidenceBreakdown = stripUndefined(inv.confidenceBreakdown);
  if (inv.formalProofWorkspace) payload.formalProofWorkspace = stripUndefined(inv.formalProofWorkspace);
  if (inv.dependencyGraph) payload.dependencyGraph = stripUndefined(inv.dependencyGraph);
  if (inv.discoveryDashboard) payload.discoveryDashboard = stripUndefined(inv.discoveryDashboard);
  if (inv.externalSyncImports && inv.externalSyncImports.length > 0) {
    payload.externalSyncImports = stripUndefined(inv.externalSyncImports.slice(0, 12));
  }
  if (inv.verdictHistory && inv.verdictHistory.length > 0) {
    payload.verdictHistory = stripUndefined(inv.verdictHistory.slice(-25));
  }
  if (inv.strategyId) payload.strategyId = sanitizeId(inv.strategyId);
  if (inv.origin) payload.origin = inv.origin;

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      return { ...inv, id, ownerId: uid };
    }
    await setDoc(docRef, payload);
    return { ...inv, id, ownerId: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveExperimentRunRecord(
  uid: string,
  run: ExperimentRun
): Promise<ExperimentRun> {
  const id = sanitizeId(run.id);
  const path = `users/${uid}/experiments/${id}`;
  const docRef = doc(db, 'users', uid, 'experiments', id);
  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    investigationId: sanitizeId(run.investigationId),
    title: run.title.slice(0, 240) || 'Python Simulation',
    language: 'python3' as const,
    code: run.code.slice(0, 20000) || '# No code recorded',
    resourceLimits: stripUndefined(run.resourceLimits),
    exitCode: Math.trunc(run.exitCode),
    timedOut: Boolean(run.timedOut),
    durationMs: Math.max(0, Number(run.durationMs) || 0),
    stdout: run.stdout.slice(0, 16000),
    stderr: run.stderr.slice(0, 8000),
    parsedMetrics: stripUndefined(run.parsedMetrics || {}),
    status: run.status,
    createdAt: serverTimestamp(),
  };

  if (run.evidenceLabel) payload.evidenceLabel = run.evidenceLabel;
  if (run.integrityReport) payload.integrityReport = stripUndefined(run.integrityReport);
  if (run.frozenSpec) payload.frozenSpec = stripUndefined(run.frozenSpec);
  if (run.datasetProvenance) payload.datasetProvenance = stripUndefined(run.datasetProvenance);
  if (run.externalEnvironment) payload.externalEnvironment = stripUndefined(run.externalEnvironment);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      return { ...run, id, ownerId: uid };
    }
    await setDoc(docRef, payload);
    return { ...run, id, ownerId: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function savePriorityRecord(
  uid: string,
  item: ResearchPriority
): Promise<ResearchPriority> {
  const id = sanitizeId(item.id);
  const path = `users/${uid}/priorities/${id}`;
  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    title: item.title.slice(0, 240),
    question: item.question.slice(0, 4000),
    domains: clampStringArray(item.domains, 10, 100),
    noveltyScore: Math.min(100, Math.max(0, Number(item.noveltyScore) || 0)),
    testabilityScore: Math.min(100, Math.max(0, Number(item.testabilityScore) || 0)),
    impactScore: Math.min(100, Math.max(0, Number(item.impactScore) || 0)),
    computationalCostScore: Math.min(100, Math.max(0, Number(item.computationalCostScore) || 0)),
    compositePriority: Math.min(100, Math.max(0, Number(item.compositePriority) || 0)),
    rationale: item.rationale.slice(0, 1500),
    status: item.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof item.scientificSignificance === 'number') {
    payload.scientificSignificance = Math.min(100, Math.max(0, item.scientificSignificance));
  }
  if (typeof item.testability === 'number') {
    payload.testability = Math.min(100, Math.max(0, item.testability));
  }
  if (typeof item.evidenceQuality === 'number') {
    payload.evidenceQuality = Math.min(100, Math.max(0, item.evidenceQuality));
  }
  if (typeof item.practicalUtility === 'number') {
    payload.practicalUtility = Math.min(100, Math.max(0, item.practicalUtility));
  }
  if (typeof item.unresolvedResearchGaps === 'number') {
    payload.unresolvedResearchGaps = Math.min(100, Math.max(0, item.unresolvedResearchGaps));
  }
  if (typeof item.verificationCost === 'number') {
    payload.verificationCost = Math.min(100, Math.max(0, item.verificationCost));
  }
  if (item.sourceInvestigationId) {
    payload.sourceInvestigationId = sanitizeId(item.sourceInvestigationId);
  }

  try {
    await setDoc(doc(db, 'users', uid, 'priorities', id), payload);
    return { ...item, id, ownerId: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePriorityStatus(
  uid: string,
  priorityId: string,
  status: ResearchPriority['status']
): Promise<void> {
  const id = sanitizeId(priorityId);
  const path = `users/${uid}/priorities/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'priorities', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInvestigationRecord(
  uid: string,
  investigationId: string
): Promise<void> {
  const id = sanitizeId(investigationId);
  const path = `users/${uid}/investigations/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'investigations', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveUsageSummary(
  uid: string,
  usage: UsageSummary
): Promise<void> {
  const path = `users/${uid}/usage/summary`;
  const ref = doc(db, 'users', uid, 'usage', 'summary');
  const payload = {
    ownerId: uid,
    geminiCalls: Math.max(0, Math.trunc(usage.geminiCalls)),
    literatureQueries: Math.max(0, Math.trunc(usage.literatureQueries)),
    pythonExecutions: Math.max(0, Math.trunc(usage.pythonExecutions)),
    investigationsCompleted: Math.max(0, Math.trunc(usage.investigationsCompleted)),
    verifiedDiscoveries: Math.max(0, Math.trunc(usage.verifiedDiscoveries)),
    refutedHypotheses: Math.max(0, Math.trunc(usage.refutedHypotheses)),
    estimatedTokens: Math.max(0, Math.trunc(usage.estimatedTokens)),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchProofWorkspaces(uid: string): Promise<FormalProofWorkspace[]> {
  const path = `users/${uid}/proofs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'proofs'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<FormalProofWorkspace, 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProofWorkspaceRecord(
  uid: string,
  workspace: FormalProofWorkspace
): Promise<FormalProofWorkspace> {
  const id = sanitizeId(workspace.id);
  const path = `users/${uid}/proofs/${id}`;
  const docRef = doc(db, 'users', uid, 'proofs', id);
  const basePayload: Record<string, unknown> = {
    id,
    ownerId: uid,
    title: workspace.title.slice(0, 240) || 'Formal Proof Specification',
    overallStatus: workspace.overallStatus,
    lean4Spec: workspace.lean4Spec.slice(0, 30000),
    lakefileLean: workspace.lakefileLean.slice(0, 4000),
    leanToolchain: workspace.leanToolchain.slice(0, 120),
    sympyScript: workspace.sympyScript.slice(0, 20000),
    artifacts: stripUndefined(workspace.artifacts.slice(0, 40)),
    placeholderCount: Math.max(0, Math.trunc(workspace.placeholderCount)),
    unapprovedAxiomCount: Math.max(0, Math.trunc(workspace.unapprovedAxiomCount)),
    unresolvedObligationCount: Math.max(0, Math.trunc(workspace.unresolvedObligationCount)),
    aiSketchDisclaimer: workspace.aiSketchDisclaimer.slice(0, 1000),
    updatedAt: serverTimestamp(),
  };

  if (workspace.investigationId) {
    basePayload.investigationId = sanitizeId(workspace.investigationId);
  }
  if (workspace.externalLeanReceipt) {
    basePayload.externalLeanReceipt = stripUndefined(workspace.externalLeanReceipt);
  }

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        title: basePayload.title,
        overallStatus: basePayload.overallStatus,
        lean4Spec: basePayload.lean4Spec,
        sympyScript: basePayload.sympyScript,
        artifacts: basePayload.artifacts,
        placeholderCount: basePayload.placeholderCount,
        unapprovedAxiomCount: basePayload.unapprovedAxiomCount,
        unresolvedObligationCount: basePayload.unresolvedObligationCount,
        ...(basePayload.externalLeanReceipt
          ? { externalLeanReceipt: basePayload.externalLeanReceipt }
          : {}),
        updatedAt: serverTimestamp(),
      });
    }
    return { ...workspace, id, ownerId: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProofWorkspaceRecord(
  uid: string,
  workspaceId: string
): Promise<void> {
  const id = sanitizeId(workspaceId);
  const path = `users/${uid}/proofs/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'proofs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


export async function saveStrategyRecord(
  uid: string,
  strategy: ResearchStrategy
): Promise<ResearchStrategy> {
  const id = sanitizeId(strategy.id);
  const path = `users/${uid}/strategies/${id}`;
  const ref = doc(db, 'users', uid, 'strategies', id);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      const payload: Record<string, unknown> = {
        id,
        ownerId: uid,
        name: strategy.name.slice(0, 160),
        description: strategy.description.slice(0, 800),
        promptDirective: strategy.promptDirective.slice(0, 1500),
        criticWeight: Math.min(100, Math.max(0, Number(strategy.criticWeight) || 0)),
        crossDomainWeight: Math.min(100, Math.max(0, Number(strategy.crossDomainWeight) || 0)),
        origin: strategy.origin,
        status: strategy.status,
        trials: Math.max(0, Math.trunc(strategy.trials)),
        verifiedCount: Math.max(0, Math.trunc(strategy.verifiedCount)),
        refutedCount: Math.max(0, Math.trunc(strategy.refutedCount)),
        failedCount: Math.max(0, Math.trunc(strategy.failedCount)),
        avgAccuracy: Math.min(100, Math.max(0, Number(strategy.avgAccuracy) || 0)),
        avgTokens: Math.max(0, Number(strategy.avgTokens) || 0),
        fitnessScore: Math.min(100, Math.max(0, Number(strategy.fitnessScore) || 0)),
        evidenceNote: strategy.evidenceNote.slice(0, 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (strategy.parentStrategyId) {
        payload.parentStrategyId = sanitizeId(strategy.parentStrategyId);
      }
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, {
        status: strategy.status,
        trials: Math.max(0, Math.trunc(strategy.trials)),
        verifiedCount: Math.max(0, Math.trunc(strategy.verifiedCount)),
        refutedCount: Math.max(0, Math.trunc(strategy.refutedCount)),
        failedCount: Math.max(0, Math.trunc(strategy.failedCount)),
        avgAccuracy: Math.min(100, Math.max(0, Number(strategy.avgAccuracy) || 0)),
        avgTokens: Math.max(0, Number(strategy.avgTokens) || 0),
        fitnessScore: Math.min(100, Math.max(0, Number(strategy.fitnessScore) || 0)),
        evidenceNote: strategy.evidenceNote.slice(0, 1000),
        updatedAt: serverTimestamp(),
      });
    }
    return { ...strategy, id, ownerId: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAssociationRecord(
  uid: string,
  link: AssociationLink
): Promise<AssociationLink> {
  const id = sanitizeId(link.id);
  const path = `users/${uid}/associations/${id}`;
  const docRef = doc(db, 'users', uid, 'associations', id);
  const payload = {
    id,
    ownerId: uid,
    sourceLabel: link.sourceLabel.slice(0, 240) || 'Source Concept',
    sourceKind: link.sourceKind,
    sourceDomain: link.sourceDomain.slice(0, 120),
    targetLabel: link.targetLabel.slice(0, 240) || 'Target Concept',
    targetKind: link.targetKind,
    targetDomain: link.targetDomain.slice(0, 120),
    relationship: link.relationship.slice(0, 160) || 'structural parallel',
    rationale: link.rationale.slice(0, 1200),
    noveltyEstimate: Math.min(100, Math.max(0, Number(link.noveltyEstimate) || 0)),
    verificationStatus: link.verificationStatus,
    supportingIds: clampStringArray(link.supportingIds, 10, 128),
    discoveredAutonomously: Boolean(link.discoveredAutonomously),
    createdAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      return { ...link, id, ownerId: uid };
    }
    await setDoc(docRef, payload);
    return { ...link, id, ownerId: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveDreamRecord(
  uid: string,
  dream: DreamHypothesis
): Promise<DreamHypothesis> {
  const id = sanitizeId(dream.id);
  const path = `users/${uid}/dreams/${id}`;
  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    title: dream.title.slice(0, 240),
    statement: dream.statement.slice(0, 1500),
    mathematicalForm: dream.mathematicalForm.slice(0, 800),
    invertedAssumption: dream.invertedAssumption.slice(0, 800),
    sourceDomains: clampStringArray(dream.sourceDomains, 6, 100),
    structuralAnalogy: dream.structuralAnalogy.slice(0, 1200),
    falsificationTest: dream.falsificationTest.slice(0, 1000),
    classification: 'untested',
    sourceInvestigationIds: clampStringArray(dream.sourceInvestigationIds, 10, 128),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'dreams', id), payload);
    return { ...dream, id, ownerId: uid, classification: 'untested' };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDreamStatus(
  uid: string,
  dreamId: string,
  classification: DreamHypothesis['classification'],
  linkedInvestigationId?: string
): Promise<void> {
  const id = sanitizeId(dreamId);
  const path = `users/${uid}/dreams/${id}`;
  const updateData: Record<string, unknown> = { classification };
  if (linkedInvestigationId) {
    updateData.linkedInvestigationId = sanitizeId(linkedInvestigationId);
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'dreams', id), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveBenchmarkRecord(
  uid: string,
  bench: BenchmarkRun
): Promise<BenchmarkRun> {
  const id = sanitizeId(bench.id);
  const path = `users/${uid}/benchmarks/${id}`;
  const payload = {
    id,
    ownerId: uid,
    taskId: bench.taskId.slice(0, 128),
    taskTitle: bench.taskTitle.slice(0, 240),
    domain: bench.domain.slice(0, 120),
    prompt: bench.prompt.slice(0, 1200),
    winner: bench.winner,
    amplificationDelta: Math.min(100, Math.max(-100, Number(bench.amplificationDelta) || 0)),
    summary: bench.summary.slice(0, 2000),
    results: bench.results.slice(0, 4),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'benchmarks', id), payload);
    return { ...bench, id, ownerId: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveAutonomyState(
  uid: string,
  state: AutonomyState
): Promise<void> {
  const path = `users/${uid}/autonomy/state`;
  const ref = doc(db, 'users', uid, 'autonomy', 'state');
  const payload: Record<string, unknown> = {
    ownerId: uid,
    status: state.status,
    maxCycles: Math.min(5, Math.max(1, Math.trunc(state.maxCycles))),
    completedCycles: Math.min(5, Math.max(0, Math.trunc(state.completedCycles))),
    maxApiCallsPerRun: Math.min(30, Math.max(1, Math.trunc(state.maxApiCallsPerRun))),
    apiCallsUsedInRun: Math.max(0, Math.trunc(state.apiCallsUsedInRun)),
    maxSandboxRunsPerRun: Math.min(12, Math.max(1, Math.trunc(state.maxSandboxRunsPerRun))),
    sandboxRunsUsedInRun: Math.max(0, Math.trunc(state.sandboxRunsUsedInRun)),
    allowPaidServices: false,
    lastMessage: state.lastMessage.slice(0, 500),
    updatedAt: serverTimestamp(),
  };

  if (state.activePriorityId) payload.activePriorityId = sanitizeId(state.activePriorityId);
  if (state.checkpointStage) payload.checkpointStage = state.checkpointStage.slice(0, 40);
  if (state.checkpointPayloadJson) {
    payload.checkpointPayloadJson = state.checkpointPayloadJson.slice(0, 16000);
  }

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
