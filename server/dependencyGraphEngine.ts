import type {
  DependencyEdge,
  ClaimNodeKind,
  ClaimVerificationStatus,
  DiscoveryClaimNode,
  DiscoveryDependencyGraph,
  Investigation,
} from '../src/types/genesis.ts';
import { normalizeEvidenceLabel } from '../src/types/genesis.ts';
import { appendVerdictHistory } from './omegaReasoning.ts';

function nodeStateFromVerdict(inv: Investigation): ClaimVerificationStatus {
  const norm = normalizeEvidenceLabel(inv.evidenceLabel);
  if (norm === 'FALSIFIED') return 'contradicted';
  if (norm === 'FORMALLY_VERIFIED') return 'verified';
  if (
    norm === 'EXPERIMENTALLY_SUPPORTED' ||
    norm === 'INDEPENDENTLY_REPRODUCED' ||
    norm === 'CONDITIONALLY_PROVEN'
  ) {
    return inv.integrityReport?.passed === false ? 'invalidated' : 'verified';
  }
  if (inv.integrityReport?.passed === false) return 'invalidated';
  if (norm === 'MATHEMATICALLY_CONSISTENT_CANDIDATE') return 'conditional';
  return 'unverified';
}

export function buildDiscoveryDependencyGraph(
  inv: Investigation,
  linkedInvestigations: Investigation[] = []
): DiscoveryDependencyGraph {
  const nodes: DiscoveryClaimNode[] = [];
  const edges: DependencyEdge[] = [];
  const prefix = inv.id;

  const assumptions =
    inv.preservedHypothesis?.fundamentalAssumptions?.length
      ? inv.preservedHypothesis.fundamentalAssumptions
      : inv.hypothesis.assumptions || [];

  assumptions.slice(0, 5).forEach((assump, idx) => {
    const id = `${prefix}:assumption_${idx}`;
    nodes.push({
      id,
      investigationId: inv.id,
      kind: 'assumption',
      title: `Assumption ${idx + 1}: ${assump.slice(0, 60)}`,
      statement: assump,
      verificationStatus: 'conditional',
      requiredAssumptions: [],
      supportingEvidence: [],
      contradictoryEvidence: [],
      sourceReferences: [],
      dependentNodes: [`${prefix}:math_model`, `${prefix}:conclusion`],
      invalidationReason: undefined,
    });
    edges.push({
      from: id,
      to: `${prefix}:math_model`,
      relation: 'requires_assumption',
    });
  });

  const mathPassed = inv.mathIntegrity ? inv.mathIntegrity.passed : Boolean(inv.hypothesis.mathematicalForm);
  const mathStatus: ClaimVerificationStatus = inv.mathIntegrity
    ? inv.mathIntegrity.passed
      ? inv.formalProofWorkspace?.overallStatus === 'externally_verified'
        ? 'verified'
        : 'conditional'
      : 'invalidated'
    : 'unverified';

  nodes.push({
    id: `${prefix}:math_model`,
    investigationId: inv.id,
    kind: 'lemma',
    title: `Math Model: ${(inv.hypothesis.mathematicalForm || 'Symbolic Claim').slice(0, 50)}`,
    statement: inv.mathIntegrity?.summary || inv.hypothesis.mathematicalForm || 'Unformalized expression',
    verificationStatus: mathStatus,
    requiredAssumptions: assumptions.slice(0, 4),
    supportingEvidence: inv.mathIntegrity?.derivations || [],
    contradictoryEvidence: [
      ...(inv.mathIntegrity?.dimensionalIssues || []),
      ...(inv.mathIntegrity?.unexplainedCoefficients || []),
    ],
    sourceReferences: inv.formalProofWorkspace ? [inv.formalProofWorkspace.id] : [],
    dependentNodes: [`${prefix}:conclusion`],
    invalidationReason: !mathPassed ? inv.mathIntegrity?.summary : undefined,
  });
  edges.push({
    from: `${prefix}:math_model`,
    to: `${prefix}:conclusion`,
    relation: 'supports',
  });

  const citations = inv.citations || [];
  const metadataOnlyCount = citations.filter((c) => c.readDepth === 'metadata_only').length;
  const allInaccessible = citations.length > 0 && metadataOnlyCount === citations.length;
  const citStatus: ClaimVerificationStatus =
    citations.length === 0 ? 'unverified' : allInaccessible ? 'invalidated' : 'verified';

  nodes.push({
    id: `${prefix}:literature_prior_art`,
    investigationId: inv.id,
    kind: 'citation',
    title: `Literature & Novelty (${citations.length} source(s))`,
    statement: inv.originalityReport?.rationale || `${citations.length} literature record(s) retrieved.`,
    verificationStatus: citStatus,
    requiredAssumptions: [],
    supportingEvidence: citations.slice(0, 4).map((c) => `[${c.id}] ${c.title}`),
    contradictoryEvidence: allInaccessible ? ['All citations are metadata-only abstracts.'] : [],
    sourceReferences: citations.map((c) => c.url),
    dependentNodes: [`${prefix}:conclusion`],
    invalidationReason: allInaccessible ? 'Grounded exclusively on metadata_only records.' : undefined,
  });
  edges.push({
    from: `${prefix}:literature_prior_art`,
    to: `${prefix}:conclusion`,
    relation: allInaccessible ? 'contradicts' : 'supports',
  });

  const normExp = normalizeEvidenceLabel(inv.evidenceLabel);
  const expPassed = inv.integrityReport?.passed !== false;
  const expState: ClaimVerificationStatus = !expPassed
    ? 'invalidated'
    : normExp === 'FALSIFIED'
    ? 'contradicted'
    : normExp === 'EXPERIMENTALLY_SUPPORTED' || normExp === 'INDEPENDENTLY_REPRODUCED'
    ? 'verified'
    : 'conditional';

  nodes.push({
    id: `${prefix}:empirical_experiment`,
    investigationId: inv.id,
    kind: 'empirical_claim',
    title: `Empirical Validation (${normExp})`,
    statement: inv.integrityReport?.summary || inv.verification.reasoning || 'Experimental check pending.',
    verificationStatus: expState,
    requiredAssumptions: assumptions.slice(0, 3),
    supportingEvidence: (inv.datasetProvenance || []).map((d) => `${d.name} (${d.rowCount} rows)`),
    contradictoryEvidence: (inv.integrityReport?.circularityFlags || []).map((f) => f.message),
    sourceReferences: inv.experimentIds || [],
    dependentNodes: [`${prefix}:conclusion`],
    invalidationReason: !expPassed ? inv.integrityReport?.summary : undefined,
  });
  edges.push({
    from: `${prefix}:empirical_experiment`,
    to: `${prefix}:conclusion`,
    relation: 'supports',
  });

  const conclusionState = nodeStateFromVerdict(inv);
  nodes.push({
    id: `${prefix}:conclusion`,
    investigationId: inv.id,
    kind: 'conclusion',
    title: `Conclusion: ${inv.title.slice(0, 60)}`,
    statement: inv.verification.reasoning || inv.hypothesis.statement,
    verificationStatus: conclusionState,
    requiredAssumptions: assumptions.slice(0, 4),
    supportingEvidence: inv.verification.evidenceLinks || [],
    contradictoryEvidence: inv.agentResolution?.unresolvedContradictions || [],
    sourceReferences: inv.experimentIds || [],
    dependentNodes: [],
    invalidationReason: conclusionState === 'invalidated' || conclusionState === 'contradicted' ? inv.verification.reasoning : undefined,
  });

  for (const other of linkedInvestigations) {
    if (other.id === inv.id) continue;
    if (other.question.includes(inv.id) || other.hypothesis.statement.includes(inv.title.slice(0, 20))) {
      const otherConclusionId = `${other.id}:conclusion`;
      edges.push({
        from: otherConclusionId,
        to: `${prefix}:conclusion`,
        relation: 'depends_on_investigation',
      });
      const concNode = nodes.find((n) => n.id === `${prefix}:conclusion`);
      if (concNode && !concNode.dependentNodes.includes(otherConclusionId)) {
        concNode.dependentNodes.push(otherConclusionId);
      }
    }
  }

  let graph: DiscoveryDependencyGraph = {
    investigationId: inv.id,
    nodes,
    edges,
    cascadeEvents: [],
    updatedAt: new Date().toISOString(),
  };

  const failingRoots = nodes.filter(
    (n) => n.kind !== 'conclusion' && (n.verificationStatus === 'invalidated' || n.verificationStatus === 'contradicted')
  );
  for (const failNode of failingRoots) {
    const propagated = propagateDependencyInvalidation({
      graph,
      triggerNodeId: failNode.id,
      reason: failNode.invalidationReason || `${failNode.title} failed verification`,
    });
    graph = propagated.graph;
  }

  return graph;
}

