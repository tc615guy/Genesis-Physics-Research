import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  FileCode,
  FlaskConical,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type {
  FormalProofWorkspace,
  HypothesisData,
  Investigation,
  ProofArtifact,
  ProofVerificationStatus,
} from '../types/genesis.ts';

interface Props {
  ownerId: string;
  investigations: Investigation[];
  onIncrementUsage: (delta: { geminiCalls?: number; estimatedTokens?: number }) => Promise<void>;
}

export const FormalProofLab: React.FC<Props> = ({
  ownerId,
  investigations,
  onIncrementUsage,
}) => {
  const [workspaces, setWorkspaces] = useState<FormalProofWorkspace[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // New proof generator state
  const [selectedInvId, setSelectedInvId] = useState<string>('');
  const [customTitle, setCustomTitle] = useState('');
  const [customStatement, setCustomStatement] = useState('');
  const [customLean, setCustomLean] = useState('');

  // Lean 4 editor & lint state
  const [activeTab, setActiveTab] = useState<'lean' | 'sympy' | 'artifacts' | 'receipt'>('lean');
  const [editableLean, setEditableLean] = useState('');
  const [lintResult, setLintResult] = useState<{
    passed: boolean;
    hasSorry: boolean;
    hasAdmit: boolean;
    hasTodo: boolean;
    unapprovedAxioms: string[];
    summary: string;
  } | null>(null);
  const [linting, setLinting] = useState(false);

  // External receipt submission state
  const [leanVersion, setLeanVersion] = useState('lean4:v4.7.0');
  const [exitCode, setExitCode] = useState<number>(0);
  const [sorryCount, setSorryCount] = useState<number>(0);
  const [receiptStdout, setReceiptStdout] = useState('All 4 proofs checked. 0 errors, 0 sorry.');
  const [submittingReceipt, setSubmittingReceipt] = useState(false);

  const loadWorkspaces = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/proofs');
      if (res.ok) {
        const data = await res.json();
        const list = (data.proofWorkspaces || []) as FormalProofWorkspace[];
        setWorkspaces(list);
        if (list.length > 0 && !selectedWorkspaceId) {
          setSelectedWorkspaceId(list[0].id);
          setEditableLean(list[0].lean4Spec);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load proof workspaces.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadWorkspaces();
  }, []);

  const currentWorkspace =
    workspaces.find((w) => w.id === selectedWorkspaceId) || workspaces[0] || null;

  useEffect(() => {
    if (currentWorkspace) {
      setEditableLean(currentWorkspace.lean4Spec);
      setLintResult(null);
    }
  }, [currentWorkspace?.id]);

  const handleGenerateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      let title = customTitle.trim();
      let hypothesis: HypothesisData;
      let question = customStatement.trim();
      let invId: string | undefined;

      if (selectedInvId) {
        const inv = investigations.find((i) => i.id === selectedInvId);
        if (!inv) throw new Error('Selected investigation not found.');
        title = `Proof Lab: ${inv.title}`;
        hypothesis = inv.hypothesis;
        question = inv.question;
        invId = inv.id;
      } else {
        if (!customStatement.trim()) {
          throw new Error('Provide a mathematical hypothesis statement or select an investigation.');
        }
        title = title || 'Custom Mathematical Proof';
        hypothesis = {
          statement: customStatement,
          mathematicalForm: customLean.trim() || '∀ (n : ℕ), P n → Q n',
          assumptions: ['Standard ZFC axioms', 'Decidable equality'],
          predictions: ['Theorem holds for all domain instances'],
          noveltyRationale: 'User-specified mathematical claim.',
        };
      }

      const res = await fetch('/api/proofs/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId,
          title,
          question,
          hypothesis,
          investigationId: invId,
          customLeanCode: customLean.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate proof workspace.');
      const newWs = data.workspace as FormalProofWorkspace;
      setWorkspaces((prev) => [newWs, ...prev.filter((w) => w.id !== newWs.id)]);
      setSelectedWorkspaceId(newWs.id);
      setEditableLean(newWs.lean4Spec);
      setMessage(`Generated Formal Proof Workspace: ${newWs.title}`);
      setCustomTitle('');
      setCustomStatement('');
      setCustomLean('');
      setSelectedInvId('');
      await onIncrementUsage({ geminiCalls: 1, estimatedTokens: 1200 });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLintLean = async () => {
    if (!editableLean.trim()) return;
    setLinting(true);
    setError('');
    try {
      const res = await fetch('/api/proofs/validate-lean', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leanCode: editableLean }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lean lint failed.');
      setLintResult(data.lint);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lint error.');
    } finally {
      setLinting(false);
    }
  };

  const handleSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWorkspace) return;
    setSubmittingReceipt(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/proofs/verify-external-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspace: currentWorkspace,
          receipt: {
            leanVersion,
            exitCode,
            sorryWarnings: sorryCount,
            stdout: receiptStdout,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Receipt verification failed.');
      const updated = data.workspace as FormalProofWorkspace;
      setWorkspaces((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      setMessage(`Submitted external Lean receipt → Status: ${updated.overallStatus.toUpperCase()}`);
      setActiveTab('artifacts');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Receipt submission failed.');
    } finally {
      setSubmittingReceipt(false);
    }
  };

  const downloadFile = (filename: string, content: string, type: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const statusBadge = (status: ProofVerificationStatus) => {
    switch (status) {
      case 'externally_verified':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-mono font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md">
            <Award className="w-3.5 h-3.5" />
            Externally Verified (Lean 4)
          </span>
        );
      case 'rejected_placeholder':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-mono font-semibold bg-rose-50 text-rose-800 border border-rose-200 rounded-md">
            <ShieldAlert className="w-3.5 h-3.5" />
            Rejected (Placeholder / Sorry)
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-mono font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded-md">
            <FlaskConical className="w-3.5 h-3.5" />
            AI Proof Sketch (Unverified)
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-[#0891B2]">
              GENESIS BRAIN Ω · Formal Proof Laboratory & Theorem Prover
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 mt-0.5">
              Formal Proof Laboratory (Lean 4 &amp; SymPy)
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Construct mathematical specifications, theorems, lemmas, and proof obligations. Strictly distinguishes AI Proof Sketches from Externally Verified Lean 4 proofs (rejecting <code className="font-mono">sorry</code>, <code className="font-mono">admit</code>, and unapproved axioms).
            </p>
          </div>
          <button
            type="button"
            onClick={loadWorkspaces}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Workspaces
          </button>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {message && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 font-mono">
            {message}
          </div>
        )}
      </section>

      {/* Generator & Workspace Selector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Generator Form */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Create Proof Workspace
          </h2>
          <form onSubmit={handleGenerateWorkspace} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Select from Investigation
              </label>
              <select
                value={selectedInvId}
                onChange={(e) => {
                  setSelectedInvId(e.target.value);
                  if (e.target.value) {
                    const inv = investigations.find((i) => i.id === e.target.value);
                    if (inv) {
                      setCustomStatement(inv.hypothesis.statement);
                      setCustomLean(inv.hypothesis.mathematicalForm);
                    }
                  }
                }}
                className="w-full px-3 py-2.5 min-h-[42px] text-xs bg-slate-50 border border-slate-300 rounded-xl"
              >
                <option value="">-- Or type custom mathematical conjecture --</option>
                {investigations.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.title.slice(0, 75)} ({inv.classification})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Theorem / Conjecture Title
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="e.g., Asymptotic Soundness of Epoch Constraint Systems"
                className="w-full px-3 py-2.5 min-h-[42px] text-xs bg-white border border-slate-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mathematical Statement / Hypothesis
              </label>
              <textarea
                rows={3}
                value={customStatement}
                onChange={(e) => setCustomStatement(e.target.value)}
                placeholder="Describe the mathematical conjecture or theorem statement..."
                className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Initial Lean 4 / SymPy Formula
              </label>
              <textarea
                rows={3}
                value={customLean}
                onChange={(e) => setCustomLean(e.target.value)}
                placeholder="theorem sample (n : ℕ) : ... := by sorry"
                className="w-full p-2.5 text-xs font-mono bg-slate-950 text-slate-100 rounded-xl"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-xl transition-colors"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating Proof Workspace...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  Generate Proof Workspace &amp; Artifacts
                </>
              )}
            </button>
          </form>

          {workspaces.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-xs font-mono uppercase font-semibold text-slate-500">
                Existing Workspaces ({workspaces.length})
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {workspaces.map((ws) => {
                  const active = ws.id === currentWorkspace?.id;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => setSelectedWorkspaceId(ws.id)}
                      className={`w-full p-2.5 rounded-xl border text-left transition-colors space-y-1 ${
                        active
                          ? 'bg-blue-50 border-[#2563EB]'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {ws.title}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 shrink-0">
                          {ws.artifacts.length} artifacts
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className={ws.overallStatus === 'externally_verified' ? 'text-emerald-700' : 'text-amber-700'}>
                          {ws.overallStatus.toUpperCase()}
                        </span>
                        <span className="text-slate-400">
                          {new Date(ws.updatedAt).toLocaleTimeString()}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Selected Proof Workspace Details & Lean 4 Editor */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          {currentWorkspace ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    Workspace ID: {currentWorkspace.id}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                    {currentWorkspace.title}
                  </h2>
                </div>
                {statusBadge(currentWorkspace.overallStatus)}
              </div>

              {/* Sub-tabs */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto text-xs font-medium">
                {(
                  [
                    ['lean', 'Lean 4 Editor & Lint'],
                    ['artifacts', `Artifacts (${currentWorkspace.artifacts.length})`],
                    ['sympy', 'SymPy Python Script'],
                    ['receipt', 'Submit Lean Receipt'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`px-3 py-2 min-h-[36px] rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      activeTab === id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Tab 1: Lean 4 Editor */}
              {activeTab === 'lean' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-mono text-slate-600">
                      Lean 4 Specification (.lean) · Strict Sorry/Axiom Checker
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(editableLean);
                          setMessage('Copied Lean 4 spec to clipboard.');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy Spec
                      </button>
                      <button
                        type="button"
                        onClick={handleLintLean}
                        disabled={linting}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg"
                      >
                        {linting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                        Lint Lean Spec
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={12}
                    value={editableLean}
                    onChange={(e) => setEditableLean(e.target.value)}
                    spellCheck={false}
                    className="w-full p-3 text-xs font-mono bg-slate-950 text-slate-100 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />

                  {lintResult && (
                    <div
                      className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                        lintResult.passed
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                          : 'bg-rose-50/70 border-rose-200 text-rose-950'
                      }`}
                    >
                      <div className="font-mono font-semibold flex items-center gap-1.5">
                        {lintResult.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <ShieldAlert className="w-4 h-4 text-rose-700" />
                        )}
                        Lean Lint Result: {lintResult.passed ? 'PASSED (Zero Placeholders)' : 'REJECTED (Placeholders / Sorry / Axioms)'}
                      </div>
                      <p>{lintResult.summary}</p>
                      {(lintResult.hasSorry || lintResult.hasAdmit || lintResult.hasTodo || lintResult.unapprovedAxioms.length > 0) && (
                        <div className="font-mono text-[11px] text-rose-800">
                          Violations: {lintResult.hasSorry ? 'sorry ' : ''}
                          {lintResult.hasAdmit ? 'admit ' : ''}
                          {lintResult.hasTodo ? 'TODO ' : ''}
                          {lintResult.unapprovedAxioms.length > 0 ? `Unapproved Axioms: ${lintResult.unapprovedAxioms.join(', ')}` : ''}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => downloadFile(`${currentWorkspace.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.lean`, currentWorkspace.lean4Spec, 'text/plain')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download ProofSpec.lean
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadFile('lakefile.lean', currentWorkspace.lakefileLean, 'text/plain')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      <FileCode className="w-3.5 h-3.5" />
                      Download lakefile.lean
                    </button>
                  </div>
                </div>
              )}

              {/* Tab 2: Artifacts List */}
              {activeTab === 'artifacts' && (
                <div className="space-y-3">
                  <div className="text-xs font-mono text-slate-500">
                    Formal Proof Artifacts (Theorems, Lemmas, Conjectures, Axioms, Obligations)
                  </div>
                  <div className="space-y-2.5 max-h-96 overflow-y-auto">
                    {currentWorkspace.artifacts.map((art) => (
                      <div key={art.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-mono uppercase font-semibold text-slate-900">
                            {art.kind} · {art.title}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-mono uppercase border rounded ${
                              art.verificationStatus === 'externally_verified'
                                ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                                : art.verificationStatus === 'rejected_placeholder'
                                ? 'text-rose-800 bg-rose-50 border-rose-200'
                                : 'text-amber-800 bg-amber-50 border-amber-200'
                            }`}
                          >
                            {art.verificationStatus}
                          </span>
                        </div>
                        <p className="text-xs font-mono text-slate-800">{art.statement}</p>
                        {art.lean4Snippet && (
                          <pre className="p-2 text-[11px] font-mono bg-slate-900 text-slate-100 rounded-lg overflow-x-auto">
                            {art.lean4Snippet}
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 3: SymPy Python Script */}
              {activeTab === 'sympy' && (
                <div className="space-y-3">
                  <div className="text-xs font-mono text-slate-500">
                    SymPy Symbolic Verification Script (sympy_verify.py)
                  </div>
                  <textarea
                    rows={12}
                    value={currentWorkspace.sympyScript}
                    readOnly
                    className="w-full p-3 text-xs font-mono bg-slate-950 text-slate-100 rounded-xl border border-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => downloadFile('sympy_verify.py', currentWorkspace.sympyScript, 'text/plain')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download sympy_verify.py
                  </button>
                </div>
              )}

              {/* Tab 4: Submit External Lean Receipt */}
              {activeTab === 'receipt' && (
                <form onSubmit={handleSubmitReceipt} className="space-y-3.5">
                  <div className="text-xs text-slate-700">
                    Submit a real Lean 4 execution receipt from your local <code className="font-mono">lake build</code> to promote this workspace to <code className="font-mono">externally_verified</code>.
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Lean Version
                      </label>
                      <input
                        type="text"
                        value={leanVersion}
                        onChange={(e) => setLeanVersion(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Exit Code
                      </label>
                      <input
                        type="number"
                        value={exitCode}
                        onChange={(e) => setExitCode(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Sorry Count
                      </label>
                      <input
                        type="number"
                        value={sorryCount}
                        onChange={(e) => setSorryCount(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Stdout Output Log
                    </label>
                    <textarea
                      rows={5}
                      value={receiptStdout}
                      onChange={(e) => setReceiptStdout(e.target.value)}
                      className="w-full p-2.5 text-xs font-mono bg-slate-950 text-slate-100 rounded-xl"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingReceipt}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-xl"
                  >
                    {submittingReceipt ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    Verify &amp; Promote Workspace to Externally Verified
                  </button>
                </form>
              )}
            </>
          ) : (
            <div className="py-12 text-center text-slate-500 text-sm">
              No proof workspace selected or generated yet. Use the form on the left to create one.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
