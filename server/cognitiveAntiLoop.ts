import crypto from 'crypto';
import type {
  AntiLoopDetectorState,
  ContinuationCheckpoint,
  Investigation,
  StucknessSignal,
  StucknessSignalKind,
} from '../src/types/genesis.ts';

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * Pillar 5: Cognitive Anti-Loop and Recovery Engine
 * Monitors research cycles for unproductive looping, repeated failures,
 * circular mathematical assertions, or context bloat. Automatically extracts
 * verified findings, generates minimal continuation checkpoints, and truncates context.
 */

export function createInitialAntiLoopState(): AntiLoopDetectorState {
  return {
    recentActions: [],
    consecutiveFailures: 0,
    loopDetected: false,
    signals: [],
    recoveryMode: false,
    updatedAt: new Date().toISOString(),
  };
}

export function detectCognitiveStuckness(params: {
  state: AntiLoopDetectorState;
  newAction: string;
  actionPayload: string;
  hasSubstantiveArtifact: boolean;
  isFailure: boolean;
  contextLengthChars: number;
  investigation: Investigation;
}): {
  updatedState: AntiLoopDetectorState;
  shouldInterrupt: boolean;
  recommendedCheckpoint?: ContinuationCheckpoint;
} {
  const {
    state,
    newAction,
    actionPayload,
    hasSubstantiveArtifact,
    isFailure,
    contextLengthChars,
    investigation,
  } = params;

  const now = new Date().toISOString();
  const sig = sha256(`${newAction}:${actionPayload.slice(0, 500)}`);
  const recent = [...state.recentActions, { action: newAction, signature: sig, timestamp: now }].slice(-10);

  const signals: StucknessSignal[] = [];

  // 1. Detect repeated tool calls / identical failure signatures
  const identicalRecent = recent.filter((r) => r.signature === sig);
  if (identicalRecent.length >= 3) {
    signals.push({
      kind: 'repeated_tool_failure',
      detail: `Action '${newAction}' executed ${identicalRecent.length} times with identical signature without progress.`,
      severity: 'critical',
      detectedAt: now,
    });
  }

  // 2. Detect excessive context accumulation (> 120,000 characters in working state)
  if (contextLengthChars > 120000) {
    signals.push({
      kind: 'excessive_context_growth',
      detail: `Working context reached ${contextLengthChars} chars, exceeding recommended cognitive threshold.`,
      severity: 'moderate',
      detectedAt: now,
    });
  }

  // 3. Detect repeated statements of intention without substantive artifact
  const consecutiveFailures = isFailure || !hasSubstantiveArtifact ? state.consecutiveFailures + 1 : 0;
  if (consecutiveFailures >= 3) {
    signals.push({
      kind: 'repeated_intention_without_execution',
      detail: `${consecutiveFailures} consecutive cycles completed without producing a substantive artifact, proof progress, or counterexample.`,
      severity: 'critical',
      detectedAt: now,
    });
  }

  // 4. Detect circular mathematical reasoning
  if (investigation.mathIntegrity?.circularReasoningAudit && !investigation.mathIntegrity.circularReasoningAudit.passed) {
    signals.push({
      kind: 'circular_mathematical_reasoning',
      detail: `Circular mathematical reasoning detected: ${investigation.mathIntegrity.circularReasoningAudit.flags.join('; ')}`,
      severity: 'critical',
      detectedAt: now,
    });
  }

  const hasCriticalSignal = signals.some((s) => s.severity === 'critical');
  const loopDetected = hasCriticalSignal || signals.length >= 2;

  let recommendedCheckpoint: ContinuationCheckpoint | undefined = undefined;

  if (loopDetected) {
    // Generate minimal continuation checkpoint
    const verifiedFindings: string[] = [];
    if (investigation.classification === 'verified' || investigation.evidenceLabel === 'CONDITIONALLY_PROVEN') {
      verifiedFindings.push(`Empirically supported effect delta: ${investigation.hypothesis.statement}`);
    }
    if (investigation.mathIntegrity?.passed) {
      verifiedFindings.push(`Algebraic dimensional consistency verified for ${investigation.hypothesis.mathematicalForm || 'model'}`);
    }

    const unresolvedObligations: string[] = [];
    if (investigation.cognitiveDecomposition?.smallestUnresolvedQuestion) {
      unresolvedObligations.push(investigation.cognitiveDecomposition.smallestUnresolvedQuestion);
    }
    if (investigation.formalProofWorkspace && investigation.formalProofWorkspace.overallStatus !== 'externally_verified') {
      unresolvedObligations.push(`Discharge ${investigation.formalProofWorkspace.unresolvedObligationCount} open proof obligation(s) in Lean 4.`);
    }
    if (unresolvedObligations.length === 0) {
      unresolvedObligations.push('Establish non-circular empirical validation or external Lean 4 receipt.');
    }

    const smallestTask = unresolvedObligations[0];

    const minimalContextMarkdown = `# Minimal Continuation Checkpoint
**Investigation:** ${investigation.title} (${investigation.id})
**Status:** Truncated by Cognitive Anti-Loop Engine at ${now}

### Verified Findings (${verifiedFindings.length})
${verifiedFindings.map((f) => `- ${f}`).join('\n') || '- None verified yet.'}

### Smallest Unresolved Task
> ${smallestTask}

### Open Obligations (${unresolvedObligations.length})
${unresolvedObligations.map((o) => `1. ${o}`).join('\n')}
`;

    recommendedCheckpoint = {
      checkpointId: `chk_${investigation.id}_${Date.now()}`,
      timestamp: now,
      investigationId: investigation.id,
      verifiedFindings,
      unresolvedObligations,
      smallestUnresolvedTask: smallestTask,
      minimalContextMarkdown,
    };
  }

  const updatedState: AntiLoopDetectorState = {
    recentActions: recent,
    consecutiveFailures,
    loopDetected,
    signals: [...state.signals, ...signals].slice(-15),
    activeCheckpoint: recommendedCheckpoint || state.activeCheckpoint,
    recoveryMode: loopDetected,
    updatedAt: now,
  };

  return {
    updatedState,
    shouldInterrupt: loopDetected,
    recommendedCheckpoint,
  };
}