export function propagateDependencyInvalidation(params: {
  graph: DiscoveryDependencyGraph;
  triggerNodeId: string;
  reason: string;
  allInvestigations?: Investigation[];
}): {
  graph: DiscoveryDependencyGraph;
  invalidatedNodeIds: string[];
  updatedInvestigations: Investigation[];
} {
  const { graph, triggerNodeId, reason, allInvestigations = [] } = params;
  const nodeMap = new Map<string, DiscoveryClaimNode>();
  for (const n of graph.nodes) {
    nodeMap.set(n.id, { ...n });
  }

  const trigger = nodeMap.get(triggerNodeId);
  if (!trigger) {
    return { graph, invalidatedNodeIds: [], updatedInvestigations: allInvestigations };
  }

  trigger.verificationStatus = 'invalidated';
  trigger.invalidationReason = reason;
  if (!trigger.contradictoryEvidence.includes(reason)) {
    trigger.contradictoryEvidence = [...trigger.contradictoryEvidence, reason];
  }

  const dependentsMap = new Map<string, string[]>();
  for (const edge of graph.edges) {
    if (edge.relation === 'supports' || edge.relation === 'requires_assumption' || edge.relation === 'depends_on_investigation') {
      if (!dependentsMap.has(edge.from)) dependentsMap.set(edge.from, []);
      dependentsMap.get(edge.from)!.push(edge.to);
    }
  }
  for (const n of nodeMap.values()) {
    for (const depId of n.dependentNodes) {
      if (!dependentsMap.has(n.id)) dependentsMap.set(n.id, []);
      if (!dependentsMap.get(n.id)!.includes(depId)) {
        dependentsMap.get(n.id)!.push(depId);
      }
    }
  }

  const queue: string[] = [triggerNodeId];
  const visited = new Set<string>([triggerNodeId]);
  const invalidatedNodeIds: string[] = [triggerNodeId];
  const cascadeEvents = [...(graph.cascadeEvents || [])];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const deps = dependentsMap.get(curr) || [];
    for (const depId of deps) {
      if (visited.has(depId)) continue;
      visited.add(depId);
      invalidatedNodeIds.push(depId);
      queue.push(depId);

      const depNode = nodeMap.get(depId);
      if (depNode) {
        depNode.verificationStatus = 'invalidated';
        depNode.invalidationReason = `Cascade invalidated from ${trigger.title}: ${reason}`;
        if (!depNode.contradictoryEvidence.includes(depNode.invalidationReason)) {
          depNode.contradictoryEvidence = [...depNode.contradictoryEvidence, depNode.invalidationReason];
        }
        cascadeEvents.push({
          timestamp: new Date().toISOString(),
          triggerNodeId,
          invalidatedNodeIds: [depId],
          affectedInvestigationIds: [depNode.investigationId],
          reason: depNode.invalidationReason,
        });
      }
    }
  }

  const affectedInvIds = new Set(invalidatedNodeIds.map((nid) => nid.split(':')[0]).filter(Boolean));
  const rootInvId = graph.investigationId;
  const updatedInvestigations = allInvestigations.map((inv) => {
    const dependsOnRoot =
      inv.id !== rootInvId &&
      (affectedInvIds.has(inv.id) ||
        inv.dependencyGraph?.edges.some((e) => e.to.startsWith(`${rootInvId}:`) || e.from.startsWith(`${rootInvId}:`)) ||
        inv.question.includes(rootInvId));

    if (!dependsOnRoot) return inv;

    const downgradeReason = `Transitively invalidated: dependency on ${rootInvId} failed — ${reason}`;
    const updatedHistory = appendVerdictHistory(
      inv,
      'inconclusive',
      'INCONCLUSIVE',
      downgradeReason,
      'GENESIS Ω Dependency Graph Engine'
    );
    return {
      ...inv,
      classification: 'inconclusive' as const,
      evidenceLabel: 'INCONCLUSIVE' as const,
      verification: {
        ...inv.verification,
        verdict: 'inconclusive' as const,
        confidenceLevel: 'insufficient' as const,
        reasoning: `${inv.verification.reasoning} [DOWNGRADED: ${downgradeReason}]`,
      },
      verdictHistory: updatedHistory,
      updatedAt: new Date().toISOString(),
    };
  });

  return {
    graph: {
      ...graph,
      nodes: Array.from(nodeMap.values()),
      cascadeEvents: cascadeEvents.slice(-30),
      updatedAt: new Date().toISOString(),
    },
    invalidatedNodeIds,
    updatedInvestigations,
  };
}
