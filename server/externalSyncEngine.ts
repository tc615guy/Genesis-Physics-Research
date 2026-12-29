import crypto from 'crypto';
import type {
  CanonicalEvidenceLabel,
  ExternalSyncArtifactInput,
  ExternalSyncImportRecord,
  Investigation,
} from '../src/types/genesis.ts';
import { auditMathematicalModelDeterministic } from './mathematicalIntegrity.ts';
import { lintLean4Specification } from './formalProofEngine.ts';
import { inspectPythonAst, auditCalculatedMetrics } from './pythonIntegrity.ts';

function sha256Text(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

export interface AuditedSyncArtifactResult {
  fileName: string;
  artifactType: ExternalSyncArtifactInput['artifactType'];
  sha256: string;
  passed: boolean;
  findings: string[];
  extractedClaim?: string;
}

/**
 * §7 External Research Synchronization (Claude & VS Code)
 * Imports multi-artifact research outputs while preserving provenance, hashes,
 * timestamps, and original conclusions, AND independently audits every artifact
 * without auto-accepting unverified claims.
 */
export async function auditExternalSyncImport(params: {
  investigationId: string;
  sourceTool: 'claude_code' | 'vscode' | 'manual_bundle';
  originalConclusionClaimed: string;
  artifacts: ExternalSyncArtifactInput[];
  investigation?: Investigation;
}): Promise<{
  record: ExternalSyncImportRecord;
  artifactResults: AuditedSyncArtifactResult[];
  recommendedEvidenceLabel: CanonicalEvidenceLabel;
  classification: Investigation['classification'];
}> {
  const {
    investigationId,
    sourceTool,
    originalConclusionClaimed,
    artifacts,
    investigation,
  } = params;

  const auditFindings: string[] = [];
  const artifactResults: AuditedSyncArtifactResult[] = [];
  let hasFormalLeanVerifiedAttempt = false;
  let hasHardFailure = false;
  let hasDatasetArtifact = false;
  let hasExternalEmpiricalPass = false;

  if (!artifacts || artifacts.length === 0) {
    auditFindings.push('Empty synchronization bundle: no verifiable artifacts supplied.');
    hasHardFailure = true;
  }

  const primaryArtifact = artifacts[0] || {
    fileName: 'bundle_report.md',
    artifactType: 'markdown_report',
    content: originalConclusionClaimed,
    sourcePlatform: 'claude',
  };

  for (const art of artifacts.slice(0, 20)) {
    const content = art.content || '';
    const computedSha = sha256Text(content);
    const artFindings: string[] = [];

    if (art.artifactType === 'source_code' || art.fileName.endsWith('.py')) {
      const ast = await inspectPythonAst(content, {
        financialMode: investigation?.labMode === 'financial_discovery',
        hasExternalDataset: hasDatasetArtifact,
      });
      if (!ast.syntaxValid) {
        artFindings.push(`Python syntax error in ${art.fileName}: ${ast.syntaxError}`);
        hasHardFailure = true;
      }
      if (ast.flags.length > 0) {
        artFindings.push(
          ...ast.flags.map((f) => `[${art.fileName}:${f.code}] ${f.message}`)
        );
        if (ast.flags.some((f) => f.severity === 'critical' || f.severity === 'high')) {
          hasHardFailure = true;
        }
      }
    } else if (art.artifactType === 'mathematical_proof' || art.fileName.endsWith('.lean')) {
      const lint = lintLean4Specification(content);
      if (lint.placeholdersFound.length > 0 || lint.unapprovedAxiomsFound.length > 0) {
        artFindings.push(
          `[Lean 4 Rejection in ${art.fileName}] ${lint.summary}`
        );
        hasHardFailure = true;
      } else {
        artFindings.push(
          `${art.fileName}: clean Lean 4 lint, yet unverified externally unless accompanied by valid lake build receipt.`
        );
        hasFormalLeanVerifiedAttempt = true;
      }
    } else if (art.artifactType === 'experiment_results') {
      try {
        const parsed = JSON.parse(content) as Record<string, unknown>;
        const metricsObj =
          parsed.parsedMetrics && typeof parsed.parsedMetrics === 'object'
            ? (parsed.parsedMetrics as Record<string, number | string | boolean>)
            : (parsed as Record<string, number | string | boolean>);
        const calc = auditCalculatedMetrics({
          exitCode: 0,
          timedOut: false,
          durationMs: 0,
          stdout: content,
          stderr: '',
          parsedMetrics: metricsObj,
          status: 'passed',
          resourceLimits: {
            timeoutMs: 0,
            memoryMb: 0,
            maxOutputBytes: 0,
            networkDisabled: true,
            allowedModules: [],
          },
        });
        if (!calc.matchesReported) {
          artFindings.push(`Invalid experiment metrics in ${art.fileName}: ${calc.summary}`);
          hasHardFailure = true;
        } else if (metricsObj.criterion_met === true) {
          hasExternalEmpiricalPass = true;
        }
      } catch {
        const lines = content.split('\n').filter((l) => l.includes('METRICS_JSON:'));
        if (lines.length === 0) {
          artFindings.push(
            `Experiment result artifact ${art.fileName} lacks structured JSON or METRICS_JSON log.`
          );
          hasHardFailure = true;
        }
      }
    } else if (art.artifactType === 'benchmark_dataset') {
      hasDatasetArtifact = true;
      if (content.trim().length < 10) {
        artFindings.push(`Dataset ${art.fileName} is empty or truncated.`);
        hasHardFailure = true;
      }
    } else if (art.artifactType === 'markdown_report') {
      if (
        /\b(O\(1\)\s+verification\s+without\s+zk|proven\s+post-quantum\s+secure)\b/i.test(content)
      ) {
        artFindings.push(
          `Report ${art.fileName} asserts strong security/complexity claims; requires formal proof & benchmark verification.`
        );
      }
      if (investigation?.hypothesis) {
        const mathCheck = auditMathematicalModelDeterministic({
          question: investigation.question,
          hypothesis: {
            ...investigation.hypothesis,
            statement: `${investigation.hypothesis.statement}\n${content.slice(0, 1200)}`,
          },
        });
        if (!mathCheck.passed && mathCheck.asymptoticComplexityAudit && !mathCheck.asymptoticComplexityAudit.passed) {
          artFindings.push(...mathCheck.asymptoticComplexityAudit.issues);
          hasHardFailure = true;
        }
      }
    }

    auditFindings.push(...artFindings);
    artifactResults.push({
      fileName: art.fileName,
      artifactType: art.artifactType,
      sha256: computedSha,
      passed: artFindings.filter((f) => !f.includes('unverified externally')).length === 0,
      findings: artFindings,
    });
  }

  const trimmedClaim = (originalConclusionClaimed || primaryArtifact.content || '').trim();
  const claimsVerifiedExternally = /\b(verified|proven|confirmed|post-quantum\s+secure)\b/i.test(
    trimmedClaim
  );
  if (claimsVerifiedExternally && !hasExternalEmpiricalPass && !hasFormalLeanVerifiedAttempt) {
    auditFindings.push(
      'Imported external conclusion asserts verification without valid passing experimental/proof evidence; downgraded.'
    );
  }

  const independentAuditPassed =
    !hasHardFailure &&
    artifacts.length > 0 &&
    (hasExternalEmpiricalPass || hasDatasetArtifact || auditFindings.length === 0);

  let recommendedEvidenceLabel: CanonicalEvidenceLabel = 'INCONCLUSIVE';
  let classification: Investigation['classification'] = 'inconclusive';
  let independentAuditVerdict: CanonicalEvidenceLabel = 'INCONCLUSIVE';

  if (hasHardFailure) {
    independentAuditVerdict = 'INCONCLUSIVE';
    recommendedEvidenceLabel = 'INCONCLUSIVE';
    classification = 'inconclusive';
  } else if (hasExternalEmpiricalPass && hasDatasetArtifact) {
    independentAuditVerdict = 'EXPERIMENTALLY_SUPPORTED';
    recommendedEvidenceLabel = 'EXPERIMENTALLY_SUPPORTED';
    classification = 'verified';
  } else if (hasExternalEmpiricalPass) {
    independentAuditVerdict = 'MATHEMATICALLY_CONSISTENT_CANDIDATE';
    recommendedEvidenceLabel = 'MATHEMATICALLY_CONSISTENT_CANDIDATE';
    classification = 'inconclusive';
  }

  const bundleSha256 = sha256Text(
    artifacts.map((a) => `${a.fileName}:${sha256Text(a.content || '')}`).join('|')
  );

  const platformMap: Record<string, 'claude' | 'vscode' | 'local_upload'> = {
    claude_code: 'claude',
    vscode: 'vscode',
    manual_bundle: 'local_upload',
  };

  const record: ExternalSyncImportRecord = {
    syncId: `sync_${Date.now()}`,
    investigationId,
    sourcePlatform: platformMap[sourceTool] || 'claude',
    importedAt: new Date().toISOString(),
    originalTimestamp: primaryArtifact.originalTimestamp,
    sha256: bundleSha256,
    artifactType: primaryArtifact.artifactType,
    fileName: primaryArtifact.fileName,
    originalConclusion: trimmedClaim.slice(0, 1000) || 'No conclusion text provided',
    independentAuditVerdict,
    acceptedConclusion: independentAuditPassed && !hasHardFailure,
    auditFindings:
      auditFindings.length > 0
        ? auditFindings
        : ['All imported artifacts passed structural integrity inspection.'],
  };

  return {
    record,
    artifactResults,
    recommendedEvidenceLabel,
    classification,
  };
}
