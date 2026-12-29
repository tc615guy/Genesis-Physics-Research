import { ThinkingLevel, Type } from '@google/genai';
import type {
  AssociationLink,
  AssociationNodeKind,
  DreamHypothesis,
  ExperimentRun,
  Investigation,
  KnowledgeSourceId,
  ResearchPriority,
  ResearchStrategy,
} from '../src/types/genesis.ts';
import { gatherRealLiterature } from './openScience.ts';
import { BENCHMARK_TASKS, runThreeWayBenchmark } from './benchmarkEngine.ts';
import { generateWithFreeFallback } from './geminiClient.ts';

export async function proposeAlternativeStrategy(
  ownerId: string,
  strategies: ResearchStrategy[],
  recentInvestigations: Investigation[]
): Promise<{ strategy: ResearchStrategy; tokensUsed: number }> {

  const stratSummary = strategies
    .slice(0, 6)
    .map(
      (s) =>
        `- ${s.name} (${s.status}): trials=${s.trials}, verified=${s.verifiedCount}, refuted=${s.refutedCount}, failed=${s.failedCount}, avgAcc=${s.avgAccuracy}%, fitness=${s.fitnessScore}`
    )
    .join('\n');

  const invSummary = recentInvestigations
    .slice(0, 6)
    .map(
      (i) =>
        `- [${i.classification}] ${i.title} (${i.domains.join(', ')}) — Critic severity ${i.criticReport.severityScore}`
    )
    .join('\n');

  const response = await generateWithFreeFallback({
    contents: `Current Strategy Performance:
${stratSummary || 'No trials recorded yet.'}

Recent Investigation Outcomes:
${invSummary || 'No completed investigations yet.'}

Propose ONE concrete alternative reasoning/verification strategy to test experimentally against our current baseline.
Rules: Only modify reasoning approach, literature framing, or pre-experiment boundary checks. NEVER alter security permissions, sandbox limits, or spending caps.`,
    config: {
      systemInstruction:
        'You are the METACOGNITION ENGINE of GENESIS BRAIN. Diagnose where current reasoning fails and design a testable challenger strategy.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          description: { type: Type.STRING },
          promptDirective: { type: Type.STRING },
          criticWeight: { type: Type.NUMBER },
          crossDomainWeight: { type: Type.NUMBER },
          hypothesisForImprovement: { type: Type.STRING },
        },
        required: [
          'name',
          'description',
          'promptDirective',
          'criticWeight',
          'crossDomainWeight',
          'hypothesisForImprovement',
        ],
      },
    },
  }, 45000);

  const parsed = JSON.parse(response.text || '{}') as {
    name?: string;
    description?: string;
    promptDirective?: string;
    criticWeight?: number;
    crossDomainWeight?: number;
    hypothesisForImprovement?: string;
  };
  const now = new Date().toISOString();

  return {
    strategy: {
      id: `strat_${Date.now()}`,
      ownerId,
      name: (parsed.name || 'Challenger Strategy').slice(0, 150),
      description: (parsed.description || '').slice(0, 750),
      promptDirective: (parsed.promptDirective || '').slice(0, 1400),
      criticWeight: Math.min(100, Math.max(0, Number(parsed.criticWeight) || 70)),
      crossDomainWeight: Math.min(
        100,
        Math.max(0, Number(parsed.crossDomainWeight) || 60)
      ),
      origin: 'evolved',
      status: 'candidate',
      trials: 0,
      verifiedCount: 0,
      refutedCount: 0,
      failedCount: 0,
      avgAccuracy: 0,
      avgTokens: 0,
      fitnessScore: 0,
      parentStrategyId: strategies[0]?.id,
      evidenceNote: (
        parsed.hypothesisForImprovement ||
        'Untested challenger strategy awaiting head-to-head benchmark evaluation.'
      ).slice(0, 950),
      createdAt: now,
      updatedAt: now,
    },
    tokensUsed: response.usageMetadata?.totalTokenCount || 0,
  };
}

