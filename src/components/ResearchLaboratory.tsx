import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Compass,
  Database,
  Download,
  ExternalLink,
  FlaskConical,
  Loader2,
  Play,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Upload,
  Wrench,
  XCircle,
} from 'lucide-react';
import { EvidenceBadge, OmegaConfidencePanel } from './EvidenceBadge.tsx';
import type {
  Citation,
  CriticReport,
  CycleStage,
  DatasetProvenance,
  DiscoveryClassification,
  DiscoveryConfidenceBreakdown,
  ExperimentCapabilityReport,
  ExperimentRun,
  ExternalResearchPackage,
  FinancialDiscoveryAudit,
  FinancialFocusArea,
  FrozenExperimentSpec,
  HypothesisData,
  IntegrityAuditReport,
  Investigation,
  KnowledgeSourceId,
  KnowledgeSourceStatus,
  LabMode,
  MathematicalModelIntegrity,
  MultiAgentResolution,
  ObservationBreakdown,
  OriginalityReport,
  PreservedHypothesisSpec,
  RecoveryAttemptRecord,
  ResearchPriority,
  ResearchStrategy,
  SandboxExecutionResult,
  SemanticRetrievalReport,
  VerificationResult,
} from '../types/genesis.ts';

const ALL_KNOWLEDGE_SOURCES: Array<{ id: KnowledgeSourceId; label: string }> = [
  { id: 'OpenAlex', label: 'OpenAlex' },
  { id: 'arXiv', label: 'arXiv' },
  { id: 'Crossref', label: 'Crossref' },
  { id: 'SemanticScholar', label: 'Semantic Scholar' },
  { id: 'PubMed', label: 'PubMed' },
  { id: 'Wikidata', label: 'Wikidata' },
  { id: 'NASA', label: 'NASA OSDR' },
  { id: 'DataCommons', label: 'Data Commons' },
];

const STARTER_PROMPTS = [
  {
    label: 'Network Synchronization',
    mode: 'general' as LabMode,
    domains: ['Graph Theory', 'Dynamical Systems'],
    question:
      'Do scale-free degree distributions improve phase-locking resilience under random node failures compared to Watts-Strogatz small-world networks in Kuramoto oscillators?',
  },
  {
    label: 'Stochastic Resonance',
    mode: 'general' as LabMode,
    domains: ['Neuroscience', 'Signal Processing'],
    question:
      'Does additive Gaussian noise within an optimal variance band measurably increase mutual information for sub-threshold periodic signals in discrete integrate-and-fire neurons?',
  },
  {
    label: 'Spatial Ecology Stability',
    mode: 'general' as LabMode,
    domains: ['Theoretical Ecology', 'Stochastic Modeling'],
    question:
      'Does partitioning habitat into partially connected refugia patches reduce extinction probability in finite-population Lotka-Volterra predator-prey dynamics?',
  },
  {
    label: 'Vault Liquidity Dependency Graph',
    mode: 'financial_discovery' as LabMode,
    domains: ['Graph Theory', 'Credit & Collateral Risk'],
    question:
      'In multi-vault lending protocols sharing underlying liquidity pools, does overlapping redemption dependency reduce immediate portfolio liquidity coverage relative to advertised protocol TVL when tested on live DeFiLlama records?',
  },
  {
    label: 'Hyperliquid Basis & Funding',
    mode: 'financial_discovery' as LabMode,
    domains: ['Market Microstructure', 'Hyperliquid'],
    question:
      'Does perpetual funding rate dispersion on Hyperliquid correlate with mark-to-oracle basis divergence across assets after accounting for realistic taker fees and latency?',
  },
];

const FINANCIAL_FOCUS_OPTIONS: Array<{ id: FinancialFocusArea; label: string }> = [
  { id: 'graph_theory', label: 'Graph Theory' },
  { id: 'credit_collateral', label: 'Credit & Collateral' },
  { id: 'liquidity_dependencies', label: 'Liquidity Deps' },
  { id: 'market_microstructure', label: 'Microstructure' },
  { id: 'flash_loan_economics', label: 'Flash-Loan Econ' },
  { id: 'hyperliquid_hyperevm', label: 'Hyperliquid / EVM' },
  { id: 'programmable_contracts', label: 'Contracts' },
  { id: 'settlement_infrastructure', label: 'Settlement' },
  { id: 'mechanism_design', label: 'Mechanism Design' },
];

const DISCIPLINES = [
  'Statistical Mechanics',
  'Epidemiology',
  'Graph Theory',
  'Neuroscience',
  'Information Theory',
  'Evolutionary Game Theory',
  'Queuing Theory',
  'Thermodynamics',
  'Number Theory',
  'Theoretical Ecology',
];

const STAGE_ORDER: Array<{ id: CycleStage; label: string }> = [
  { id: 'observe', label: '1. Observe' },
  { id: 'hypothesize', label: '2. Hypothesize' },
  { id: 'criticize', label: '3. Criticize' },
  { id: 'experiment', label: '4. Experiment' },
  { id: 'verify', label: '5. Verify' },
  { id: 'remember', label: '6. Remember' },
  { id: 'repeat', label: '7. Repeat' },
];

interface UsageDelta {
  geminiCalls?: number;
  literatureQueries?: number;
  pythonExecutions?: number;
  investigationsCompleted?: number;
  verifiedDiscoveries?: number;
  refutedHypotheses?: number;
  estimatedTokens?: number;
}

interface Props {
  ownerId: string;
  isSignedIn: boolean;
  existingInvestigations?: Investigation[];
  initialSeed?: {
    question: string;
    domains: string[];
    priorityId?: string;
    origin?: Investigation['origin'];
  } | null;
  activeStrategy?: ResearchStrategy;
  enabledSources: KnowledgeSourceId[];
  onToggleSource: (source: KnowledgeSourceId) => void;
  onClearSeed: () => void;
  onStageChange: (stage: CycleStage | null) => void;
  onRecordSaved: (
    investigation: Investigation,
    experimentRuns: ExperimentRun[],
    followUpPriorities: ResearchPriority[]
  ) => Promise<void>;
  onIncrementUsage: (delta: UsageDelta) => Promise<void>;
  onSignInRequest: () => void;
}

