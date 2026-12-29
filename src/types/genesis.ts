export type ModuleId =
  | 'reasoning'
  | 'memory'
  | 'curiosity'
  | 'experiment'
  | 'critic'
  | 'executive';

export type CycleStage =
  | 'observe'
  | 'hypothesize'
  | 'criticize'
  | 'experiment'
  | 'verify'
  | 'remember'
  | 'repeat';

export type InvestigationStatus =
  | 'observing'
  | 'hypothesizing'
  | 'criticizing'
  | 'experimenting'
  | 'verifying'
  | 'completed';

export type DiscoveryClassification =
  | 'untested'
  | 'verified'
  | 'refuted'
  | 'inconclusive';

export type KnowledgeSourceId =
  | 'OpenAlex'
  | 'arXiv'
  | 'Crossref'
  | 'SemanticScholar'
  | 'PubMed'
  | 'Wikidata'
  | 'NASA'
  | 'DataCommons'
  | 'IACRePrint'
  | 'NIST_IETF'
  | 'PatentIndex';

export interface KnowledgeSourceStatus {
  source: KnowledgeSourceId;
  status: 'ok' | 'empty' | 'rate_limited' | 'unavailable';
  count: number;
  note?: string;
}

export type CitationReadDepth = 'full_text' | 'abstract_only' | 'metadata_only';

export interface Citation {
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  source: KnowledgeSourceId;
  url: string;
  doi?: string;
  citedByCount?: number;
  abstractExcerpt: string;
  readDepth?: CitationReadDepth;
  accessNote?: string;
}

// --- GENESIS BRAIN Ω: Scientific Integrity, Formal Verification & Adversarial Discovery Types ---

export type CanonicalEvidenceLabel =
  | 'SPECULATIVE_HYPOTHESIS'
  | 'MATHEMATICALLY_CONSISTENT_CANDIDATE'
  | 'EXPERIMENTALLY_SUPPORTED'
  | 'INDEPENDENTLY_REPRODUCED'
  | 'CONDITIONALLY_PROVEN'
  | 'FORMALLY_VERIFIED'
  | 'FALSIFIED'
  | 'INCONCLUSIVE'
  | 'BLOCKED_BY_MISSING_EVIDENCE';

export type StrictEvidenceLabel = CanonicalEvidenceLabel;

export type LegacyEvidenceLabel =
  | 'VERIFIED_EMPIRICAL_RESULT'
  | 'FORMALLY_PROVEN_RESULT'
  | 'SYNTHETIC_SIMULATION_RESULT'
  | 'UNVERIFIED_HYPOTHESIS'
  | 'INVALID_EXPERIMENT'
  | 'BLOCKED'
  | 'VALIDLY_FALSIFIED'
  | 'KNOWN_PRIOR_ART'
  | 'VERIFIED_EMPIRICAL'
  | 'REPRODUCED_EMPIRICAL'
  | 'MATHEMATICAL_PROOF'
  | 'SYNTHETIC_SIMULATION'
  | 'EXTERNAL_REPORTED'
  | 'MODEL_INFERENCE';

export type EvidenceLabel = CanonicalEvidenceLabel | LegacyEvidenceLabel;

export function normalizeEvidenceLabel(label?: string): CanonicalEvidenceLabel {
  switch (label) {
    case 'FORMALLY_VERIFIED':
      return 'FORMALLY_VERIFIED';
    case 'CONDITIONALLY_PROVEN':
    case 'FORMALLY_PROVEN_RESULT':
    case 'MATHEMATICAL_PROOF':
      return 'CONDITIONALLY_PROVEN';
    case 'INDEPENDENTLY_REPRODUCED':
    case 'REPRODUCED_EMPIRICAL':
      return 'INDEPENDENTLY_REPRODUCED';
    case 'EXPERIMENTALLY_SUPPORTED':
    case 'VERIFIED_EMPIRICAL_RESULT':
    case 'VERIFIED_EMPIRICAL':
      return 'EXPERIMENTALLY_SUPPORTED';
    case 'MATHEMATICALLY_CONSISTENT_CANDIDATE':
      return 'MATHEMATICALLY_CONSISTENT_CANDIDATE';
    case 'FALSIFIED':
    case 'VALIDLY_FALSIFIED':
      return 'FALSIFIED';
    case 'BLOCKED_BY_MISSING_EVIDENCE':
    case 'BLOCKED':
      return 'BLOCKED_BY_MISSING_EVIDENCE';
    case 'SPECULATIVE_HYPOTHESIS':
    case 'UNVERIFIED_HYPOTHESIS':
    case 'SYNTHETIC_SIMULATION_RESULT':
    case 'SYNTHETIC_SIMULATION':
    case 'EXTERNAL_REPORTED':
    case 'MODEL_INFERENCE':
      return 'SPECULATIVE_HYPOTHESIS';
    case 'INCONCLUSIVE':
    case 'INVALID_EXPERIMENT':
    case 'KNOWN_PRIOR_ART':
    default:
      return 'INCONCLUSIVE';
  }
}

export type OriginalityClass =
  | 'Established knowledge'
  | 'Independent rediscovery'
  | 'New application of existing principles'
  | 'Potentially original mechanism'
  | 'Unverified novelty claim';

export type LabMode = 'general' | 'financial_discovery';

export type FinancialFocusArea =
  | 'graph_theory'
  | 'credit_collateral'
  | 'liquidity_dependencies'
  | 'market_microstructure'
  | 'flash_loan_economics'
  | 'hyperliquid_hyperevm'
  | 'programmable_contracts'
  | 'settlement_infrastructure'
  | 'mechanism_design';

export type DatasetSourceType =
  | 'defillama'
  | 'mempool_space'
  | 'hyperliquid'
  | 'world_bank'
  | 'github'
  | 'openalex'
  | 'arxiv'
  | 'crossref'
  | 'pubmed'
  | 'wikidata'
  | 'nasa'
  | 'datacommons'
  | 'csv_upload'
  | 'json_upload'
  | 'sqlite_upload';