export async function competeStrategiesHeadToHead(
  ownerId: string,
  champion: ResearchStrategy,
  challenger: ResearchStrategy,
  taskId: string
): Promise<{
  adopted: boolean;
  championScore: number;
  challengerScore: number;
  championTokens: number;
  challengerTokens: number;
  summary: string;
  updatedChampion: ResearchStrategy;
  updatedChallenger: ResearchStrategy;
}> {
  const task = BENCHMARK_TASKS.find((t) => t.id === taskId) || BENCHMARK_TASKS[0];

  const [champBench, chalBench] = await Promise.all([
    runThreeWayBenchmark(ownerId, task.id, champion.promptDirective),
    runThreeWayBenchmark(ownerId, task.id, challenger.promptDirective),
  ]);

  const champC = champBench.results.find((r) => r.configId === 'C_genesis_brain')!;
  const chalC = chalBench.results.find((r) => r.configId === 'C_genesis_brain')!;

  const computeFitness = (acc: number, repro: boolean, tokens: number) => {
    const reproScore = repro ? 100 : 0;
    const effScore = Math.max(0, Math.min(100, 100 - tokens / 80));
    return Math.round(acc * 0.65 + reproScore * 0.25 + effScore * 0.1);
  };

  const champFitness = computeFitness(
    champC.accuracyScore,
    champC.reproducible,
    champC.tokensUsed
  );
  const chalFitness = computeFitness(
    chalC.accuracyScore,
    chalC.reproducible,
    chalC.tokensUsed
  );

  // Strict empirical adoption gate: challenger MUST outperform champion on accuracy or fitness with reproducibility
  const adopted =
    chalC.reproducible &&
    (chalC.accuracyScore > champC.accuracyScore ||
      (chalC.accuracyScore === champC.accuracyScore && chalFitness > champFitness));

  const now = new Date().toISOString();

  const updatedChampion: ResearchStrategy = {
    ...champion,
    trials: champion.trials + 1,
    verifiedCount: champion.verifiedCount + (champC.accuracyScore >= 75 ? 1 : 0),
    failedCount: champion.failedCount + (champC.accuracyScore < 75 ? 1 : 0),
    avgAccuracy: Math.round(
      (champion.avgAccuracy * champion.trials + champC.accuracyScore) /
        (champion.trials + 1)
    ),
    avgTokens: Math.round(
      (champion.avgTokens * champion.trials + champC.tokensUsed) /
        (champion.trials + 1)
    ),
    fitnessScore: champFitness,
    status: adopted ? 'retired' : 'active',
    evidenceNote: `Head-to-head on ${task.title}: ${champC.accuracyScore}% (${champC.heldOutPassed}/${champC.heldOutTotal}), ${champC.tokensUsed} tokens.`,
    updatedAt: now,
  };

  const updatedChallenger: ResearchStrategy = {
    ...challenger,
    trials: challenger.trials + 1,
    verifiedCount: challenger.verifiedCount + (chalC.accuracyScore >= 75 ? 1 : 0),
    failedCount: challenger.failedCount + (chalC.accuracyScore < 75 ? 1 : 0),
    avgAccuracy: Math.round(
      (challenger.avgAccuracy * challenger.trials + chalC.accuracyScore) /
        (challenger.trials + 1)
    ),
    avgTokens: Math.round(
      (challenger.avgTokens * challenger.trials + chalC.tokensUsed) /
        (challenger.trials + 1)
    ),
    fitnessScore: chalFitness,
    status: adopted ? 'adopted' : 'retired',
    evidenceNote: adopted
      ? `Adopted over "${champion.name}" on ${task.title}: ${chalC.accuracyScore}% vs ${champC.accuracyScore}% (fitness ${chalFitness} vs ${champFitness}).`
      : `Rejected vs "${champion.name}" on ${task.title}: ${chalC.accuracyScore}% vs ${champC.accuracyScore}% (fitness ${chalFitness} vs ${champFitness}).`,
    updatedAt: now,
  };

  const summary = adopted
    ? `Challenger "${challenger.name}" outperformed "${champion.name}" (${chalC.accuracyScore}% vs ${champC.accuracyScore}%) on ${task.title} and was empirically adopted.`
    : `Challenger "${challenger.name}" failed to beat "${champion.name}" (${chalC.accuracyScore}% vs ${champC.accuracyScore}%) on ${task.title} and was retired.`;

  return {
    adopted,
    championScore: champC.accuracyScore,
    challengerScore: chalC.accuracyScore,
    championTokens: champC.tokensUsed,
    challengerTokens: chalC.tokensUsed,
    summary,
    updatedChampion,
    updatedChallenger,
  };
}

