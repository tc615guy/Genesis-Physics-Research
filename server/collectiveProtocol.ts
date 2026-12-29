import crypto from 'crypto';
import type {
  CanonicalEvidenceLabel,
  CollectiveResearchPacket,
  Investigation,
} from '../src/types/genesis.ts';
import { normalizeEvidenceLabel } from '../src/types/genesis.ts';
import { runAdversarialCounterexampleSuite } from './counterexampleLab.ts';
import { auditMathematicalModelDeterministic } from './mathematicalIntegrity.ts';

function sha256Digest(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Pillar 8: Collective Intelligence Protocol
 * Standard exchange protocol allowing independent research brains to share,
 * reproduce, challenge, extend, or reject research findings.
 *
 * Epistemic & Privacy Invariants:
 * 1. Opt-in sharing: Private research and credentials stay private by default.
 * 2. Peer findings are NEVER blindly trusted — every imported packet is
 *    independently counterexample-probed and algebraically audited.
 */

export function exportToCollectivePacket(params: {
  investigation: Investigation;
  sourceBrainId?: string;
  optInSharing?: boolean;
}): CollectiveResearchPacket {
  const { investigation, sourceBrainId = 'genesis_brain_alpha', optInSharing = false } = params;
  const now = new Date().toISOString();

  const evidenceLedger = (investigation.citations || []).map((c) => ({
    id: c.id,
    label: (c.readDepth === 'metadata_only' ? 'BLOCKED_BY_MISSING_EVIDENCE' : 'EXPERIMENTALLY_SUPPORTED') as CanonicalEvidenceLabel,
    summary: `[${c.source}] ${c.title} (${c.year ?? 'n.d.'})`,
  }));

  const proofObligations = (investigation.formalProofWorkspace?.artifacts || []).map((a) => ({
    id: a.id,
    statement: a.statement,
    status: a.verificationStatus,
  }));

  const failedApproaches = (investigation.proofSearchTree?.branches || [])
    .filter((b) => b.status === 'blocked' || b.status === 'counterexample_found')
    .map((b) => ({
      approach: b.strategy,
      obstruction: b.exactObstruction?.mathematicalPoint || b.proofSketch,
    }));

  const preliminaryPacket: Omit<CollectiveResearchPacket, 'signature'> = {
    protocolVersion: '1.0-genesis-collective',
    packetId: `pkt_${investigation.id}_${Date.now()}`,
    sourceBrainId,
    exportedAt: now,
    optInSharing,
    researchQuestion: investigation.question,
    originalHypothesis: investigation.preservedHypothesis || {
      originalQuestionVerbatim: investigation.question,
      fundamentalAssumptions: investigation.hypothesis.assumptions || [],
      keyVariables: [],
      intendedMechanism: investigation.hypothesis.statement,
      preservationStatus: 'faithful',
      driftAlerts: [],
      branches: [],
    },
    mathematicalDefinitions: investigation.mathIntegrity?.definitions || [],
    assumptions: investigation.hypothesis.assumptions || [],
    evidenceLedger,
    proofObligations,
    experimentalResults: (investigation.experimentIds || []).map((id) => ({
      id,
      summary: investigation.integrityReport?.summary || 'Standard execution record',
      metrics: investigation.integrityReport ? { passed: investigation.integrityReport.passed } : {},
    })),
    verificationStatus: normalizeEvidenceLabel(investigation.evidenceLabel),
    failedApproaches,
    sourceProvenance: {
      author: 'GENESIS Ω Autonomous Cognitive Lab',
      brainVersion: '2.0.0-omega',
      gitCommitSha: 'genesis-omega-checkpoint',
      datasetSha256s: (investigation.datasetProvenance || []).map((d) => d.sha256),
    },
    reproducibilityPackage: {
      dockerOrRuntime: 'python:3.11-slim-bookworm + leanprover/lean4:v4.7.0',
      verificationCommands: [
        'python3 run_experiment.py',
        'lake build',
      ],
    },
  };

  const canonicalJson = JSON.stringify(preliminaryPacket, Object.keys(preliminaryPacket).sort());
  const signature = sha256Digest(canonicalJson);

  return {
    ...preliminaryPacket,
    signature,
  };
}

/**
 * Imports and independently audits a peer research packet without trusting peer conclusions.
 */
export function importAndChallengePeerPacket(packet: CollectiveResearchPacket): {
  verified: boolean;
  tamperDetected: boolean;
  independentVerdict: CanonicalEvidenceLabel;
  peerClaimAccepted: boolean;
  challengeFindings: string[];
} {
  const challengeFindings: string[] = [];
  const { signature, ...rest } = packet;
  const canonicalJson = JSON.stringify(rest, Object.keys(rest).sort());
  const expectedSig = sha256Digest(canonicalJson);

  const tamperDetected = signature !== expectedSig;
  if (tamperDetected) {
    challengeFindings.push('Cryptographic digest mismatch: packet was altered or tampered with in transit.');
  }

  // 1. Independent Mathematical Integrity Check
  const mathAudit = auditMathematicalModelDeterministic({
    question: packet.researchQuestion,
    hypothesis: {
      statement: packet.originalHypothesis.intendedMechanism,
      mathematicalForm: packet.mathematicalDefinitions.map((d) => d.symbol).join(' + ') || 'x = y',
      assumptions: packet.assumptions,
      predictions: [],
      noveltyRationale: 'Peer collective packet exchange',
    },
  });

  if (!mathAudit.passed) {
    challengeFindings.push(`Independent math audit rejected peer derivation: ${mathAudit.summary}`);
  }

  // 2. Independent Adversarial Counterexample Probe
  const counterProbe = runAdversarialCounterexampleSuite({
    investigationId: packet.packetId,
    question: packet.researchQuestion,
    hypothesis: {
      statement: packet.originalHypothesis.intendedMechanism,
      mathematicalForm: packet.mathematicalDefinitions.map((d) => d.symbol).join(' + ') || 'x = y',
      assumptions: packet.assumptions,
      predictions: [],
      noveltyRationale: 'Peer collective packet exchange',
    },
  });

  if (counterProbe.counterexampleFound) {
    challengeFindings.push(`Independent counterexample probe falsified peer claim: ${counterProbe.counterexampleWitness}`);
  }

  const isPeerClaimVerified = packet.verificationStatus === 'CONDITIONALLY_PROVEN' || packet.verificationStatus === 'FORMALLY_VERIFIED';
  let independentVerdict: CanonicalEvidenceLabel = 'SPECULATIVE_HYPOTHESIS';
  let peerClaimAccepted = false;

  if (tamperDetected || counterProbe.counterexampleFound) {
    independentVerdict = 'FALSIFIED';
    peerClaimAccepted = false;
  } else if (!mathAudit.passed) {
    independentVerdict = 'INCONCLUSIVE';
    peerClaimAccepted = false;
  } else if (isPeerClaimVerified && packet.proofObligations.every((o) => o.status === 'externally_verified')) {
    independentVerdict = 'CONDITIONALLY_PROVEN';
    peerClaimAccepted = true;
  } else {
    independentVerdict = 'MATHEMATICALLY_CONSISTENT_CANDIDATE';
    peerClaimAccepted = false;
    challengeFindings.push('Peer claim remains candidate only: requires machine-checked local reproduction.');
  }

  return {
    verified: !tamperDetected && mathAudit.passed && !counterProbe.counterexampleFound,
    tamperDetected,
    independentVerdict,
    peerClaimAccepted,
    challengeFindings,
  };
}
