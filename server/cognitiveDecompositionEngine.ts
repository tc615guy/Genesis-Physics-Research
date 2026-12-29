import type {
  CanonicalEvidenceLabel,
  CognitiveDecomposition,
  Investigation,
  SubproblemKind,
  SubproblemSpec,
  SubproblemStatus,
} from '../src/types/genesis.ts';

/**
 * Pillar 1: Recursive Cognitive Decomposition Engine
 * Breaks difficult scientific/mathematical hypotheses into an explicit DAG of
 * definitions, assumptions, intermediate lemmas, conjectures, and proof obligations.
 * Identifies the smallest unresolved mathematical question and automatically
 * propagates cascade invalidation when any dependency fails.
 */

export function decomposeInvestigation(inv: Investigation): CognitiveDecomposition {
  const subproblems: SubproblemSpec[] = [];
  const dependencyEdges: CognitiveDecomposition['dependencyEdges'] = [];
  const now = new Date().toISOString();
  const prefix = inv.id;

  // 1. Base Definitions
  const mathDefs = inv.mathIntegrity?.definitions || [];
  if (mathDefs.length > 0) {
    mathDefs.slice(0, 5).forEach((d, idx) => {
      const id = `${prefix}_def_${idx}`;
      subproblems.push({
        id,
        parentInvestigationId: inv.id,
        title: `Definition: ${d.symbol} (${d.classification})`,
        statement: `Symbol '${d.symbol}' represents ${d.meaning} with units [${d.units}].`,
        kind: 'definition',
        status: d.classification === 'unknown_parameter' ? 'unresolved' : 'verified',
        depth: 0,
        assignedAgentRole: 'mathematical_theorist',
        smallestUnresolvedQuestion: d.classification === 'unknown_parameter'
          ? `Provide formal algebraic domain and dimensional units for symbol '${d.symbol}'.`
          : '',
        dependencies: [],
        evidenceLabel: d.classification === 'unknown_parameter'
          ? 'BLOCKED_BY_MISSING_EVIDENCE'
          : 'CONDITIONALLY_PROVEN',
        verifiedResult: d.classification !== 'unknown_parameter' ? `Formally typed as ${d.units}` : undefined,
        createdAt: now,
        updatedAt: now,
      });
    });
  } else {
    subproblems.push({
      id: `${prefix}_def_0`,
      parentInvestigationId: inv.id,
      title: 'Foundational Definitions',
      statement: `Core mathematical formulation: ${inv.hypothesis.mathematicalForm || inv.hypothesis.statement}`,
      kind: 'definition',
      status: inv.hypothesis.mathematicalForm ? 'verified' : 'unresolved',
      depth: 0,
      assignedAgentRole: 'mathematical_theorist',
      smallestUnresolvedQuestion: inv.hypothesis.mathematicalForm ? '' : 'Specify explicit symbolic equation for the hypothesis.',
      dependencies: [],
      evidenceLabel: inv.hypothesis.mathematicalForm ? 'CONDITIONALLY_PROVEN' : 'SPECULATIVE_HYPOTHESIS',
      createdAt: now,
      updatedAt: now,
    });
  }

  const defIds = subproblems.map((s) => s.id);

  // 2. Explicit Assumptions
  const assumptions =
    inv.preservedHypothesis?.fundamentalAssumptions?.length
      ? inv.preservedHypothesis.fundamentalAssumptions
      : inv.hypothesis.assumptions || [];

  const assumptionIds: string[] = [];
  (assumptions.length > 0 ? assumptions.slice(0, 4) : ['Standard domain regularity and non-degeneracy conditions hold.']).forEach((assump, idx) => {
    const id = `${prefix}_assump_${idx}`;
    assumptionIds.push(id);
    subproblems.push({
      id,
      parentInvestigationId: inv.id,
      title: `Assumption ${idx + 1}: ${assump.slice(0, 60)}`,
      statement: assump,
      kind: 'assumption',
      status: 'unresolved', // Assumptions remain unproven premises
      depth: 1,
      assignedAgentRole: 'independent_discoverer',
      smallestUnresolvedQuestion: `Validate whether assumption '${assump.slice(0, 60)}' is necessary, sufficient, or overly restrictive.`,
      dependencies: defIds.slice(0, 2),
      evidenceLabel: 'SPECULATIVE_HYPOTHESIS',
      createdAt: now,
      updatedAt: now,
    });

    defIds.slice(0, 2).forEach((defId) => {
      dependencyEdges.push({ from: defId, to: id, relation: 'requires' });
    });
  });

  // 3. Intermediate Lemmas & Boundary Cases
  const lemmaId1 = `${prefix}_lemma_spectral_or_boundary`;
  const boundaryCheckPassed = inv.mathIntegrity?.boundaryConditionChecks?.every((b) => b.holds) ?? false;
  subproblems.push({
    id: lemmaId1,
    parentInvestigationId: inv.id,
    title: 'Lemma 1: Boundary & Invariant Stability',
    statement: `Invariants ${inv.hypothesis.invariants?.join(', ') || 'boundary constraints'} must hold under extremal parameter limits.`,
    kind: 'lemma',
    status: boundaryCheckPassed ? 'verified' : 'unresolved',
    depth: 2,
    assignedAgentRole: 'adversarial_critic',
    smallestUnresolvedQuestion: 'Evaluate boundary behavior at extreme limits (n=1, dimension=0, noise=0).',
    dependencies: assumptionIds,
    evidenceLabel: boundaryCheckPassed ? 'MATHEMATICALLY_CONSISTENT_CANDIDATE' : 'INCONCLUSIVE',
    verifiedResult: boundaryCheckPassed ? 'All registered boundary condition invariants satisfied.' : undefined,
    createdAt: now,
    updatedAt: now,
  });
  assumptionIds.forEach((aId) => dependencyEdges.push({ from: aId, to: lemmaId1, relation: 'requires' }));

  // 4. Proof Obligations (e.g. Lean 4 / SymPy / Asymptotic bounds)
  const obligationId = `${prefix}_obligation_main`;
  const mathPassed = inv.mathIntegrity?.passed ?? false;
  const formalVerified = inv.formalProofWorkspace?.overallStatus === 'externally_verified';
  const formalRejected = inv.formalProofWorkspace?.overallStatus === 'rejected_placeholder';

  let obligationStatus: SubproblemStatus = 'unresolved';
  let obligationLabel: CanonicalEvidenceLabel = 'SPECULATIVE_HYPOTHESIS';
  let obligationObstruction: string | undefined = undefined;

  if (formalVerified) {
    obligationStatus = 'verified';
    obligationLabel = 'FORMALLY_VERIFIED';
  } else if (formalRejected || (inv.mathIntegrity && !mathPassed)) {
    obligationStatus = 'blocked';
    obligationLabel = 'INCONCLUSIVE';
    obligationObstruction = inv.formalProofWorkspace?.unapprovedAxiomCount
      ? `Lean 4 specification contains ${inv.formalProofWorkspace.unapprovedAxiomCount} unapproved axiom(s) and open 'sorry' obligations.`
      : inv.mathIntegrity?.summary || 'Mathematical consistency audit identified unresolved symbolic or complexity issues.';
  } else if (mathPassed) {
    obligationStatus = 'in_progress';
    obligationLabel = 'MATHEMATICALLY_CONSISTENT_CANDIDATE';
  }

  subproblems.push({
    id: obligationId,
    parentInvestigationId: inv.id,
    title: 'Proof Obligation: Core Theorem Derivation',
    statement: `Derive formal equivalence and non-circularity for: ${inv.hypothesis.mathematicalForm || inv.hypothesis.statement.slice(0, 100)}`,
    kind: 'proof_obligation',
    status: obligationStatus,
    depth: 3,
    assignedAgentRole: 'proof_developer',
    smallestUnresolvedQuestion: obligationObstruction || 'Construct machine-checkable Lean 4 proof discharging all open obligations.',
    dependencies: [lemmaId1],
    evidenceLabel: obligationLabel,
    obstructionReason: obligationObstruction,
    createdAt: now,
    updatedAt: now,
  });
  dependencyEdges.push({ from: lemmaId1, to: obligationId, relation: 'derives' });

  // 5. Central Conjecture / Root Conclusion
  const conjectureId = `${prefix}_root_conjecture`;
  const isConclusionVerified = formalVerified || (inv.classification === 'verified' && mathPassed);
  const isConclusionFalsified = inv.classification === 'refuted' || inv.evidenceLabel === 'FALSIFIED';

  subproblems.push({
    id: conjectureId,
    parentInvestigationId: inv.id,
    title: `Conjecture: ${inv.title.slice(0, 60)}`,
    statement: inv.hypothesis.statement,
    kind: 'conjecture',
    status: isConclusionVerified ? 'verified' : isConclusionFalsified ? 'falsified' : obligationStatus === 'blocked' ? 'invalidated' : 'unresolved',
    depth: 4,
    assignedAgentRole: 'research_executive',
    smallestUnresolvedQuestion: isConclusionVerified
      ? 'Fully established across pre-registered criteria.'
      : `Resolve proof obligation '${obligationId}' before claiming verification.`,
    dependencies: [obligationId],
    evidenceLabel: isConclusionVerified
      ? 'CONDITIONALLY_PROVEN'
      : isConclusionFalsified
      ? 'FALSIFIED'
      : 'SPECULATIVE_HYPOTHESIS',
    obstructionReason: obligationObstruction,
    createdAt: now,
    updatedAt: now,
  });
  dependencyEdges.push({ from: obligationId, to: conjectureId, relation: 'derives' });

  // Determine the Smallest Unresolved Leaf Question:
  // Find deepest unresolved subproblem whose dependencies are satisfied (or base unresolved)
  const unresolvedLeaves = subproblems.filter((s) => s.status === 'unresolved' || s.status === 'blocked' || s.status === 'in_progress');
  const smallestUnresolved =
    unresolvedLeaves.find((s) => s.kind === 'proof_obligation' && s.smallestUnresolvedQuestion) ||
    unresolvedLeaves.find((s) => s.kind === 'lemma' && s.smallestUnresolvedQuestion) ||
    unresolvedLeaves.find((s) => s.kind === 'definition' && s.smallestUnresolvedQuestion) ||
    unresolvedLeaves[0] ||
    null;

  // Reassemble Argument
  const totalSub = subproblems.length;
  const verifiedCount = subproblems.filter((s) => s.status === 'verified').length;
  const missingLinks = subproblems.filter((s) => s.status !== 'verified').map((s) => `${s.title}: ${s.smallestUnresolvedQuestion}`);

  let decomposition: CognitiveDecomposition = {
    investigationId: inv.id,
    rootQuestion: inv.question,
    subproblems,
    dependencyEdges,
    smallestUnresolvedQuestion: smallestUnresolved
      ? smallestUnresolved.smallestUnresolvedQuestion
      : 'All decomposed proof obligations satisfied.',
    smallestUnresolvedSubproblemId: smallestUnresolved?.id,
    reassembledArgument: {
      coherent: missingLinks.length === 0,
      summary: missingLinks.length === 0
        ? 'All definitions, assumptions, lemmas, and proof obligations successfully connected.'
        : `Decomposed into ${totalSub} subproblems. ${missingLinks.length} unresolved obligation(s) remain open.`,
      missingLinks,
      completenessRatio: totalSub > 0 ? Number((verifiedCount / totalSub).toFixed(3)) : 0,
    },
    cascadeInvalidations: [],
    updatedAt: now,
  };

  // If any subproblem failed (e.g., blocked/falsified), cascade downward
  const failingRoots = subproblems.filter((s) => s.status === 'falsified' || s.status === 'blocked');
  for (const fail of failingRoots) {
    decomposition = cascadeSubproblemInvalidation(decomposition, fail.id, fail.obstructionReason || `${fail.title} failed verification`);
  }

  return decomposition;
}