export async function discoverAssociations(
  ownerId: string,
  investigations: Investigation[],
  experiments: ExperimentRun[]
): Promise<{ links: AssociationLink[]; tokensUsed: number }> {
  const invBlock = investigations
    .slice(0, 10)
    .map(
      (inv) =>
        `ID=${inv.id} | Status=${inv.classification} | Domains=${inv.domains.join(', ')} | Title=${inv.title} | Math=${inv.hypothesis.mathematicalForm} | Critic=${inv.criticReport.falsificationCriteria}`
    )
    .join('\n');

  const expBlock = experiments
    .slice(0, 10)
    .map(
      (exp) =>
        `EXP=${exp.id} (for ${exp.investigationId}) | Status=${exp.status} | Metrics=${JSON.stringify(exp.parsedMetrics)}`
    )
    .join('\n');

  const response = await generateWithFreeFallback({
    contents: `Stored Investigations (including verified results AND failed/refuted hypotheses):
${invBlock || 'None recorded yet.'}

Stored Python Experiment Outcomes:
${expBlock || 'None recorded yet.'}

Construct 3 to 5 non-obvious associative links across scientific principles, mathematical relationships, experimental results, contradictions, failed hypotheses, unanswered questions, or cross-disciplinary methods.
Even if the memory archive has only 1-2 items, identify structural links to broader scientific principles or contradictions. Mark every newly inferred link strictly as untested until verified.`,
    config: {
      systemInstruction:
        'You are the ASSOCIATIVE INTELLIGENCE ENGINE of GENESIS BRAIN. Discover latent structural parallels, contradictions, and methodological transfers not explicitly requested by the user.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          associations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sourceLabel: { type: Type.STRING },
                sourceKind: {
                  type: Type.STRING,
                  enum: [
                    'principle',
                    'equation',
                    'result',
                    'contradiction',
                    'failed_hypothesis',
                    'unanswered_question',
                    'method',
                  ],
                },
                sourceDomain: { type: Type.STRING },
                targetLabel: { type: Type.STRING },
                targetKind: {
                  type: Type.STRING,
                  enum: [
                    'principle',
                    'equation',
                    'result',
                    'contradiction',
                    'failed_hypothesis',
                    'unanswered_question',
                    'method',
                  ],
                },
                targetDomain: { type: Type.STRING },
                relationship: { type: Type.STRING },
                rationale: { type: Type.STRING },
                noveltyEstimate: { type: Type.NUMBER },
                supportingIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: [
                'sourceLabel',
                'sourceKind',
                'sourceDomain',
                'targetLabel',
                'targetKind',
                'targetDomain',
                'relationship',
                'rationale',
                'noveltyEstimate',
                'supportingIds',
              ],
            },
          },
        },
        required: ['associations'],
      },
    },
  }, 45000);

  const parsed = JSON.parse(response.text || '{}') as {
    associations?: Array<{
      sourceLabel: string;
      sourceKind: AssociationNodeKind;
      sourceDomain: string;
      targetLabel: string;
      targetKind: AssociationNodeKind;
      targetDomain: string;
      relationship: string;
      rationale: string;
      noveltyEstimate: number;
      supportingIds: string[];
    }>;
  };

  const now = new Date().toISOString();
  const links: AssociationLink[] = (parsed.associations || []).slice(0, 5).map((a, idx) => ({
    id: `assoc_${Date.now()}_${idx}`,
    ownerId,
    sourceLabel: String(a.sourceLabel).slice(0, 230),
    sourceKind: a.sourceKind,
    sourceDomain: String(a.sourceDomain).slice(0, 110),
    targetLabel: String(a.targetLabel).slice(0, 230),
    targetKind: a.targetKind,
    targetDomain: String(a.targetDomain).slice(0, 110),
    relationship: String(a.relationship).slice(0, 150),
    rationale: String(a.rationale).slice(0, 1100),
    noveltyEstimate: Math.min(100, Math.max(0, Number(a.noveltyEstimate) || 65)),
    verificationStatus: 'untested_link',
    supportingIds: (a.supportingIds || []).slice(0, 8),
    discoveredAutonomously: true,
    createdAt: now,
  }));

  return {
    links,
    tokensUsed: response.usageMetadata?.totalTokenCount || 0,
  };
}

