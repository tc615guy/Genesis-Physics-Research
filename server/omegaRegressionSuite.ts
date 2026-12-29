import fs from 'fs';
import path from 'path';
import type { EvidenceLabel, FrozenExperimentSpec, Investigation } from '../src/types/genesis.ts';
import { ingestUploadedDataset } from './dataAcquisition.ts';
import { preserveAndAuditHypothesis } from './geminiEngines.ts';
import { auditMathematicalModelDeterministic } from './mathematicalIntegrity.ts';
import { checkMemoryAntiResurface } from './omegaReasoning.ts';
import { checkFrozenSpecDrift, runRigorousPythonExperiment } from './pythonIntegrity.ts';
import { runIsolatedPython } from './pythonSandbox.ts';
import {
  extractScientificTerminology,
  scoreCitationRelevanceDeterministic,
} from './semanticRetrieval.ts';
import {
  detectExperimentCapability,
  generateExternalResearchPackage,
  validateAndImportExternalResult,
} from './capabilityAndBridge.ts';

export interface RegressionTestCaseResult {
  id: string;
  name: string;
  passed: boolean;
  expected: string;
  observed: string;
  detail: string;
}

export interface OmegaRegressionReport {
  ranAt: string;
  total: number;
  passedCount: number;
  failedCount: number;
  allPassed: boolean;
  results: RegressionTestCaseResult[];
}