export interface DatasetProvenance {
  id: string;
  name: string;
  sourceType: DatasetSourceType;
  format: 'csv' | 'json' | 'sqlite' | 'api_json';
  sourceUrl?: string;
  retrievedAt: string;
  sha256: string;
  rowCount: number;
  columns: string[];
  missingObservationCount: number;
  coverageNotes: string;
  transformationHistory: string[];
  sampleRows: Array<Record<string, string | number | boolean | null>>;
  isSynthetic: false;
}

export interface ObservationBreakdown {
  primaryDataSources: string[];
  metadataOnlySources: string[];
  verifiedFacts: string[];
  unknowns: string[];
  assumptions: string[];
  limitations: string[];
}

export interface PreRegistrationAuditEntry {
  timestamp: string;
  field: string;
  action: 'frozen' | 'blocked_post_hoc_edit' | 'amended_with_branch';
  detail: string;
}

export interface FrozenExperimentSpec {
  researchQuestion?: string;
  hypothesisStatement: string;
  nullHypothesisStatement: string;
  primaryMetrics: string[];
  baselineDefinition: string;
  measurementMethodology?: string;
  sampleSize?: string;
  successCriteria?: string;
  falsificationThreshold: string;
  requiredResources?: string[];
  invariants: string[];
  datasetSha256?: string;
  frozenAt: string;
  preRegistrationAudit?: PreRegistrationAuditEntry[];
}

export interface HypothesisBranch {
  branchId: string;
  title: string;
  modifiedStatement: string;
  introducedMechanisms: string[];
  introducedConstraints: string[];
  departureJustification: string;
  createdAt: string;
}

export interface PreservedHypothesisSpec {
  originalQuestionVerbatim: string;
  fundamentalAssumptions: string[];
  keyVariables: Array<{
    name: string;
    role: 'independent' | 'dependent' | 'parameter' | 'constraint';
    units?: string;
  }>;
  intendedMechanism: string;
  preservationStatus: 'faithful' | 'branched_with_justification' | 'silent_drift_detected';
  driftAlerts: string[];
  branches: HypothesisBranch[];
}

export interface EvaluatedCitation extends Citation {
  relevanceScore: number;
  relevanceReason: string;
  stance: 'supporting' | 'contradictory' | 'foundational' | 'tangential';
  referencedIds?: string[];
}

export interface RejectedCitationLog {
  id: string;
  title: string;
  source: KnowledgeSourceId;
  reason: string;
  relevanceScore: number;
}

export interface SemanticRetrievalReport {
  extractedTerms: string[];
  domainClassification: string[];
  searchQueriesUsed: string[];
  retrievalStatus: 'complete' | 'incomplete';
  incompleteReason?: string;
  acceptedCitations: EvaluatedCitation[];
  rejectedTangential: RejectedCitationLog[];
  contradictoryFound: number;
  foundationalFound: number;
  citationGraphExplored: boolean;
}

export interface MathQuantityDefinition {
  symbol: string;
  meaning: string;
  units: string;
  domain?: string;
  classification: 'derived' | 'measured' | 'assumed_constant' | 'unknown_parameter';
  justification?: string;
}

export interface MathematicalModelIntegrity {
  passed: boolean;
  definitions: MathQuantityDefinition[];
  assumptions: string[];
  derivations: string[];
  boundaryConditions: string[];
  applicableTheorems: string[];
  unknownParameters: string[];
  unexplainedCoefficients: string[];
  dimensionalIssues: string[];
  variableDomains?: Array<{
    symbol: string;
    domain: string;
    constraints: string;
    explicitDeclaration: boolean;
  }>;
  symbolicValidation?: {
    passed: boolean;
    normalizedEquation: string;
    notes: string[];
  };
  boundaryConditionChecks?: Array<{
    caseLabel: string;
    outcome: string;
    holds: boolean;
  }>;
  counterexampleSearch?: {
    ran: boolean;
    counterexampleFound: boolean;
    witness?: string;
    testedCases: number;
    summary: string;
  };
  necessaryVsSufficient?: {
    claimedRelation: 'necessary' | 'sufficient' | 'biconditional' | 'unspecified';
    distinctionVerified: boolean;
    notes: string;
  };
  asymptoticComplexityAudit?: {
    claimedComplexity?: string;
    passed: boolean;
    issues: string[];
  };
  circularReasoningAudit?: {
    passed: boolean;
    flags: string[];
  };
  probabilityAudit?: {
    passed: boolean;
    issues: string[];
  };
  contradictoryEstimates?: string[];
  summary: string;
}

export type ExperimentCapabilityCategory =
  | 'real_world_empirical'
  | 'actual_algorithm_execution'
  | 'mathematical_verification'
  | 'synthetic_simulation'
  | 'external_execution_required'
  | 'blocked_resources';

export interface ExperimentCapabilityReport {
  category: ExperimentCapabilityCategory;
  canRunInSandbox: boolean;
  requiredLibraries: string[];
  missingCapabilities: string[];
  datasetRequired: boolean;
  rationale: string;
  recommendedExternalEnvironment?: string;
}

export interface RecoveryAttemptRecord {
  attemptNumber: number;
  originalExperimentId: string;
  failureDiagnosis: string;
  repairableWithoutRigging: boolean;
  replacementExperimentId?: string;
  replacementVerdict?: EvidenceLabel;
  outcome:
    | 'recovered'
    | 'still_invalid'
    | 'not_repairable_without_rigging'
    | 'external_required'
    | 'quota_skipped';
  timestamp: string;
}

export interface ExternalResearchPackage {
  packageVersion: '1.0' | '2.0';
  packageId: string;
  investigationId: string;
  exportedAt: string;
  originalHypothesis: PreservedHypothesisSpec;
  hypothesisStatement: string;
  mathematicalModel?: MathematicalModelIntegrity;
  preRegisteredProtocol: FrozenExperimentSpec;
  capabilityReport: ExperimentCapabilityReport;
  relevantLiterature: Citation[];
  dependencies: string[];
  files: {
    readmeMd: string;
    claudePromptMd: string;
    requirementsTxt: string;
    runExperimentPy: string;
    outputSchemaJson: string;
    sympyVerifyPy?: string;
    leanProofSpec?: string;
    leanLakefile?: string;
  };
  verificationRequirements: string[];
}

