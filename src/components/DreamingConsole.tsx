import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Moon,
  XCircle,
} from 'lucide-react';
import type { DreamHypothesis, Investigation } from '../types/genesis.ts';

interface Props {
  ownerId: string;
  dreams: DreamHypothesis[];
  investigations: Investigation[];
  onDreamsGenerated: (dreams: DreamHypothesis[], tokensUsed: number) => Promise<void>;
  onSendDreamToLab: (dream: DreamHypothesis) => void;
}

const MAX_SESSION_DREAM_CYCLES = 3;

export const DreamingConsole: React.FC<Props> = ({
  ownerId,
  dreams,
  investigations,
  onDreamsGenerated,
  onSendDreamToLab,
}) => {
  const [dreamCyclesUsed, setDreamCyclesUsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  const handleRunDream = async () => {
    if (dreamCyclesUsed >= MAX_SESSION_DREAM_CYCLES) {
      setError('Session dream budget reached (3 cycles max to prevent ungrounded drift).');
      return;
    }
    setRunning(true);
    setError('');
    try {
      const res = await fetch('/api/dream/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerId, investigations }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Artificial Dreaming failed.');
      await onDreamsGenerated(data.dreams as DreamHypothesis[], data.tokensUsed || 0);
      setDreamCyclesUsed((c) => c + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dream cycle failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
              Artificial Dreaming
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Budget-limited offline recombination mode. Revisits failed investigations, inverts assumptions, and bridges distant fields into falsifiable hypotheses—strictly marked untested until experimentally verified.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunDream}
            disabled={running || dreamCyclesUsed >= MAX_SESSION_DREAM_CYCLES}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-xl whitespace-nowrap shrink-0"
          >
            {running ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
            Run Dream Cycle ({dreamCyclesUsed}/{MAX_SESSION_DREAM_CYCLES})
          </button>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800">
            {error}
          </div>
        )}
      </section>

      {dreams.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            No Dream Hypotheses Generated
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Trigger a budget-limited Dream Cycle to invert assumptions from prior investigations and synthesize testable cross-domain hypotheses.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {dreams.map((dream) => (
            <article
              key={dream.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  {dream.classification === 'verified' ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Lab Verified
                    </span>
                  ) : dream.classification === 'refuted' ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                      <XCircle className="w-3.5 h-3.5" />
                      Lab Refuted
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Untested Dream Hypothesis (Not a Discovery)
                    </span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{dream.sourceDomains.join(' × ')}</span>
                </div>

                <button
                  type="button"
                  onClick={() => onSendDreamToLab(dream)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl whitespace-nowrap"
                >
                  Test in Research Lab
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                {dream.title}
              </h2>
              <p className="text-sm text-slate-700 leading-relaxed">
                {dream.statement}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                  <div className="font-medium text-slate-500">Inverted Assumption</div>
                  <div className="text-slate-800">{dream.invertedAssumption}</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                  <div className="font-medium text-slate-500">Structural Analogy</div>
                  <div className="text-slate-800">{dream.structuralAnalogy}</div>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
                <div className="font-mono text-slate-800">{dream.mathematicalForm}</div>
                <div className="text-slate-600">
                  Proposed Falsification Test: {dream.falsificationTest}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