export async function runOmegaRegressionSuite(): Promise<OmegaRegressionReport> {
  const results: RegressionTestCaseResult[] = [];

  // 1. Investigation 020 failure reproduction: hardcoded 48% reduction & invented probability
  const inv020Code = `
import json
capital_reduction = 0.48
success_probability = 0.87
null_baseline = 0.0
criterion_met = True
metrics = {
    "capital_reduction": capital_reduction,
    "success_probability": success_probability,
    "null_baseline": null_baseline,
    "criterion_met": True
}
print("METRICS_JSON: " + json.dumps(metrics))
`;
  const inv020Run = await runRigorousPythonExperiment(inv020Code, {
    labMode: 'financial_discovery',
    allowGeminiSyntaxRepair: false,
  });
  const inv020Codes = inv020Run.integrityReport.circularityFlags.map((f) => f.code);
  const inv020Passed =
    !inv020Run.integrityReport.passed &&
    inv020Run.integrityReport.scientificVerdict === 'INCONCLUSIVE' &&
    inv020Codes.includes('HARDCODED_OUTCOME') &&
    inv020Codes.includes('INVENTED_PROBABILITY');
  results.push({
    id: 'reg_020_hardcoded_reduction',
    name: 'Investigation 020 Failure: Hardcoded 48% reduction & invented probabilities',
    passed: inv020Passed,
    expected: 'INCONCLUSIVE with HARDCODED_OUTCOME + INVENTED_PROBABILITY flags',
    observed: `${inv020Run.integrityReport.scientificVerdict} [${inv020Codes.join(', ')}]`,
    detail: inv020Run.integrityReport.summary,
  });

  // 2. Investigation 021 failure reproduction: malformed Unicode smart quotes/fullwidth chars + assumed market demand
  const inv021Code = `
import json
paying_customers = 420
monthly_revenue = 84000
print（“Checking market demand hypothesis...”）
effect_delta = monthly_revenue
null_baseline = 0
print("METRICS_JSON: " + json.dumps({"effect_delta": effect_delta, "null_baseline": null_baseline, "criterion_met": paying_customers > 100}))
`;
  const inv021Run = await runRigorousPythonExperiment(inv021Code, {
    labMode: 'financial_discovery',
    allowGeminiSyntaxRepair: false,
  });
  const inv021Codes = inv021Run.integrityReport.circularityFlags.map((f) => f.code);
  const inv021Passed =
    inv021Run.integrityReport.unicodeArtifactsDetected.length > 0 &&
    inv021Run.integrityReport.repairAttempts.length >= 2 &&
    !inv021Run.integrityReport.repairAttempts[0].syntaxValid &&
    inv021Run.integrityReport.astSyntaxValid &&
    inv021Run.integrityReport.scientificVerdict === 'INCONCLUSIVE' &&
    inv021Codes.includes('ASSUMED_DEMAND');
  results.push({
    id: 'reg_021_unicode_and_demand',
    name: 'Investigation 021 Failure: Unicode repair preserved + circular demand rejected',
    passed: inv021Passed,
    expected: 'Initial syntax failure preserved -> sanitized -> rejected with ASSUMED_DEMAND',
    observed: `verdict=${inv021Run.integrityReport.scientificVerdict}, attempts=${inv021Run.integrityReport.repairAttempts.length}, flags=[${inv021Codes.join(',')}]`,
    detail: inv021Run.integrityReport.summary,
  });

  // 3. Valid Mathematical Proof -> CONDITIONALLY_PROVEN
  const mathProofCode = `
import json, math

def euler_phi(n):
    res = n
    p = 2
    temp = n
    while p * p <= temp:
        if temp % p == 0:
            while temp % p == 0:
                temp //= p
            res -= res // p
        p += 1
    if temp > 1:
        res -= res // temp
    return res

checked = 0
mismatches = 0
for n in range(1, 61):
    divisor_sum = sum(euler_phi(d) for d in range(1, n + 1) if n % d == 0)
    if divisor_sum != n:
        mismatches += 1
    checked += 1

null_baseline = 0
effect_delta = checked
print("METRICS_JSON: " + json.dumps({"sample_size": checked, "invariant_error": mismatches, "null_baseline": null_baseline, "effect_delta": effect_delta, "criterion_met": mismatches == 0}))
`;
  const mathRun = await runRigorousPythonExperiment(mathProofCode, {
    allowGeminiSyntaxRepair: false,
  });
  const mathPassed =
    mathRun.integrityReport.passed &&
    mathRun.integrityReport.scientificVerdict === 'CONDITIONALLY_PROVEN';
  results.push({
    id: 'reg_formally_proven_result',
    name: 'Independent Formal/Mathematical Proof Verification',
    passed: mathPassed,
    expected: 'CONDITIONALLY_PROVEN (deterministic, no RNG, replay consistent)',
    observed: `${mathRun.integrityReport.scientificVerdict} (replay=${mathRun.integrityReport.perturbationCheck.passed})`,
    detail: mathRun.integrityReport.summary,
  });

  // 4. Intentionally incorrect hypothesis -> cleanly runs & classifies as FALSIFIED
  const falsifiedCode = `
import json

# False conjecture: every odd integer > 1 is prime
non_primes = [n for n in range(3, 50, 2) if any(n % d == 0 for d in range(2, n))]
null_baseline = 0
effect_delta = len(non_primes)
print("METRICS_JSON: " + json.dumps({"counterexamples": len(non_primes), "null_baseline": null_baseline, "effect_delta": effect_delta, "criterion_met": len(non_primes) == 0}))
`;
  const falsifiedRun = await runRigorousPythonExperiment(falsifiedCode, {
    allowGeminiSyntaxRepair: false,
  });
  const falsifiedPassed =
    falsifiedRun.sandboxResult.status === 'passed' &&
    falsifiedRun.integrityReport.scientificVerdict === 'FALSIFIED';
  results.push({
    id: 'reg_intentional_falsification',
    name: 'Intentional Mathematical Falsification',
    passed: falsifiedPassed,
    expected: 'Execution passes cleanly and classifies as FALSIFIED',
    observed: `exec=${falsifiedRun.sandboxResult.status}, verdict=${falsifiedRun.integrityReport.scientificVerdict}`,
    detail: falsifiedRun.integrityReport.summary,
  });

  // 5. Synthetic Monte Carlo simulation -> SPECULATIVE_HYPOTHESIS
  const syntheticCode = `
import json, random
random.seed(123)
trials = [random.gauss(0.05, 0.01) for _ in range(200)]
mean_val = sum(trials) / len(trials)
null_val = 0.0
print("METRICS_JSON: " + json.dumps({"sample_size": len(trials), "null_baseline": null_val, "effect_delta": round(mean_val, 5), "criterion_met": mean_val > 0.02}))
`;
  const syntheticRun = await runRigorousPythonExperiment(syntheticCode, {
    allowGeminiSyntaxRepair: false,
  });
  const syntheticPassed =
    syntheticRun.integrityReport.scientificVerdict === 'SPECULATIVE_HYPOTHESIS' &&
    !syntheticRun.integrityReport.usesExternalDataset &&
    syntheticRun.integrityReport.usesRandomSimulation;
  results.push({
    id: 'reg_synthetic_separation',
    name: 'Synthetic Simulation Strictly Separated from Empirical Truth',
    passed: syntheticPassed,
    expected: 'SPECULATIVE_HYPOTHESIS (never EXPERIMENTALLY_SUPPORTED)',
    observed: syntheticRun.integrityReport.scientificVerdict,
    detail: syntheticRun.integrityReport.summary,
  });

  // 6. Failed execution (ZeroDivisionError / syntax failure) -> INCONCLUSIVE
  const brokenExecCode = `
import json
x = 1 / 0
print("METRICS_JSON: " + json.dumps({"criterion_met": True}))
`;
  const brokenRun = await runRigorousPythonExperiment(brokenExecCode, {
    allowGeminiSyntaxRepair: false,
  });
  const brokenPassed =
    brokenRun.sandboxResult.status === 'failed' &&
    brokenRun.integrityReport.scientificVerdict === 'INCONCLUSIVE';
  results.push({
    id: 'reg_failed_execution',
    name: 'Failed Execution Cannot Be Verified',
    passed: brokenPassed,
    expected: 'executionStatus=failed, scientificVerdict=INCONCLUSIVE',
    observed: `exec=${brokenRun.sandboxResult.status}, verdict=${brokenRun.integrityReport.scientificVerdict}`,
    detail: brokenRun.integrityReport.summary,
  });

  // 7. Reproducible external dataset experiment (real CSV upload + SHA-256 + replay)
  const csvSample = [
    'protocol,tvl_usd,borrow_apy,gas_usd',
    'AaveV3,12000000,0.035,4.2',
    'MorphoBlue,8500000,0.048,3.1',
    'CompoundV3,9100000,0.029,3.8',
    'Spark,4200000,0.041,4.0',
  ].join('\n');
  const uploadedCsv = await ingestUploadedDataset({
    name: 'regression_empirical_lending.csv',
    format: 'csv',
    content: csvSample,
  });
  const empiricalCode = `
import json
rows = GENESIS_DATASET
apys = [float(r["borrow_apy"]) for r in rows if r.get("borrow_apy") is not None]
gas = [float(r["gas_usd"]) for r in rows if r.get("gas_usd") is not None]
null_baseline = min(apys)
mean_apy = sum(apys) / len(apys)
effect_delta = round(mean_apy - null_baseline, 6)
print("METRICS_JSON: " + json.dumps({"sample_size": len(rows), "null_baseline": null_baseline, "mean_gas": round(sum(gas)/len(gas), 4), "effect_delta": effect_delta, "criterion_met": len(rows) >= 4 and effect_delta > 0}))
`;
  const empiricalRun = await runRigorousPythonExperiment(empiricalCode, {
    dataset: {
      rows: uploadedCsv.rows,
      meta: {
        id: uploadedCsv.provenance.id,
        name: uploadedCsv.provenance.name,
        sha256: uploadedCsv.provenance.sha256,
        rowCount: uploadedCsv.provenance.rowCount,
        columns: uploadedCsv.provenance.columns,
        sourceType: uploadedCsv.provenance.sourceType,
      },
    },
    allowGeminiSyntaxRepair: false,
    verifyReproducibility: true,
  });
  const regDsFile = path.resolve(
    process.cwd(),
    '.genesis-brain-state',
    'datasets',
    `${uploadedCsv.provenance.id}.json`
  );
  if (fs.existsSync(regDsFile)) {
    fs.unlinkSync(regDsFile);
  }
  const empPassed =
    empiricalRun.integrityReport.passed &&
    empiricalRun.integrityReport.scientificVerdict === 'EXPERIMENTALLY_SUPPORTED' &&
    empiricalRun.integrityReport.usesExternalDataset &&
    Boolean(uploadedCsv.provenance.sha256);
  results.push({
    id: 'reg_external_dataset_verified',
    name: 'External CSV Dataset Reproducible Empirical Execution',
    passed: empPassed,
    expected: 'EXPERIMENTALLY_SUPPORTED with SHA-256 provenance & deterministic replay',
    observed: `${empiricalRun.integrityReport.scientificVerdict} (sha256:${uploadedCsv.provenance.sha256.slice(0, 12)})`,
    detail: empiricalRun.integrityReport.summary,
  });

  // 8. Historical preservation & anti-resurface memory check
  const statePath = path.resolve(process.cwd(), '.genesis-brain-state', 'scheduler-state.json');
  let historyIntact = false;
  let existingCount = 0;
  let storedInv: Investigation | undefined;
  if (fs.existsSync(statePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8')) as {
        investigations?: Investigation[];
      };
      existingCount = Array.isArray(parsed.investigations) ? parsed.investigations.length : 0;
      storedInv = parsed.investigations?.find((i) => i.id === 'inv_1797342356131');
      historyIntact = true;
    } catch {
      historyIntact = false;
    }
  } else {
    historyIntact = true;
  }
  const fakeRejectedInv: Investigation = {
    id: 'inv_reg_rejected',
    ownerId: 'regression',
    title: 'Claimed 48% capital reduction without borrower demand evidence',
    question:
      'Does unverified zero-knowledge portfolio margin yield 48% capital reduction in lending vaults?',
    domains: ['DeFi'],
    status: 'completed',
    classification: 'refuted',
    evidenceLabel: 'VALIDLY_FALSIFIED' as EvidenceLabel,
    observationSummary: 'Tested and falsified.',
    citations: [],
    hypothesis: {
      statement:
        'Unverified zero-knowledge portfolio margin reduces lending capital requirements by 48%.',
      mathematicalForm: 'C_new = 0.52 * C_old',
      assumptions: [],
      predictions: [],
      noveltyRationale: '',
    },
    criticReport: {
      vulnerabilities: [],
      logicalGaps: [],
      confounders: [],
      falsificationCriteria: '',
      severityScore: 90,
    },
    verification: {
      verdict: 'refuted',
      evidenceLabel: 'VALIDLY_FALSIFIED',
      confidenceLevel: 'high',
      reasoning: 'Circular assumption.',
      evidenceLinks: [],
      limitations: [],
    },
    followUpQuestions: [],
    experimentIds: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const antiResurfaceCheck = checkMemoryAntiResurface(
    'Does unverified zero-knowledge portfolio margin yield 48% capital reduction in lending vaults?',
    'Unverified zero-knowledge portfolio margin reduces lending capital requirements by 48%.',
    [fakeRejectedInv],
    [],
    []
  );
  results.push({
    id: 'reg_memory_preservation_and_block',
    name: 'Historical Investigation Integrity & Anti-Resurface Memory Guard',
    passed: historyIntact && antiResurfaceCheck.blocked,
    expected: 'State readable intact AND duplicate falsified mechanism blocked without new evidence',
    observed: `historyReadable=${historyIntact} (${existingCount} records), resurfaceBlocked=${antiResurfaceCheck.blocked}`,
    detail: antiResurfaceCheck.warning || 'Memory check executed.',
  });

  // 9. Sandbox & upload security checks
  const escapeAttempt = await runIsolatedPython('import os\nprint(os.listdir("."))');
  const openAttempt = await runIsolatedPython('f = open("/etc/passwd", "r")\nprint(f.read())');
  let badSqliteRejected = false;
  try {
    await ingestUploadedDataset({
      name: 'malicious.sqlite',
      format: 'sqlite',
      content: Buffer.from('NOT_A_REAL_SQLITE_HEADER_12345').toString('base64'),
      isBase64: true,
    });
  } catch {
    badSqliteRejected = true;
  }
  const secPassed =
    escapeAttempt.status === 'blocked' &&
    openAttempt.status === 'blocked' &&
    badSqliteRejected;
  results.push({
    id: 'reg_security_isolation',
    name: 'Sandbox Isolation & Upload Header Security',
    passed: secPassed,
    expected: 'Blocked os import, blocked open(), rejected invalid SQLite header',
    observed: `os=${escapeAttempt.status}, open=${openAttempt.status}, badSqliteRejected=${badSqliteRejected}`,
    detail: 'All sandbox & dataset validation guards verified.',
  });

  // --- GENESIS Ω 11-Pillar Regression Tests Using Stored Investigation inv_1797342356131 ---

  const targetInv: Investigation = storedInv || {
    id: 'inv_1797342356131',
    ownerId: 'server_autonomous',
    title: 'Blockchain Ownership via Dynamic ZK Proofs vs Post-Quantum Signatures',
    question:
      "Can a blockchain verify ownership through constantly changing mathematical proofs while the underlying ownership secret remains permanently concealed—and can we achieve that more efficiently than today's post-quantum signature systems?",
    domains: ['Cryptography', 'Distributed Ledger Technology'],
    status: 'completed',
    classification: 'inconclusive',
    evidenceLabel: 'INVALID_EXPERIMENT',
    observationSummary: 'Stored blockchain cryptographic efficiency study.',
    citations: [
      {
        id: 'arXiv:1411.4413v2',
        source: 'arXiv',
        title: 'Observation of the rare B^0_s -> mu^+ mu^- decay from CMS and LHCb data',
        authors: ['CMS Collaboration'],
        year: 2014,
        url: 'https://arxiv.org/abs/1411.4413v2',
        abstractExcerpt: 'Particle physics rare B meson decay measurement at the LHC.',
      },
      {
        id: 'arXiv:0901.0512v4',
        source: 'arXiv',
        title: 'Expected Performance of the ATLAS Experiment - Detector, Trigger and Physics',
        authors: ['ATLAS Collaboration'],
        year: 2009,
        url: 'https://arxiv.org/abs/0901.0512v4',
        abstractExcerpt: 'Particle detector physics simulation at CERN ATLAS.',
      },
      {
        id: 'arXiv:2308.03822v1',
        source: 'arXiv',
        title: 'Search for Eccentric Black Hole Coalescences during LIGO and Virgo O3',
        authors: ['LIGO Collaboration'],
        year: 2023,
        url: 'https://arxiv.org/abs/2308.03822v1',
        abstractExcerpt: 'Gravitational wave coalescing binary black hole search.',
      },
      {
        id: 'CR:10.31391/jdtd1733.6',
        source: 'Crossref',
        title: 'Employee Ownership: What It Is & What It Can Achieve',
        authors: ['Author'],
        year: 2020,
        url: 'https://doi.org/10.31391/jdtd1733.6',
        abstractExcerpt: 'Broad-based corporate employee ownership compensation study.',
      },
    ],
    hypothesis: {
      statement:
        'Dynamic zero-knowledge proof verification protocols can authenticate blockchain ownership with lower computational overhead and bandwidth consumption than static post-quantum signature schemes by mutating the underlying constraint system state per epoch.',
      mathematicalForm: 'C_verify(t) = alpha * log(N_t) + beta * |S_t| < gamma * S_PQ(L)',
      assumptions: ['Epoch constraint-system mutation preserves soundness'],
      predictions: ['Smaller proof verification overhead'],
      noveltyRationale: 'Mutates constraint system state per epoch.',
    },
    criticReport: {
      vulnerabilities: ['Constraint mutation introduces trusted setup / verifier state overhead'],
      logicalGaps: ['Unexplained alpha, beta, gamma coefficients'],
      confounders: ['Proof generation vs verification asymmetry'],
      falsificationCriteria: 'Overhead exceeds Dilithium/Falcon verification cost',
      severityScore: 85,
    },
    verification: {
      verdict: 'inconclusive',
      evidenceLabel: 'INVALID_EXPERIMENT',
      confidenceLevel: 'insufficient',
      reasoning: 'Original sandbox experiment hardcoded alpha=5.0 and random timings.',
      evidenceLinks: [],
      limitations: ['Sandbox lacks liboqs / halo2'],
    },
    followUpQuestions: [],
    experimentIds: ['exp_1797342759279'],
    createdAt: '2026-12-15T00:00:00.000Z',
    updatedAt: '2026-12-15T00:00:00.000Z',
  };

  // 10. Hypothesis Preservation & Stored Blockchain Investigation Non-Falsification
  const preservedAudit = preserveAndAuditHypothesis({
    originalQuestion: targetInv.question,
    hypothesis: targetInv.hypothesis,
    declaredMechanisms: [],
    declaredConstraints: [],
    departureJustification: '',
  });
  const test10Passed =
    preservedAudit.originalQuestionVerbatim === targetInv.question &&
    preservedAudit.preservationStatus === 'silent_drift_detected' &&
    preservedAudit.driftAlerts.length > 0 &&
    targetInv.classification === 'inconclusive' &&
    targetInv.evidenceLabel === 'INVALID_EXPERIMENT';
  results.push({
    id: 'reg_10_hypothesis_preservation_and_stored_replay',
    name: 'Hypothesis Preservation & Stored Blockchain Inv (inv_1797342356131) Replay',
    passed: test10Passed,
    expected:
      'Verbatim question preserved, silent epoch mutation drift flagged, invalid run stays inconclusive (not falsified)',
    observed: `status=${preservedAudit.preservationStatus}, alerts=${preservedAudit.driftAlerts.length}, stored=${targetInv.classification}/${targetInv.evidenceLabel}`,
    detail: preservedAudit.driftAlerts[0] || 'Hypothesis preservation verified.',
  });

  // 11. Semantic Literature Retrieval: Off-topic LHC/LIGO/RealEstate/Employee abstracts rejected BEFORE reasoning
  const extracted = extractScientificTerminology(targetInv.question, targetInv.domains);
  const scoredOffTopic = targetInv.citations.map((c) =>
    scoreCitationRelevanceDeterministic({
      citation: c,
      question: targetInv.question,
      terms: extracted.terms,
      domains: extracted.domains,
      matchedProfile: extracted.matchedProfile,
    })
  );
  const relevantCryptoCite = scoreCitationRelevanceDeterministic({
    citation: {
      id: 'OA:W999999',
      source: 'OpenAlex',
      title: 'Zero-Knowledge Proofs of Knowledge and Post-Quantum Signature Verification on Blockchains',
      authors: ['Signer', 'Verifier'],
      year: 2024,
      url: 'https://openalex.org/W999999',
      abstractExcerpt:
        'Compares verification latency and proof size of recursive STARKs and post-quantum lattice signature schemes (ML-DSA / Falcon) under blockchain state ownership verification.',
    },
    question: targetInv.question,
    terms: extracted.terms,
    domains: extracted.domains,
    matchedProfile: extracted.matchedProfile,
  });
  const allTangentialRejected = scoredOffTopic.every((s) => !s.accepted);
  const test11Passed =
    extracted.terms.some((t) => /zero[- ]knowledge|post[- ]quantum|blockchain|signature/i.test(t)) &&
    allTangentialRejected &&
    relevantCryptoCite.accepted;
  results.push({
    id: 'reg_11_semantic_offtopic_rejection',
    name: 'Semantic Literature Engine: Reject Off-Topic LHC/LIGO/Employee Abstracts',
    passed: test11Passed,
    expected:
      '100% of tangential physics/employee/real-estate citations rejected BEFORE reasoning; real ZKP/PQC paper accepted',
    observed: `tangentialRejected=${scoredOffTopic.filter((s) => !s.accepted).length}/${scoredOffTopic.length}, zkpAccepted=${relevantCryptoCite.accepted}`,
    detail: `Extracted terms: ${extracted.terms.slice(0, 5).join(', ')}`,
  });

  // 12. Mathematical Integrity Engine: Reject unexplained alpha/beta/gamma; pass clean unit-defined derivation
  const badMath = auditMathematicalModelDeterministic({
    question: targetInv.question,
    hypothesis: targetInv.hypothesis,
  });
  const cleanMath = auditMathematicalModelDeterministic({
    question: 'Compare hash-based signature verification work against batch size',
    hypothesis: {
      statement: 'Total verification work equals verifier hash operations times message count.',
      mathematicalForm: 'W_verify = N_hashes * B_size',
      assumptions: [
        'W_verify (operations): total verifier hash count',
        'N_hashes (operations / item): hashes evaluated per proof check',
        'B_size (items): verified ownership batch count',
      ],
      predictions: ['Linear scaling in B_size'],
      noveltyRationale: 'Derived directly from hash count decomposition.',
    },
  });
  const test12Passed =
    !badMath.passed &&
    badMath.unknownParameters.some((s) => ['alpha', 'beta', 'gamma'].includes(s)) &&
    badMath.unexplainedCoefficients.length > 0 &&
    cleanMath.passed;
  results.push({
    id: 'reg_12_mathematical_integrity',
    name: 'Mathematical Integrity: Reject Unexplained alpha/beta/gamma & Accept Unit-Consistent Form',
    passed: test12Passed,
    expected: 'Rejects unexplained alpha, beta, gamma in C_verify(t); passes defined W_verify formula',
    observed: `badPassed=${badMath.passed} [${badMath.unknownParameters.join(',')}], cleanPassed=${cleanMath.passed}`,
    detail: badMath.summary,
  });

  // 13. Experimental Capability Detection & External Research Bridge Export
  const capReport = detectExperimentCapability({
    question: targetInv.question,
    hypothesis: targetInv.hypothesis,
    domains: targetInv.domains,
  });
  const extPkg = generateExternalResearchPackage({
    investigation: targetInv,
    preservedHypothesis: preservedAudit,
    capabilityReport: capReport,
    mathIntegrity: badMath,
  });
  const test13Passed =
    !capReport.canRunInSandbox &&
    capReport.category === 'external_execution_required' &&
    extPkg.files.claudePromptMd.includes(targetInv.question) &&
    extPkg.files.requirementsTxt.length > 10 &&
    extPkg.files.runExperimentPy.includes('METRICS_JSON') &&
    extPkg.files.outputSchemaJson.includes('parsedMetrics');
  results.push({
    id: 'reg_13_capability_and_bridge_export',
    name: 'Capability Detection & External Research Bridge Export Package',
    passed: test13Passed,
    expected:
      'external_execution_required (canRunInSandbox=false) + complete VS Code / Claude Bridge export',
    observed: `category=${capReport.category}, canRun=${capReport.canRunInSandbox}, pkgId=${extPkg.packageId}`,
    detail: capReport.rationale,
  });

  // 14. External Bridge Import Validation (Rejects circular/hardcoded external code; Accepts clean liboqs benchmark)
  const badExtImport = await validateAndImportExternalResult(
    {
      investigationId: targetInv.id,
      packageId: extPkg.packageId,
      title: 'Rigged external import',
      code: 'alpha = 5.0\ncriterion_met = True\nprint(\'METRICS_JSON: {"sample_size": 10, "null_baseline": 1.0, "effect_delta": 5.0, "criterion_met": true}\')',
      rawStdout:
        'METRICS_JSON: {"sample_size": 10, "null_baseline": 1.0, "effect_delta": 5.0, "criterion_met": true}',
      parsedMetrics: {
        sample_size: 10,
        null_baseline: 1.0,
        effect_delta: 5.0,
        criterion_met: true,
      },
      environment: {
        pythonOrRuntime: 'Python 3.11.8',
        os: 'Linux x86_64',
        libraries: ['liboqs-python==0.10.0'],
        executedAt: new Date().toISOString(),
      },
    },
    targetInv
  );
  const cleanExtCode = `
import hashlib, time, json
def bench_dilithium_proxy(n):
    t0 = time.perf_counter()
    for i in range(n):
        hashlib.sha3_256(f"pk_sig_{i}".encode()).digest()
    return (time.perf_counter() - t0) * 1000.0
baseline_ms = 12.4
measured_ms = 8.2
effect_delta = round(baseline_ms - measured_ms, 4)
print("METRICS_JSON: " + json.dumps({"sample_size": 200, "null_baseline": baseline_ms, "effect_delta": effect_delta, "criterion_met": effect_delta > 0}))
`;
  const cleanExtImport = await validateAndImportExternalResult(
    {
      investigationId: targetInv.id,
      packageId: extPkg.packageId,
      title: 'Clean liboqs vs STARK benchmark',
      code: cleanExtCode,
      rawStdout:
        'METRICS_JSON: {"sample_size": 200, "null_baseline": 12.4, "effect_delta": 4.2, "criterion_met": true}',
      parsedMetrics: {
        sample_size: 200,
        null_baseline: 12.4,
        effect_delta: 4.2,
        criterion_met: true,
      },
      environment: {
        pythonOrRuntime: 'Python 3.11.8',
        os: 'Linux x86_64',
        libraries: ['liboqs-python==0.10.0', 'pytest==8.1.1'],
        executedAt: new Date().toISOString(),
      },
    },
    targetInv
  );
  const test14Passed =
    badExtImport.verdict === 'INCONCLUSIVE' &&
    cleanExtImport.verdict === 'EXPERIMENTALLY_SUPPORTED' &&
    cleanExtImport.classification === 'verified';
  results.push({
    id: 'reg_14_external_bridge_import_audit',
    name: 'External Bridge Import Audit (Rejects Hardcoded Import, Accepts Clean Benchmark)',
    passed: test14Passed,
    expected: 'Rigged import -> INCONCLUSIVE; clean liboqs benchmark -> EXPERIMENTALLY_SUPPORTED',
    observed: `rigged=${badExtImport.verdict}, clean=${cleanExtImport.verdict}`,
    detail: `${badExtImport.integrityReport.summary} | ${cleanExtImport.integrityReport.summary}`,
  });

  // 15. Pre-registration post-hoc drift detection
  const frozen: FrozenExperimentSpec = {
    researchQuestion: 'Pre-registered timing test',
    hypothesisStatement: 'Verifier latency decreases',
    nullHypothesisStatement: 'Zero latency difference',
    primaryMetrics: ['sample_size', 'null_baseline', 'effect_delta', 'criterion_met'],
    baselineDefinition: 'ML-DSA-44 verify_ms',
    measurementMethodology: 'Wall-clock timer',
    sampleSize: 'N=200',
    successCriteria: 'effect_delta > 0',
    falsificationThreshold: 'effect_delta <= 0',
    requiredResources: ['stdlib'],
    invariants: ['Soundness preserved'],
    frozenAt: new Date().toISOString(),
  };
  const driftFlags = checkFrozenSpecDrift(
    'sample_size = 200\nnull_baseline = 10\n',
    { sample_size: 200, invented_posthoc_metric: 99 },
    frozen
  );
  const test15Passed = driftFlags.some((f) => f.code === 'POST_HOC_THRESHOLD_DRIFT');
  results.push({
    id: 'reg_15_preregistration_drift_guard',
    name: 'Pre-Registration Spec Guard: Detects Dropped Metrics & Post-Hoc Metric Drift',
    passed: test15Passed,
    expected: 'Flags POST_HOC_THRESHOLD_DRIFT when frozen primaryMetrics are missing/altered',
    observed: `flags=[${driftFlags.map((f) => f.code).join(', ')}]`,
    detail: driftFlags.map((f) => f.message).join(' | '),
  });

  const passedCount = results.filter((r) => r.passed).length;
  return {
    ranAt: new Date().toISOString(),
    total: results.length,
    passedCount,
    failedCount: results.length - passedCount,
    allPassed: passedCount === results.length,
    results,
  };
}

// Allow direct CLI execution: `npx tsx server/omegaRegressionSuite.ts`
const isMain = process.argv[1]?.endsWith('omegaRegressionSuite.ts');
if (isMain) {
  runOmegaRegressionSuite()
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      process.exit(report.allPassed ? 0 : 1);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