export const ResearchLaboratory: React.FC<Props> = ({
  ownerId,
  isSignedIn,
  existingInvestigations = [],
  initialSeed,
  activeStrategy,
  enabledSources,
  onToggleSource,
  onClearSeed,
  onStageChange,
  onRecordSaved,
  onIncrementUsage,
  onSignInRequest,
}) => {
  const [labMode, setLabMode] = useState<LabMode>('general');
  const [focusAreas, setFocusAreas] = useState<FinancialFocusArea[]>([
    'graph_theory',
    'liquidity_dependencies',
  ]);
  const [question, setQuestion] = useState(STARTER_PROMPTS[0].question);
  const [domainsInput, setDomainsInput] = useState(
    STARTER_PROMPTS[0].domains.join(', ')
  );
  const [disciplineA, setDisciplineA] = useState('Graph Theory');
  const [disciplineB, setDisciplineB] = useState('Neuroscience');
  const [activeOrigin, setActiveOrigin] =
    useState<Investigation['origin']>('laboratory');

  const [savedDatasets, setSavedDatasets] = useState<DatasetProvenance[]>([]);
  const [selectedDatasetIds, setSelectedDatasetIds] = useState<string[]>([]);
  const [acquiringSource, setAcquiringSource] = useState<string | null>(null);
  const [uploadingDataset, setUploadingDataset] = useState(false);
  const [dataMessage, setDataMessage] = useState('');

  const [runningStage, setRunningStage] = useState<CycleStage | null>(null);
  const [completedStages, setCompletedStages] = useState<CycleStage[]>([]);
  const [error, setError] = useState('');

  // Investigation working state
  const [invId, setInvId] = useState(() => `inv_${Date.now()}`);
  const [title, setTitle] = useState('');
  const [observationSummary, setObservationSummary] = useState('');
  const [observationBreakdown, setObservationBreakdown] =
    useState<ObservationBreakdown | null>(null);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [semanticRetrieval, setSemanticRetrieval] =
    useState<SemanticRetrievalReport | null>(null);
  const [showRejectedCites, setShowRejectedCites] = useState(false);
  const [sourceStatuses, setSourceStatuses] = useState<KnowledgeSourceStatus[]>([]);
  const [hypothesis, setHypothesis] = useState<HypothesisData | null>(null);
  const [preservedHypothesis, setPreservedHypothesis] =
    useState<PreservedHypothesisSpec | null>(null);
  const [mathIntegrity, setMathIntegrity] =
    useState<MathematicalModelIntegrity | null>(null);
  const [antiResurfaceWarning, setAntiResurfaceWarning] = useState<string | null>(null);
  const [criticReport, setCriticReport] = useState<CriticReport | null>(null);
  const [expTitle, setExpTitle] = useState('');
  const [pythonCode, setPythonCode] = useState('');
  const [capabilityReport, setCapabilityReport] =
    useState<ExperimentCapabilityReport | null>(null);
  const [frozenSpec, setFrozenSpec] = useState<FrozenExperimentSpec | null>(null);
  const [sandboxResult, setSandboxResult] = useState<SandboxExecutionResult | null>(
    null
  );
  const [integrityReport, setIntegrityReport] =
    useState<IntegrityAuditReport | null>(null);
  const [recoveryAttempts, setRecoveryAttempts] = useState<RecoveryAttemptRecord[]>([]);
  const [showBridgeImport, setShowBridgeImport] = useState(false);
  const [bridgeImportJson, setBridgeImportJson] = useState('');
  const [bridgeMessage, setBridgeMessage] = useState('');
  const [originalityReport, setOriginalityReport] =
    useState<OriginalityReport | null>(null);
  const [agentResolution, setAgentResolution] =
    useState<MultiAgentResolution | null>(null);
  const [financialAudit, setFinancialAudit] =
    useState<FinancialDiscoveryAudit | null>(null);
  const [confidenceBreakdown, setConfidenceBreakdown] =
    useState<DiscoveryConfidenceBreakdown | null>(null);
  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [followUps, setFollowUps] = useState<
    Array<{
      title: string;
      question: string;
      domains: string[];
      noveltyScore: number;
      testabilityScore: number;
      impactScore: number;
      computationalCostScore: number;
      scientificSignificance?: number;
      testability?: number;
      evidenceQuality?: number;
      practicalUtility?: number;
      unresolvedResearchGaps?: number;
      verificationCost?: number;
      rationale: string;
    }>
  >([]);
  const [savedFlag, setSavedFlag] = useState(false);

  const loadDatasets = async () => {
    try {
      const res = await fetch('/api/data/datasets');
      if (res.ok) {
        const data = (await res.json()) as { datasets?: DatasetProvenance[] };
        setSavedDatasets(data.datasets || []);
      }
    } catch {
      // ignore initial dataset fetch errors
    }
  };

  useEffect(() => {
    void loadDatasets();
  }, []);

  useEffect(() => {
    if (initialSeed?.question) {
      resetWorkbench();
      setQuestion(initialSeed.question);
      setDomainsInput(initialSeed.domains.join(', '));
      setActiveOrigin(initialSeed.origin || 'laboratory');
      onClearSeed();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSeed]);

  const parsedDomains = domainsInput
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean)
    .slice(0, 6);

  const resetWorkbench = () => {
    setInvId(`inv_${Date.now()}`);
    setTitle('');
    setObservationSummary('');
    setObservationBreakdown(null);
    setCitations([]);
    setSemanticRetrieval(null);
    setShowRejectedCites(false);
    setSourceStatuses([]);
    setHypothesis(null);
    setPreservedHypothesis(null);
    setMathIntegrity(null);
    setAntiResurfaceWarning(null);
    setCriticReport(null);
    setExpTitle('');
    setPythonCode('');
    setCapabilityReport(null);
    setFrozenSpec(null);
    setSandboxResult(null);
    setIntegrityReport(null);
    setRecoveryAttempts([]);
    setShowBridgeImport(false);
    setBridgeImportJson('');
    setBridgeMessage('');
    setOriginalityReport(null);
    setAgentResolution(null);
    setFinancialAudit(null);
    setConfidenceBreakdown(null);
    setVerification(null);
    setFollowUps([]);
    setCompletedStages([]);
    setRunningStage(null);
    setSavedFlag(false);
    setError('');
    setActiveOrigin('laboratory');
    onStageChange(null);
  };

  const handleAcquireLiveDataset = async (
    source: 'defillama' | 'mempool_space' | 'hyperliquid' | 'world_bank',
    query?: string
  ) => {
    setAcquiringSource(`${source}:${query || ''}`);
    setDataMessage('');
    setError('');
    try {
      const res = await fetch('/api/data/acquire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source, query, limit: 50 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Data acquisition failed.');
      const prov = data.provenance as DatasetProvenance;
      setSavedDatasets((prev) => [prov, ...prev.filter((d) => d.id !== prov.id)]);
      setSelectedDatasetIds((prev) => [prov.id, ...prev.filter((id) => id !== prov.id)].slice(0, 3));
      setDataMessage(`Acquired "${prov.name}" (${prov.rowCount} rows, sha256:${prov.sha256.slice(0, 10)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Live data fetch failed.');
    } finally {
      setAcquiringSource(null);
    }
  };

  const handleUploadDatasetFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Uploaded dataset must be under 2 MB.');
      return;
    }
    const lower = file.name.toLowerCase();
    const format: 'csv' | 'json' | 'sqlite' | null = lower.endsWith('.csv')
      ? 'csv'
      : lower.endsWith('.json')
      ? 'json'
      : lower.endsWith('.sqlite') || lower.endsWith('.db') || lower.endsWith('.sqlite3')
      ? 'sqlite'
      : null;
    if (!format) {
      setError('Unsupported file format. Upload .csv, .json, .sqlite, or .db.');
      return;
    }

    setUploadingDataset(true);
    setError('');
    setDataMessage('');
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const idx = result.indexOf(',');
          resolve(idx >= 0 ? result.slice(idx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/data/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: file.name,
          format,
          content: base64,
          isBase64: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dataset upload failed.');
      const prov = data.provenance as DatasetProvenance;
      setSavedDatasets((prev) => [prov, ...prev.filter((d) => d.id !== prov.id)]);
      setSelectedDatasetIds((prev) => [prov.id, ...prev.filter((id) => id !== prov.id)].slice(0, 3));
      setDataMessage(`Verified upload "${prov.name}" (${prov.rowCount} rows, missing ${prov.missingObservationCount}, sha256:${prov.sha256.slice(0, 10)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingDataset(false);
    }
  };

  const markCompleted = (stage: CycleStage) => {
    setCompletedStages((prev) => (prev.includes(stage) ? prev : [...prev, stage]));
  };

  const handleSparkCuriosity = async () => {
    setError('');
    setRunningStage('observe');
    onStageChange('observe');
    try {
      const res = await fetch('/api/research/curiosity-spark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ disciplineA, disciplineB, enabledSources }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Curiosity Spark failed.');
      resetWorkbench();
      setQuestion(data.question);
      setDomainsInput(`${disciplineA}, ${disciplineB}`);
      if (Array.isArray(data.citations)) {
        setCitations(data.citations);
      }
      if (Array.isArray(data.sourceStatuses)) {
        setSourceStatuses(data.sourceStatuses);
      }
      await onIncrementUsage({
        geminiCalls: 1,
        literatureQueries: data.sourcesQueried || enabledSources.length,
        estimatedTokens: data.usage?.tokens || 0,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Curiosity Spark error.');
    } finally {
      setRunningStage(null);
      onStageChange(null);
    }
  };

  const executeObserve = async () => {
    setRunningStage('observe');
    onStageChange('observe');
    const res = await fetch('/api/research/observe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        domains: parsedDomains,
        enabledSources,
        labMode,
        datasetIds: selectedDatasetIds,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Observe step failed.');

    setTitle(data.title || question.slice(0, 100));
    setObservationSummary(data.observationSummary || '');
    setObservationBreakdown(data.observationBreakdown || null);
    setCitations(Array.isArray(data.citations) ? data.citations : []);
    setSemanticRetrieval(data.semanticRetrieval || null);
    setSourceStatuses(Array.isArray(data.sourceStatuses) ? data.sourceStatuses : []);
    if (Array.isArray(data.detectedDomains) && data.detectedDomains.length > 0) {
      setDomainsInput(data.detectedDomains.join(', '));
    }
    markCompleted('observe');
    await onIncrementUsage({
      geminiCalls: 1,
      literatureQueries: data.sourcesQueried || enabledSources.length,
      estimatedTokens: data.usage?.tokens || 0,
    });
    return {
      title: data.title as string,
      observationSummary: data.observationSummary as string,
      observationBreakdown: data.observationBreakdown as ObservationBreakdown | undefined,
      citations: (data.citations || []) as Citation[],
      semanticRetrieval: data.semanticRetrieval as SemanticRetrievalReport | undefined,
      domains: (data.detectedDomains || parsedDomains) as string[],
    };
  };

  const executeHypothesize = async (
    obsSummary: string,
    obsCitations: Citation[]
  ) => {
    setRunningStage('hypothesize');
    onStageChange('hypothesize');
    const res = await fetch('/api/research/hypothesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        observationSummary: obsSummary,
        citations: obsCitations,
        strategyDirective: activeStrategy?.promptDirective,
        labMode,
        datasetIds: selectedDatasetIds,
        existingInvestigations: existingInvestigations.slice(0, 25),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Hypothesize step failed.');
    setHypothesis(data.hypothesis);
    setPreservedHypothesis(data.preservedHypothesis || null);
    setMathIntegrity(data.mathIntegrity || null);
    if (data.antiResurface?.warning) {
      setAntiResurfaceWarning(data.antiResurface.warning);
    } else {
      setAntiResurfaceWarning(null);
    }
    markCompleted('hypothesize');
    await onIncrementUsage({
      geminiCalls: 1,
      estimatedTokens: data.usage?.tokens || 0,
    });
    return {
      hypothesis: data.hypothesis as HypothesisData,
      preservedHypothesis: data.preservedHypothesis as PreservedHypothesisSpec | undefined,
      mathIntegrity: data.mathIntegrity as MathematicalModelIntegrity | undefined,
    };
  };

  const executeCriticize = async (hyp: HypothesisData) => {
    setRunningStage('criticize');
    onStageChange('criticize');
    const res = await fetch('/api/research/criticize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, hypothesis: hyp }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Criticize step failed.');
    setCriticReport(data.criticReport);
    markCompleted('criticize');
    await onIncrementUsage({
      geminiCalls: 1,
      estimatedTokens: data.usage?.tokens || 0,
    });
    return data.criticReport as CriticReport;
  };

  const executeExperiment = async (
    hyp: HypothesisData,
    critic: CriticReport
  ) => {
    setRunningStage('experiment');
    onStageChange('experiment');
    const designRes = await fetch('/api/research/design-experiment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        hypothesis: hyp,
        criticReport: critic,
        labMode,
        datasetIds: selectedDatasetIds,
      }),
    });
    const designData = await designRes.json();
    if (!designRes.ok) {
      throw new Error(designData.error || 'Experiment design failed.');
    }

    const cap = (designData.capabilityReport || null) as ExperimentCapabilityReport | null;
    setCapabilityReport(cap);
    setExpTitle(designData.title || 'Python Experiment');
    setPythonCode(designData.code || '');
    setFrozenSpec(designData.frozenSpec || null);

    if ((designData.usage?.tokens || 0) > 0) {
      await onIncrementUsage({
        geminiCalls: 1,
        estimatedTokens: designData.usage?.tokens || 0,
      });
    }

    // §4 Capability Gate: Never fake unavailable benchmarks with RNG simulations!
    if (designData.requiresExternalExecution) {
      const blockedIntegrity: IntegrityAuditReport = {
        executionStatus: 'blocked',
        scientificVerdict: 'BLOCKED',
        unicodeArtifactsDetected: [],
        astSyntaxValid: true,
        circularityFlags: [],
        usesExternalDataset: selectedDatasetIds.length > 0,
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
          summary: 'No synthetic simulation substituted for unavailable libraries/hardware.',
        },
        passed: false,
        summary: `BLOCKED (${cap?.category || 'external_execution_required'}): ${cap?.rationale || 'External execution required.'}`,
      };
      const blockedSandbox: SandboxExecutionResult = {
        exitCode: 1,
        timedOut: false,
        durationMs: 0,
        stdout: '',
        stderr: `BLOCKED: ${cap?.missingCapabilities.join('; ') || 'External libraries required.'}`,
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
      setSandboxResult(blockedSandbox);
      setIntegrityReport(blockedIntegrity);
      markCompleted('experiment');
      return {
        expTitle: designData.title as string,
        code: '',
        frozen: (designData.frozenSpec || null) as FrozenExperimentSpec | null,
        capability: cap,
        sandbox: blockedSandbox,
      };
    }

    const execRes = await fetch('/api/research/execute-experiment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: designData.code,
        labMode,
        datasetIds: selectedDatasetIds,
        frozenSpec: designData.frozenSpec,
      }),
    });
    const execData = (await execRes.json()) as SandboxExecutionResult & {
      finalCode?: string;
      error?: string;
    };
    if (!execRes.ok) {
      throw new Error(execData.error || 'Sandbox execution failed.');
    }

    if (execData.finalCode) {
      setPythonCode(execData.finalCode);
    }
    setSandboxResult(execData);
    setIntegrityReport(execData.integrityReport || null);
    markCompleted('experiment');
    await onIncrementUsage({ pythonExecutions: 1 });

    return {
      expTitle: designData.title as string,
      code: (execData.finalCode || designData.code) as string,
      frozen: (designData.frozenSpec || null) as FrozenExperimentSpec | null,
      capability: cap,
      sandbox: execData,
    };
  };

  const executeAutonomousRecovery = async (
    hyp: HypothesisData,
    critic: CriticReport,
    failedCode: string,
    failedAudit: IntegrityAuditReport,
    frozen: FrozenExperimentSpec | null
  ) => {
    const res = await fetch('/api/research/recover-experiment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        hypothesis: hyp,
        criticReport: critic,
        failedExperimentId: `exp_invalid_${Date.now()}`,
        failedCode,
        failedIntegrity: failedAudit,
        frozenSpec: frozen || undefined,
        labMode,
        datasetIds: selectedDatasetIds,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Autonomous recovery failed.');
    if (data.recoveryRecord) {
      setRecoveryAttempts((prev) => [...prev, data.recoveryRecord as RecoveryAttemptRecord]);
    }
    if (data.replacement) {
      setPythonCode(data.replacement.code);
      setSandboxResult(data.replacement.sandboxResult);
      setIntegrityReport(data.replacement.integrityReport);
      await onIncrementUsage({ pythonExecutions: 1 });
      return {
        recovered: true,
        code: data.replacement.code as string,
        sandbox: data.replacement.sandboxResult as SandboxExecutionResult,
        record: data.recoveryRecord as RecoveryAttemptRecord,
      };
    }
    return {
      recovered: false,
      record: data.recoveryRecord as RecoveryAttemptRecord,
    };
  };

  const handleExportBridgePackage = async () => {
    if (!hypothesis) return;
    setError('');
    setBridgeMessage('');
    try {
      const invSnapshot: Investigation = {
        id: invId,
        ownerId,
        title: title || question.slice(0, 120),
        question,
        domains: parsedDomains.length > 0 ? parsedDomains : ['General Science'],
        status: 'verifying',
        classification: 'inconclusive',
        evidenceLabel: integrityReport?.scientificVerdict || 'BLOCKED',
        labMode,
        observationSummary: observationSummary || '',
        citations,
        semanticRetrieval: semanticRetrieval || undefined,
        preservedHypothesis: preservedHypothesis || undefined,
        hypothesis,
        mathIntegrity: mathIntegrity || undefined,
        criticReport: criticReport || {
          vulnerabilities: [],
          logicalGaps: [],
          confounders: [],
          falsificationCriteria: 'Null baseline comparison',
          severityScore: 50,
        },
        capabilityReport: capabilityReport || undefined,
        frozenSpec: frozenSpec || undefined,
        verification: verification || {
          verdict: 'inconclusive',
          evidenceLabel: 'BLOCKED',
          confidenceLevel: 'insufficient',
          reasoning: 'Pending external execution.',
          evidenceLinks: [],
          limitations: [],
        },
        followUpQuestions: [],
        experimentIds: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const res = await fetch('/api/bridge/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          investigationId: invId,
          investigation: invSnapshot,
          preservedHypothesis,
          capabilityReport,
          mathIntegrity,
        }),
      });
      const pkg = (await res.json()) as ExternalResearchPackage & { error?: string };
      if (!res.ok) throw new Error(pkg.error || 'Failed to generate external bridge package.');

      const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `genesis_bridge_${invId}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBridgeMessage(`Exported External Research Package ${pkg.packageId} (includes CLAUDE_PROMPT.md, requirements.txt, run_experiment.py, OUTPUT_SCHEMA.json).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export bridge package failed.');
    }
  };

  const handleImportBridgeResult = async () => {
    if (!bridgeImportJson.trim()) return;
    setError('');
    setBridgeMessage('');
    try {
      const parsed = JSON.parse(bridgeImportJson);
      const submission = { ...parsed, investigationId: invId };
      const res = await fetch('/api/bridge/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission,
          investigation: hypothesis
            ? {
                id: invId,
                ownerId,
                title: title || question.slice(0, 120),
                question,
                domains: parsedDomains,
                status: 'in_progress',
                classification: 'inconclusive',
                labMode,
                observationSummary,
                citations,
                hypothesis,
                criticReport,
                frozenSpec,
                verification: verification || {
                  verdict: 'inconclusive',
                  confidenceLevel: 'insufficient',
                  reasoning: '',
                  evidenceLinks: [],
                  limitations: [],
                },
                followUpQuestions: [],
                experimentIds: [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bridge import failed.');

      const expRun = data.experimentRun as ExperimentRun;
      setPythonCode(expRun.code);
      setSandboxResult({
        exitCode: expRun.exitCode,
        timedOut: expRun.timedOut,
        durationMs: expRun.durationMs,
        stdout: expRun.stdout,
        stderr: expRun.stderr,
        parsedMetrics: expRun.parsedMetrics,
        status: expRun.status,
        resourceLimits: expRun.resourceLimits,
        integrityReport: expRun.integrityReport,
      });
      setIntegrityReport(data.integrityReport || null);
      const reasons = Array.isArray(data.rejectedReasons) ? data.rejectedReasons : [];
      setBridgeMessage(
        reasons.length > 0
          ? `External Import Rejected (${data.verdict}): ${reasons.join('; ')}`
          : `External Import Audited → ${data.verdict} (${data.classification}). Click "Next: Verify Result" to synthesize final panel verdict.`
      );
      if (reasons.length === 0) {
        setShowBridgeImport(false);
        setBridgeImportJson('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid external import JSON.');
    }
  };

  const executeRerunSandbox = async () => {
    if (!pythonCode.trim()) return;
    setError('');
    setRunningStage('experiment');
    onStageChange('experiment');
    try {
      const execRes = await fetch('/api/research/execute-experiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: pythonCode,
          labMode,
          datasetIds: selectedDatasetIds,
          frozenSpec,
        }),
      });
      const execData = (await execRes.json()) as SandboxExecutionResult & {
        finalCode?: string;
        error?: string;
      };
      if (!execRes.ok) throw new Error(execData.error || 'Sandbox execution failed.');
      if (execData.finalCode) setPythonCode(execData.finalCode);
      setSandboxResult(execData);
      setIntegrityReport(execData.integrityReport || null);
      setSavedFlag(false);
      await onIncrementUsage({ pythonExecutions: 1 });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sandbox re-run failed.');
    } finally {
      setRunningStage(null);
      onStageChange(null);
    }
  };

  const executeVerify = async (
    doms: string[],
    cites: Citation[],
    hyp: HypothesisData,
    critic: CriticReport,
    sandbox: SandboxExecutionResult,
    codeUsed: string,
    extras?: {
      capReport?: ExperimentCapabilityReport | null;
      mathInt?: MathematicalModelIntegrity | null;
    }
  ) => {
    setRunningStage('verify');
    onStageChange('verify');
    const res = await fetch('/api/research/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        domains: doms,
        citations: cites,
        hypothesis: hyp,
        criticReport: critic,
        sandboxResult: sandbox,
        integrityReport: sandbox.integrityReport || integrityReport,
        capabilityReport: extras?.capReport ?? capabilityReport,
        mathIntegrity: extras?.mathInt ?? mathIntegrity,
        labMode,
        datasetIds: selectedDatasetIds,
        pythonCode: codeUsed,
        focusAreas: labMode === 'financial_discovery' ? focusAreas : undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Verification failed.');

    setVerification(data.verification);
    setFollowUps(Array.isArray(data.followUpQuestions) ? data.followUpQuestions : []);
    setOriginalityReport(data.originalityReport || null);
    setAgentResolution(data.agentResolution || null);
    setFinancialAudit(data.financialAudit || null);
    setConfidenceBreakdown(data.confidenceBreakdown || null);
    markCompleted('verify');
    await onIncrementUsage({
      geminiCalls: 1,
      estimatedTokens: data.usage?.tokens || 0,
    });
    return {
      verification: data.verification as VerificationResult,
      followUps: (data.followUpQuestions || []) as typeof followUps,
      originalityReport: data.originalityReport as OriginalityReport | undefined,
      agentResolution: data.agentResolution as MultiAgentResolution | undefined,
      financialAudit: data.financialAudit as FinancialDiscoveryAudit | undefined,
      confidenceBreakdown: data.confidenceBreakdown as DiscoveryConfidenceBreakdown | undefined,
    };
  };

  const commitToMemory = async (
    invTitle: string,
    doms: string[],
    obsSummary: string,
    cites: Citation[],
    hyp: HypothesisData,
    critic: CriticReport,
    expRunTitle: string,
    code: string,
    sandbox: SandboxExecutionResult,
    verif: VerificationResult,
    nextQuestions: typeof followUps,
    extras?: {
      obsBreakdown?: ObservationBreakdown;
      semanticRet?: SemanticRetrievalReport | null;
      preservedHyp?: PreservedHypothesisSpec | null;
      mathInt?: MathematicalModelIntegrity | null;
      capReport?: ExperimentCapabilityReport | null;
      frozen?: FrozenExperimentSpec | null;
      recAttempts?: RecoveryAttemptRecord[];
      origReport?: OriginalityReport | null;
      agentRes?: MultiAgentResolution | null;
      finAudit?: FinancialDiscoveryAudit | null;
      confBreakdown?: DiscoveryConfidenceBreakdown | null;
    }
  ) => {
    setRunningStage('remember');
    onStageChange('remember');
    const nowIso = new Date().toISOString();
    const expId = `exp_${Date.now()}`;
    const attachedDatasets = savedDatasets.filter((d) =>
      selectedDatasetIds.includes(d.id)
    );
    const activeIntegrity = sandbox.integrityReport || integrityReport || undefined;
    const effectiveEvidenceLabel =
      verif.evidenceLabel || activeIntegrity?.scientificVerdict || 'UNVERIFIED_HYPOTHESIS';

    const experimentRecord: ExperimentRun = {
      id: expId,
      ownerId,
      investigationId: invId,
      title: expRunTitle || 'Numerical Simulation',
      language: 'python3',
      code,
      resourceLimits: sandbox.resourceLimits,
      exitCode: sandbox.exitCode,
      timedOut: sandbox.timedOut,
      durationMs: sandbox.durationMs,
      stdout: sandbox.stdout,
      stderr: sandbox.stderr,
      parsedMetrics: sandbox.parsedMetrics,
      status: sandbox.status,
      evidenceLabel: effectiveEvidenceLabel,
      integrityReport: activeIntegrity,
      frozenSpec: extras?.frozen || frozenSpec || undefined,
      datasetProvenance: attachedDatasets[0],
      createdAt: nowIso,
    };

    const classification: DiscoveryClassification = verif.verdict || 'inconclusive';

    const investigationRecord: Investigation = {
      id: invId,
      ownerId,
      title: invTitle || question.slice(0, 120),
      question,
      domains: doms,
      status: 'completed',
      classification,
      evidenceLabel: effectiveEvidenceLabel,
      labMode,
      observationSummary: obsSummary,
      observationBreakdown: extras?.obsBreakdown || observationBreakdown || undefined,
      citations: cites,
      semanticRetrieval: extras?.semanticRet || semanticRetrieval || undefined,
      datasetProvenance: attachedDatasets.length > 0 ? attachedDatasets : undefined,
      preservedHypothesis: extras?.preservedHyp || preservedHypothesis || undefined,
      hypothesis: hyp,
      mathIntegrity: extras?.mathInt || mathIntegrity || undefined,
      criticReport: critic,
      capabilityReport: extras?.capReport || capabilityReport || undefined,
      frozenSpec: extras?.frozen || frozenSpec || undefined,
      integrityReport: activeIntegrity,
      recoveryAttempts:
        extras?.recAttempts || (recoveryAttempts.length > 0 ? recoveryAttempts : undefined),
      originalityReport: extras?.origReport || originalityReport || undefined,
      agentResolution: extras?.agentRes || agentResolution || undefined,
      financialAudit: extras?.finAudit || financialAudit || undefined,
      confidenceBreakdown: extras?.confBreakdown || confidenceBreakdown || undefined,
      verdictHistory: [
        {
          timestamp: nowIso,
          newVerdict: classification,
          newEvidenceLabel: effectiveEvidenceLabel,
          reason: verif.reasoning.slice(0, 450),
          auditor: 'GENESIS Ω Laboratory Verification',
        },
      ],
      verification: verif,
      followUpQuestions: nextQuestions.map((f) => f.question),
      experimentIds: [expId],
      strategyId: activeStrategy?.id,
      origin: activeOrigin,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const priorityRecords: ResearchPriority[] = nextQuestions.map((f, idx) => {
      const sig = f.scientificSignificance ?? f.impactScore;
      const test = f.testability ?? f.testabilityScore;
      const ev = f.evidenceQuality ?? 60;
      const util = f.practicalUtility ?? 65;
      const gaps = f.unresolvedResearchGaps ?? f.noveltyScore;
      const cost = f.verificationCost ?? f.computationalCostScore;
      const composite = Math.round(
        sig * 0.25 +
          test * 0.22 +
          ev * 0.15 +
          util * 0.15 +
          gaps * 0.13 +
          (100 - cost) * 0.1
      );
      return {
        id: `pri_${Date.now()}_${idx}`,
        ownerId,
        title: f.title,
        question: f.question,
        domains: f.domains.length > 0 ? f.domains : doms,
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
        compositePriority: Math.min(100, Math.max(0, composite)),
        rationale: f.rationale,
        status: 'queued',
        sourceInvestigationId: invId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    });

    await onRecordSaved(investigationRecord, [experimentRecord], priorityRecords);
    await fetch('/api/research/commit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        investigation: investigationRecord,
        experiments: [experimentRecord],
        priorities: priorityRecords,
      }),
    }).catch(() => {});
    await onIncrementUsage({
      investigationsCompleted: 1,
      verifiedDiscoveries: classification === 'verified' ? 1 : 0,
      refutedHypotheses: classification === 'refuted' ? 1 : 0,
    });
    markCompleted('remember');
    markCompleted('repeat');
    setSavedFlag(true);
    setRunningStage(null);
    onStageChange(null);
  };

  const handleRunCompleteCycle = async () => {
    if (!question.trim()) {
      setError('Enter a scientific question to investigate.');
      return;
    }
    setError('');
    setSavedFlag(false);
    setCompletedStages([]);
    setRecoveryAttempts([]);
    const freshId = `inv_${Date.now()}`;
    setInvId(freshId);

    try {
      const obs = await executeObserve();
      const hypRes = await executeHypothesize(obs.observationSummary, obs.citations);
      const critic = await executeCriticize(hypRes.hypothesis);
      const exp = await executeExperiment(hypRes.hypothesis, critic);

      let finalCode = exp.code;
      let finalSandbox = exp.sandbox;
      const recLogs: RecoveryAttemptRecord[] = [];

      if (
        exp.sandbox.integrityReport?.scientificVerdict === 'INVALID_EXPERIMENT' &&
        exp.sandbox.integrityReport
      ) {
        const rec = await executeAutonomousRecovery(
          hypRes.hypothesis,
          critic,
          exp.code,
          exp.sandbox.integrityReport,
          exp.frozen
        );
        if (rec.record) recLogs.push(rec.record);
        if (rec.recovered && rec.code && rec.sandbox) {
          finalCode = rec.code;
          finalSandbox = rec.sandbox;
        }
      }

      const ver = await executeVerify(
        obs.domains,
        obs.citations,
        hypRes.hypothesis,
        critic,
        finalSandbox,
        finalCode,
        { capReport: exp.capability, mathInt: hypRes.mathIntegrity }
      );
      await commitToMemory(
        obs.title,
        obs.domains,
        obs.observationSummary,
        obs.citations,
        hypRes.hypothesis,
        critic,
        exp.expTitle,
        finalCode,
        finalSandbox,
        ver.verification,
        ver.followUps,
        {
          obsBreakdown: obs.observationBreakdown,
          semanticRet: obs.semanticRetrieval,
          preservedHyp: hypRes.preservedHypothesis,
          mathInt: hypRes.mathIntegrity,
          capReport: exp.capability,
          frozen: exp.frozen,
          recAttempts: recLogs.length > 0 ? recLogs : undefined,
          origReport: ver.originalityReport,
          agentRes: ver.agentResolution,
          finAudit: ver.financialAudit,
          confBreakdown: ver.confidenceBreakdown,
        }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Investigation cycle failed.');
      setRunningStage(null);
      onStageChange(null);
    }
  };

  const verdictBadge = (verdict: DiscoveryClassification) => {
    switch (verdict) {
      case 'verified':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="w-4 h-4" />
            Verified Discovery
          </span>
        );
      case 'refuted':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
            <XCircle className="w-4 h-4" />
            Falsified Hypothesis
          </span>
        );
      case 'inconclusive':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
            <AlertTriangle className="w-4 h-4" />
            Inconclusive / Requires Stronger Evidence
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <AlertTriangle className="w-4 h-4" />
            Untested Hypothesis
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Cycle Progress */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
              Research Laboratory
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Conduct an end-to-end investigation backed by OpenAlex, arXiv, Gemini reasoning, and isolated Python execution.
            </p>
          </div>
          <button
            type="button"
            onClick={resetWorkbench}
            disabled={runningStage !== null}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[44px] text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Lab
          </button>
        </div>

        {/* 7-Step Progress Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {STAGE_ORDER.map((s) => {
            const isDone = completedStages.includes(s.id);
            const isRunning = runningStage === s.id;
            return (
              <div
                key={s.id}
                className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
                  isRunning
                    ? 'bg-blue-50 border-[#2563EB] text-[#1D4ED8]'
                    : isDone
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <span className="truncate">{s.label}</span>
                {isRunning && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                {!isRunning && isDone && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Inquiry Setup & Curiosity Spark */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Investigation Prompt & Mode
            </h2>
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  disabled={runningStage !== null}
                  onClick={() => setLabMode('general')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    labMode === 'general'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  General Scientific
                </button>
                <button
                  type="button"
                  disabled={runningStage !== null}
                  onClick={() => setLabMode('financial_discovery')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    labMode === 'financial_discovery'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Financial Discovery (Read-Only)
                </button>
              </div>
              <span className="text-xs font-mono text-slate-500 hidden sm:inline">
                {invId}
              </span>
            </div>
          </div>

          {labMode === 'financial_discovery' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900">
                  Financial Discovery Focus Areas (Strictly Read-Only Historical / Protocol Analysis)
                </span>
                <span className="font-mono text-[11px] text-emerald-700">
                  No private keys · No live tx signing · Enforces tx costs & asset conservation
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {FINANCIAL_FOCUS_OPTIONS.map((opt) => {
                  const active = focusAreas.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={runningStage !== null}
                      onClick={() =>
                        setFocusAreas((prev) =>
                          prev.includes(opt.id)
                            ? prev.length > 1
                              ? prev.filter((x) => x !== opt.id)
                              : prev
                            : [...prev, opt.id]
                        )
                      }
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                        active
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {STARTER_PROMPTS.filter(
              (p) => labMode === 'financial_discovery' || p.mode === 'general'
            ).map((preset) => (
              <button
                key={preset.label}
                type="button"
                disabled={runningStage !== null}
                onClick={() => {
                  resetWorkbench();
                  setLabMode(preset.mode);
                  setQuestion(preset.question);
                  setDomainsInput(preset.domains.join(', '));
                }}
                className="px-3 py-2 min-h-[40px] text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                Scientific or Mathematical Question
              </span>
              <textarea
                rows={3}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={runningStage !== null}
                placeholder="Ask a testable scientific or mathematical question..."
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:bg-slate-50"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                Target Disciplines (comma-separated)
              </span>
              <input
                type="text"
                value={domainsInput}
                onChange={(e) => setDomainsInput(e.target.value)}
                disabled={runningStage !== null}
                placeholder="e.g., Graph Theory, Statistical Mechanics"
                className="mt-1.5 w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2563EB] disabled:bg-slate-50"
              />
            </label>

            <div className="space-y-1.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-700">
                  Knowledge Expansion Sources ({enabledSources.length}/8 active)
                </span>
                {activeStrategy && (
                  <span className="font-mono text-slate-500">
                    Strategy: {activeStrategy.name}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_KNOWLEDGE_SOURCES.map((src) => {
                  const active = enabledSources.includes(src.id);
                  return (
                    <button
                      key={src.id}
                      type="button"
                      disabled={runningStage !== null}
                      onClick={() => onToggleSource(src.id)}
                      className={`px-2.5 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {src.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleRunCompleteCycle}
              disabled={runningStage !== null || !question.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
            >
              {runningStage ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Running {runningStage}...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  Run Complete End-to-End Cycle
                </>
              )}
            </button>

            <button
              type="button"
              disabled={runningStage !== null || !question.trim()}
              onClick={async () => {
                setError('');
                try {
                  await executeObserve();
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Observe failed.');
                } finally {
                  setRunningStage(null);
                  onStageChange(null);
                }
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
            >
              Step-by-Step: Observe First
            </button>
          </div>

          {!isSignedIn && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900">
              <span>
                Running in local session mode. Sign in with Google to permanently sync Memory Engine records to Firestore.
              </span>
              <button
                type="button"
                onClick={onSignInRequest}
                className="px-3 py-2 min-h-[40px] font-medium bg-amber-900 text-white rounded-lg hover:bg-amber-800 whitespace-nowrap shrink-0"
              >
                Sign in to Persist
              </button>
            </div>
          )}

          {error && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-800 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Curiosity Engine Cross-Discipline Spark */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Curiosity Bridge
              </h2>
              <Compass className="w-4 h-4 text-[#0891B2]" />
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Pair two unrelated scientific disciplines. Curiosity Engine queries real literature across both fields to surface an unanswered testable question.
            </p>

            <div className="space-y-2.5 pt-1">
              <label className="block">
                <span className="text-xs font-medium text-slate-700">
                  Discipline A
                </span>
                <select
                  value={disciplineA}
                  onChange={(e) => setDisciplineA(e.target.value)}
                  disabled={runningStage !== null}
                  className="mt-1 w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-slate-300 rounded-xl"
                >
                  {DISCIPLINES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">
                  Discipline B
                </span>
                <select
                  value={disciplineB}
                  onChange={(e) => setDisciplineB(e.target.value)}
                  disabled={runningStage !== null}
                  className="mt-1 w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-slate-300 rounded-xl"
                >
                  {DISCIPLINES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSparkCuriosity}
            disabled={runningStage !== null}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-xl transition-colors"
          >
            <Sparkles className="w-4 h-4 text-[#0891B2]" />
            Generate Bridge Question
          </button>
        </div>
      </section>

      {/* Real External Datasets (CSV/JSON/SQLite + Live Read-Only Public Feeds) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#0891B2]" />
              <h2 className="text-base font-semibold text-slate-900">
                Real External Datasets ({selectedDatasetIds.length}/3 attached)
              </h2>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Attach live public feeds or upload local CSV, JSON, or read-only SQLite data with SHA-256 provenance injected as GENESIS_DATASET.
            </p>
          </div>

          <label className="inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            {uploadingDataset ? 'Uploading...' : 'Upload CSV / JSON / SQLite'}
            <input
              type="file"
              accept=".csv,.json,.sqlite,.db,.sqlite3"
              onChange={handleUploadDatasetFile}
              disabled={uploadingDataset || runningStage !== null}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { source: 'defillama', query: 'protocols', label: 'DeFiLlama Protocols' },
              { source: 'defillama', query: 'yields', label: 'DeFiLlama Yields' },
              { source: 'mempool_space', query: 'fees', label: 'Mempool.space Fees' },
              { source: 'hyperliquid', query: 'metaAndAssetCtxs', label: 'Hyperliquid Read-Only' },
              { source: 'world_bank', query: 'NY.GDP.MKTP.CD', label: 'World Bank GDP' },
            ] as const
          ).map((btn) => {
            const busyKey = `${btn.source}:${btn.query}`;
            const isBusy = acquiringSource === busyKey;
            return (
              <button
                key={busyKey}
                type="button"
                disabled={acquiringSource !== null || runningStage !== null}
                onClick={() => handleAcquireLiveDataset(btn.source, btn.query)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 disabled:opacity-50 rounded-lg transition-colors"
              >
                {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                Fetch {btn.label}
              </button>
            );
          })}
        </div>

        {dataMessage && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-xs text-emerald-900 font-mono">
            {dataMessage}
          </div>
        )}

        {savedDatasets.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {savedDatasets.map((ds) => {
              const selected = selectedDatasetIds.includes(ds.id);
              return (
                <button
                  key={ds.id}
                  type="button"
                  disabled={runningStage !== null}
                  onClick={() =>
                    setSelectedDatasetIds((prev) =>
                      prev.includes(ds.id)
                        ? prev.filter((id) => id !== ds.id)
                        : [ds.id, ...prev].slice(0, 3)
                    )
                  }
                  className={`p-3 rounded-xl border text-left transition-colors space-y-1 ${
                    selected
                      ? 'bg-blue-50/70 border-[#2563EB]'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {ds.name}
                    </span>
                    <span className="text-[10px] font-mono uppercase text-slate-500 shrink-0">
                      {ds.format} {selected ? '· ATTACHED' : ''}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 tabular-nums">
                    {ds.rowCount} rows · {ds.columns.length} cols · sha256:{ds.sha256.slice(0, 10)}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Stage 1: Observe Output */}
      {(observationSummary || citations.length > 0) && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-mono text-[#0891B2]">
                Stage 1 · Curiosity Engine + Open Science
              </div>
              <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                {title || 'Empirical Observations'}
              </h2>
            </div>
            {!hypothesis && (
              <button
                type="button"
                disabled={runningStage !== null}
                onClick={async () => {
                  setError('');
                  try {
                    await executeHypothesize(observationSummary, citations);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Hypothesize failed.');
                  } finally {
                    setRunningStage(null);
                    onStageChange(null);
                  }
                }}
                className="px-4 py-2 min-h-[44px] text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl whitespace-nowrap shrink-0"
              >
                Next: Hypothesize
              </button>
            )}
          </div>

          {observationSummary && (
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {observationSummary}
            </p>
          )}

          {observationBreakdown && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <div>
                <div className="font-semibold text-slate-700 mb-1">Verified Facts ({observationBreakdown.verifiedFacts.length})</div>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                  {observationBreakdown.verifiedFacts.map((f, i) => <li key={i}>{f}</li>)}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-slate-700 mb-1">Explicit Unknowns & Limitations</div>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                  {observationBreakdown.unknowns.slice(0, 3).map((u, i) => <li key={`u${i}`}>Unknown: {u}</li>)}
                  {observationBreakdown.limitations.slice(0, 3).map((l, i) => <li key={`l${i}`}>Limit: {l}</li>)}
                </ul>
              </div>
            </div>
          )}

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-500">
                Retrieved Domain-Relevant Literature ({citations.length} accepted)
              </div>
              {semanticRetrieval && (
                <div className="flex items-center gap-2 text-[11px] font-mono">
                  <span
                    className={`px-2 py-0.5 border rounded ${
                      semanticRetrieval.retrievalStatus === 'complete'
                        ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                        : 'text-amber-800 bg-amber-50 border-amber-200'
                    }`}
                  >
                    Retrieval: {semanticRetrieval.retrievalStatus}
                  </span>
                  {semanticRetrieval.rejectedTangential.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowRejectedCites((v) => !v)}
                      className="text-[#2563EB] hover:underline"
                    >
                      {showRejectedCites
                        ? 'Hide filtered off-topic abstracts'
                        : `${semanticRetrieval.rejectedTangential.length} tangential rejected`}
                    </button>
                  )}
                </div>
              )}
            </div>
            {semanticRetrieval?.incompleteReason && (
              <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                {semanticRetrieval.incompleteReason}
              </div>
            )}
            {showRejectedCites && semanticRetrieval && semanticRetrieval.rejectedTangential.length > 0 && (
              <div className="space-y-1 bg-slate-50 border border-slate-200 rounded-xl p-3 max-h-48 overflow-y-auto">
                <div className="text-[11px] font-mono font-semibold text-slate-600">
                  Rejected Tangential Records (Excluded Before Reasoning):
                </div>
                {semanticRetrieval.rejectedTangential.map((r, i) => (
                  <div key={i} className="text-[11px] font-mono text-slate-600">
                    [{r.id}] {r.title} — {r.reason}
                  </div>
                ))}
              </div>
            )}
            {sourceStatuses.length > 0 && (
              <div className="text-[11px] font-mono text-slate-500 leading-relaxed">
                {sourceStatuses
                  .map(
                    (s) =>
                      `${s.source}: ${s.status} (${s.count})${s.note ? ` [${s.note}]` : ''}`
                  )
                  .join(' · ')}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {citations.map((c) => (
                <a
                  key={c.id}
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block p-3.5 rounded-xl border border-slate-200 hover:border-[#2563EB] bg-slate-50/70 transition-colors space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-mono text-slate-500">
                      {c.id} · {c.source} · {c.year ?? 'n.d.'}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <div className="text-sm font-medium text-slate-900 leading-snug">
                    {c.title}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {c.authors.join(', ') || 'Authors indexed'}
                    {typeof c.citedByCount === 'number'
                      ? ` · ${c.citedByCount} citations`
                      : ''}
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Stage 2: Reasoning Engine Hypothesis */}
      {hypothesis && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-mono text-[#2563EB]">
                Stage 2 · Hypothesis Preservation & Mathematical Integrity
              </div>
              <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                Falsifiable Hypothesis & Null Control
              </h2>
            </div>
            {!criticReport && (
              <button
                type="button"
                disabled={runningStage !== null}
                onClick={async () => {
                  setError('');
                  try {
                    await executeCriticize(hypothesis);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Criticize failed.');
                  } finally {
                    setRunningStage(null);
                    onStageChange(null);
                  }
                }}
                className="px-4 py-2 min-h-[44px] text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl whitespace-nowrap shrink-0"
              >
                Next: Criticize
              </button>
            )}
          </div>

          {antiResurfaceWarning && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-950 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span><strong>Memory Anti-Resurface Notice:</strong> {antiResurfaceWarning}</span>
            </div>
          )}

          {preservedHypothesis && (
            <div
              className={`border rounded-xl p-3 text-xs space-y-1 ${
                preservedHypothesis.preservationStatus === 'faithful'
                  ? 'bg-emerald-50/40 border-emerald-200 text-emerald-950'
                  : 'bg-amber-50/70 border-amber-200 text-amber-950'
              }`}
            >
              <div className="font-mono font-semibold uppercase">
                Hypothesis Preservation: {preservedHypothesis.preservationStatus}
              </div>
              <div>
                <strong>Verbatim Question:</strong> {preservedHypothesis.originalQuestionVerbatim}
              </div>
              {preservedHypothesis.driftAlerts.length > 0 && (
                <ul className="list-disc pl-4">
                  {preservedHypothesis.driftAlerts.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <p className="text-sm font-medium text-slate-900 leading-relaxed">
            {hypothesis.statement}
          </p>

          {hypothesis.nullHypothesis && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700">
              <span className="font-mono font-semibold text-slate-600">Null Hypothesis: </span>
              {hypothesis.nullHypothesis}
            </div>
          )}

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-500">
                Mathematical Formulation
              </div>
              {mathIntegrity && (
                <span
                  className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                    mathIntegrity.passed
                      ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                      : 'text-rose-800 bg-rose-50 border-rose-200'
                  }`}
                >
                  {mathIntegrity.passed ? 'MATH CONSISTENT' : 'MATH AUDIT FLAGGED'}
                </span>
              )}
            </div>
            <pre className="text-xs font-mono text-slate-800 whitespace-pre-wrap">
              {hypothesis.mathematicalForm}
            </pre>
            {mathIntegrity && !mathIntegrity.passed && (
              <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg p-2.5 space-y-1">
                <div className="font-semibold">{mathIntegrity.summary}</div>
                {(mathIntegrity.unknownParameters.length > 0 || mathIntegrity.unexplainedCoefficients.length > 0) && (
                  <div className="font-mono text-[11px]">
                    Unexplained coefficients:{' '}
                    {(mathIntegrity.unknownParameters.length > 0
                      ? mathIntegrity.unknownParameters
                      : mathIntegrity.unexplainedCoefficients
                    ).join(', ')}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-medium text-slate-500 mb-1.5">
                Explicit Assumptions
              </div>
              <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                {hypothesis.assumptions.map((a, idx) => (
                  <li key={idx}>{a}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 mb-1.5">
                Testable Predictions
              </div>
              <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                {hypothesis.predictions.map((p, idx) => (
                  <li key={idx}>{p}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Stage 3: Critic Engine Challenge */}
      {criticReport && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-mono text-amber-700">
                Stage 3 · Critic Engine (Risk Severity {criticReport.severityScore}/100)
              </div>
              <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                Adversarial Critique & Falsification Criteria
              </h2>
            </div>
            {!sandboxResult && (
              <button
                type="button"
                disabled={runningStage !== null}
                onClick={async () => {
                  setError('');
                  try {
                    await executeExperiment(hypothesis!, criticReport);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Experiment failed.');
                  } finally {
                    setRunningStage(null);
                    onStageChange(null);
                  }
                }}
                className="px-4 py-2 min-h-[44px] text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl whitespace-nowrap shrink-0"
              >
                Next: Run Python Experiment
              </button>
            )}
          </div>

          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5">
            <div className="text-xs font-medium text-amber-900 mb-1">
              Strict Falsification Criteria
            </div>
            <p className="text-xs text-amber-950 leading-relaxed">
              {criticReport.falsificationCriteria}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-700">
            <div>
              <div className="font-medium text-slate-500 mb-1.5">Vulnerabilities</div>
              <ul className="space-y-1 list-disc pl-4">
                {criticReport.vulnerabilities.map((v, i) => (
                  <li key={i}>{v}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-medium text-slate-500 mb-1.5">Logical Gaps</div>
              <ul className="space-y-1 list-disc pl-4">
                {criticReport.logicalGaps.map((g, i) => (
                  <li key={i}>{g}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-medium text-slate-500 mb-1.5">Confounders</div>
              <ul className="space-y-1 list-disc pl-4">
                {criticReport.confounders.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Stage 4: Experiment Engine, Capability Gate & External Research Bridge */}
      {(pythonCode || sandboxResult || capabilityReport) && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-mono text-[#0891B2]">
                Stage 4 · Experiment Engine, Capability Gate & Pre-Registration
              </div>
              <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                {expTitle || 'Executable Experiment'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {pythonCode.trim() && (
                <button
                  type="button"
                  onClick={executeRerunSandbox}
                  disabled={runningStage !== null}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl whitespace-nowrap"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  Re-run Sandbox
                </button>
              )}
              {integrityReport?.scientificVerdict === 'INVALID_EXPERIMENT' && (
                <button
                  type="button"
                  disabled={runningStage !== null}
                  onClick={async () => {
                    if (!hypothesis || !criticReport || !integrityReport) return;
                    setError('');
                    setRunningStage('experiment');
                    try {
                      await executeAutonomousRecovery(
                        hypothesis,
                        criticReport,
                        pythonCode,
                        integrityReport,
                        frozenSpec
                      );
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Recovery failed.');
                    } finally {
                      setRunningStage(null);
                      onStageChange(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-xl whitespace-nowrap"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Attempt Autonomous Recovery
                </button>
              )}
              <button
                type="button"
                onClick={handleExportBridgePackage}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:border-[#2563EB] rounded-xl whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export VS Code / Claude Package
              </button>
              <button
                type="button"
                onClick={() => setShowBridgeImport((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Import External Result
              </button>
              {sandboxResult && !verification && (
                <button
                  type="button"
                  disabled={runningStage !== null}
                  onClick={async () => {
                    setError('');
                    try {
                      await executeVerify(
                        parsedDomains,
                        citations,
                        hypothesis!,
                        criticReport!,
                        sandboxResult,
                        pythonCode
                      );
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Verify failed.');
                    } finally {
                      setRunningStage(null);
                      onStageChange(null);
                    }
                  }}
                  className="px-4 py-2 min-h-[44px] text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl whitespace-nowrap"
                >
                  Next: Verify Result
                </button>
              )}
            </div>
          </div>

          {capabilityReport && !capabilityReport.canRunInSandbox && (
            <div className="bg-orange-50 border border-orange-200 rounded-xl p-3.5 text-xs text-orange-950 space-y-1.5">
              <div className="flex items-center gap-2 font-mono font-semibold">
                <Ban className="w-4 h-4 text-orange-700 shrink-0" />
                BLOCKED / EXTERNAL EXECUTION REQUIRED ({capabilityReport.category})
              </div>
              <p>{capabilityReport.rationale}</p>
              <div className="font-mono text-[11px] text-orange-900">
                Required external stack: {capabilityReport.requiredLibraries.join(', ')} · Target:{' '}
                {capabilityReport.recommendedExternalEnvironment}
              </div>
            </div>
          )}

          {bridgeMessage && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs font-mono text-blue-900">
              {bridgeMessage}
            </div>
          )}

          {showBridgeImport && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-slate-900">
                Import Audited External Execution JSON (from VS Code / Claude Package)
              </div>
              <textarea
                rows={6}
                value={bridgeImportJson}
                onChange={(e) => setBridgeImportJson(e.target.value)}
                placeholder='{"title":"External Benchmark","code":"...","rawStdout":"METRICS_JSON: {...}","parsedMetrics":{...},"environment":{"pythonOrRuntime":"Python 3.11","os":"Linux","libraries":["liboqs"],"executedAt":"..."}}'
                className="w-full p-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <button
                type="button"
                disabled={!bridgeImportJson.trim()}
                onClick={handleImportBridgeResult}
                className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg"
              >
                Validate & Import External Execution
              </button>
            </div>
          )}

          <div className="text-xs font-mono text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
            <span>Timeout: 4500ms</span>
            <span>RAM Limit: 128MB</span>
            <span>Network: Blocked</span>
            <span>AST Guard: Stdlib Math/Stats Only</span>
            {frozenSpec && <span>Frozen Metrics: {frozenSpec.primaryMetrics.join(', ')}</span>}
          </div>

          {frozenSpec && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
              <div className="font-mono font-semibold text-slate-700">
                Pre-Registered Experiment Protocol (Frozen {new Date(frozenSpec.frozenAt).toLocaleTimeString()})
              </div>
              <div className="text-slate-600">
                <strong>Null Hypothesis:</strong> {frozenSpec.nullHypothesisStatement}
              </div>
              <div className="text-slate-600">
                <strong>Baseline:</strong> {frozenSpec.baselineDefinition} · <strong>Sample:</strong> {frozenSpec.sampleSize}
              </div>
            </div>
          )}

          {pythonCode !== '' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Python 3 Execution Script (editable)
              </label>
              <textarea
                rows={10}
                value={pythonCode}
                onChange={(e) => setPythonCode(e.target.value)}
                spellCheck={false}
                className="w-full p-3.5 text-xs font-mono bg-slate-950 text-slate-100 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          )}

          {sandboxResult && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                  <Terminal className="w-4 h-4 text-slate-500" />
                  Execution: {sandboxResult.status.toUpperCase()} · Exit {sandboxResult.exitCode} ·{' '}
                  {sandboxResult.durationMs}ms
                </span>
                {integrityReport && (
                  <EvidenceBadge label={integrityReport.scientificVerdict} />
                )}
              </div>

              {integrityReport && (
                <div
                  className={`rounded-xl p-3.5 border space-y-2 text-xs ${
                    integrityReport.passed
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-rose-50/60 border-rose-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-900">
                    <span className="inline-flex items-center gap-1.5">
                      {integrityReport.passed ? (
                        <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-rose-700" />
                      )}
                      Anti-Circularity & Integrity Audit
                    </span>
                    <span className="font-mono text-[11px]">
                      {integrityReport.repairAttempts.length} attempt(s) logged
                    </span>
                  </div>
                  <p className="text-slate-700">{integrityReport.summary}</p>
                  {integrityReport.circularityFlags.length > 0 && (
                    <ul className="list-disc pl-4 text-rose-800 space-y-0.5 font-mono text-[11px]">
                      {integrityReport.circularityFlags.map((flag, i) => (
                        <li key={i}>
                          [{flag.code}] {flag.message}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px] font-mono text-slate-700">
                    <div>Replay: {integrityReport.perturbationCheck.passed ? 'MATCHED' : 'UNVERIFIED'}</div>
                    <div>Null Control: {integrityReport.negativeControlCheck.passed ? 'PRESENT' : 'MISSING'}</div>
                    <div>Calc Audit: {integrityReport.independentCalculationAudit.matchesReported ? 'VALID' : 'FAILED'}</div>
                  </div>
                </div>
              )}

              {Object.keys(sandboxResult.parsedMetrics).length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {Object.entries(sandboxResult.parsedMetrics).map(([k, v]) => (
                    <div
                      key={k}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    >
                      <div className="text-[11px] font-mono text-slate-500 truncate">
                        {k}
                      </div>
                      <div className="text-sm font-mono font-semibold text-slate-900 mt-0.5 tabular-nums truncate">
                        {String(v)}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {sandboxResult.stdout && (
                <pre className="p-3.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl overflow-x-auto text-slate-800 whitespace-pre-wrap">
                  {sandboxResult.stdout}
                </pre>
              )}

              {sandboxResult.stderr && (
                <pre className="p-3.5 text-xs font-mono bg-rose-50 border border-rose-200 rounded-xl overflow-x-auto text-rose-800 whitespace-pre-wrap">
                  {sandboxResult.stderr}
                </pre>
              )}
            </div>
          )}
        </section>
      )}

      {/* Stage 5 & 6: Verification & Memory Commit */}
      {verification && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1.5">
              <div className="text-xs font-mono text-slate-500">
                Stages 5–7 · Verify, Originality, Multi-Agent & Remember
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {verdictBadge(verification.verdict)}
                <EvidenceBadge
                  label={verification.evidenceLabel || integrityReport?.scientificVerdict}
                />
              </div>
            </div>

            {!savedFlag && sandboxResult && (
              <button
                type="button"
                disabled={runningStage !== null}
                onClick={async () => {
                  setError('');
                  try {
                    await commitToMemory(
                      title,
                      parsedDomains,
                      observationSummary,
                      citations,
                      hypothesis!,
                      criticReport!,
                      expTitle,
                      pythonCode,
                      sandboxResult,
                      verification,
                      followUps
                    );
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Save failed.');
                    setRunningStage(null);
                    onStageChange(null);
                  }
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                Save to Memory Engine
              </button>
            )}

            {savedFlag && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                Committed to Memory Engine & Priority Queue
              </span>
            )}
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">
            {verification.reasoning}
          </p>

          <OmegaConfidencePanel
            confidence={confidenceBreakdown || undefined}
            originality={originalityReport || undefined}
            agentResolution={agentResolution || undefined}
            financialAudit={financialAudit || undefined}
            semanticRetrieval={semanticRetrieval || undefined}
            mathIntegrity={mathIntegrity || undefined}
            capabilityReport={capabilityReport || undefined}
            recoveryAttempts={recoveryAttempts.length > 0 ? recoveryAttempts : undefined}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="font-medium text-slate-500 mb-1.5">
                Supporting Evidence Links
              </div>
              <ul className="space-y-1 font-mono text-slate-700 list-disc pl-4">
                {verification.evidenceLinks.map((link, i) => (
                  <li key={i}>{link}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-medium text-slate-500 mb-1.5">
                Scope & Limitations
              </div>
              <ul className="space-y-1 text-slate-700 list-disc pl-4">
                {verification.limitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>
          </div>

          {followUps.length > 0 && (
            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <div className="text-xs font-medium text-slate-500">
                Executive Follow-up Investigations (Stage 7 · Repeat)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {followUps.map((f, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {f.title}
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {f.question}
                      </p>
                      <div className="text-[11px] font-mono text-slate-500 mt-2">
                        Significance {f.scientificSignificance ?? f.impactScore} · Testability {f.testability ?? f.testabilityScore} · Utility {f.practicalUtility ?? 65} · Gaps {f.unresolvedResearchGaps ?? f.noveltyScore}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        resetWorkbench();
                        setQuestion(f.question);
                        setDomainsInput(f.domains.join(', '));
                      }}
                      className="w-full px-3 py-2 min-h-[40px] text-xs font-medium text-[#2563EB] bg-white border border-slate-200 hover:border-[#2563EB] rounded-lg transition-colors"
                    >
                      Load into Next Cycle
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