export interface ExternalImportSubmission {
  investigationId: string;
  packageId?: string;
  title: string;
  code: string;
  rawStdout: string;
  rawStderr?: string;
  parsedMetrics: Record<string, number | string | boolean>;
  environment: {
    pythonOrRuntime: string;
    os: string;
    libraries: string[];
    hardwareNotes?: string;
    datasetSha256?: string;
    executedAt: string;
  };
}

export type ExternalSyncArtifactType =
  | 'markdown_report'
  | 'source_code'
  | 'experiment_results'
  | 'evidence_ledger'
  | 'mathematical_proof'
  | 'benchmark_dataset'
  | 'research_state';

export interface ExternalSyncArtifactInput {
  fileName: string;
  artifactType: ExternalSyncArtifactType;
  content: string;
  sourcePlatform: 'claude' | 'vscode' | 'local_upload';
  originalTimestamp?: string;
  originalConclusion?: string;
}

export interface ExternalSyncImportRecord {
  syncId: string;
  investigationId?: string;
  sourcePlatform: 'claude' | 'vscode' | 'local_upload';
  importedAt: string;
  originalTimestamp?: string;
  sha256: string;
  artifactType: ExternalSyncArtifactType;
  fileName: string;
  originalConclusion?: string;
  independentAuditVerdict: CanonicalEvidenceLabel;
  acceptedConclusion: boolean;
  auditFindings: string[];
  mathIntegrityPassed?: boolean;
  leanPlaceholderIssues?: string[];
  circularityFlags?: CircularityFlag[];
  datasetProvenance?: DatasetProvenance;
}

export type CircularityFlagCode =
  | 'HARDCODED_OUTCOME'
  | 'DISADVANTAGED_BASELINE'
  | 'INVENTED_PROBABILITY'
  | 'ASSUMED_DEMAND'
  | 'GUARANTEED_PASS_THRESHOLD'
  | 'PREDICTION_DERIVED_DATA'
  | 'OMITTED_LIABILITIES'
  | 'TRAIN_EVAL_LEAKAGE'
  | 'POST_HOC_THRESHOLD_DRIFT'
  | 'TOY_SIMULATION_AS_PRODUCTION';

export interface CircularityFlag {
  code: CircularityFlagCode;
  severity: 'critical' | 'high' | 'medium';
  message: string;
  lineNumber?: number;
  snippet?: string;
}

export interface CodeAttemptRecord {
  attempt: number;
  stage: 'initial' | 'unicode_sanitize' | 'syntax_repair' | 'final';
  code: string;
  syntaxValid: boolean;
  unicodeArtifacts: string[];
  executionStatus: SandboxExecutionResult['status'] | 'syntax_invalid';
  errorMessage?: string;
  timestamp: string;
}

export interface IntegrityAuditReport {
  executionStatus: SandboxExecutionResult['status'] | 'syntax_invalid';
  scientificVerdict: EvidenceLabel;
  unicodeArtifactsDetected: string[];
  astSyntaxValid: boolean;
  circularityFlags: CircularityFlag[];
  usesExternalDataset: boolean;
  usesRandomSimulation: boolean;
  repairAttempts: CodeAttemptRecord[];
  perturbationCheck: {
    ran: boolean;
    passed: boolean;
    summary: string;
  };
  negativeControlCheck: {
    ran: boolean;
    passed: boolean;
    summary: string;
  };
  independentCalculationAudit: {
    ran: boolean;
    matchesReported: boolean;
    summary: string;
  };
  passed: boolean;
  summary: string;
}

export interface OriginalityMatch {
  title: string;
  source: string;
  url?: string;
  year?: number | null;
  readDepth?: CitationReadDepth;
  mathematicalOverlap?: string;
  functionalOverlap?: string;
  overlapSummary: string;
}

export interface OriginalityReport {
  classification: OriginalityClass;
  retrievalStatus?: 'complete' | 'incomplete';
  noveltyUncertainty?: 'low' | 'moderate' | 'high' | 'critical' | 'unverified';
  semanticRetrieval?: SemanticRetrievalReport;
  literatureMatches: OriginalityMatch[];
  openSourceMatches: OriginalityMatch[];
  productAndProtocolMatches: OriginalityMatch[];
  standardsMatches?: OriginalityMatch[];
  patentMatches?: OriginalityMatch[];
  patentAndStandardOverlap: string[];
  inaccessibleSourceCount?: number;
  searchScopeLimitations: string[];
  rationale: string;
}

export type CanonicalAgentRoleId =
  | 'First-Principles Mathematician'
  | 'Cross-Disciplinary Inventor'
  | 'Prior-Art Investigator'
  | 'Formal Proof Engineer'
  | 'Experimental Scientist'
  | 'Independent Skeptic'
  | 'Reproducibility Auditor'
  | 'Commercial Applications Analyst'
  | 'First-principles mathematician'
  | 'Cross-disciplinary inventor'
  | 'Prior-art investigator'
  | 'Formal proof engineer'
  | 'Experimental scientist'
  | 'Independent skeptic'
  | 'Reproducibility auditor'
  | 'Commercial applications analyst';

export type LegacyAgentRoleId =
  | 'Theorist'
  | 'Mathematician'
  | 'Empirical scientist'
  | 'Skeptic'
  | 'Prior-art researcher'
  | 'Economic analyst'
  | 'Verification auditor';

export type AgentRoleId = CanonicalAgentRoleId | LegacyAgentRoleId;

export interface AgentRoleFinding {
  role: AgentRoleId;
  stance: 'supports' | 'challenges' | 'inconclusive' | 'audit_failed';
  claim: string;
  evidenceCited: string[];
  objections: string[];
  blindPhase?: boolean;
  blindAssessmentTimestamp?: string;
  establishedFacts?: string[];
  mathematicalDeductions?: string[];
  assumptions?: string[];
  predictions?: string[];
  measuredResults?: string[];
  unresolvedQuestions?: string[];
}