/**
 * Automatically cascade invalidations downward across the subproblem DAG.
 * When a supporting subproblem fails, dependent conjectures are invalidated.
 */
export function cascadeSubproblemInvalidation(
  decomposition: CognitiveDecomposition,
  triggerId: string,
  reason: string
): CognitiveDecomposition {
  const subMap = new Map<string, SubproblemSpec>(decomposition.subproblems.map((s) => [s.id, { ...s }]));
  const trigger = subMap.get(triggerId);
  if (!trigger) return decomposition;

  // Build dependents adjacency map (from -> to where relation is 'requires' or 'derives')
  const dependentsMap = new Map<string, string[]>();
  decomposition.dependencyEdges.forEach((edge) => {
    if (!dependentsMap.has(edge.from)) dependentsMap.set(edge.from, []);
    dependentsMap.get(edge.from)!.push(edge.to);
  });

  const queue: string[] = [triggerId];
  const visited = new Set<string>([triggerId]);
  const cascadeEvents: CognitiveDecomposition['cascadeInvalidations'] = [];
  const invalidatedIds: string[] = [];

  while (queue.length > 0) {
    const currId = queue.shift()!;
    const dependents = dependentsMap.get(currId) || [];

    for (const depId of dependents) {
      if (visited.has(depId)) continue;
      visited.add(depId);
      invalidatedIds.push(depId);
      queue.push(depId);

      const dep = subMap.get(depId);
      if (dep) {
        dep.status = 'invalidated';
        dep.evidenceLabel = 'INCONCLUSIVE';
        dep.obstructionReason = `Cascade invalidated: Dependency '${trigger.title}' failed: ${reason}`;
        cascadeEvents.push({
          timestamp: new Date().toISOString(),
          triggerId,
          invalidatedIds: [depId],
          reason: dep.obstructionReason,
        });
      }
    }
  }

  const updatedSubproblems = Array.from(subMap.values());
  const verifiedCount = updatedSubproblems.filter((s) => s.status === 'verified').length;
  const missingLinks = updatedSubproblems.filter((s) => s.status !== 'verified').map((s) => `${s.title}: ${s.obstructionReason || s.smallestUnresolvedQuestion}`);

  return {
    ...decomposition,
    subproblems: updatedSubproblems,
    reassembledArgument: {
      coherent: missingLinks.length === 0,
      summary: `Cascade invalidation triggered from '${trigger.title}'. ${invalidatedIds.length} dependent subproblem(s) invalidated.`,
      missingLinks,
      completenessRatio: updatedSubproblems.length > 0 ? Number((verifiedCount / updatedSubproblems.length).toFixed(3)) : 0,
    },
    cascadeInvalidations: [...decomposition.cascadeInvalidations, ...cascadeEvents].slice(-20),
    updatedAt: new Date().toISOString(),
  };
}
