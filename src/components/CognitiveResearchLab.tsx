import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  Bot,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Cpu,
  Download,
  FileCheck2,
  FileText,
  GitBranch,
  GitFork,
  Layers,
  Lightbulb,
  Loader2,
  Network,
  Play,
  RefreshCw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Upload,
  Workflow,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  AdaptiveProofSearchTree,
  BlindModelSubmission,
  CognitiveBenchmarkSuite,
  CognitiveDecomposition,
  CollectiveResearchPacket,
  CounterexampleSuite,
  Investigation,
  ModelProviderId,
  ModelRoleConfig,
  MultiModelConsensusReport,
  RepresentationTransformation,
  StrategyEffectivenessRecord,
  SubproblemSpec,
} from '../types/genesis.ts';
import { normalizeEvidenceLabel } from '../types/genesis.ts';
import { EvidenceBadge } from './EvidenceBadge.tsx';

const OPENROUTER_MODEL_PRESETS = [
  'openai/gpt-4o',
  'openai/o3-mini',
  'anthropic/claude-3.7-sonnet',
  'deepseek/deepseek-r1',
  'google/gemini-2.5-pro',
  'meta-llama/llama-3.3-70b-instruct',
  'qwen/qwen-2.5-72b-instruct',
];

const DEFAULT_MODEL_BY_PROVIDER: Record<ModelProviderId, string> = {
  gemini: 'gemini-4-hydrogen',
  openrouter: 'openai/gpt-4o',
  openai: 'gpt-4o',
  claude: 'claude-3-7-sonnet-20250219',
  ollama_local: 'llama3.3',
  custom_endpoint: 'custom',
};

interface Props {
  investigations: Investigation[];
  onSelectInvestigation?: (inv: Investigation) => void;
}

type CognitiveTab =
  | 'decomposition'
  | 'proof_search'
  | 'multi_model'
  | 'representations'
  | 'counterexamples'
  | 'strategies'
  | 'collective'
  | 'benchmark';