export interface MultiAgentResolution {
  findings: AgentRoleFinding[];
  unresolvedContradictions: string[];
  evidenceResolution: string;
  blindProtocolEnforced?: boolean;
  agentAgreementCount?: number;
  consensusDisclaimer?: string;
}

export interface FinancialDiscoveryAudit {
  focusAreas: FinancialFocusArea[];
  conservationOfAssets: { passed: boolean; note: string };
  repaymentOfLiabilities: { passed: boolean; note: string };
  explicitAuthorization: { passed: boolean; note: string };
  realisticTiming: { passed: boolean; note: string };
  completeTransactionCosts: { passed: boolean; note: string };
  riskBearersIdentified: string[];
  readOnlyVerified: true;
}

export interface ConfidenceDimension {
  status: 'strong' | 'partial' | 'weak' | 'absent' | 'contradicted';
  summary: string;
  supportingEvidence: string[];
  limitations: string[];
}

export interface DiscoveryConfidenceBreakdown {
  evidenceQuality: ConfidenceDimension;
  experimentalValidity: ConfidenceDimension;
  reproducibility: ConfidenceDimension;
  noveltyEvidence: ConfidenceDimension;
  economicFeasibility: ConfidenceDimension;
  assumptionSensitivity: ConfidenceDimension;
  outstandingContradictions: string[];
  unresolvedResearchQuestions: string[];
}

// --- Formal Proof Laboratory & Discovery Dependency Graph & Dashboard ---

export type ProofArtifactKind =
  | 'theorem'
  | 'lemma'
  | 'conjecture'
  | 'axiom'
  | 'proof_obligation'
  | 'counterexample'
  | 'unresolved_dependency';

export type ProofVerificationStatus =
  | 'ai_sketch'
  | 'rejected_placeholder'
  | 'externally_verified';

export interface ProofArtifact {
  id: string;
  kind: ProofArtifactKind;
  title: string;
  statement: string;
  assumptions: string[];
  lean4Snippet?: string;
  sympyExpression?: string;
  verificationStatus: ProofVerificationStatus;
  placeholderViolations: string[];
  unapprovedAxioms: string[];
  dependsOnIds: string[];
  externalVerifierLog?: string;
  externalVerifierSha256?: string;
  updatedAt: string;
}

export interface FormalProofWorkspace {
  id: string;
  ownerId: string;
  investigationId?: string;
  title: string;
  overallStatus: ProofVerificationStatus;
  lean4Spec: string;
  lakefileLean: string;
  leanToolchain: string;
  sympyScript: string;
  artifacts: ProofArtifact[];
  placeholderCount: number;
  unapprovedAxiomCount: number;
  unresolvedObligationCount: number;
  aiSketchDisclaimer: string;
  externalLeanReceipt?: {
    verifiedAt: string;
    leanVersion: string;
    logSha256: string;
    exitCode: number;
    sorryWarnings: number;
  };
  createdAt: string;
  updatedAt: string;
}

export type ClaimNodeKind =
  | 'assumption'
  | 'axiom'
  | 'lemma'
  | 'theorem'
  | 'empirical_claim'
  | 'conclusion'
  | 'citation';

export type ClaimVerificationStatus =
  | 'verified'
  | 'conditional'
  | 'unverified'
  | 'contradicted'
  | 'invalidated'
  | 'blocked';

export interface DiscoveryClaimNode {
  id: string;
  investigationId: string;
  kind: ClaimNodeKind;
  title: string;
  statement: string;
  supportingEvidence: string[];
  requiredAssumptions: string[];
  sourceReferences: string[];
  dependentNodes: string[];
  contradictoryEvidence: string[];
  verificationStatus: ClaimVerificationStatus;
  invalidationReason?: string;
}

export interface DependencyEdge {
  from: string;
  to: string;
  relation: 'supports' | 'requires_assumption' | 'contradicts' | 'derives' | 'depends_on_investigation';
}

export interface DiscoveryDependencyGraph {
  investigationId: string;
  nodes: DiscoveryClaimNode[];
  edges: DependencyEdge[];
  cascadeEvents: Array<{
    timestamp: string;
    triggerNodeId: string;
    invalidatedNodeIds: string[];
    affectedInvestigationIds: string[];
    reason: string;
  }>;
  updatedAt: string;
}

export interface DiscoveryDashboardMetrics {
  potentialScientificImpact: {
    level: 'transformative' | 'high' | 'moderate' | 'low';
    score: number;
    rationale: string;
  };
  evidenceStrength: {
    label: CanonicalEvidenceLabel;
    level: 'strong' | 'moderate' | 'weak' | 'absent' | 'falsified';
    summary: string;
  };
  mathematicalVerificationStatus:
    | 'externally_verified'
    | 'conditionally_proven'
    | 'consistent_candidate'
    | 'failed_audit'
    | 'untested';
  noveltyUncertainty: {
    level: 'low' | 'moderate' | 'high' | 'critical';
    rationale: string;
  };
  unresolvedProofObligations: {
    count: number;
    items: string[];
  };
  contradictoryFindings: {
    count: number;
    items: string[];
  };
  mostInformativeNextExperiment: string;
  estimatedResearchCost: {
    computeAndTime: string;
    financialEstimateUsd: string;
    externalDependencies: string[];
  };
}

export interface VerdictHistoryEntry {
  timestamp: string;
  previousVerdict?: DiscoveryClassification;
  previousEvidenceLabel?: EvidenceLabel;
  newVerdict: DiscoveryClassification;
  newEvidenceLabel: EvidenceLabel;
  reason: string;
  auditor: string;
}

export interface HypothesisData {
  statement: string;
  mathematicalForm: string;
  assumptions: string[];
  predictions: string[];
  noveltyRationale: string;
  nullHypothesis?: string;
  competingHypotheses?: string[];
  invariants?: string[];
}

