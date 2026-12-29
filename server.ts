import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { autonomousScheduler } from './server/autonomousScheduler.ts';
import {
  acquireLiveDataset,
  getSavedDataset,
  ingestUploadedDataset,
  listSavedDatasets,
} from './server/dataAcquisition.ts';
import { getActiveGeminiModel } from './server/geminiClient.ts';
import { gatherRealLiterature } from './server/openScience.ts';
import { runSemanticLiteratureRetrieval } from './server/semanticRetrieval.ts';
import { auditMathematicalIntegrity } from './server/mathematicalIntegrity.ts';
import {
  buildFormalProofWorkspace,
  lintLean4Specification,
  verifyExternalLeanReceipt,
} from './server/formalProofEngine.ts';
import {
  buildDiscoveryDependencyGraph,
  propagateDependencyInvalidation,
} from './server/dependencyGraphEngine.ts';
import { computeDiscoveryDashboard } from './server/discoveryDashboard.ts';
import { auditExternalSyncImport } from './server/externalSyncEngine.ts';
import {
  detectExperimentCapability,
  generateExternalResearchPackage,
  validateAndImportExternalResult,
} from './server/capabilityAndBridge.ts';
import { runOriginalityAssessment } from './server/originalityEngine.ts';
import {
  auditFinancialDiscovery,
  buildConfidenceBreakdown,
  checkMemoryAntiResurface,
  runAdversarialMultiAgent,
  runAutonomousExperimentRecovery,
} from './server/omegaReasoning.ts';
import { runOmegaRegressionSuite } from './server/omegaRegressionSuite.ts';
import { decomposeInvestigation } from './server/cognitiveDecompositionEngine.ts';
import { generateAlternativeRepresentations } from './server/mathematicalRepresentationEngine.ts';
import { advanceProofSearchTree, initializeProofSearchTree } from './server/adaptiveProofSearch.ts';
import { runAdversarialCounterexampleSuite } from './server/counterexampleLab.ts';
import { exportToCollectivePacket, importAndChallengePeerPacket } from './server/collectiveProtocol.ts';
import {
  executeBlindMultiModelEvaluation,
  getProviderAvailability,
  sanitizeRoleConfigs,
} from './server/multiModelOrchestrator.ts';
import { runCognitiveResearchBenchmark } from './server/cognitiveBenchmarkSuite.ts';
import { runRigorousPythonExperiment } from './server/pythonIntegrity.ts';
import {
  computeDiscoveryPriorityComposite,
  runCriticChallenge,
  runCuriosityObserve,
  runCuriositySpark,
  runExecutiveScore,
  runExperimentDesign,
  runReasoningHypothesize,
  runVerifyAndPrioritize,
} from './server/geminiEngines.ts';
import { BENCHMARK_TASKS, runThreeWayBenchmark } from './server/benchmarkEngine.ts';
import {
  competeStrategiesHeadToHead,
  discoverAssociations,
  mineAutonomousCuriosityQuestions,
  proposeAlternativeStrategy,
  runArtificialDream,
} from './server/phase2Engines.ts';
import type {
  Citation,
  CriticReport,
  DatasetProvenance,
  DiscoveryDependencyGraph,
  ExperimentCapabilityReport,
  ExperimentRun,
  ExternalImportSubmission,
  ExternalSyncArtifactInput,
  FinancialFocusArea,
  FormalProofWorkspace,
  FrozenExperimentSpec,
  HypothesisData,
  IntegrityAuditReport,
  Investigation,
  KnowledgeSourceId,
  LabMode,
  MathematicalModelIntegrity,
  ResearchPriority,
  ResearchStrategy,
  SandboxExecutionResult,
} from './src/types/genesis.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));

function formatApiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API key is missing or invalid. Check Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Gemini free-tier quota reached temporarily. Please wait a moment and retry.',
    };
  }
  if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message: 'Gemini upstream model is temporarily busy (503). Retry in a few seconds.',
    };
  }
  return { status: 500, message: msg || 'Internal server error' };
}