export async function runArtificialDream(
  ownerId: string,
  investigations: Investigation[]
): Promise<{ dreams: DreamHypothesis[]; tokensUsed: number }> {
  const failedOrInconclusive = investigations.filter(
    (i) => i.classification === 'refuted' || i.classification === 'inconclusive'
  );
  const contextItems = (
    failedOrInconclusive.length > 0 ? failedOrInconclusive : investigations
  ).slice(0, 6);

  const memoryBlock = contextItems
    .map(
      (i) =>
        `[${i.id} | ${i.classification}] ${i.title} | Domains: ${i.domains.join(', ')} | Assumptions: ${i.hypothesis.assumptions.join('; ')} | Critic: ${i.criticReport.vulnerabilities.join('; ')}`
    )
    .join('\n');

  const response = await generateWithFreeFallback({
    contents: `Memory Engine Context (failed, inconclusive, and prior investigations):
${memoryBlock || 'Memory archive is currently minimal — combine two distant domains (e.g., Statistical Mechanics + Morphogenesis, or Information Theory + Ecology).'}

Enter Artificial Dreaming mode:
1. Revisit failed or constrained assumptions and explicitly invert one foundational assumption.
2. Recombine concepts from unrelated scientific disciplines.
3. Identify structural isomorphism between two seemingly unrelated systems.
4. Output 2 novel, quantitatively falsifiable hypotheses.
IMPORTANT: These are speculative untested hypotheses, NOT verified discoveries.`,
    config: {
      systemInstruction:
        'You are the ARTIFICIAL DREAMING ENGINE of GENESIS BRAIN. Perform disciplined assumption inversion and cross-domain structural recombination while keeping every hypothesis strictly falsifiable.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          dreams: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                statement: { type: Type.STRING },
                mathematicalForm: { type: Type.STRING },
                invertedAssumption: { type: Type.STRING },
                sourceDomains: { type: Type.ARRAY, items: { type: Type.STRING } },
                structuralAnalogy: { type: Type.STRING },
                falsificationTest: { type: Type.STRING },
                sourceInvestigationIds: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'title',
                'statement',
                'mathematicalForm',
                'invertedAssumption',
                'sourceDomains',
                'structuralAnalogy',
                'falsificationTest',
                'sourceInvestigationIds',
              ],
            },
          },
        },
        required: ['dreams'],
      },
    },
  }, 45000);

  const parsed = JSON.parse(response.text || '{}') as {
    dreams?: Array<{
      title: string;
      statement: string;
      mathematicalForm: string;
      invertedAssumption: string;
      sourceDomains: string[];
      structuralAnalogy: string;
      falsificationTest: string;
      sourceInvestigationIds: string[];
    }>;
  };

  const now = new Date().toISOString();
  const dreams: DreamHypothesis[] = (parsed.dreams || []).slice(0, 2).map((d, idx) => ({
    id: `dream_${Date.now()}_${idx}`,
    ownerId,
    title: String(d.title).slice(0, 220),
    statement: String(d.statement).slice(0, 1400),
    mathematicalForm: String(d.mathematicalForm).slice(0, 750),
    invertedAssumption: String(d.invertedAssumption).slice(0, 750),
    sourceDomains: (d.sourceDomains || []).slice(0, 6),
    structuralAnalogy: String(d.structuralAnalogy).slice(0, 1100),
    falsificationTest: String(d.falsificationTest).slice(0, 950),
    classification: 'untested', // Strictly enforced untested until lab verified
    sourceInvestigationIds: (d.sourceInvestigationIds || []).slice(0, 8),
    createdAt: now,
  }));

  return {
    dreams,
    tokensUsed: response.usageMetadata?.totalTokenCount || 0,
  };
}

