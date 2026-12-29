import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  GitBranch,
  X,
} from 'lucide-react';
import {
  downloadGitHubArchiveZip,
  publishToGitHubGist,
} from '../lib/githubExport.ts';
import type {
  ExperimentRun,
  Investigation,
  ResearchPriority,
  UsageSummary,
} from '../types/genesis.ts';

interface Props {
  open: boolean;
  onClose: () => void;
  investigations: Investigation[];
  experiments: ExperimentRun[];
  priorities: ResearchPriority[];
  usage: UsageSummary;
}

export const GitHubExportModal: React.FC<Props> = ({
  open,
  onClose,
  investigations,
  experiments,
  priorities,
  usage,
}) => {
  const [token, setToken] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [gistUrl, setGistUrl] = useState('');
  const [zipDone, setZipDone] = useState(false);

  if (!open) return null;

  const handleDownloadZip = async () => {
    setBusy(true);
    setError('');
    try {
      await downloadGitHubArchiveZip(investigations, experiments, priorities, usage);
      setZipDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ZIP export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishGist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) {
      setError('Enter a GitHub Personal Access Token with gist scope.');
      return;
    }
    setBusy(true);
    setError('');
    setGistUrl('');
    try {
      const result = await publishToGitHubGist(
        token,
        isPublic,
        investigations,
        experiments,
        priorities,
        usage
      );
      setGistUrl(result.htmlUrl);
      setToken('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GitHub Gist export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Export to GitHub"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Export to GitHub
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Packages {investigations.length} investigations, {experiments.length} Python scripts, citations, and autonomous workflow blueprint.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 transition-colors"
            aria-label="Close export dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Option 1: Free Offline GitHub Repository ZIP */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              1. Download GitHub Repository Bundle (.zip)
            </h3>
            <span className="text-xs font-mono text-slate-500">Zero auth needed</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Includes README.md, RESEARCH_LOG.md, markdown reports, runnable Python scripts, evidence JSON, and a disabled-by-default GitHub Actions schedule workflow.
          </p>
          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-xl transition-colors"
          >
            <Download className="w-4 h-4" />
            {zipDone ? 'Archive Downloaded — Download Again' : 'Download Repository ZIP'}
          </button>
        </div>

        {/* Option 2: Direct GitHub Gist Push */}
        <form
          onSubmit={handlePublishGist}
          className="border border-slate-200 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              2. Publish Directly to GitHub Gist
            </h3>
            <GitBranch className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Uses a temporary GitHub Personal Access Token (with <code className="font-mono">gist</code> scope) kept strictly in memory for this request only.
          </p>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              GitHub Personal Access Token
            </label>
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="ghp_... or github_pat_..."
              autoComplete="off"
              className="w-full px-3 py-2.5 min-h-[44px] text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <label className="flex items-center gap-2.5 min-h-[40px] cursor-pointer">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-[#2563EB]"
            />
            <span className="text-xs text-slate-700">
              Make GitHub Gist public (unchecked creates a secret Gist)
            </span>
          </label>

          <button
            type="submit"
            disabled={busy || (investigations.length === 0 && experiments.length === 0)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-xl transition-colors"
          >
            Push to GitHub Gist
          </button>
        </form>

        {error && (
          <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
            {error}
          </div>
        )}

        {gistUrl && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              Published to GitHub Gist
            </span>
            <a
              href={gistUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium underline shrink-0"
            >
              Open Gist
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