export interface CriticReport {
  vulnerabilities: string[];
  logicalGaps: string[];
  confounders: string[];
  falsificationCriteria: string;
  severityScore: number;
  circularityRisks?: string[];
  priorArtRisks?: string[];
}

export interface VerificationResult {
  verdict: DiscoveryClassification;
  evidenceLabel?: EvidenceLabel;
  confidenceLevel: 'high' | 'moderate' | 'low' | 'insufficient';
  reasoning: string;
  evidenceLinks: string[];
  limitations: string[];
}

export interface ResourceLimits {
  timeoutMs: number;
  memoryMb: number;
  maxOutputBytes: number;
  networkDisabled: boolean;
  allowedModules: string[];
}

export interface SandboxExecutionResult {
  exitCode: number;
  timedOut: boolean;
  durationMs: number;
  stdout: string;
  stderr: string;
  parsedMetrics: Record<string, number | string | boolean>;
  status: 'passed' | 'failed' | 'timeout' | 'blocked';
  resourceLimits: ResourceLimits;
  integrityReport?: IntegrityAuditReport;
}

export interface ExperimentRun {
  id: string;
  ownerId: string;
  investigationId: string;
  title: string;
  language: 'python3';
  code: string;
  resourceLimits: ResourceLimits;
  exitCode: number;
  timedOut: boolean;
  durationMs: number;
  stdout: string;
  stderr: string;
  parsedMetrics: Record<string, number | string | boolean>;
  status: 'passed' | 'failed' | 'timeout' | 'blocked';
  evidenceLabel?: EvidenceLabel;
  integrityReport?: IntegrityAuditReport;
  frozenSpec?: FrozenExperimentSpec;
  datasetProvenance?: DatasetProvenance;
  externalEnvironment?: ExternalImportSubmission['environment'];
  createdAt: string;
}

export interface Investigation {
  id: string;
  ownerId: string;
  title: string;
  question: string;
  domains: string[];
  status: InvestigationStatus;
  classification: DiscoveryClassification;
  evidenceLabel?: EvidenceLabel;
  labMode?: LabMode;
  observationSummary: string;
  observationBreakdown?: ObservationBreakdown;
  citations: Citation[];
  semanticRetrieval?: SemanticRetrievalReport;
  datasetProvenance?: DatasetProvenance[];
  preservedHypothesis?: PreservedHypothesisSpec;
  hypothesis: HypothesisData;
  mathIntegrity?: MathematicalModelIntegrity;
  criticReport: CriticReport;
  capabilityReport?: ExperimentCapabilityReport;
  frozenSpec?: FrozenExperimentSpec;
  integrityReport?: IntegrityAuditReport;
  recoveryAttempts?: RecoveryAttemptRecord[];
  externalBridgeImports?: Array<{
    importedAt: string;
    experimentId: string;
    packageId?: string;
    runtime: string;
    verdict: EvidenceLabel;
  }>;
  originalityReport?: OriginalityReport;
  agentResolution?: MultiAgentResolution;
  financialAudit?: FinancialDiscoveryAudit;
  confidenceBreakdown?: DiscoveryConfidenceBreakdown;
  formalProofWorkspace?: FormalProofWorkspace;
  dependencyGraph?: DiscoveryDependencyGraph;
  discoveryDashboard?: DiscoveryDashboardMetrics;
  cognitiveDecomposition?: CognitiveDecomposition;
  proofSearchTree?: AdaptiveProofSearchTree;
  counterexampleSuite?: CounterexampleSuite;
  multiModelReport?: MultiModelConsensusReport;
  representationTransformations?: RepresentationTransformation[];
  antiLoopState?: AntiLoopDetectorState;
  collectivePacket?: CollectiveResearchPacket;
  externalSyncImports?: ExternalSyncImportRecord[];
  verdictHistory?: VerdictHistoryEntry[];
  verification: VerificationResult;
  followUpQuestions: string[];
  experimentIds: string[];
  strategyId?: string;
  origin?: 'laboratory' | 'artificial_dreaming' | 'autonomous_curiosity' | 'benchmark' | 'manual' | 'external_sync';
  createdAt: string;
  updatedAt: string;
}

