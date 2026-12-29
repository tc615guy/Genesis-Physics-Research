import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Loader2,
  Network,
  Sparkles,
} from 'lucide-react';
import { KnowledgeGraph } from './KnowledgeGraph.tsx';
import type {
  AssociationLink,
  ExperimentRun,
  Investigation,
} from '../types/genesis.ts';

interface Props {
  ownerId: string;
  investigations: Investigation[];
  experiments: ExperimentRun[];
  associations: AssociationLink[];
  onAssociationsDiscovered: (
    links: AssociationLink[],
    tokensUsed: number
  ) => Promise<void>;
  onTestAssociationInLab: (link: AssociationLink) => void;
  onStartInvestigation: () => void;
}

export const AssociativeGraph: React.FC<Props> = ({
  ownerId,
  investigations,
  experiments,
  associations,
  onAssociationsDiscovered,
  onTestAssociationInLab,
  onStartInvestigation,
}) => {
  const [subTab, setSubTab] = useState<'associations' | 'evidence_graph'>(
    'associations'
  );
  const [discovering, setDiscovering] = useState(false);
  const [error, setError] = useState('');

  const handleDiscover = async () => {
    setDiscovering(true);
    setError('');
    try {
      const res = await fetch('/api/associations/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerId, investigations, experiments }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Association discovery failed.');
      await onAssociationsDiscovered(
        data.links as AssociationLink[],
        data.tokensUsed || 0
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Association discovery failed.');
    } finally {
      setDiscovering(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
              Associative Intelligence & Knowledge Graph
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Connects principles, equations, results, contradictions, failed hypotheses, and cross-disciplinary methods across your Memory Engine.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDiscover}
            disabled={discovering}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-xl whitespace-nowrap shrink-0"
          >
            {discovering ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            Discover Unsolicited Connections
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setSubTab('associations')}
            className={`px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'associations'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Associative Links ({associations.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('evidence_graph')}
            className={`px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'evidence_graph'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Evidence Network Graph
          </button>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800">
            {error}
          </div>
        )}
      </section>

      {subTab === 'evidence_graph' ? (
        <KnowledgeGraph
          investigations={investigations}
          experiments={experiments}
          onStartInvestigation={onStartInvestigation}
        />
      ) : associations.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <Network className="w-6 h-6 text-slate-400 mx-auto" />
          <h2 className="text-base font-semibold text-slate-900">
            No Associative Links Discovered Yet
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Click &ldquo;Discover Unsolicited Connections&rdquo; to mine latent contradictions, cross-disciplinary analogies, and failed-hypothesis links across your research archive.
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {associations.map((link) => (
            <article
              key={link.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {link.verificationStatus.replace('_', ' ')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Novelty Est. {link.noveltyEstimate}/100
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {link.sourceDomain} ↔ {link.targetDomain}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onTestAssociationInLab(link)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                >
                  Test Connection in Lab
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-11 gap-2 items-center bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                <div className="md:col-span-4">
                  <div className="font-mono uppercase text-[10px] text-slate-500">
                    {link.sourceKind.replace('_', ' ')}
                  </div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {link.sourceLabel}
                  </div>
                </div>
                <div className="md:col-span-3 text-center font-mono text-[#2563EB] py-1">
                  — {link.relationship} →
                </div>
                <div className="md:col-span-4">
                  <div className="font-mono uppercase text-[10px] text-slate-500">
                    {link.targetKind.replace('_', ' ')}
                  </div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {link.targetLabel}
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {link.rationale}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