function cleanStringArray(arr: unknown, maxItems = 6, maxLen = 200): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is string => typeof item === 'string')
    .map((s) => s.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

const VALID_SOURCES = new Set<KnowledgeSourceId>([
  'OpenAlex',
  'arXiv',
  'Crossref',
  'SemanticScholar',
  'IACRePrint',
  'NIST_IETF',
  'PatentIndex',
  'PubMed',
  'Wikidata',
  'NASA',
  'DataCommons',
]);

function cleanSources(arr: unknown): KnowledgeSourceId[] | undefined {
  if (!Array.isArray(arr)) return undefined;
  const filtered = arr.filter(
    (s): s is KnowledgeSourceId => typeof s === 'string' && VALID_SOURCES.has(s as KnowledgeSourceId)
  );
  return filtered.length > 0 ? filtered : undefined;
}

function resolveDatasets(datasetIds: unknown): {
  provenances: DatasetProvenance[];
  primaryInjection?: {
    rows: Array<Record<string, string | number | boolean | null>>;
    meta: {
      id: string;
      name: string;
      sha256: string;
      rowCount: number;
      columns: string[];
      sourceType: string;
    };
  };
} {
  if (!Array.isArray(datasetIds)) return { provenances: [] };
  const provenances: DatasetProvenance[] = [];
  let primaryInjection:
    | {
        rows: Array<Record<string, string | number | boolean | null>>;
        meta: {
          id: string;
          name: string;
          sha256: string;
          rowCount: number;
          columns: string[];
          sourceType: string;
        };
      }
    | undefined;

  for (const id of datasetIds.slice(0, 4)) {
    if (typeof id !== 'string') continue;
    const saved = getSavedDataset(id);
    if (!saved) continue;
    provenances.push(saved.provenance);
    if (!primaryInjection && saved.rows.length > 0) {
      primaryInjection = {
        rows: saved.rows,
        meta: {
          id: saved.provenance.id,
          name: saved.provenance.name,
          sha256: saved.provenance.sha256,
          rowCount: saved.provenance.rowCount,
          columns: saved.provenance.columns,
          sourceType: saved.provenance.sourceType,
        },
      };
    }
  }
  return { provenances, primaryInjection };
}

function cleanLabMode(raw: unknown): LabMode {
  return raw === 'financial_discovery' ? 'financial_discovery' : 'general';
}

app.get('/api/health', (_req, res) => {
  const modelInfo = getActiveGeminiModel();
  res.json({
    ok: true,
    sandbox: 'python3-isolated-ast-rlimit-omega',
    model: modelInfo.activeModel,
    fallbackModel: modelInfo.fallbackModel,
    usingFallback: modelInfo.usingFallback,
    knowledgeSources: Array.from(VALID_SOURCES),
  });
});

app.post('/api/research/observe', async (req, res) => {
  try {
    const question =
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 4000) : '';
    const domains = cleanStringArray(req.body?.domains, 10, 80);
    const enabledSources = cleanSources(req.body?.enabledSources);
    const labMode = cleanLabMode(req.body?.labMode);
    const { provenances } = resolveDatasets(req.body?.datasetIds);
    if (!question) {
      res.status(400).json({ error: 'Research question is required.' });
      return;
    }

    const literature = await runSemanticLiteratureRetrieval({
      question,
      domains,
      enabledSources,
      useGeminiRefinement: true,
    });
    const observation = await runCuriosityObserve(
      question,
      domains,
      literature.citations,
      provenances,
      labMode
    );

    res.json({
      ...observation,
      citations: literature.citations,
      semanticRetrieval: literature.report,
      datasetProvenance: provenances,
      sourcesQueried: literature.sourcesQueried,
      sourceStatuses: literature.sourceStatuses,
      literatureErrors: literature.errors,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/research/hypothesize', async (req, res) => {
  try {
    const question =
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 4000) : '';
    const observationSummary =
      typeof req.body?.observationSummary === 'string'
        ? req.body.observationSummary.trim().slice(0, 4000)
        : '';
    const citations = Array.isArray(req.body?.citations)
      ? (req.body.citations as Citation[]).slice(0, 10)
      : [];
    const strategyDirective =
      typeof req.body?.strategyDirective === 'string'
        ? req.body.strategyDirective.trim().slice(0, 1200)
        : undefined;
    const labMode = cleanLabMode(req.body?.labMode);
    const { provenances } = resolveDatasets(req.body?.datasetIds);
    const existingInvestigations = Array.isArray(req.body?.existingInvestigations)
      ? (req.body.existingInvestigations as Investigation[]).slice(0, 40)
      : [];

    if (!question || !observationSummary) {
      res.status(400).json({ error: 'Question and observation summary are required.' });
      return;
    }

    const result = await runReasoningHypothesize(
      question,
      observationSummary,
      citations,
      strategyDirective,
      provenances,
      labMode
    );
    const antiResurface = checkMemoryAntiResurface(
      question,
      result.hypothesis.statement,
      existingInvestigations,
      citations,
      provenances
    );
    res.json({ ...result, antiResurface });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/research/criticize', async (req, res) => {
  try {
    const question =
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 4000) : '';
    const hypothesis = req.body?.hypothesis as HypothesisData | undefined;
    if (!question || !hypothesis?.statement) {
      res.status(400).json({ error: 'Question and hypothesis statement are required.' });
      return;
    }

    const result = await runCriticChallenge(question, hypothesis);
    res.json(result);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/research/design-experiment', async (req, res) => {
  try {
    const question =
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 4000) : '';
    const hypothesis = req.body?.hypothesis as HypothesisData | undefined;
    const criticReport = req.body?.criticReport as CriticReport | undefined;
    const labMode = cleanLabMode(req.body?.labMode);
    const { provenances } = resolveDatasets(req.body?.datasetIds);

    if (!question || !hypothesis?.statement || !criticReport?.falsificationCriteria) {
      res.status(400).json({ error: 'Question, hypothesis, and critic report are required.' });
      return;
    }

    const result = await runExperimentDesign(
      question,
      hypothesis,
      criticReport,
      provenances,
      labMode
    );
    res.json(result);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/research/execute-experiment', async (req, res) => {
  try {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    if (!code.trim()) {
      res.status(400).json({ error: 'Python code is required.' });
      return;
    }
    const labMode = cleanLabMode(req.body?.labMode);
    const { provenances, primaryInjection } = resolveDatasets(req.body?.datasetIds);
    const frozenSpec = req.body?.frozenSpec as FrozenExperimentSpec | undefined;

    const rigorous = await runRigorousPythonExperiment(code, {
      labMode,
      dataset: primaryInjection,
      datasetProvenance: provenances,
      frozenSpec,
      allowGeminiSyntaxRepair: true,
      verifyReproducibility: true,
    });

    res.json({
      ...rigorous.sandboxResult,
      finalCode: rigorous.finalCode,
      integrityReport: rigorous.integrityReport,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/research/recover-experiment', async (req, res) => {
  try {
    const question =
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 4000) : '';
    const hypothesis = req.body?.hypothesis as HypothesisData | undefined;
    const criticReport = req.body?.criticReport as CriticReport | undefined;
    const failedExperimentId =
      typeof req.body?.failedExperimentId === 'string'
        ? req.body.failedExperimentId.slice(0, 120)
        : `exp_invalid_${Date.now()}`;
    const failedCode = typeof req.body?.failedCode === 'string' ? req.body.failedCode : '';
    const failedIntegrity = req.body?.failedIntegrity as IntegrityAuditReport | undefined;
    const frozenSpec = req.body?.frozenSpec as FrozenExperimentSpec | undefined;
    const labMode = cleanLabMode(req.body?.labMode);
    const { provenances } = resolveDatasets(req.body?.datasetIds);

    if (!question || !hypothesis?.statement || !criticReport?.falsificationCriteria || !failedIntegrity) {
      res.status(400).json({ error: 'Question, hypothesis, critic report, and failed integrity audit are required.' });
      return;
    }

    const recovery = await runAutonomousExperimentRecovery({
      question,
      hypothesis,
      criticReport,
      failedExperimentId,
      failedCode,
      failedIntegrity,
      frozenSpec,
      labMode,
      datasets: provenances,
    });
    res.json(recovery);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/research/capability-check', (req, res) => {
  try {
    const question =
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 4000) : '';
    const hypothesis = req.body?.hypothesis as HypothesisData | undefined;
    const domains = cleanStringArray(req.body?.domains, 10, 80);
    const proposedCode =
      typeof req.body?.proposedCode === 'string' ? req.body.proposedCode : undefined;
    const { provenances } = resolveDatasets(req.body?.datasetIds);

    if (!question) {
      res.status(400).json({ error: 'Research question is required.' });
      return;
    }

    const report = detectExperimentCapability({
      question,
      hypothesis,
      domains,
      proposedCode,
      datasets: provenances,
    });
    res.json(report);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/research/math-audit', async (req, res) => {
  try {
    const question =
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 4000) : '';
    const hypothesis = req.body?.hypothesis as HypothesisData | undefined;
    if (!question || !hypothesis?.statement) {
      res.status(400).json({ error: 'Question and hypothesis statement are required.' });
      return;
    }

    const report = await auditMathematicalIntegrity({
      question,
      hypothesis,
    });
    res.json(report);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/research/verify', async (req, res) => {
  try {
    const question =
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 4000) : '';
    const domains = cleanStringArray(req.body?.domains, 10, 80);
    const citations = Array.isArray(req.body?.citations)
      ? (req.body.citations as Citation[]).slice(0, 10)
      : [];
    const hypothesis = req.body?.hypothesis as HypothesisData | undefined;
    const criticReport = req.body?.criticReport as CriticReport | undefined;
    const sandboxResult = req.body?.sandboxResult as SandboxExecutionResult | undefined;
    const capabilityReport = req.body?.capabilityReport as ExperimentCapabilityReport | undefined;
    const mathIntegrity = req.body?.mathIntegrity as MathematicalModelIntegrity | undefined;
    const labMode = cleanLabMode(req.body?.labMode);
    const pythonCode = typeof req.body?.pythonCode === 'string' ? req.body.pythonCode : '';
    const focusAreas = Array.isArray(req.body?.focusAreas)
      ? (req.body.focusAreas as FinancialFocusArea[]).slice(0, 9)
      : undefined;
    const { provenances } = resolveDatasets(req.body?.datasetIds);

    if (!question || !hypothesis?.statement || !criticReport?.falsificationCriteria || !sandboxResult) {
      res.status(400).json({ error: 'Complete investigation state and sandbox result are required.' });
      return;
    }

    const integrityReport: IntegrityAuditReport =
      sandboxResult.integrityReport ||
      (req.body?.integrityReport as IntegrityAuditReport | undefined) || {
        executionStatus: sandboxResult.status,
        scientificVerdict:
          sandboxResult.status === 'blocked' ? 'BLOCKED_BY_MISSING_EVIDENCE' : 'INCONCLUSIVE',
        unicodeArtifactsDetected: [],
        astSyntaxValid: sandboxResult.status === 'passed',
        circularityFlags: [],
        usesExternalDataset: provenances.length > 0,
        usesRandomSimulation: false,
        repairAttempts: [],
        perturbationCheck: { ran: false, passed: false, summary: 'Not provided' },
        negativeControlCheck: { ran: false, passed: false, summary: 'Not provided' },
        independentCalculationAudit: {
          ran: false,
          matchesReported: false,
          summary: 'Not provided',
        },
        passed: false,
        summary: 'Integrity audit missing; treated as inconclusive.',
      };

    const origRes = await runOriginalityAssessment(question, hypothesis, citations);
    const verifyRes = await runVerifyAndPrioritize(
      question,
      domains,
      citations,
      hypothesis,
      criticReport,
      sandboxResult,
      integrityReport,
      {
        capabilityReport,
        originalityReport: origRes.report,
      }
    );

    const financialAudit =
      labMode === 'financial_discovery'
        ? auditFinancialDiscovery({
            question,
            hypothesis,
            pythonCode,
            sandboxResult,
            focusAreas,
          })
        : undefined;

    const formalProofWorkspace = buildFormalProofWorkspace({
      ownerId: typeof req.body?.ownerId === 'string' ? req.body.ownerId.slice(0, 128) : 'session',
      investigationId: typeof req.body?.investigationId === 'string' ? req.body.investigationId : undefined,
      title: typeof req.body?.title === 'string' ? req.body.title : question.slice(0, 120),
      question,
      hypothesis,
    });

    const agentRes = await runAdversarialMultiAgent({
      question,
      domains,
      hypothesis,
      criticReport,
      sandboxResult,
      integrityReport,
      originalityReport: origRes.report,
      citations,
      datasets: provenances,
      mathIntegrity,
      formalProofWorkspace,
      financialAudit,
      labMode,
    });

    const confidenceBreakdown = buildConfidenceBreakdown({
      citations,
      datasets: provenances,
      integrityReport,
      originalityReport: origRes.report,
      agentResolution: agentRes.resolution,
      financialAudit,
      criticReport,
      followUpQuestions: verifyRes.followUpQuestions.map((f) => f.question),
    });

    const tempInv: Investigation = {
      id: typeof req.body?.investigationId === 'string' ? req.body.investigationId : `inv_tmp_${Date.now()}`,
      ownerId: typeof req.body?.ownerId === 'string' ? req.body.ownerId : 'session',
      title: typeof req.body?.title === 'string' ? req.body.title : question.slice(0, 120),
      question,
      domains,
      status: 'completed',
      classification: verifyRes.verification.verdict === 'untested' ? 'inconclusive' : verifyRes.verification.verdict,
      evidenceLabel: verifyRes.verification.evidenceLabel,
      observationSummary: '',
      citations,
      datasetProvenance: provenances,
      hypothesis,
      mathIntegrity,
      criticReport,
      integrityReport,
      originalityReport: origRes.report,
      agentResolution: agentRes.resolution,
      formalProofWorkspace,
      verification: {
        verdict: verifyRes.verification.verdict === 'untested' ? 'inconclusive' : verifyRes.verification.verdict,
        confidenceLevel: verifyRes.verification.confidenceLevel || 'moderate',
        reasoning: verifyRes.verification.reasoning,
        evidenceLinks: verifyRes.verification.evidenceLinks,
        limitations: verifyRes.verification.limitations || [],
      },
      followUpQuestions: verifyRes.followUpQuestions.map((f) => f.question),
      experimentIds: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const dependencyGraph = buildDiscoveryDependencyGraph(
      tempInv,
      autonomousScheduler.getState().investigations
    );
    const discoveryDashboard = computeDiscoveryDashboard({
      question,
      domains,
      evidenceLabel: verifyRes.verification.evidenceLabel,
      integrityReport,
      mathIntegrity,
      formalProofWorkspace,
      originalityReport: origRes.report,
      agentResolution: agentRes.resolution,
      criticReport,
    });

    res.json({
      verification: verifyRes.verification,
      followUpQuestions: verifyRes.followUpQuestions,
      originalityReport: origRes.report,
      agentResolution: agentRes.resolution,
      financialAudit,
      confidenceBreakdown,
      formalProofWorkspace,
      dependencyGraph,
      discoveryDashboard,
      usage: {
        tokens:
          verifyRes.usage.tokens + origRes.tokensUsed + agentRes.tokensUsed,
      },
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/research/commit', (req, res) => {
  try {
    const investigation = req.body?.investigation as Investigation | undefined;
    const experiments = Array.isArray(req.body?.experiments)
      ? (req.body.experiments as ExperimentRun[])
      : [];
    const priorities = Array.isArray(req.body?.priorities)
      ? (req.body.priorities as ResearchPriority[])
      : [];
    if (!investigation?.id || !investigation?.question) {
      res.status(400).json({ error: 'Valid investigation record is required.' });
      return;
    }
    const state = autonomousScheduler.commitManualInvestigation({
      investigation,
      experiments,
      priorities,
    });
    res.json({ ok: true, investigationId: investigation.id, totalInvestigations: state.investigations.length });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- GENESIS Ω: External Research Bridge (Export Package & Audited Import) ---

app.get('/api/bridge/export/:investigationId', (req, res) => {
  try {
    const investigation = autonomousScheduler.getInvestigationById(req.params.investigationId);
    if (!investigation) {
      res.status(404).json({ error: 'Investigation not found in server ledger.' });
      return;
    }
    const pkg = generateExternalResearchPackage({ investigation });
    res.json(pkg);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/bridge/export', (req, res) => {
  try {
    const provided = req.body?.investigation as Investigation | undefined;
    const invId =
      typeof req.body?.investigationId === 'string'
        ? req.body.investigationId.trim()
        : provided?.id;
    const investigation =
      provided?.id && provided?.hypothesis?.statement
        ? provided
        : invId
        ? autonomousScheduler.getInvestigationById(invId)
        : undefined;

    if (!investigation || !investigation.hypothesis?.statement) {
      res.status(404).json({ error: 'Valid investigation record or investigationId is required.' });
      return;
    }

    const pkg = generateExternalResearchPackage({
      investigation,
      preservedHypothesis: req.body?.preservedHypothesis,
      capabilityReport: req.body?.capabilityReport,
      mathIntegrity: req.body?.mathIntegrity,
    });
    res.json(pkg);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/bridge/import', express.json({ limit: '512kb' }), async (req, res) => {
  try {
    const submission = req.body?.submission
      ? (req.body.submission as ExternalImportSubmission)
      : (req.body as ExternalImportSubmission);
    if (!submission || !submission.investigationId) {
      res.status(400).json({ error: 'ExternalImportSubmission with investigationId is required.' });
      return;
    }

    const clientInvestigation = req.body?.investigation as Investigation | undefined;
    const serverInvestigation = autonomousScheduler.getInvestigationById(
      submission.investigationId
    );
    const baseInvestigation = serverInvestigation || clientInvestigation;

    const audited = await validateAndImportExternalResult(submission, baseInvestigation);

    let updatedInvestigation = baseInvestigation;
    if (serverInvestigation) {
      const rec = autonomousScheduler.recordExternalBridgeImport({
        investigationId: submission.investigationId,
        packageId: submission.packageId,
        experimentRun: audited.experimentRun,
        integrityReport: audited.integrityReport,
        verdict: audited.verdict,
        classification: audited.classification,
        reason: audited.integrityReport.summary,
        runtime: submission.environment?.pythonOrRuntime || 'external',
      });
      updatedInvestigation = rec.updatedInvestigation || serverInvestigation;
    }

    res.json({
      ...audited,
      updatedInvestigation,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- GENESIS Ω: Formal Proof Laboratory, Dependency Graph & Multi-Artifact External Sync ---

app.get('/api/proofs', (_req, res) => {
  res.json({ proofWorkspaces: autonomousScheduler.getProofWorkspaces() });
});

app.post('/api/proofs/generate', (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 240) : 'Formal Proof Specification';
    const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 4000) : title;
    const hypothesis = req.body?.hypothesis as HypothesisData | undefined;
    const ownerId = typeof req.body?.ownerId === 'string' ? req.body.ownerId.slice(0, 128) : 'session';
    const investigationId = typeof req.body?.investigationId === 'string' ? req.body.investigationId.slice(0, 128) : undefined;
    const customLeanCode = typeof req.body?.customLeanCode === 'string' ? req.body.customLeanCode : undefined;

    if (!hypothesis?.statement) {
      res.status(400).json({ error: 'Hypothesis statement is required to generate proof workspace.' });
      return;
    }

    const workspace = buildFormalProofWorkspace({
      ownerId,
      investigationId,
      title,
      question,
      hypothesis,
      customLeanCode,
    });
    autonomousScheduler.saveProofWorkspace(workspace);
    res.json({ workspace });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/proofs/validate-lean', (req, res) => {
  try {
    const leanCode = typeof req.body?.leanCode === 'string' ? req.body.leanCode : '';
    if (!leanCode.trim()) {
      res.status(400).json({ error: 'Lean 4 specification code is required.' });
      return;
    }
    const lint = lintLean4Specification(leanCode);
    res.json({ lint });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/proofs/verify-external-receipt', (req, res) => {
  try {
    const workspace = req.body?.workspace as FormalProofWorkspace | undefined;
    const receipt = req.body?.receipt as {
      leanVersion: string;
      exitCode: number;
      sorryWarnings: number;
      stdout: string;
      specSha256?: string;
    } | undefined;
    if (!workspace?.lean4Spec || !receipt) {
      res.status(400).json({ error: 'Proof workspace and external Lean receipt are required.' });
      return;
    }
    const updated = verifyExternalLeanReceipt(workspace, receipt);
    autonomousScheduler.saveProofWorkspace(updated);
    res.json({ workspace: updated });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/dependency-graph/build', (req, res) => {
  try {
    const investigation = req.body?.investigation as Investigation | undefined;
    if (!investigation?.id || !investigation?.hypothesis?.statement) {
      res.status(400).json({ error: 'Valid investigation record is required.' });
      return;
    }
    const graph = buildDiscoveryDependencyGraph(
      investigation,
      autonomousScheduler.getState().investigations
    );
    res.json({ graph });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/dependency-graph/invalidate', (req, res) => {
  try {
    const graph = req.body?.graph as DiscoveryDependencyGraph | undefined;
    const triggerNodeId = typeof req.body?.triggerNodeId === 'string' ? req.body.triggerNodeId : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 400) : 'Foundational assumption invalidated';
    const clientInvestigations = Array.isArray(req.body?.investigations)
      ? (req.body.investigations as Investigation[])
      : [];

    if (!graph?.nodes || !triggerNodeId) {
      res.status(400).json({ error: 'Dependency graph and triggerNodeId are required.' });
      return;
    }

    const serverResult = autonomousScheduler.applyDependencyInvalidation({
      graph,
      triggerNodeId,
      reason,
    });
    const clientCascade = propagateDependencyInvalidation({
      graph: serverResult.graph,
      triggerNodeId,
      reason,
      allInvestigations: clientInvestigations,
    });

    res.json({
      graph: serverResult.graph,
      invalidatedNodeIds: serverResult.invalidatedNodeIds,
      updatedInvestigations: clientCascade.updatedInvestigations,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/bridge/sync-import', express.json({ limit: '1mb' }), async (req, res) => {
  try {
    const investigationId =
      typeof req.body?.investigationId === 'string' ? req.body.investigationId.trim() : '';
    const sourceTool =
      req.body?.sourceTool === 'claude_code' || req.body?.sourceTool === 'vscode'
        ? req.body.sourceTool
        : 'manual_bundle';
    const originalConclusionClaimed =
      typeof req.body?.originalConclusionClaimed === 'string'
        ? req.body.originalConclusionClaimed
        : '';
    const artifacts = Array.isArray(req.body?.artifacts)
      ? (req.body.artifacts as ExternalSyncArtifactInput[])
      : [];

    if (!investigationId) {
      res.status(400).json({ error: 'investigationId is required.' });
      return;
    }

    const serverInv = autonomousScheduler.getInvestigationById(investigationId);
    const clientInv = req.body?.investigation as Investigation | undefined;
    const baseInv = serverInv || clientInv;

    const audited = await auditExternalSyncImport({
      investigationId,
      sourceTool,
      originalConclusionClaimed,
      artifacts,
      investigation: baseInv,
    });

    let updatedInvestigation = baseInv;
    if (serverInv) {
      const rec = autonomousScheduler.recordExternalSyncImport({
        investigationId,
        record: audited.record,
        classification: audited.classification,
        evidenceLabel: audited.recommendedEvidenceLabel,
        reason: audited.record.auditFindings.join(' | '),
      });
      updatedInvestigation = rec.updatedInvestigation || serverInv;
    }

    res.json({
      ...audited,
      updatedInvestigation,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- GENESIS BRAIN Ω: Advanced Cognitive Research & Multi-Model Endpoints ---

app.get('/api/cognitive/decomposition/:id', (req, res) => {
  const decomp = autonomousScheduler.getCognitiveDecomposition(req.params.id);
  if (!decomp) {
    res.status(404).json({ error: 'Investigation or decomposition not found.' });
    return;
  }
  res.json({ decomposition: decomp });
});

app.post('/api/cognitive/decompose', (req, res) => {
  try {
    const investigation = req.body?.investigation as Investigation | undefined;
    if (!investigation?.id || !investigation?.hypothesis?.statement) {
      res.status(400).json({ error: 'Valid investigation record required for decomposition.' });
      return;
    }
    const decomp = decomposeInvestigation(investigation);
    res.json({ decomposition: decomp });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.get('/api/cognitive/models/roles', (_req, res) => {
  const providerStatus = getProviderAvailability();
  const roles = autonomousScheduler.getModelRoleConfigs().map((role) => ({
    ...role,
    isAvailable: providerStatus[role.provider],
  }));
  res.json({ roles, providerStatus });
});

app.post('/api/cognitive/models/roles', (req, res) => {
  try {
    const providerStatus = getProviderAvailability();
    const sanitized = sanitizeRoleConfigs(req.body?.roles);
    const updated = autonomousScheduler.updateModelRoleConfigs(sanitized);
    res.json({ roles: updated, providerStatus });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/cognitive/models/blind-evaluate', async (req, res) => {
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question.slice(0, 4000) : '';
    const hypothesis = req.body?.hypothesis as HypothesisData | undefined;
    const investigationId = typeof req.body?.investigationId === 'string' ? req.body.investigationId : `inv_${Date.now()}`;
    const mathIntegrityPassed = Boolean(req.body?.mathIntegrityPassed);

    if (!question || !hypothesis?.statement) {
      res.status(400).json({ error: 'Question and hypothesis statement are required.' });
      return;
    }

    const report = await executeBlindMultiModelEvaluation({
      investigationId,
      question,
      hypothesis,
      mathIntegrityPassed,
      roleConfigs: autonomousScheduler.getModelRoleConfigs(),
    });

    res.json({ report });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/cognitive/representations', (req, res) => {
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question : '';
    const hypothesis = req.body?.hypothesis as HypothesisData | undefined;
    const obstruction = typeof req.body?.obstruction === 'string' ? req.body.obstruction : undefined;

    if (!hypothesis?.statement) {
      res.status(400).json({ error: 'Hypothesis statement required.' });
      return;
    }

    const representations = generateAlternativeRepresentations({
      question,
      hypothesis,
      obstruction,
    });

    res.json({ representations });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.get('/api/cognitive/proof-search/:id', (req, res) => {
  const tree = autonomousScheduler.getProofSearchTree(req.params.id);
  if (!tree) {
    res.status(404).json({ error: 'Proof search tree not found for this investigation.' });
    return;
  }
  res.json({ proofTree: tree });
});

app.post('/api/cognitive/proof-search/advance', (req, res) => {
  try {
    const investigationId = typeof req.body?.investigationId === 'string' ? req.body.investigationId : '';
    const newAssumption = typeof req.body?.newAssumption === 'string' ? req.body.newAssumption : undefined;

    if (!investigationId) {
      res.status(400).json({ error: 'Investigation ID is required.' });
      return;
    }

    const updated = autonomousScheduler.advanceProofSearch(investigationId, newAssumption);
    if (!updated) {
      res.status(404).json({ error: 'Investigation not found.' });
      return;
    }

    res.json({ proofTree: updated });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/cognitive/counterexamples/probe', (req, res) => {
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question : '';
    const hypothesis = req.body?.hypothesis as HypothesisData | undefined;
    const investigationId = typeof req.body?.investigationId === 'string' ? req.body.investigationId : `inv_${Date.now()}`;

    if (!hypothesis?.statement) {
      res.status(400).json({ error: 'Hypothesis statement is required.' });
      return;
    }

    const suite = runAdversarialCounterexampleSuite({
      investigationId,
      question,
      hypothesis,
    });

    res.json({ counterexampleSuite: suite });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.get('/api/cognitive/strategies/effectiveness', (_req, res) => {
  res.json({ strategies: autonomousScheduler.getStrategyEffectiveness() });
});

app.post('/api/cognitive/collective/export', (req, res) => {
  try {
    const investigationId = typeof req.body?.investigationId === 'string' ? req.body.investigationId : '';
    const optInSharing = Boolean(req.body?.optInSharing);
    const inv = autonomousScheduler.getInvestigation(investigationId);

    if (!inv) {
      res.status(404).json({ error: 'Investigation not found.' });
      return;
    }

    const packet = exportToCollectivePacket({
      investigation: inv,
      optInSharing,
    });

    res.json({ packet });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/cognitive/collective/import', express.json({ limit: '2mb' }), (req, res) => {
  try {
    const packet = req.body?.packet;
    if (!packet?.protocolVersion || !packet?.researchQuestion || !packet?.signature) {
      res.status(400).json({ error: 'Valid signed collective research packet required.' });
      return;
    }

    const result = importAndChallengePeerPacket(packet);
    res.json({ result });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.get('/api/cognitive/benchmark/run', (_req, res) => {
  try {
    const benchmarkSuite = runCognitiveResearchBenchmark();
    res.json({ benchmark: benchmarkSuite });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/cognitive/benchmark/run', (_req, res) => {
  try {
    const benchmarkSuite = runCognitiveResearchBenchmark();
    res.json({ benchmark: benchmarkSuite });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- GENESIS BRAIN Ω: Real Data Acquisition, Upload & Integrity Regression Endpoints ---

app.get('/api/data/datasets', (_req, res) => {
  res.json({ datasets: listSavedDatasets() });
});

app.get('/api/data/datasets/:id', (req, res) => {
  const rec = getSavedDataset(req.params.id);
  if (!rec) {
    res.status(404).json({ error: 'Dataset not found.' });
    return;
  }
  res.json({
    provenance: rec.provenance,
    rows: rec.rows.slice(0, 50),
    tables: rec.tables,
  });
});

app.post('/api/data/acquire', async (req, res) => {
  try {
    const source = req.body?.source;
    const allowed = new Set(['defillama', 'mempool_space', 'hyperliquid', 'world_bank']);
    if (typeof source !== 'string' || !allowed.has(source)) {
      res.status(400).json({ error: 'Invalid live data source.' });
      return;
    }
    const query = typeof req.body?.query === 'string' ? req.body.query.slice(0, 120) : undefined;
    const limit = typeof req.body?.limit === 'number' ? req.body.limit : 50;
    const rec = await acquireLiveDataset({
      source: source as 'defillama' | 'mempool_space' | 'hyperliquid' | 'world_bank',
      query,
      limit,
    });
    res.json({ provenance: rec.provenance, tables: rec.tables });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/data/upload', express.json({ limit: '3mb' }), async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name : 'uploaded_dataset';
    const format = req.body?.format;
    const content = typeof req.body?.content === 'string' ? req.body.content : '';
    const isBase64 = Boolean(req.body?.isBase64);
    const sqliteTable =
      typeof req.body?.sqliteTable === 'string' ? req.body.sqliteTable.slice(0, 100) : undefined;

    if (format !== 'csv' && format !== 'json' && format !== 'sqlite') {
      res.status(400).json({ error: 'Format must be csv, json, or sqlite.' });
      return;
    }
    const rec = await ingestUploadedDataset({
      name,
      format,
      content,
      isBase64,
      sqliteTable,
    });
    res.json({ provenance: rec.provenance, tables: rec.tables });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(400).json({ error: formatted.message });
  }
});

app.post('/api/omega/regression-run', async (_req, res) => {
  try {
    const report = await runOmegaRegressionSuite();
    res.json(report);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/research/curiosity-spark', async (req, res) => {
  try {
    const disciplineA =
      typeof req.body?.disciplineA === 'string' ? req.body.disciplineA.trim().slice(0, 80) : '';
    const disciplineB =
      typeof req.body?.disciplineB === 'string' ? req.body.disciplineB.trim().slice(0, 80) : '';
    const enabledSources = cleanSources(req.body?.enabledSources);

    if (!disciplineA || !disciplineB) {
      res.status(400).json({ error: 'Two scientific disciplines are required.' });
      return;
    }

    const literature = await gatherRealLiterature(
      `${disciplineA} ${disciplineB}`,
      [disciplineA, disciplineB],
      enabledSources
    );
    const spark = await runCuriositySpark(disciplineA, disciplineB, literature.citations);

    res.json({
      ...spark,
      citations: literature.citations,
      sourcesQueried: literature.sourcesQueried,
      sourceStatuses: literature.sourceStatuses,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/research/prioritize', async (req, res) => {
  try {
    const question =
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 4000) : '';
    const domains = cleanStringArray(req.body?.domains, 10, 80);
    if (!question) {
      res.status(400).json({ error: 'Question is required.' });
      return;
    }

    const scored = await runExecutiveScore(question, domains);
    res.json(scored);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- Phase II Endpoints ---

app.get('/api/benchmark/tasks', (_req, res) => {
  res.json({
    tasks: BENCHMARK_TASKS.map((t) => ({
      id: t.id,
      title: t.title,
      domain: t.domain,
      prompt: t.prompt,
      functionSignature: t.functionSignature,
    })),
  });
});

app.post('/api/benchmark/run', async (req, res) => {
  try {
    const ownerId =
      typeof req.body?.ownerId === 'string' ? req.body.ownerId.slice(0, 128) : 'session';
    const taskId =
      typeof req.body?.taskId === 'string' ? req.body.taskId.slice(0, 128) : 'bench_logistic_chaos';
    const strategyDirective =
      typeof req.body?.strategyDirective === 'string'
        ? req.body.strategyDirective.slice(0, 4000)
        : undefined;

    const run = await runThreeWayBenchmark(ownerId, taskId, strategyDirective);
    res.json(run);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/metacognition/propose', async (req, res) => {
  try {
    const ownerId =
      typeof req.body?.ownerId === 'string' ? req.body.ownerId.slice(0, 128) : 'session';
    const strategies = Array.isArray(req.body?.strategies)
      ? (req.body.strategies as ResearchStrategy[])
      : [];
    const investigations = Array.isArray(req.body?.investigations)
      ? (req.body.investigations as Investigation[])
      : [];

    const result = await proposeAlternativeStrategy(ownerId, strategies, investigations);
    res.json(result);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/metacognition/compete', async (req, res) => {
  try {
    const ownerId =
      typeof req.body?.ownerId === 'string' ? req.body.ownerId.slice(0, 128) : 'session';
    const champion = req.body?.champion as ResearchStrategy | undefined;
    const challenger = req.body?.challenger as ResearchStrategy | undefined;
    const taskId =
      typeof req.body?.taskId === 'string' ? req.body.taskId.slice(0, 128) : 'bench_sir_threshold';

    if (!champion?.id || !challenger?.id) {
      res.status(400).json({ error: 'Champion and challenger strategies are required.' });
      return;
    }

    const result = await competeStrategiesHeadToHead(ownerId, champion, challenger, taskId);
    res.json(result);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/associations/discover', async (req, res) => {
  try {
    const ownerId =
      typeof req.body?.ownerId === 'string' ? req.body.ownerId.slice(0, 128) : 'session';
    const investigations = Array.isArray(req.body?.investigations)
      ? (req.body.investigations as Investigation[])
      : [];
    const experiments = Array.isArray(req.body?.experiments)
      ? (req.body.experiments as ExperimentRun[])
      : [];

    const result = await discoverAssociations(ownerId, investigations, experiments);
    res.json(result);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/dream/run', async (req, res) => {
  try {
    const ownerId =
      typeof req.body?.ownerId === 'string' ? req.body.ownerId.slice(0, 128) : 'session';
    const investigations = Array.isArray(req.body?.investigations)
      ? (req.body.investigations as Investigation[])
      : [];

    const result = await runArtificialDream(ownerId, investigations);
    res.json(result);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/curiosity/autonomous', async (req, res) => {
  try {
    const ownerId =
      typeof req.body?.ownerId === 'string' ? req.body.ownerId.slice(0, 128) : 'session';
    const investigations = Array.isArray(req.body?.investigations)
      ? (req.body.investigations as Investigation[])
      : [];
    const enabledSources = cleanSources(req.body?.enabledSources);

    const result = await mineAutonomousCuriosityQuestions(
      ownerId,
      investigations,
      enabledSources
    );
    res.json(result);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- Phase III: Server-Side Persistent Autonomous Scheduler ---

function timingSafeMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isSameOriginUiRequest(req: express.Request): boolean {
  if (req.headers['x-requested-with'] !== 'GenesisBrainUI') return false;
  const host = req.headers.host || '';
  const origin = req.headers.origin || '';
  const referer = req.headers.referer || '';
  if (!origin && !referer) return false;
  try {
    if (origin && new URL(origin).host === host) return true;
    if (referer && new URL(referer).host === host) return true;
  } catch {
    return false;
  }
  return false;
}

function isLoopbackRequest(req: express.Request): boolean {
  const ip = req.ip || req.socket?.remoteAddress || '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function parseSchedulerConfig(body: unknown) {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const patch: {
    cycleIntervalSeconds?: number;
    maxCyclesPerRun?: number;
    dailyGeminiCap?: number;
    dailySandboxCap?: number;
    enabledSources?: KnowledgeSourceId[];
  } = {};

  if (typeof raw.cycleIntervalSeconds === 'number' && Number.isFinite(raw.cycleIntervalSeconds)) {
    patch.cycleIntervalSeconds = raw.cycleIntervalSeconds;
  }
  if (typeof raw.maxCyclesPerRun === 'number' && Number.isFinite(raw.maxCyclesPerRun)) {
    patch.maxCyclesPerRun = raw.maxCyclesPerRun;
  }
  if (typeof raw.dailyGeminiCap === 'number' && Number.isFinite(raw.dailyGeminiCap)) {
    patch.dailyGeminiCap = raw.dailyGeminiCap;
  }
  if (typeof raw.dailySandboxCap === 'number' && Number.isFinite(raw.dailySandboxCap)) {
    patch.dailySandboxCap = raw.dailySandboxCap;
  }
  const cleanedSources = cleanSources(raw.enabledSources);
  if (cleanedSources) {
    patch.enabledSources = cleanedSources;
  }
  return patch;
}

app.get('/api/scheduler/state', (_req, res) => {
  res.json({
    ...autonomousScheduler.getState(),
    cronSecretConfigured: Boolean(process.env.SCHEDULER_CRON_SECRET?.trim()),
    executionEnvironment: {
      supportsInProcessTimer: true,
      note: 'Autonomous cycles run continuously inside the active server even when browsers close. On serverless Cloud Run, an external free cron (GitHub Actions / Cloud Scheduler) hitting POST /api/scheduler/tick wakes instances after scale-to-zero idle sleep.',
    },
  });
});

app.post('/api/scheduler/start', (req, res) => {
  const config = parseSchedulerConfig(req.body);
  const state = autonomousScheduler.start(config);
  res.json(state);
});

app.post('/api/scheduler/pause', (_req, res) => {
  res.json(autonomousScheduler.pause());
});

app.post('/api/scheduler/resume', (_req, res) => {
  res.json(autonomousScheduler.resume());
});

app.post('/api/scheduler/stop', (_req, res) => {
  res.json(autonomousScheduler.stop());
});

app.post('/api/scheduler/config', (req, res) => {
  const config = parseSchedulerConfig(req.body);
  res.json(autonomousScheduler.updateConfig(config));
});

app.post('/api/scheduler/enqueue', (req, res) => {
  const raw = req.body as Partial<ResearchPriority> | undefined;
  const question = typeof raw?.question === 'string' ? raw.question.trim().slice(0, 4000) : '';
  const title = typeof raw?.title === 'string' ? raw.title.trim().slice(0, 200) : '';
  if (!question || !title) {
    res.status(400).json({ error: 'Priority title and question are required.' });
    return;
  }

  const now = new Date().toISOString();
  const sig = Math.min(
    100,
    Math.max(0, Number(raw?.scientificSignificance ?? raw?.impactScore) || 75)
  );
  const test = Math.min(
    100,
    Math.max(0, Number(raw?.testability ?? raw?.testabilityScore) || 80)
  );
  const ev = Math.min(100, Math.max(0, Number(raw?.evidenceQuality) || 65));
  const util = Math.min(100, Math.max(0, Number(raw?.practicalUtility) || 70));
  const gaps = Math.min(
    100,
    Math.max(0, Number(raw?.unresolvedResearchGaps ?? raw?.noveltyScore) || 75)
  );
  const cost = Math.min(
    100,
    Math.max(0, Number(raw?.verificationCost ?? raw?.computationalCostScore) || 25)
  );
  const composite =
    typeof raw?.compositePriority === 'number' && Number.isFinite(raw.compositePriority)
      ? Math.min(100, Math.max(0, Math.round(raw.compositePriority)))
      : computeDiscoveryPriorityComposite({
          scientificSignificance: sig,
          testability: test,
          evidenceQuality: ev,
          practicalUtility: util,
          unresolvedResearchGaps: gaps,
          verificationCost: cost,
        });

  const priority: ResearchPriority = {
    id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : `pri_${Date.now()}`,
    ownerId: 'server_autonomous',
    title,
    question,
    domains: cleanStringArray(raw?.domains, 6, 80),
    noveltyScore: gaps,
    testabilityScore: test,
    impactScore: sig,
    computationalCostScore: cost,
    scientificSignificance: sig,
    testability: test,
    evidenceQuality: ev,
    practicalUtility: util,
    unresolvedResearchGaps: gaps,
    verificationCost: cost,
    compositePriority: composite,
    rationale:
      typeof raw?.rationale === 'string'
        ? raw.rationale.trim().slice(0, 600)
        : 'Queued via dashboard for autonomous server investigation.',
    status: 'queued',
    createdAt: now,
    updatedAt: now,
  };
  if (priority.domains.length === 0) {
    priority.domains = ['General Science'];
  }
  res.json(autonomousScheduler.enqueuePriority(priority));
});

app.post('/api/scheduler/tick', async (req, res) => {
  const configuredSecret = process.env.SCHEDULER_CRON_SECRET?.trim() || '';
  const authHeader =
    typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const bearerToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const headerSecret =
    typeof req.headers['x-scheduler-secret'] === 'string'
      ? req.headers['x-scheduler-secret'].trim()
      : '';
  const providedSecret = bearerToken || headerSecret;

  const hasValidSecret =
    Boolean(configuredSecret) &&
    Boolean(providedSecret) &&
    timingSafeMatch(providedSecret, configuredSecret);

  const authorized = configuredSecret
    ? hasValidSecret || isSameOriginUiRequest(req)
    : isLoopbackRequest(req) || isSameOriginUiRequest(req);

  if (!authorized) {
    res.status(401).json({
      error: configuredSecret
        ? 'Invalid or missing SCHEDULER_CRON_SECRET bearer token.'
        : 'External cron ticks require SCHEDULER_CRON_SECRET to be configured in server secrets.',
    });
    return;
  }

  try {
    const completeCycle = Boolean(req.body?.completeCycle);
    const force = Boolean(req.body?.force);
    const result = await autonomousScheduler.runTick(completeCycle, force);
    res.json({
      ...result,
      cronSecretConfigured: Boolean(configuredSecret),
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GENESIS BRAIN server listening on http://0.0.0.0:${PORT}`);
    autonomousScheduler.initOnBoot();
  });
}

startServer();
