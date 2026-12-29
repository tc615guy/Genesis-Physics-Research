import { ThinkingLevel, Type } from '@google/genai';
import type {
  Citation,
  HypothesisData,
  OriginalityClass,
  OriginalityMatch,
  OriginalityReport,
} from '../src/types/genesis.ts';
import { searchGitHubPublicRepos } from './dataAcquisition.ts';
import { generateWithFreeFallback } from './geminiClient.ts';
import { runSemanticLiteratureRetrieval } from './semanticRetrieval.ts';

async function searchDeFiProtocolOverlap(query: string): Promise<OriginalityMatch[]> {
  const lower = query.toLowerCase();
  const isFinanceOrCrypto =
    /(defi|mev|flash|liquidity|collateral|validator|staking|orderflow|rollup|protocol|hyperliquid|vault|lending|borrow|amm|oracle)/.test(
      lower
    );
  if (!isFinanceOrCrypto) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('https://api.llama.fi/protocols', {
      signal: controller.signal,
      headers: { 'User-Agent': 'GenesisBrainOmega/3.0' },
    });
    if (!res.ok) return [];
    const protocols = (await res.json()) as Array<{
      name?: string;
      category?: string;
      description?: string;
      url?: string;
    }>;
    const keywords = lower
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3)
      .slice(0, 8);

    const scored = protocols
      .map((p) => {
        const hay = `${p.name || ''} ${p.category || ''} ${p.description || ''}`.toLowerCase();
        const hits = keywords.filter((kw) => hay.includes(kw)).length;
        return { p, hits };
      })
      .filter((item) => item.hits >= 2)
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 4);

    return scored.map(({ p }) => ({
      title: `${p.name || 'Protocol'} (${p.category || 'DeFi'})`,
      source: 'DeFiLlama Protocol Directory',
      url: p.url,
      year: null,
      overlapSummary: String(p.description || 'Existing live DeFi protocol').slice(0, 220),
      readDepth: 'abstract_only',
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export function evaluateNoveltyFromSources(params: {
  question: string;
  hypothesis: HypothesisData;
  citations: Citation[];
  ossMatches: OriginalityMatch[];
  defiMatches: OriginalityMatch[];
  retrievalStatus: 'complete' | 'incomplete';
  rejectedCount: number;
  sourceStatuses?: Array<{ source: string; status: string; note?: string }>;
}): {
  litMatches: OriginalityMatch[];
  standardsMatches: OriginalityMatch[];
  patentMatches: OriginalityMatch[];
  inaccessibleSourceCount: number;
  noveltyUncertainty: OriginalityReport['noveltyUncertainty'];
  scopeLimitations: string[];
  mustMarkUnverified: boolean;
} {
  const {
    citations,
    ossMatches,
    defiMatches,
    retrievalStatus,
    rejectedCount,
    sourceStatuses = [],
  } = params;

  const standardsMatches: OriginalityMatch[] = [];
  const patentMatches: OriginalityMatch[] = [];
  const litMatches: OriginalityMatch[] = [];

  for (const c of citations) {
    const readDepth = c.readDepth || 'abstract_only';
    const baseMatch: OriginalityMatch = {
      title: c.title,
      source: `${c.source} (${c.id})`,
      url: c.url,
      year: c.year,
      overlapSummary: c.abstractExcerpt.slice(0, 200),
      readDepth,
      mathematicalOverlap:
        /(lattice|bilinear|pairing|merkle|bound|theorem|polynomial|entropy)/i.test(
          `${c.title} ${c.abstractExcerpt}`
        )
          ? 'Shares core algebraic/complexity terms in abstract.'
          : undefined,
      functionalOverlap:
        /(signature|aggregation|zero-knowledge|collateral|liquidation|consensus|verification)/i.test(
          `${c.title} ${c.abstractExcerpt}`
        )
          ? 'Addresses parallel cryptographic or protocol capability.'
          : undefined,
    };

    if (c.source === 'NIST_IETF') {
      standardsMatches.push(baseMatch);
    } else if (c.source === 'PatentIndex') {
      patentMatches.push(baseMatch);
    } else {
      litMatches.push(baseMatch);
    }
  }

  const inaccessibleSourceCount = citations.filter(
    (c) => (c.readDepth || 'abstract_only') === 'metadata_only'
  ).length;
  const readableCount = citations.length - inaccessibleSourceCount;

  const patentStatus = sourceStatuses.find((s) => s.source === 'PatentIndex');
  const scopeLimitations: string[] = [
    patentStatus && patentStatus.status !== 'ok'
      ? `Patent search status: ${patentStatus.status} (${patentStatus.note || 'USPTO/EPO full claims not queried'}).`
      : 'Full commercial EPO/WIPO patent claims were not parsed beyond indexed abstracts.',
    `Semantic retrieval filtered ${rejectedCount} tangential abstract(s) and recorded ${inaccessibleSourceCount} metadata-only source(s).`,
  ];

  if (retrievalStatus === 'incomplete') {
    scopeLimitations.push(
      'Prior-art retrieval is incomplete; missing results MUST NOT be interpreted as novelty.'
    );
  }
  if (citations.length > 0 && readableCount === 0) {
    scopeLimitations.push(
      'CRITICAL: Every matched reference is metadata_only (inaccessible full text/abstract); no conclusion or novelty confirmation may rely solely on inaccessible records.'
    );
  }

  const totalMatches = litMatches.length + standardsMatches.length + patentMatches.length + ossMatches.length + defiMatches.length;
  const mustMarkUnverified =
    retrievalStatus === 'incomplete' ||
    totalMatches === 0 ||
    (citations.length > 0 && readableCount === 0);

  let noveltyUncertainty: OriginalityReport['noveltyUncertainty'] = 'moderate';
  if (mustMarkUnverified) {
    noveltyUncertainty = 'unverified';
  } else if (inaccessibleSourceCount > 0 || !patentStatus || patentStatus.status !== 'ok') {
    noveltyUncertainty = 'high';
  } else if (litMatches.length >= 3 && readableCount >= 3) {
    noveltyUncertainty = 'low';
  }

  return {
    litMatches: litMatches.slice(0, 6),
    standardsMatches: standardsMatches.slice(0, 4),
    patentMatches: patentMatches.slice(0, 4),
    inaccessibleSourceCount,
    noveltyUncertainty,
    scopeLimitations,
    mustMarkUnverified,
  };
}

export async function runOriginalityAssessment(
  question: string,
  hypothesis: HypothesisData,
  existingCitations: Citation[]
): Promise<{ report: OriginalityReport; tokensUsed: number }> {
  const searchQuery = `${question} ${hypothesis.statement}`.slice(0, 260);

  const [semanticRes, githubRepos, defiMatches] = await Promise.all([
    runSemanticLiteratureRetrieval({
      question: searchQuery,
      domains: [],
      enabledSources: ['OpenAlex', 'arXiv', 'Crossref', 'IACRePrint', 'NIST_IETF', 'PatentIndex'],
      useGeminiRefinement: false,
    }),
    searchGitHubPublicRepos(question.slice(0, 120), 4),
    searchDeFiProtocolOverlap(searchQuery),
  ]);

  const combinedCites = [...semanticRes.citations, ...existingCitations];
  const seenTitle = new Set<string>();
  const uniqueCites: Citation[] = [];
  for (const c of combinedCites) {
    const key = c.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);
    if (!seenTitle.has(key)) {
      seenTitle.add(key);
      uniqueCites.push(c);
    }
  }

  const ossMatches: OriginalityMatch[] = githubRepos.map((r) => ({
    title: `${r.fullName} (${r.stars}★)`,
    source: 'GitHub Public Repositories',
    url: r.url,
    year: r.updatedAt ? Number(r.updatedAt.slice(0, 4)) : null,
    overlapSummary: r.description || 'Public open-source implementation.',
    readDepth: 'abstract_only',
  }));

  const evalRes = evaluateNoveltyFromSources({
    question,
    hypothesis,
    citations: uniqueCites,
    ossMatches,
    defiMatches,
    retrievalStatus: semanticRes.report.retrievalStatus,
    rejectedCount: semanticRes.report.rejectedTangential.length,
    sourceStatuses: semanticRes.sourceStatuses,
  });

  if (!process.env.GEMINI_API_KEY) {
    const fallbackClass: OriginalityClass = evalRes.mustMarkUnverified
      ? 'Unverified novelty claim'
      : evalRes.litMatches.length >= 3
      ? 'New application of existing principles'
      : 'Unverified novelty claim';

    return {
      report: {
        classification: fallbackClass,
        retrievalStatus: semanticRes.report.retrievalStatus,
        noveltyUncertainty: evalRes.noveltyUncertainty,
        inaccessibleSourceCount: evalRes.inaccessibleSourceCount,
        semanticRetrieval: semanticRes.report,
        literatureMatches: evalRes.litMatches,
        standardsMatches: evalRes.standardsMatches,
        patentMatches: evalRes.patentMatches,
        openSourceMatches: ossMatches,
        productAndProtocolMatches: defiMatches,
        patentAndStandardOverlap: evalRes.standardsMatches.map((m) => m.title),
        searchScopeLimitations: evalRes.scopeLimitations,
        rationale: evalRes.mustMarkUnverified
          ? 'Prior-art search is incomplete, matched zero accessible records, or returned only metadata_only abstracts; novelty remains Unverified novelty claim.'
          : `Identified ${evalRes.litMatches.length} relevant academic match(es), ${evalRes.standardsMatches.length} standard(s), ${ossMatches.length} open-source repo(s), and ${defiMatches.length} protocol match(es).`,
      },
      tokensUsed: 0,
    };
  }

  try {
    const response = await generateWithFreeFallback(
      {
        contents: `Evaluate originality mathematically and functionally against filtered prior art across academic papers, IACR ePrint, NIST/IETF standards, patents, and OSS.
HYPOTHESIS: ${hypothesis.statement}
MATH FORM: ${hypothesis.mathematicalForm}
NOVELTY CLAIM: ${hypothesis.noveltyRationale}
RETRIEVAL STATUS: ${semanticRes.report.retrievalStatus} | MUST_MARK_UNVERIFIED: ${evalRes.mustMarkUnverified}

ACADEMIC & IACR MATCHES:
${evalRes.litMatches.map((m) => `- [${m.readDepth}] ${m.title} (${m.source}): ${m.overlapSummary}`).join('\n') || 'None returned'}

STANDARDS (NIST/IETF) & PATENTS:
${[...evalRes.standardsMatches, ...evalRes.patentMatches].map((m) => `- [${m.readDepth}] ${m.title}: ${m.overlapSummary}`).join('\n') || 'None returned'}

OPEN-SOURCE & PROTOCOL MATCHES:
${[...ossMatches, ...defiMatches].map((m) => `- ${m.title}: ${m.overlapSummary}`).join('\n') || 'None returned'}

RULES:
1. NEVER claim global originality when MUST_MARK_UNVERIFIED is true, retrievalStatus is 'incomplete', or matches are 0 — must classify as 'Unverified novelty claim'.
2. Compare mathematical mechanisms and functional capabilities explicitly.
3. Classify strictly as one of: 'Established knowledge', 'Independent rediscovery', 'New application of existing principles', 'Potentially original mechanism', 'Unverified novelty claim'.`,
        config: {
          systemInstruction:
            'You are the NOVELTY INVESTIGATION ENGINE of GENESIS Ω. Compare prior art at mathematical and functional levels, track readDepth/access limits, and never claim novelty from absent search results.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              classification: {
                type: Type.STRING,
                enum: [
                  'Established knowledge',
                  'Independent rediscovery',
                  'New application of existing principles',
                  'Potentially original mechanism',
                  'Unverified novelty claim',
                ],
              },
              patentAndStandardOverlap: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              rationale: { type: Type.STRING },
            },
            required: ['classification', 'patentAndStandardOverlap', 'rationale'],
          },
        },
      },
      40000
    );

    const parsed = JSON.parse(response.text || '{}') as {
      classification?: OriginalityClass;
      patentAndStandardOverlap?: string[];
      rationale?: string;
    };

    let classification = parsed.classification || 'Unverified novelty claim';
    if (evalRes.mustMarkUnverified && classification === 'Potentially original mechanism') {
      classification = 'Unverified novelty claim';
    }

    return {
      report: {
        classification,
        retrievalStatus: semanticRes.report.retrievalStatus,
        noveltyUncertainty: evalRes.noveltyUncertainty,
        inaccessibleSourceCount: evalRes.inaccessibleSourceCount,
        semanticRetrieval: semanticRes.report,
        literatureMatches: evalRes.litMatches,
        standardsMatches: evalRes.standardsMatches,
        patentMatches: evalRes.patentMatches,
        openSourceMatches: ossMatches,
        productAndProtocolMatches: defiMatches,
        patentAndStandardOverlap: Array.from(
          new Set([
            ...evalRes.standardsMatches.map((m) => m.title),
            ...(parsed.patentAndStandardOverlap || []),
          ])
        ).slice(0, 6),
        searchScopeLimitations: evalRes.scopeLimitations,
        rationale: (parsed.rationale || '').slice(0, 1200),
      },
      tokensUsed: response.usageMetadata?.totalTokenCount || 0,
    };
  } catch {
    return {
      report: {
        classification: 'Unverified novelty claim',
        retrievalStatus: semanticRes.report.retrievalStatus,
        noveltyUncertainty: evalRes.noveltyUncertainty,
        inaccessibleSourceCount: evalRes.inaccessibleSourceCount,
        semanticRetrieval: semanticRes.report,
        literatureMatches: evalRes.litMatches,
        standardsMatches: evalRes.standardsMatches,
        patentMatches: evalRes.patentMatches,
        openSourceMatches: ossMatches,
        productAndProtocolMatches: defiMatches,
        patentAndStandardOverlap: evalRes.standardsMatches.map((m) => m.title),
        searchScopeLimitations: evalRes.scopeLimitations,
        rationale:
          'Originality classification model unavailable; filtered prior-art matches listed directly.',
      },
      tokensUsed: 0,
    };
  }
}