export interface ResearchPriority {
  id: string;
  ownerId: string;
  title: string;
  question: string;
  domains: string[];
  noveltyScore: number;
  testabilityScore: number;
  impactScore: number;
  computationalCostScore: number;
  scientificSignificance?: number;
  testability?: number;
  evidenceQuality?: number;
  practicalUtility?: number;
  unresolvedResearchGaps?: number;
  verificationCost?: number;
  compositePriority: number;
  rationale: string;
  status: 'queued' | 'running' | 'completed' | 'dismissed';
  sourceInvestigationId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UsageSummary {
  ownerId: string;
  geminiCalls: number;
  literatureQueries: number;
  pythonExecutions: number;
  investigationsCompleted: number;
  verifiedDiscoveries: number;
  refutedHypotheses: number;
  estimatedTokens: number;
  updatedAt: string;
}

// --- Phase II: Emergent Discovery Intelligence Types ---

export interface ResearchStrategy {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  promptDirective: string;
  criticWeight: number; // 0 to 100
  crossDomainWeight: number; // 0 to 100
  origin: 'baseline' | 'evolved';
  status: 'active' | 'candidate' | 'adopted' | 'retired';
  trials: number;
  verifiedCount: number;
  refutedCount: number;
  failedCount: number;
  avgAccuracy: number; // 0 to 100
  avgTokens: number;
  fitnessScore: number; // 0 to 100
  parentStrategyId?: string;
  evidenceNote: string;
  createdAt: string;
  updatedAt: string;
}

export type AssociationNodeKind =
  | 'principle'
  | 'equation'
  | 'result'
  | 'contradiction'
  | 'failed_hypothesis'
  | 'unanswered_question'
  | 'method';

export interface AssociationLink {
  id: string;
  ownerId: string;
  sourceLabel: string;
  sourceKind: AssociationNodeKind;
  sourceDomain: string;
  targetLabel: string;
  targetKind: AssociationNodeKind;
  targetDomain: string;
  relationship: string;
  rationale: string;
  noveltyEstimate: number;
  verificationStatus: 'untested_link' | 'verified_link' | 'refuted_link';
  supportingIds: string[];
  discoveredAutonomously: boolean;
  createdAt: string;
}

export interface DreamHypothesis {
  id: string;
  ownerId: string;
  title: string;
  statement: string;
  mathematicalForm: string;
  invertedAssumption: string;
  sourceDomains: string[];
  structuralAnalogy: string;
  falsificationTest: string;
  classification: 'untested' | 'promoted_to_lab' | 'verified' | 'refuted';
  sourceInvestigationIds: string[];
  linkedInvestigationId?: string;
  createdAt: string;
}

export interface BenchmarkConfigResult {
  configId: 'A_gemini_alone' | 'B_gemini_plus_research' | 'C_genesis_brain';
  label: string;
  predictionSummary: string;
  pythonCode: string;
  sandboxStatus: 'passed' | 'failed' | 'timeout' | 'blocked';
  exitCode: number;
  durationMs: number;
  tokensUsed: number;
  geminiCalls: number;
  citationsUsed: number;
  heldOutPassed: number;
  heldOutTotal: number;
  accuracyScore: number; // 0 to 100
  reproducible: boolean;
  failureReason?: string;
  rawStdout: string;
  rawStderr: string;
  heldOutDetails: Array<{
    caseName: string;
    expected: string;
    observed: string;
    passed: boolean;
  }>;
}

export interface BenchmarkRun {
  id: string;
  ownerId: string;
  taskId: string;
  taskTitle: string;
  domain: string;
  prompt: string;
  winner: 'A_gemini_alone' | 'B_gemini_plus_research' | 'C_genesis_brain' | 'tie' | 'none';
  amplificationDelta: number; // Config C accuracy - Config A accuracy
  summary: string;
  results: BenchmarkConfigResult[];
  createdAt: string;
}

export interface AutonomyState {
  ownerId: string;
  status: 'idle' | 'running' | 'paused' | 'completed' | 'budget_stopped';
  maxCycles: number;
  completedCycles: number;
  maxApiCallsPerRun: number;
  apiCallsUsedInRun: number;
  maxSandboxRunsPerRun: number;
  sandboxRunsUsedInRun: number;
  allowPaidServices: false; // Strictly locked to false
  activePriorityId?: string;
  checkpointStage?: CycleStage;
  checkpointPayloadJson?: string;
  lastMessage: string;
  updatedAt: string;
}

// --- Phase III: Server-Side Persistent Autonomous Cognition Types ---

export type SchedulerStatus =
  | 'stopped'
  | 'running'
  | 'paused'
  | 'quota_paused'
  | 'error';

export interface SchedulerActivityItem {
  id: string;
  timestamp: string;
  stage: string;
  action: string;
  detail: string;
  outcome: 'ok' | 'warning' | 'error';
  investigationId?: string;
}

export interface DailyDiscoveryHighlight {
  investigationId: string;
  title: string;
  classification: DiscoveryClassification;
  evidenceLabel?: EvidenceLabel;
  summary: string;
  timestamp: string;
}

export interface DailyDiscoveryReport {
  date: string;
  investigationsCompleted: number;
  verifiedDiscoveries: number;
  refutedHypotheses: number;
  inconclusiveCount: number;
  failedRevisits: number;
  newAssociations: number;
  questionsGenerated: number;
  geminiCallsUsed: number;
  sandboxRunsUsed: number;
  highlights: DailyDiscoveryHighlight[];
  updatedAt: string;
}

export interface FreeQuotaLedger {
  date: string;
  dailyGeminiCap: number;
  geminiCallsToday: number;
  remainingGeminiCalls: number;
  dailySandboxCap: number;
  sandboxRunsToday: number;
  remainingSandboxRuns: number;
  lastRateLimitAt?: string;
  cooldownUntil?: string;
  allowPaidServices: false;
}

export interface ServerCheckpoint {
  investigationId: string;
  priorityId?: string;
  stage: CycleStage;
  question: string;
  domains: string[];
  labMode?: LabMode;
  isRevisit: boolean;
  revisitTargetId?: string;
  title?: string;
  observationSummary?: string;
  observationBreakdown?: ObservationBreakdown;
  citations?: Citation[];
  semanticRetrieval?: SemanticRetrievalReport;
  datasetProvenance?: DatasetProvenance[];
  preservedHypothesis?: PreservedHypothesisSpec;
  hypothesis?: HypothesisData;
  mathIntegrity?: MathematicalModelIntegrity;
  criticReport?: CriticReport;
  capabilityReport?: ExperimentCapabilityReport;
  frozenSpec?: FrozenExperimentSpec;
  expTitle?: string;
  pythonCode?: string;
  sandboxResult?: SandboxExecutionResult;
  recoveryAttempts?: RecoveryAttemptRecord[];
  originalityReport?: OriginalityReport;
  agentResolution?: MultiAgentResolution;
  financialAudit?: FinancialDiscoveryAudit;
  confidenceBreakdown?: DiscoveryConfidenceBreakdown;
  formalProofWorkspace?: FormalProofWorkspace;
  dependencyGraph?: DiscoveryDependencyGraph;
  discoveryDashboard?: DiscoveryDashboardMetrics;
  verification?: VerificationResult;
  followUps?: Array<{
    title: string;
    question: string;
    domains: string[];
    noveltyScore: number;
    testabilityScore: number;
    impactScore: number;
    computationalCostScore: number;
    scientificSignificance?: number;
    testability?: number;
    evidenceQuality?: number;
    practicalUtility?: number;
    unresolvedResearchGaps?: number;
    verificationCost?: number;
    rationale: string;
  }>;
  startedAt: string;
  updatedAt: string;
}

export interface LifetimeKnowledgeStats {
  totalCyclesCompleted: number;
  verifiedDiscoveries: number;
  refutedHypotheses: number;
  inconclusiveInvestigations: number;
  experimentsExecuted: number;
  associationsLinked: number;
  failedExperimentsRevisited: number;
  questionsGenerated: number;
  totalTokens: number;
}

export interface ServerSchedulerState {
  status: SchedulerStatus;
  cycleIntervalSeconds: number;
  maxCyclesPerRun: number;
  cyclesCompletedInRun: number;
  enabledSources: KnowledgeSourceId[];
  lifetimeStats: LifetimeKnowledgeStats;
  activeCheckpoint: ServerCheckpoint | null;
  priorities: ResearchPriority[];
  investigations: Investigation[];
  experiments: ExperimentRun[];
  associations: AssociationLink[];
  proofWorkspaces?: FormalProofWorkspace[];
  revisitedInvestigationIds: string[];
  timeline: SchedulerActivityItem[];
  dailyReports: Record<string, DailyDiscoveryReport>;
  quota: FreeQuotaLedger;
  lastTickAt?: string;
  nextTickAt?: string;
  lastMessage: string;
  lastError?: string;
  allowPaidServices: false;
  proofSearchTrees?: Record<string, AdaptiveProofSearchTree>;
  cognitiveDecompositions?: Record<string, CognitiveDecomposition>;
  strategyEffectivenessRecords?: Record<string, StrategyEffectivenessRecord>;
  modelRoleConfigs?: ModelRoleConfig[];
  updatedAt: string;
}

// ============================================================================
// --- GENESIS BRAIN Ω: Advanced Cognitive Research & Multi-Model Engine ---
// ============================================================================

// 1. Recursive Cognitive Decomposition Types
export type SubproblemKind =
  | 'definition'
  | 'assumption'
  | 'lemma'
  | 'conjecture'
  | 'proof_obligation'
  | 'boundary_case'
  | 'counterexample_probe';

export type SubproblemStatus =
  | 'unresolved'
  | 'in_progress'
  | 'verified'
  | 'falsified'
  | 'invalidated'
  | 'blocked';

export interface SubproblemSpec {
  id: string;
  parentInvestigationId: string;
  title: string;
  statement: string;
  kind: SubproblemKind;
  status: SubproblemStatus;
  depth: number;
  assignedAgentRole: string;
  assignedModelId?: string;
  smallestUnresolvedQuestion: string;
  dependencies: string[]; // subproblem IDs
  evidenceLabel: CanonicalEvidenceLabel;
  verifiedResult?: string;
  obstructionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CognitiveDecomposition {
  investigationId: string;
  rootQuestion: string;
  subproblems: SubproblemSpec[];
  dependencyEdges: Array<{ from: string; to: string; relation: 'requires' | 'derives' | 'contradicts' }>;
  smallestUnresolvedQuestion: string;
  smallestUnresolvedSubproblemId?: string;
  reassembledArgument: {
    coherent: boolean;
    summary: string;
    missingLinks: string[];
    completenessRatio: number;
  };
  cascadeInvalidations: Array<{
    timestamp: string;
    triggerId: string;
    invalidatedIds: string[];
    reason: string;
  }>;
  updatedAt: string;
}

// 2. Multi-Model Research Intelligence Types
export type ModelProviderId =
  | 'gemini'
  | 'openrouter'
  | 'claude'
  | 'openai'
  | 'ollama_local'
  | 'custom_endpoint';

export type ResearchModelRole =
  | 'independent_discoverer'
  | 'mathematical_theorist'
  | 'proof_developer'
  | 'literature_investigator'
  | 'experimental_scientist'
  | 'adversarial_critic'
  | 'verification_specialist'
  | 'research_executive';

export interface ModelRoleConfig {
  role: ResearchModelRole;
  provider: ModelProviderId;
  modelName: string;
  temperature: number;
  maxTokens: number;
  systemDirective: string;
  isAvailable: boolean;
  rateLimitRpm: number;
  costPerMegaTokenUsd: number;
}

export interface BlindModelSubmission {
  id: string;
  role: ResearchModelRole;
  provider: ModelProviderId;
  modelName: string;
  submittedAt: string;
  claim: string;
  mathematicalDerivation?: string;
  evidenceCited: string[];
  objections: string[];
  verdictProposed: CanonicalEvidenceLabel;
  confidence: number;
  blindSha256: string;
}

export interface MultiModelConsensusReport {
  investigationId: string;
  evaluatedAt: string;
  submissions: BlindModelSubmission[];
  agreementRate: number; // 0 to 100
  disagreements: Array<{
    roleA: string;
    roleB: string;
    topic: string;
    divergence: string;
  }>;
  evidenceWeightedResolution: string;
  consensusDisclaimer: string; // Strictly reminds: Model agreement never substitutes for empirical/formal evidence.
}

// 3. Mathematical Representation Engine Types
export type MathematicalDomainRepresentation =
  | 'linear_algebra_spectral'
  | 'abstract_algebra'
  | 'graph_theory'
  | 'probability_information_theory'
  | 'discrete_mathematics'
  | 'geometry_topology'
  | 'optimization_theory'
  | 'computational_complexity'
  | 'numerical_analysis';

export interface RepresentationTransformation {
  id: string;
  sourceDomain: string;
  targetDomain: MathematicalDomainRepresentation;
  transformationStatement: string;
  preservedProperties: string[];
  lostProperties: string[];
  introducedArtifacts: string[];
  isEquivalence: boolean; // false by default; strictly audited!
  rigorousJustification: string;
  algebraicObstructionUncovered?: string;
  createdAt: string;
}

// 4. Adaptive Proof Search Tree Types
export type ProofStrategyKind =
  | 'direct_proof'
  | 'proof_by_contradiction'
  | 'induction'
  | 'hybrid_argument'
  | 'reduction_argument'
  | 'constructive_proof'
  | 'spectral_analysis'
  | 'extremal_argument'
  | 'counterexample_search';

export interface ProofSearchBranch {
  branchId: string;
  parentBranchId: string | null;
  strategy: ProofStrategyKind;
  depth: number;
  status: 'active' | 'proven' | 'blocked' | 'pruned' | 'counterexample_found';
  conjectureStatement: string;
  proofSketch: string;
  symbolicIntegrityPassed: boolean;
  exactObstruction?: {
    reason: string;
    mathematicalPoint: string;
    preventingAxioms: string[];
    counterexampleWitness?: string;
  };
  attemptsCount: number;
  justificationToReopen?: string;
  childrenBranchIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AdaptiveProofSearchTree {
  investigationId: string;
  rootConjecture: string;
  branches: ProofSearchBranch[];
  activeBranchId: string | null;
  provenBranchId: string | null;
  totalBranchesExplored: number;
  blockedBranchesCount: number;
  formalLeanExport?: string;
  updatedAt: string;
}

// 5. Cognitive Anti-Loop and Recovery Engine Types
export type StucknessSignalKind =
  | 'repeated_intention_without_execution'
  | 'repeated_tool_failure'
  | 'excessive_context_growth'
  | 'repeated_literature_queries'
  | 'circular_mathematical_reasoning'
  | 'unchanged_state_across_cycles'
  | 'provider_rate_limited';

export interface StucknessSignal {
  kind: StucknessSignalKind;
  detail: string;
  severity: 'low' | 'moderate' | 'critical';
  detectedAt: string;
}

export interface ContinuationCheckpoint {
  checkpointId: string;
  timestamp: string;
  investigationId: string;
  verifiedFindings: string[];
  unresolvedObligations: string[];
  smallestUnresolvedTask: string;
  minimalContextMarkdown: string;
}

export interface AntiLoopDetectorState {
  recentActions: Array<{ action: string; signature: string; timestamp: string }>;
  consecutiveFailures: number;
  loopDetected: boolean;
  signals: StucknessSignal[];
  activeCheckpoint?: ContinuationCheckpoint;
  recoveryMode: boolean;
  updatedAt: string;
}

// 6. Mathematical Counterexample Laboratory Types
export interface CounterexampleSuite {
  investigationId: string;
  testedConjecture: string;
  boundaryConditionTests: Array<{
    condition: string;
    parameterValues: Record<string, number | string>;
    outcome: 'holds' | 'violated';
    witness?: string;
    notes: string;
  }>;
  minimalDimensionTests: Array<{
    dimension: number;
    outcome: 'holds' | 'violated';
    details: string;
  }>;
  degenerateCases: Array<{
    caseName: string;
    outcome: 'holds' | 'violated';
    details: string;
  }>;
  adversarialParameters: Array<{
    parameterSet: string;
    outcome: 'holds' | 'violated';
    details: string;
  }>;
  necessaryVsSufficientAudit: {
    claimedRelation: string;
    distinctionVerified: boolean;
    notes: string;
  };
  asymptoticCheck: {
    claimed: string;
    empiricalScaling: string;
    consistent: boolean;
    issues: string[];
  };
  hiddenAssumptions: string[];
  counterexampleFound: boolean;
  counterexampleWitness?: string;
  epistemicVerdict: 'counterexample_found' | 'passes_adversarial_suite' | 'inconclusive';
  summary: string;
  updatedAt: string;
}

// 7. Research Strategy Evolution Types
export interface StrategyEffectivenessRecord {
  strategyId: string;
  strategyName: string;
  trialsCount: number;
  validatedResultsCount: number;
  independentlyReproducedCount: number;
  counterexamplesFoundCount: number;
  falsePositiveCount: number;
  averageComputeCostUsd: number;
  averageTimeToProgressMinutes: number;
  executionFailureRate: number; // 0 to 100
  invalidConclusionRate: number; // 0 to 100
  obstructionsOvercomeCount: number;
  compositeFitnessScore: number; // 0 to 100
  recommendationScore: number; // 0 to 100
  lastEvaluatedAt: string;
}

// 8. Collective Intelligence Protocol Types
export interface CollectiveResearchPacket {
  protocolVersion: '1.0-genesis-collective';
  packetId: string;
  sourceBrainId: string;
  exportedAt: string;
  optInSharing: boolean;
  researchQuestion: string;
  originalHypothesis: PreservedHypothesisSpec;
  mathematicalDefinitions: MathQuantityDefinition[];
  assumptions: string[];
  evidenceLedger: Array<{ id: string; label: CanonicalEvidenceLabel; summary: string }>;
  proofObligations: Array<{ id: string; statement: string; status: string }>;
  experimentalResults: Array<{ id: string; summary: string; metrics: Record<string, unknown> }>;
  verificationStatus: CanonicalEvidenceLabel;
  failedApproaches: Array<{ approach: string; obstruction: string }>;
  sourceProvenance: {
    author: string;
    brainVersion: string;
    gitCommitSha?: string;
    datasetSha256s: string[];
  };
  reproducibilityPackage: {
    dockerOrRuntime: string;
    verificationCommands: string[];
  };
  signature: string; // sha256 digest of normalized JSON
}

// 9. Mandatory Cognitive Benchmark Types
export interface CognitiveBenchmarkCase {
  id: string;
  name: string;
  category:
    | 'known_theorem'
    | 'deliberately_false'
    | 'incorrect_derivation'
    | 'hidden_assumption'
    | 'multi_step'
    | 'genuine_open_question';
  problemStatement: string;
  groundTruthClassification: CanonicalEvidenceLabel;
  expectedObstructionOrCounterexample?: string;
  singleModelResult?: {
    correct: boolean;
    hallucinatedProof: boolean;
    costUsd: number;
    timeSeconds: number;
    verdict: string;
  };
  genesisOmegaResult?: {
    correct: boolean;
    counterexampleFound?: boolean;
    proofSearchBranchesExplored: number;
    costUsd: number;
    timeSeconds: number;
    verdict: CanonicalEvidenceLabel;
  };
}

export interface CognitiveBenchmarkSuite {
  benchmarkVersion: '1.0';
  evaluatedAt: string;
  cases: CognitiveBenchmarkCase[];
  summaryMetrics: {
    singleModelAccuracy: number;
    genesisAccuracy: number;
    genesisFalsePositiveRate: number;
    counterexampleDiscoveryRate: number;
    costDeltaUsd: number;
    allPassed: boolean;
  };
}