export async function mineAutonomousCuriosityQuestions(
  ownerId: string,
  investigations: Investigation[],
  enabledSources?: KnowledgeSourceId[]
): Promise<{
  priorities: ResearchPriority[];
  sourcesQueried: number;
  tokensUsed: number;
}> {
  const seedTopic =
    investigations[0]?.domains.slice(0, 2).join(' ') ||
    'phase transitions complex networks information entropy';
  const lit = await gatherRealLiterature(
    seedTopic,
    investigations[0]?.domains || ['Physics', 'Biology'],
    enabledSources || ['OpenAlex', 'arXiv', 'Crossref', 'PubMed']
  );

  const memGaps = investigations
    .slice(0, 5)
    .map(
      (i) =>
        `[${i.classification}] ${i.title}: limitations=${i.verification.limitations.join('; ')}`
    )
    .join('\n');

  const litBlock = lit.citations
    .slice(0, 6)
    .map((c) => `[${c.id}] (${c.year ?? 'n.d.'}) ${c.title}: ${c.abstractExcerpt.slice(0, 220)}`)
    .join('\n');

  const response = await generateWithFreeFallback({
    contents: `Memory Engine Unresolved Gaps & Failures:
${memGaps || 'No prior records yet.'}

Recent Real Open-Science Publications:
${litBlock || 'None fetched.'}

Independently generate 3 original research questions derived from unexplained observations, contradictions, missing knowledge, or cross-disciplinary opportunities. Prioritize questions that can be rigorously tested via Python 3 mathematical simulation.`,
    config: {
      systemInstruction:
        'You are the AUTONOMOUS CURIOSITY ENGINE of GENESIS BRAIN. Identify computationally testable scientific questions from real gaps and literature.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                question: { type: Type.STRING },
                domains: { type: Type.ARRAY, items: { type: Type.STRING } },
                noveltyScore: { type: Type.NUMBER },
                testabilityScore: { type: Type.NUMBER },
                impactScore: { type: Type.NUMBER },
                computationalCostScore: { type: Type.NUMBER },
                rationale: { type: Type.STRING },
              },
              required: [
                'title',
                'question',
                'domains',
                'noveltyScore',
                'testabilityScore',
                'impactScore',
                'computationalCostScore',
                'rationale',
              ],
            },
          },
        },
        required: ['questions'],
      },
    },
  }, 45000);

  const parsed = JSON.parse(response.text || '{}') as {
    questions?: Array<{
      title: string;
      question: string;
      domains: string[];
      noveltyScore: number;
      testabilityScore: number;
      impactScore: number;
      computationalCostScore: number;
      rationale: string;
    }>;
  };

  const now = new Date().toISOString();
  const priorities: ResearchPriority[] = (parsed.questions || [])
    .slice(0, 3)
    .map((q, idx) => {
      const unresolvedResearchGaps = Math.min(100, Math.max(0, Number(q.noveltyScore) || 70));
      const testability = Math.min(100, Math.max(0, Number(q.testabilityScore) || 80));
      const scientificSignificance = Math.min(100, Math.max(0, Number(q.impactScore) || 70));
      const verificationCost = Math.min(100, Math.max(0, Number(q.computationalCostScore) || 25));
      const evidenceQuality = lit.citations.length > 0 ? 65 : 35;
      const practicalUtility = Math.round((scientificSignificance + testability) / 2);
      const composite = Math.round(
        scientificSignificance * 0.25 +
          testability * 0.22 +
          evidenceQuality * 0.15 +
          practicalUtility * 0.15 +
          unresolvedResearchGaps * 0.13 +
          (100 - verificationCost) * 0.10
      );
      return {
        id: `pri_auto_${Date.now()}_${idx}`,
        ownerId,
        title: String(q.title).slice(0, 220),
        question: String(q.question).slice(0, 950),
        domains: (q.domains || ['Interdisciplinary Science']).slice(0, 6),
        noveltyScore: unresolvedResearchGaps,
        testabilityScore: testability,
        impactScore: scientificSignificance,
        computationalCostScore: verificationCost,
        scientificSignificance,
        testability,
        evidenceQuality,
        practicalUtility,
        unresolvedResearchGaps,
        verificationCost,
        compositePriority: Math.min(100, Math.max(0, composite)),
        rationale: String(q.rationale).slice(0, 1400),
        status: 'queued',
        createdAt: now,
        updatedAt: now,
      };
    });

  return {
    priorities,
    sourcesQueried: lit.sourcesQueried,
    tokensUsed: response.usageMetadata?.totalTokenCount || 0,
  };
}
