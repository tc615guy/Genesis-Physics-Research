import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Play,
  RotateCcw,
  ShieldAlert,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  DiscoveryClaimNode,
  DiscoveryDependencyGraph,
  ExperimentRun,
  Investigation,
} from '../types/genesis.ts';

interface GraphNode {
  id: string;
  label: string;
  kind: 'discipline' | 'investigation' | 'citation' | 'experiment' | 'claim';
  status?: string;
  subtitle?: string;
  url?: string;
  claimNode?: DiscoveryClaimNode;
  x: number;
  y: number;
}

interface GraphEdge {
  from: string;
  to: string;
  label: string;
}

interface Props {
  investigations: Investigation[];
  experiments: ExperimentRun[];
  onStartInvestigation: () => void;
  onInvestigationsUpdated?: (updated: Investigation[]) => void;
}

export const KnowledgeGraph: React.FC<Props> = ({
  investigations,
  experiments,
  onStartInvestigation,
  onInvestigationsUpdated,
}) => {
  const [viewMode, setViewMode] = useState<'evidence_map' | 'dependency_dag'>('evidence_map');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [layerFilter, setLayerFilter] = useState<
    'all' | 'verified' | 'citations' | 'experiments'
  >('all');
  const [zoom, setZoom] = useState(1);

  // Dependency DAG state
  const [selectedDagInvId, setSelectedDagInvId] = useState<string>(
    investigations[0]?.id || ''
  );
  const [activeDag, setActiveDag] = useState<DiscoveryDependencyGraph | null>(null);
  const [buildingDag, setBuildingDag] = useState(false);
  const [invalidatingId, setInvalidatingId] = useState<string | null>(null);
  const [dagMessage, setDagMessage] = useState('');

  const currentInv =
    investigations.find((i) => i.id === selectedDagInvId) || investigations[0] || null;

  const handleBuildDag = async () => {
    if (!currentInv) return;
    setBuildingDag(true);
    setDagMessage('');
    try {
      const res = await fetch('/api/dependency-graph/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ investigation: currentInv }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to build dependency graph.');
      setActiveDag(data.graph);
      setDagMessage(`Built dependency graph for "${currentInv.title.slice(0, 45)}" (${data.graph.nodes.length} nodes).`);
    } catch (err) {
      setDagMessage(err instanceof Error ? err.message : 'DAG build failed.');
    } finally {
      setBuildingDag(false);
    }
  };

  const handleSimulateInvalidation = async (triggerNodeId: string) => {
    if (!activeDag || !currentInv) return;
    setInvalidatingId(triggerNodeId);
    setDagMessage('');
    try {
      const res = await fetch('/api/dependency-graph/invalidate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          graph: activeDag,
          triggerNodeId,
          reason: 'Simulated foundational assumption failure / falsification trigger',
          investigations,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalidation cascade failed.');
      setActiveDag(data.graph);
      if (Array.isArray(data.updatedInvestigations) && data.updatedInvestigations.length > 0) {
        if (onInvestigationsUpdated) {
          onInvestigationsUpdated(data.updatedInvestigations);
        }
      }
      setDagMessage(
        `Transitive cascade invalidated ${data.invalidatedNodeIds?.length || 0} node(s) across dependent claims and investigations.`
      );
    } catch (err) {
      setDagMessage(err instanceof Error ? err.message : 'Invalidation simulation failed.');
    } finally {
      setInvalidatingId(null);
    }
  };

  const { nodes, edges } = useMemo(() => {
    if (viewMode === 'dependency_dag' && activeDag) {
      const nodeMap = new Map<string, GraphNode>();
      const edgeList: GraphEdge[] = [];
      const dagNodes = activeDag.nodes;

      dagNodes.forEach((cn, idx) => {
        const x = 100 + (idx % 3) * 280;
        const y = 80 + Math.floor(idx / 3) * 140;
        nodeMap.set(cn.id, {
          id: cn.id,
          label: cn.title,
          kind: 'claim',
          status: cn.verificationStatus,
          subtitle: `${cn.kind.toUpperCase()} · ${cn.statement.slice(0, 60)}...`,
          claimNode: cn,
          x,
          y,
        });
      });

      activeDag.edges.forEach((ed) => {
        edgeList.push({
          from: ed.from,
          to: ed.to,
          label: ed.relation,
        });
      });

      return {
        nodes: Array.from(nodeMap.values()),
        edges: edgeList,
      };
    }

    const nodeMap = new Map<string, GraphNode>();
    const edgeList: GraphEdge[] = [];

    const visibleInvs =
      layerFilter === 'verified'
        ? investigations.filter((i) => i.classification === 'verified')
        : investigations;

    const disciplineSet = new Set<string>();
    for (const inv of visibleInvs) {
      for (const d of inv.domains) {
        disciplineSet.add(d);
      }
    }
    const disciplines = Array.from(disciplineSet);

    disciplines.forEach((d, idx) => {
      const x = disciplines.length === 1 ? 400 : 110 + (idx / (disciplines.length - 1)) * 580;
      nodeMap.set(`disc:${d}`, {
        id: `disc:${d}`,
        label: d,
        kind: 'discipline',
        subtitle: 'Scientific Discipline',
        x,
        y: 68,
      });
    });

    visibleInvs.forEach((inv, idx) => {
      const x = visibleInvs.length === 1 ? 400 : 120 + (idx / (visibleInvs.length - 1)) * 560;
      const invNodeId = `inv:${inv.id}`;
      nodeMap.set(invNodeId, {
        id: invNodeId,
        label: inv.title,
        kind: 'investigation',
        status: inv.classification,
        subtitle: inv.question,
        x,
        y: 225,
      });

      inv.domains.forEach((d) => {
        edgeList.push({
          from: `disc:${d}`,
          to: invNodeId,
          label: 'domain',
        });
      });

      if (layerFilter === 'all' || layerFilter === 'citations') {
        inv.citations.slice(0, 3).forEach((c, cIdx) => {
          const cid = `cite:${c.id}`;
          if (!nodeMap.has(cid)) {
            const offset = (cIdx - 1) * 58;
            nodeMap.set(cid, {
              id: cid,
              label: c.title,
              kind: 'citation',
              subtitle: `${c.source} (${c.year ?? 'n.d.'})`,
              url: c.url,
              x: Math.max(70, Math.min(730, x + offset)),
              y: 380 + (cIdx % 2) * 34,
            });
          }
          edgeList.push({
            from: invNodeId,
            to: cid,
            label: 'cites',
          });
        });
      }

      if (layerFilter === 'all' || layerFilter === 'experiments') {
        const linkedExps = experiments.filter(
          (e) => e.investigationId === inv.id || inv.experimentIds.includes(e.id)
        );
        linkedExps.forEach((exp, eIdx) => {
          const eid = `exp:${exp.id}`;
          if (!nodeMap.has(eid)) {
            nodeMap.set(eid, {
              id: eid,
              label: exp.title,
              kind: 'experiment',
              status: exp.status,
              subtitle: `Python 3 · ${exp.durationMs}ms · Exit ${exp.exitCode}`,
              x: Math.max(80, Math.min(720, x + eIdx * 64)),
              y: 460,
            });
          }
          edgeList.push({
            from: invNodeId,
            to: eid,
            label: 'tested_by',
          });
        });
      }
    });

    return {
      nodes: Array.from(nodeMap.values()),
      edges: edgeList,
    };
  }, [investigations, experiments, layerFilter, viewMode, activeDag]);

  const selectedNode =
    nodes.find((n) => n.id === selectedNodeId) || nodes[0] || null;

  const nodeColor = (node: GraphNode) => {
    if (node.kind === 'discipline') return { fill: '#EEF2FF', stroke: '#4F46E5', text: '#1E1B4B' };
    if (node.kind === 'citation') return { fill: '#ECFEFF', stroke: '#0891B2', text: '#164E63' };
    if (node.kind === 'experiment') return { fill: '#F1F5F9', stroke: '#334155', text: '#0F172A' };
    if (node.kind === 'claim') {
      if (node.status === 'verified') return { fill: '#ECFDF5', stroke: '#059669', text: '#064E3B' };
      if (node.status === 'invalidated' || node.status === 'contradicted')
        return { fill: '#FFF1F2', stroke: '#DC2626', text: '#7F1D1D' };
      return { fill: '#FFFBEB', stroke: '#D97706', text: '#78350F' };
    }
    if (node.status === 'verified') return { fill: '#ECFDF5', stroke: '#059669', text: '#064E3B' };
    if (node.status === 'refuted') return { fill: '#FFF1F2', stroke: '#DC2626', text: '#7F1D1D' };
    return { fill: '#FFFBEB', stroke: '#D97706', text: '#78350F' };
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
              Knowledge Graph &amp; Claim Dependency DAG
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Live relational map connecting disciplines, hypotheses, citations, and claim dependency DAGs with transitive invalidation cascading.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('evidence_map')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  viewMode === 'evidence_map' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Evidence Map
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('dependency_dag');
                  if (!activeDag && currentInv) {
                    void handleBuildDag();
                  }
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  viewMode === 'dependency_dag' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Claim Dependency DAG
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-4 h-4 text-slate-700" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50"
                aria-label="Reset zoom"
              >
                <RotateCcw className="w-4 h-4 text-slate-700" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-4 h-4 text-slate-700" />
              </button>
            </div>
          </div>
        </div>

        {viewMode === 'dependency_dag' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div className="flex items-center gap-2 flex-1">
              <span className="text-xs font-semibold text-slate-700 shrink-0">Investigation DAG:</span>
              <select
                value={selectedDagInvId}
                onChange={(e) => setSelectedDagInvId(e.target.value)}
                className="w-full sm:max-w-md px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
              >
                {investigations.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.title.slice(0, 80)} ({inv.classification})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleBuildDag}
              disabled={buildingDag || !currentInv}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-xl whitespace-nowrap"
            >
              {buildingDag ? <CheckCircle2 className="w-3.5 h-3.5 animate-spin" /> : <GitBranch className="w-3.5 h-3.5" />}
              Build / Refresh DAG
            </button>
          </div>
        )}

        {dagMessage && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs font-mono text-blue-900">
            {dagMessage}
          </div>
        )}
      </section>

      {investigations.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Knowledge Graph Is Empty</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Complete at least one investigation in the Research Laboratory to populate disciplines, citations, and dependency graphs.
          </p>
          <button
            type="button"
            onClick={onStartInvestigation}
            className="px-5 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl"
          >
            Go to Research Laboratory
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-4 overflow-auto">
            <div
              className="min-w-[540px]"
              style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
            >
              <svg
                viewBox="0 0 800 520"
                className="w-full h-auto"
                role="img"
                aria-label="GENESIS BRAIN Knowledge Graph"
              >
                {edges.map((edge, idx) => {
                  const from = nodes.find((n) => n.id === edge.from);
                  const to = nodes.find((n) => n.id === edge.to);
                  if (!from || !to) return null;
                  const active = selectedNode?.id === from.id || selectedNode?.id === to.id;
                  return (
                    <line
                      key={`${edge.from}-${edge.to}-${idx}`}
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke={active ? '#2563EB' : '#CBD5E1'}
                      strokeWidth={active ? 2 : 1.2}
                      opacity={active ? 1 : 0.7}
                    />
                  );
                })}

                {nodes.map((node) => {
                  const style = nodeColor(node);
                  const isSelected = selectedNode?.id === node.id;
                  const shortLabel =
                    node.label.length > 22 ? `${node.label.slice(0, 20)}…` : node.label;
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      onClick={() => setSelectedNodeId(node.id)}
                      className="cursor-pointer"
                    >
                      <rect
                        x="-72"
                        y="-20"
                        width="144"
                        height="40"
                        rx="10"
                        fill={style.fill}
                        stroke={isSelected ? '#2563EB' : style.stroke}
                        strokeWidth={isSelected ? 2.5 : 1.4}
                      />
                      <text
                        y="4"
                        textAnchor="middle"
                        fill={style.text}
                        className="text-[10px] font-medium"
                      >
                        {shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            {selectedNode ? (
              <>
                <div>
                  <div className="text-xs font-mono uppercase text-slate-500">
                    {selectedNode.kind}
                    {selectedNode.status ? ` · ${selectedNode.status}` : ''}
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 mt-1">
                    {selectedNode.label}
                  </h2>
                </div>
                {selectedNode.subtitle && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {selectedNode.subtitle}
                  </p>
                )}
                {selectedNode.claimNode && (
                  <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                    <div>
                      <strong>Statement:</strong> {selectedNode.claimNode.statement}
                    </div>
                    {selectedNode.claimNode.requiredAssumptions.length > 0 && (
                      <div>
                        <strong>Required Assumptions:</strong>{' '}
                        {selectedNode.claimNode.requiredAssumptions.join(', ')}
                      </div>
                    )}
                    {selectedNode.claimNode.verificationStatus !== 'invalidated' && (
                      <button
                        type="button"
                        disabled={invalidatingId === selectedNode.id}
                        onClick={() => handleSimulateInvalidation(selectedNode.id)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 mt-2 font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-xl"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Simulate Assumption Failure &amp; Cascade Invalidate
                      </button>
                    )}
                  </div>
                )}
                {selectedNode.url && (
                  <a
                    href={selectedNode.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    Open Source Paper
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <div className="pt-3 border-t border-slate-100 text-xs font-mono text-slate-500">
                  Connected edges:{' '}
                  {
                    edges.filter(
                      (e) => e.from === selectedNode.id || e.to === selectedNode.id
                    ).length
                  }
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">Select a node to inspect.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