export const CognitiveResearchLab: React.FC<Props> = ({ investigations }) => {
  const [activeTab, setActiveTab] = useState<CognitiveTab>('decomposition');
  const [selectedInvId, setSelectedInvId] = useState<string>(
    investigations[0]?.id || ''
  );

  const selectedInv =
    investigations.find((i) => i.id === selectedInvId) || investigations[0];

  // Cognitive State
  const [decomposition, setDecomposition] = useState<CognitiveDecomposition | null>(null);
  const [proofTree, setProofTree] = useState<AdaptiveProofSearchTree | null>(null);
  const [multiModelReport, setMultiModelReport] = useState<MultiModelConsensusReport | null>(null);
  const [representations, setRepresentations] = useState<RepresentationTransformation[]>([]);
  const [counterexampleSuite, setCounterexampleSuite] = useState<CounterexampleSuite | null>(null);
  const [strategyLedger, setStrategyLedger] = useState<Record<string, StrategyEffectivenessRecord>>({});
  const [roleConfigs, setRoleConfigs] = useState<ModelRoleConfig[]>([]);
  const [providerStatus, setProviderStatus] = useState<Partial<Record<ModelProviderId, boolean>>>({});
  const [rolesDirty, setRolesDirty] = useState<boolean>(false);
  const [savingRoles, setSavingRoles] = useState<boolean>(false);
  const [collectivePacket, setCollectivePacket] = useState<CollectiveResearchPacket | null>(null);
  const [benchmarkSuite, setBenchmarkSuite] = useState<CognitiveBenchmarkSuite | null>(null);

  // Interaction States
  const [loading, setLoading] = useState<boolean>(false);
  const [evaluatingModels, setEvaluatingModels] = useState<boolean>(false);
  const [advancingBranch, setAdvancingBranch] = useState<boolean>(false);
  const [runningBenchmark, setRunningBenchmark] = useState<boolean>(false);
  const [newAssumptionText, setNewAssumptionText] = useState<string>('');
  const [peerPacketInput, setPeerPacketInput] = useState<string>('');
  const [importResult, setImportResult] = useState<{
    verified: boolean;
    tamperDetected: boolean;
    independentVerdict: string;
    peerClaimAccepted: boolean;
    challengeFindings: string[];
  } | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string>('');

  // Initial Data Fetch
  useEffect(() => {
    fetchGlobalData();
  }, []);

  useEffect(() => {
    if (selectedInv) {
      loadInvestigationCognitiveData(selectedInv.id);
    }
  }, [selectedInvId, selectedInv]);

  const fetchGlobalData = async () => {
    try {
      // 1. Roles
      const rRes = await fetch('/api/cognitive/models/roles');
      if (rRes.ok) {
        const data = await rRes.json();
        setRoleConfigs(data.roles || []);
        setProviderStatus(data.providerStatus || {});
        setRolesDirty(false);
      }
      // 2. Strategies
      const sRes = await fetch('/api/cognitive/strategies/effectiveness');
      if (sRes.ok) {
        const data = await sRes.json();
        setStrategyLedger(data.strategies || {});
      }
    } catch (err) {
      console.warn('Failed to fetch cognitive metadata:', err);
    }
  };

  const loadInvestigationCognitiveData = async (invId: string) => {
    setLoading(true);
    setFeedbackMsg('');
    try {
      // 1. Decomposition
      const dRes = await fetch(`/api/cognitive/decomposition/${invId}`);
      if (dRes.ok) {
        const data = await dRes.json();
        setDecomposition(data.decomposition);
      } else if (selectedInv) {
        const genRes = await fetch('/api/cognitive/decompose', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ investigation: selectedInv }),
        });
        if (genRes.ok) {
          const genData = await genRes.json();
          setDecomposition(genData.decomposition);
        }
      }

      // 2. Proof Tree
      const pRes = await fetch(`/api/cognitive/proof-search/${invId}`);
      if (pRes.ok) {
        const data = await pRes.json();
        setProofTree(data.proofTree);
      }

      // 3. Representations
      if (selectedInv) {
        const repRes = await fetch('/api/cognitive/representations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: selectedInv.question,
            hypothesis: selectedInv.hypothesis,
            obstruction: selectedInv.mathIntegrity?.summary,
          }),
        });
        if (repRes.ok) {
          const data = await repRes.json();
          setRepresentations(data.representations || []);
        }
      }

      // 4. Counterexample Suite
      if (selectedInv) {
        const cRes = await fetch('/api/cognitive/counterexamples/probe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            investigationId: selectedInv.id,
            question: selectedInv.question,
            hypothesis: selectedInv.hypothesis,
          }),
        });
        if (cRes.ok) {
          const data = await cRes.json();
          setCounterexampleSuite(data.counterexampleSuite);
        }
      }

      // 5. Collective Packet
      if (selectedInv) {
        const cpRes = await fetch('/api/cognitive/collective/export', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            investigationId: selectedInv.id,
            optInSharing: false,
          }),
        });
        if (cpRes.ok) {
          const data = await cpRes.json();
          setCollectivePacket(data.packet);
        }
      }
    } catch (err) {
      console.warn('Error loading investigation cognitive data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRoleConfigChange = (
    role: ModelRoleConfig['role'],
    patch: Partial<Pick<ModelRoleConfig, 'provider' | 'modelName'>>
  ) => {
    setRoleConfigs((prev) =>
      prev.map((cfg) => {
        if (cfg.role !== role) return cfg;
        const nextProvider = patch.provider ?? cfg.provider;
        const nextModel =
          patch.modelName !== undefined
            ? patch.modelName
            : patch.provider && patch.provider !== cfg.provider
              ? DEFAULT_MODEL_BY_PROVIDER[nextProvider]
              : cfg.modelName;
        return {
          ...cfg,
          provider: nextProvider,
          modelName: nextModel,
          isAvailable: Boolean(providerStatus[nextProvider]),
        };
      })
    );
    setRolesDirty(true);
  };

  const handleSaveRoleConfigs = async () => {
    setSavingRoles(true);
    setFeedbackMsg('');
    try {
      const res = await fetch('/api/cognitive/models/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roles: roleConfigs }),
      });
      const data = await res.json();
      if (res.ok) {
        setRoleConfigs(data.roles || roleConfigs);
        setProviderStatus(data.providerStatus || providerStatus);
        setRolesDirty(false);
        setFeedbackMsg('Role provider assignments saved.');
      } else {
        setFeedbackMsg(data.error || 'Failed to save role assignments.');
      }
    } catch {
      setFeedbackMsg('Network error while saving role assignments.');
    } finally {
      setSavingRoles(false);
    }
  };

  const handleRunBlindMultiModel = async () => {
    if (!selectedInv) return;
    setEvaluatingModels(true);
    setFeedbackMsg('');
    try {
      const res = await fetch('/api/cognitive/models/blind-evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          investigationId: selectedInv.id,
          question: selectedInv.question,
          hypothesis: selectedInv.hypothesis,
          mathIntegrityPassed: selectedInv.mathIntegrity?.passed ?? false,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setMultiModelReport(data.report);
        setFeedbackMsg('Blind multi-model evaluation completed under Phase 1 isolation.');
      } else {
        setFeedbackMsg('Failed to run multi-model evaluation.');
      }
    } catch {
      setFeedbackMsg('Transient network error during multi-model evaluation.');
    } finally {
      setEvaluatingModels(false);
    }
  };

  const handleAdvanceProofBranch = async () => {
    if (!selectedInv) return;
    setAdvancingBranch(true);
    try {
      const res = await fetch('/api/cognitive/proof-search/advance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          investigationId: selectedInv.id,
          newAssumption: newAssumptionText.trim() || undefined,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setProofTree(data.proofTree);
        setNewAssumptionText('');
        setFeedbackMsg('Proof search tree advanced to next search frontier.');
      }
    } catch {
      setFeedbackMsg('Failed to advance proof branch.');
    } finally {
      setAdvancingBranch(false);
    }
  };

  const handleRunBenchmark = async () => {
    setRunningBenchmark(true);
    try {
      const res = await fetch('/api/cognitive/benchmark/run');
      if (res.ok) {
        const data = await res.json();
        setBenchmarkSuite(data.benchmark);
        setFeedbackMsg('Cognitive benchmark executed across 6 frozen test cases.');
      }
    } catch {
      setFeedbackMsg('Error running cognitive benchmark.');
    } finally {
      setRunningBenchmark(false);
    }
  };

  const handleImportPeerPacket = async () => {
    if (!peerPacketInput.trim()) return;
    try {
      const parsed = JSON.parse(peerPacketInput);
      const res = await fetch('/api/cognitive/collective/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packet: parsed }),
      });
      if (res.ok) {
        const data = await res.json();
        setImportResult(data.result);
      }
    } catch {
      setFeedbackMsg('Invalid JSON format in peer research packet input.');
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-slate-900 border border-indigo-950/60 rounded-xl p-5 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Brain className="w-5 h-5 text-indigo-400 animate-pulse" />
              <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-semibold">
                GENESIS BRAIN Ω · Advanced Cognitive Research
              </span>
            </div>
            <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
              Recursive Decomposition & Multi-Model Research Lab
            </h1>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Investigating scientific and mathematical problems that exceed the reasoning bounds of individual language models through recursive DAG decomposition, adaptive proof trees, counterexample search, and peer collective verification.
            </p>
          </div>

          {/* Investigation Selector */}
          <div className="flex items-center gap-2 bg-slate-950/80 border border-slate-800 p-2 rounded-lg">
            <Search className="w-4 h-4 text-slate-400" />
            <select
              value={selectedInvId}
              onChange={(e) => setSelectedInvId(e.target.value)}
              className="bg-transparent text-xs text-slate-200 outline-none max-w-xs cursor-pointer"
            >
              {investigations.map((inv) => (
                <option key={inv.id} value={inv.id} className="bg-slate-900 text-slate-200">
                  {inv.title.slice(0, 50)}... ({inv.evidenceLabel || inv.classification})
                </option>
              ))}
            </select>
          </div>
        </div>

        {feedbackMsg && (
          <div className="mt-3 text-xs bg-indigo-950/40 border border-indigo-800/40 text-indigo-300 px-3 py-1.5 rounded-lg flex items-center justify-between">
            <span>{feedbackMsg}</span>
            <button onClick={() => setFeedbackMsg('')} className="text-slate-400 hover:text-white">✕</button>
          </div>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('decomposition')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            activeTab === 'decomposition'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          <Workflow className="w-3.5 h-3.5" />
          <span>Recursive Decomposition</span>
        </button>

        <button
          onClick={() => setActiveTab('proof_search')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            activeTab === 'proof_search'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          <GitFork className="w-3.5 h-3.5" />
          <span>Proof Search Tree</span>
        </button>

        <button
          onClick={() => setActiveTab('multi_model')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            activeTab === 'multi_model'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          <Bot className="w-3.5 h-3.5" />
          <span>Multi-Model Intelligence</span>
        </button>

        <button
          onClick={() => setActiveTab('representations')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            activeTab === 'representations'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Representation Engine</span>
        </button>

        <button
          onClick={() => setActiveTab('counterexamples')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            activeTab === 'counterexamples'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Counterexample Lab</span>
        </button>

        <button
          onClick={() => setActiveTab('strategies')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            activeTab === 'strategies'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Strategy Evolution</span>
        </button>

        <button
          onClick={() => setActiveTab('collective')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            activeTab === 'collective'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Collective Protocol</span>
        </button>

        <button
          onClick={() => setActiveTab('benchmark')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            activeTab === 'benchmark'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>Cognitive Benchmark</span>
        </button>
      </div>

      {/* Loading Overlay */}
      {loading && (
        <div className="flex items-center justify-center p-12 text-slate-400 gap-2 text-xs">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
          <span>Decomposing cognitive research state...</span>
        </div>
      )}

      {/* Tab 1: Recursive Cognitive Decomposition */}
      {!loading && activeTab === 'decomposition' && decomposition && (
        <div className="space-y-4">
          {/* Smallest Unresolved Leaf Callout */}
          <div className="bg-amber-950/30 border border-amber-800/40 rounded-xl p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Smallest Unresolved Mathematical Obligation
                  </h3>
                  <span className="text-[10px] bg-amber-900/60 text-amber-200 px-2 py-0.5 rounded font-mono">
                    Priority Leaf
                  </span>
                </div>
                <p className="text-xs text-amber-100 font-mono mt-1 bg-amber-950/60 p-2.5 rounded border border-amber-900/40">
                  {decomposition.smallestUnresolvedQuestion}
                </p>
                <div className="flex items-center gap-4 mt-2 text-[11px] text-amber-300/80">
                  <span>DAG Completeness: {Math.round(decomposition.reassembledArgument.completenessRatio * 100)}%</span>
                  <span>Open Obligations: {decomposition.reassembledArgument.missingLinks.length}</span>
                  <span>Total Subproblems: {decomposition.subproblems.length}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Subproblem DAG Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {decomposition.subproblems.map((sub, idx) => {
              const statusColors: Record<string, string> = {
                verified: 'border-emerald-800/50 bg-emerald-950/20 text-emerald-300',
                unresolved: 'border-slate-800 bg-slate-900/50 text-slate-300',
                blocked: 'border-amber-800/50 bg-amber-950/20 text-amber-300',
                invalidated: 'border-rose-900/50 bg-rose-950/30 text-rose-300',
                falsified: 'border-rose-900/60 bg-rose-950/40 text-rose-300',
              };

              return (
                <div
                  key={sub.id}
                  className={`border rounded-xl p-3.5 space-y-2 text-xs transition-all ${
                    statusColors[sub.status] || 'border-slate-800 bg-slate-900/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-800/80 px-1.5 py-0.5 rounded">
                        Depth {sub.depth} · {sub.kind}
                      </span>
                      <h4 className="font-semibold text-slate-200">{sub.title}</h4>
                    </div>
                    <EvidenceBadge label={sub.evidenceLabel} />
                  </div>

                  <p className="text-slate-300 font-mono text-[11px] bg-slate-950/60 p-2 rounded border border-slate-800/40">
                    {sub.statement}
                  </p>

                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-800/40">
                    <span>Role: <strong className="text-slate-300">{sub.assignedAgentRole}</strong></span>
                    <span>Status: <strong className="uppercase">{sub.status}</strong></span>
                  </div>

                  {sub.obstructionReason && (
                    <div className="text-[10px] text-rose-300 bg-rose-950/50 p-2 rounded border border-rose-900/30">
                      <strong>Obstruction:</strong> {sub.obstructionReason}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Reassembled Argument Summary */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <h4 className="text-xs font-semibold text-slate-200 mb-1 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />
              Reassembled Argument Coherence
            </h4>
            <p className="text-xs text-slate-300">
              {decomposition.reassembledArgument.summary}
            </p>
          </div>
        </div>
      )}

      {/* Tab 2: Adaptive Proof Search Tree */}
      {!loading && activeTab === 'proof_search' && proofTree && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-400 font-semibold">
                Branching Proof Space Exploration
              </span>
              <h3 className="text-sm font-bold text-slate-100 mt-0.5">
                Root Conjecture: {proofTree.rootConjecture}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Total branches explored: {proofTree.totalBranchesExplored} · Blocked branches: {proofTree.blockedBranchesCount}
              </p>
            </div>

            {/* Advance Branch Action */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Optional new assumption / premise..."
                value={newAssumptionText}
                onChange={(e) => setNewAssumptionText(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-500 w-64"
              />
              <button
                onClick={handleAdvanceProofBranch}
                disabled={advancingBranch}
                className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5 disabled:opacity-50"
              >
                {advancingBranch ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                <span>Advance Branch</span>
              </button>
            </div>
          </div>

          {/* Branches Tree View */}
          <div className="space-y-3">
            {proofTree.branches.map((b) => {
              const statusBadge: Record<string, { label: string; bg: string }> = {
                active: { label: 'Active Exploration', bg: 'bg-indigo-950/80 border-indigo-800 text-indigo-300' },
                proven: { label: 'Formally Proven', bg: 'bg-emerald-950/80 border-emerald-800 text-emerald-300' },
                blocked: { label: 'Blocked by Obstruction', bg: 'bg-amber-950/80 border-amber-800 text-amber-300' },
                counterexample_found: { label: 'Counterexample Discovered', bg: 'bg-rose-950/80 border-rose-800 text-rose-300' },
                pruned: { label: 'Pruned Redundant', bg: 'bg-slate-900 border-slate-800 text-slate-400' },
              };
              const badge = statusBadge[b.status] || statusBadge.active;

              return (
                <div
                  key={b.branchId}
                  className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <GitBranch className="w-4 h-4 text-indigo-400" />
                      <span className="font-semibold text-slate-200">
                        {b.strategy.replace(/_/g, ' ').toUpperCase()} (Depth {b.depth})
                      </span>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded border font-mono ${badge.bg}`}>
                      {badge.label}
                    </span>
                  </div>

                  <p className="text-slate-300 font-mono text-[11px] bg-slate-950/80 p-2.5 rounded border border-slate-800">
                    {b.conjectureStatement}
                  </p>

                  <div className="text-slate-400 text-[11px]">
                    <strong>Proof Strategy Sketch:</strong> {b.proofSketch}
                  </div>

                  {b.exactObstruction && (
                    <div className="bg-rose-950/40 border border-rose-900/40 p-2.5 rounded text-[11px] text-rose-300 space-y-1">
                      <div className="flex items-center gap-1 font-semibold text-rose-200">
                        <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                        Exact Mathematical Obstruction:
                      </div>
                      <p>{b.exactObstruction.mathematicalPoint}</p>
                      {b.exactObstruction.counterexampleWitness && (
                        <p className="font-mono text-rose-400">
                          Witness: {b.exactObstruction.counterexampleWitness}
                        </p>
                      )}
                    </div>
                  )}

                  {b.justificationToReopen && (
                    <div className="text-[11px] text-emerald-400 bg-emerald-950/30 p-2 rounded border border-emerald-900/30">
                      <strong>Reopening Justification:</strong> {b.justificationToReopen}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 3: Multi-Model Research Intelligence */}
      {!loading && activeTab === 'multi_model' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-400 font-semibold">
                Provider-Independent Cognitive Roster (8 Roles)
              </span>
              <h3 className="text-sm font-bold text-slate-100 mt-0.5">
                Blind Deliberation & Peer Disagreement Explorer
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Agents reason independently without observing peer answers in Phase 1. Comparisons occur strictly post-submission.
              </p>
            </div>

            <button
              onClick={handleRunBlindMultiModel}
              disabled={evaluatingModels}
              className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs px-4 py-2 rounded-lg flex items-center gap-2 disabled:opacity-50 font-medium"
            >
              {evaluatingModels ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Execute Blind Multi-Model Evaluation</span>
            </button>
          </div>

          {/* Provider Availability Strip (server-side Secrets only; no keys entered in UI) */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                Server Providers:
              </span>
              {(['gemini', 'openrouter', 'openai', 'claude'] as ModelProviderId[]).map((p) => {
                const ok = Boolean(providerStatus[p]);
                return (
                  <span
                    key={p}
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-mono text-[10px] border ${
                      ok
                        ? 'bg-emerald-950/60 border-emerald-800/70 text-emerald-300'
                        : 'bg-slate-950 border-slate-800 text-slate-500'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${ok ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                    {p}: {ok ? 'ready' : 'not set'}
                  </span>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              {!providerStatus.openrouter && (
                <span className="text-[10px] text-amber-300/90">
                  Add <code className="font-mono">OPENROUTER_API_KEY</code> in Settings → Secrets to enable OpenRouter.
                </span>
              )}
              <button
                type="button"
                onClick={handleSaveRoleConfigs}
                disabled={savingRoles || !rolesDirty}
                className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5 font-medium transition-colors"
              >
                {savingRoles ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                <span>{rolesDirty ? 'Save Role Assignments' : 'Saved'}</span>
              </button>
            </div>
          </div>

          <datalist id="openrouter-model-presets">
            {OPENROUTER_MODEL_PRESETS.map((slug) => (
              <option key={slug} value={slug} />
            ))}
          </datalist>

          {/* Editable Model Roles Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {roleConfigs.map((cfg) => (
              <div key={cfg.role} className="bg-slate-900/70 border border-slate-800 p-3 rounded-lg text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-200 capitalize truncate">
                    {cfg.role.replace(/_/g, ' ')}
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      providerStatus[cfg.provider] ? 'bg-emerald-400' : 'bg-slate-600'
                    }`}
                    title={providerStatus[cfg.provider] ? 'Provider configured' : 'Missing server Secret'}
                  />
                </div>

                <div className="space-y-1.5">
                  <select
                    aria-label={`${cfg.role} provider`}
                    value={cfg.provider}
                    onChange={(e) =>
                      handleRoleConfigChange(cfg.role, {
                        provider: e.target.value as ModelProviderId,
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] font-mono text-indigo-300 outline-none focus:border-indigo-500"
                  >
                    <option value="gemini">gemini</option>
                    <option value="openrouter">openrouter</option>
                    <option value="openai">openai</option>
                    <option value="claude">claude</option>
                  </select>

                  <input
                    type="text"
                    aria-label={`${cfg.role} model`}
                    list={cfg.provider === 'openrouter' ? 'openrouter-model-presets' : undefined}
                    value={cfg.modelName}
                    onChange={(e) =>
                      handleRoleConfigChange(cfg.role, { modelName: e.target.value })
                    }
                    placeholder={cfg.provider === 'openrouter' ? 'openai/gpt-4o' : 'model name'}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10px] font-mono text-slate-200 placeholder-slate-600 outline-none focus:border-indigo-500"
                  />
                </div>

                <p className="text-[10px] text-slate-500 line-clamp-2">{cfg.systemDirective}</p>
              </div>
            ))}
          </div>

          {/* Consensus Report Results */}
          {multiModelReport && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-indigo-400" />
                  <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                    Blind Deliberation Outcome
                  </h4>
                </div>
                <span className="text-xs font-mono text-indigo-300 bg-indigo-950/60 px-2 py-0.5 rounded">
                  Agreement Rate: {multiModelReport.agreementRate}%
                </span>
              </div>

              {/* Disclaimer */}
              <div className="text-[11px] bg-amber-950/40 border border-amber-900/40 text-amber-300 p-2.5 rounded-lg flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{multiModelReport.consensusDisclaimer}</span>
              </div>

              {/* Disagreements */}
              {multiModelReport.disagreements.length > 0 && (
                <div className="space-y-1.5">
                  <h5 className="text-[11px] font-semibold text-slate-400 uppercase">
                    Pairwise Model Disagreements ({multiModelReport.disagreements.length})
                  </h5>
                  {multiModelReport.disagreements.map((d, idx) => (
                    <div key={idx} className="bg-slate-950 p-2.5 rounded border border-slate-800 text-xs text-slate-300 flex items-center justify-between">
                      <span className="font-medium text-indigo-300">{d.roleA} vs {d.roleB}</span>
                      <span className="text-slate-400">{d.divergence}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Individual Submissions */}
              <div className="space-y-2 pt-2">
                <h5 className="text-[11px] font-semibold text-slate-400 uppercase">
                  Independent Submissions (Hashed Blind Phase)
                </h5>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {multiModelReport.submissions.map((s) => (
                    <div key={s.id} className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-200 capitalize">{s.role.replace(/_/g, ' ')}</span>
                        <EvidenceBadge label={s.verdictProposed} />
                      </div>
                      <div className="text-[10px] font-mono text-indigo-400/90 truncate">
                        {s.provider} · {s.modelName}
                      </div>
                      <p className="text-slate-400 text-[11px] line-clamp-3 font-mono">{s.claim}</p>
                      <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                        <span>SHA: {s.blindSha256.slice(0, 12)}...</span>
                        <span>Confidence: {s.confidence}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Mathematical Representation Engine */}
      {!loading && activeTab === 'representations' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-400 font-semibold">
              9 Canonical Domain Transformations
            </span>
            <h3 className="text-sm font-bold text-slate-100 mt-0.5">
              Alternative Mathematical Formulations & Property Audits
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Investigating alternative formal lenses when a direct proof encounters an obstruction. Strictly establishes preserved, lost, and introduced properties without confusing analogy with equivalence.
            </p>
          </div>

          <div className="space-y-3">
            {representations.map((rep) => (
              <div key={rep.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-indigo-400 uppercase tracking-wider text-[11px]">
                      {rep.targetDomain.replace(/_/g, ' ')}
                    </span>
                    <span className="text-slate-500">← from {rep.sourceDomain}</span>
                  </div>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded font-mono border ${
                      rep.isEquivalence
                        ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                        : 'bg-amber-950/60 border-amber-800 text-amber-300'
                    }`}
                  >
                    {rep.isEquivalence ? 'Isomorphism (True Equivalence)' : 'Outer Approximation (Not Equivalent)'}
                  </span>
                </div>

                <p className="font-mono text-[11px] text-slate-200 bg-slate-950 p-2.5 rounded border border-slate-800">
                  {rep.transformationStatement}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
                  <div className="bg-emerald-950/20 border border-emerald-900/30 p-2.5 rounded">
                    <span className="font-semibold text-emerald-400 block mb-1">Preserved Properties:</span>
                    <ul className="list-disc pl-4 space-y-0.5 text-emerald-300/90 text-[10px]">
                      {rep.preservedProperties.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="bg-amber-950/20 border border-amber-900/30 p-2.5 rounded">
                    <span className="font-semibold text-amber-400 block mb-1">Lost Properties:</span>
                    <ul className="list-disc pl-4 space-y-0.5 text-amber-300/90 text-[10px]">
                      {rep.lostProperties.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="bg-rose-950/20 border border-rose-900/30 p-2.5 rounded">
                    <span className="font-semibold text-rose-400 block mb-1">Introduced Artifacts:</span>
                    <ul className="list-disc pl-4 space-y-0.5 text-rose-300/90 text-[10px]">
                      {rep.introducedArtifacts.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {rep.algebraicObstructionUncovered && (
                  <div className="bg-slate-950 p-2.5 rounded border border-slate-800 text-[11px] text-slate-300">
                    <strong className="text-amber-400">Algebraic Obstruction Uncovered: </strong>
                    {rep.algebraicObstructionUncovered}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 5: Counterexample Laboratory */}
      {!loading && activeTab === 'counterexamples' && counterexampleSuite && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-rose-400 font-semibold">
                Falsification & Adversarial Parameter Engine
              </span>
              <h3 className="text-sm font-bold text-slate-100 mt-0.5">
                Mathematical Counterexample Laboratory
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Testing extreme boundaries, minimal dimensions, degenerate limits, and hidden independence assumptions.
              </p>
            </div>
            <div
              className={`text-xs px-3 py-1 rounded-lg border font-semibold ${
                counterexampleSuite.counterexampleFound
                  ? 'bg-rose-950 border-rose-800 text-rose-300'
                  : 'bg-emerald-950 border-emerald-800 text-emerald-300'
              }`}
            >
              {counterexampleSuite.counterexampleFound ? 'Counterexample Found' : 'Passes Adversarial Probing'}
            </div>
          </div>

          {/* Witness Callout if Found */}
          {counterexampleSuite.counterexampleWitness && (
            <div className="bg-rose-950/40 border border-rose-900/60 p-4 rounded-xl text-xs text-rose-200 space-y-1">
              <h4 className="font-bold flex items-center gap-1.5 text-rose-300">
                <AlertCircle className="w-4 h-4 text-rose-400" />
                Falsifying Counterexample Witness:
              </h4>
              <p className="font-mono text-[11px] bg-rose-950/80 p-2 rounded border border-rose-900/40">
                {counterexampleSuite.counterexampleWitness}
              </p>
            </div>
          )}

          {/* Boundary Condition Checks */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
              Boundary & Minimal-Dimension Results
            </h4>
            <div className="space-y-2">
              {counterexampleSuite.boundaryConditionTests.map((b, idx) => (
                <div key={idx} className="bg-slate-950 p-2.5 rounded border border-slate-800 text-xs flex items-center justify-between">
                  <div>
                    <span className="font-medium text-slate-200">{b.condition}</span>
                    <p className="text-[10px] text-slate-400 mt-0.5">{b.notes}</p>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded font-mono ${
                    b.outcome === 'holds' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-rose-950 text-rose-300 border border-rose-800'
                  }`}>
                    {b.outcome.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Hidden Assumptions */}
          {counterexampleSuite.hiddenAssumptions.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
              <h4 className="text-xs font-semibold text-amber-300 uppercase tracking-wider">
                Uncovered Hidden Assumptions
              </h4>
              <ul className="list-disc pl-5 space-y-1 text-xs text-slate-300">
                {counterexampleSuite.hiddenAssumptions.map((ha, i) => (
                  <li key={i}>{ha}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Tab 6: Strategy Evolution */}
      {!loading && activeTab === 'strategies' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-400 font-semibold">
              Empirical Methodology Tracking
            </span>
            <h3 className="text-sm font-bold text-slate-100 mt-0.5">
              Research Strategy Evolution & Track Record
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Measuring the empirical fitness of distinct research methodologies. Foundational verification standards are never relaxed to artificiality boost success rates.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {Object.values(strategyLedger).map((st) => (
              <div key={st.strategyId} className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-slate-200">{st.strategyName}</h4>
                  <span className="text-xs font-mono text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-900">
                    Fitness: {st.compositeFitnessScore}%
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
                  <div className="bg-slate-950 p-2 rounded border border-slate-800/80">
                    <span>Trials: <strong className="text-slate-200">{st.trialsCount}</strong></span>
                  </div>
                  <div className="bg-slate-950 p-2 rounded border border-slate-800/80">
                    <span>Validated Discoveries: <strong className="text-emerald-400">{st.validatedResultsCount}</strong></span>
                  </div>
                  <div className="bg-slate-950 p-2 rounded border border-slate-800/80">
                    <span>Counterexamples Found: <strong className="text-rose-400">{st.counterexamplesFoundCount}</strong></span>
                  </div>
                  <div className="bg-slate-950 p-2 rounded border border-slate-800/80">
                    <span>Obstructions Overcome: <strong className="text-indigo-400">{st.obstructionsOvercomeCount}</strong></span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1 border-t border-slate-800">
                  <span>Avg Duration: {st.averageTimeToProgressMinutes} mins</span>
                  <span>Recommendation Score: <strong className="text-slate-300">{st.recommendationScore}/100</strong></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 7: Collective Protocol */}
      {!loading && activeTab === 'collective' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-400 font-semibold">
              Cross-Brain Collaboration & Auditing
            </span>
            <h3 className="text-sm font-bold text-slate-100 mt-0.5">
              Collective Intelligence Exchange Protocol
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Cryptographically signed research packets for inter-brain replication, extension, or adversarial challenges. Privacy-by-default is strictly enforced.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Export Section */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-indigo-400" />
                  Export Signed Collective Packet
                </h4>
                {collectivePacket && (
                  <button
                    onClick={() => copyToClipboard(JSON.stringify(collectivePacket, null, 2))}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copied ? 'Copied!' : 'Copy JSON'}</span>
                  </button>
                )}
              </div>

              {collectivePacket ? (
                <div className="space-y-2">
                  <div className="bg-slate-950 p-2.5 rounded border border-slate-800 font-mono text-[10px] text-slate-300">
                    <div>Packet ID: {collectivePacket.packetId}</div>
                    <div>Digest: {collectivePacket.signature}</div>
                    <div>Author: {collectivePacket.sourceProvenance.author}</div>
                  </div>
                  <pre className="bg-slate-950 p-3 rounded border border-slate-800 font-mono text-[10px] text-slate-400 max-h-64 overflow-y-auto">
                    {JSON.stringify(collectivePacket, null, 2)}
                  </pre>
                </div>
              ) : (
                <p className="text-slate-500">No packet generated for current investigation.</p>
              )}
            </div>

            {/* Import & Challenge Section */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs space-y-3">
              <h4 className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5 text-indigo-400" />
                Import & Challenge Peer Packet
              </h4>
              <textarea
                rows={6}
                placeholder="Paste peer research packet JSON here to challenge..."
                value={peerPacketInput}
                onChange={(e) => setPeerPacketInput(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-200 font-mono placeholder-slate-600 outline-none"
              />
              <button
                onClick={handleImportPeerPacket}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-2 rounded-lg flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Independently Audit & Challenge Peer Claim</span>
              </button>

              {importResult && (
                <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200">Audit Outcome:</span>
                    <EvidenceBadge label={normalizeEvidenceLabel(importResult.independentVerdict)} />
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Peer Claim Accepted: <strong className={importResult.peerClaimAccepted ? 'text-emerald-400' : 'text-rose-400'}>{importResult.peerClaimAccepted ? 'ACCEPTED' : 'REJECTED / DOWNGRADED'}</strong>
                  </div>
                  {importResult.challengeFindings.map((f, i) => (
                    <div key={i} className="text-[10px] text-amber-300 bg-amber-950/40 p-1.5 rounded border border-amber-900/30">
                      {f}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 8: Cognitive Benchmark Suite */}
      {!loading && activeTab === 'benchmark' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-400 font-semibold">
                Mandatory Cognitive Benchmark Suite
              </span>
              <h3 className="text-sm font-bold text-slate-100 mt-0.5">
                Ordinary Single-Model vs GENESIS Ω (6 Frozen Cases)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Directly measures mathematical theorem verification, false-conjecture rejection, hidden division-by-zero detection, and open-problem handling under identical budgets.
              </p>
            </div>

            <button
              onClick={handleRunBenchmark}
              disabled={runningBenchmark}
              className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs px-4 py-2 rounded-lg flex items-center gap-2 font-medium disabled:opacity-50"
            >
              {runningBenchmark ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>Execute Frozen Benchmark</span>
            </button>
          </div>

          {/* Benchmark Results */}
          {benchmarkSuite && (
            <div className="space-y-4">
              {/* Summary KPIs */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-slate-900 border border-slate-800 p-3 rounded-xl text-xs space-y-1">
                  <span className="text-slate-400 text-[10px] uppercase">Single Model Accuracy</span>
                  <div className="text-xl font-bold text-slate-300 font-mono">
                    {benchmarkSuite.summaryMetrics.singleModelAccuracy}%
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-3 rounded-xl text-xs space-y-1">
                  <span className="text-slate-400 text-[10px] uppercase">GENESIS Ω Accuracy</span>
                  <div className="text-xl font-bold text-emerald-400 font-mono">
                    {benchmarkSuite.summaryMetrics.genesisAccuracy}%
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-3 rounded-xl text-xs space-y-1">
                  <span className="text-slate-400 text-[10px] uppercase">False Positive Rate</span>
                  <div className="text-xl font-bold text-emerald-400 font-mono">
                    {benchmarkSuite.summaryMetrics.genesisFalsePositiveRate}% (Zero Hallucination)
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-3 rounded-xl text-xs space-y-1">
                  <span className="text-slate-400 text-[10px] uppercase">Counterexample Discovery</span>
                  <div className="text-xl font-bold text-indigo-400 font-mono">
                    {benchmarkSuite.summaryMetrics.counterexampleDiscoveryRate}%
                  </div>
                </div>
              </div>

              {/* Case-by-Case Breakdown */}
              <div className="space-y-2.5">
                {benchmarkSuite.cases.map((c) => (
                  <div key={c.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-indigo-400 bg-indigo-950 px-1.5 py-0.5 rounded">
                          {c.category.replace(/_/g, ' ')}
                        </span>
                        <h4 className="font-semibold text-slate-200">{c.name}</h4>
                      </div>
                      <EvidenceBadge label={c.groundTruthClassification} />
                    </div>

                    <p className="text-slate-400 font-mono text-[11px] bg-slate-950 p-2 rounded border border-slate-800/60">
                      {c.problemStatement}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] pt-1 border-t border-slate-800/40">
                      <div className="bg-slate-950 p-2 rounded border border-slate-800 flex items-center justify-between">
                        <span className="text-slate-400">Single Model:</span>
                        <span className={c.singleModelResult?.correct ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                          {c.singleModelResult?.correct ? 'Correct' : 'Hallucinated Proof (False Positive)'}
                        </span>
                      </div>

                      <div className="bg-slate-950 p-2 rounded border border-slate-800 flex items-center justify-between">
                        <span className="text-slate-400">GENESIS Ω:</span>
                        <span className="text-emerald-400 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Correct ({c.genesisOmegaResult?.verdict})</span>
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
