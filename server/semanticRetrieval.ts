import { ThinkingLevel, Type } from '@google/genai';
import type {
  Citation,
  EvaluatedCitation,
  KnowledgeSourceId,
  KnowledgeSourceStatus,
  RejectedCitationLog,
  SemanticRetrievalReport,
} from '../src/types/genesis.ts';
import { generateWithFreeFallback } from './geminiClient.ts';
import {
  fetchOpenAlexWorksByIds,
  gatherRealLiterature,
  searchArxiv,
  searchCrossref,
  searchIacrEprint,
  searchNistAndIetfStandards,
  searchOpenAlex,
  searchSemanticScholar,
} from './openScience.ts';

const CONVERSATIONAL_STOPWORDS = new Set([
  'about', 'above', 'achieve', 'across', 'after', 'against', 'along', 'already', 'also',
  'among', 'another', 'approach', 'around', 'because', 'before', 'being', 'below', 'between',
  'both', 'built', 'cannot', 'changing', 'claim', 'compare', 'compared', 'constantly',
  'could', 'create', 'current', 'currently', 'derive', 'describe', 'design', 'determine',
  'different', 'does', 'doing', 'during', 'each', 'efficiently', 'either', 'else',
  'empirical', 'enough', 'establish', 'evaluate', 'every', 'evidence', 'existing',
  'explain', 'explore', 'fail', 'find', 'first', 'focus', 'following', 'form', 'from',
  'genuine', 'given', 'have', 'having', 'here', 'higher', 'however', 'hypothesis',
  'identify', 'improve', 'including', 'instead', 'into', 'investigate', 'investigation',
  'itself', 'just', 'keep', 'large', 'less', 'like', 'likely', 'lower', 'make', 'many',
  'material', 'measure', 'mechanism', 'method', 'more', 'most', 'much', 'must', 'need',
  'neither', 'never', 'only', 'other', 'otherwise', 'over', 'particular', 'permanently',
  'possible', 'potential', 'potentially', 'prevent', 'previous', 'primarily', 'propose',
  'provide', 'question', 'rather', 'real', 'recently', 'reduce', 'regarding', 'related',
  'remain', 'remains', 'require', 'requires', 'research', 'result', 'results', 'same',
  'several', 'should', 'show', 'significant', 'similar', 'simply', 'since', 'small', 'some',
  'specific', 'still', 'study', 'such', 'system', 'systems', 'than', 'that', 'their',
  'them', 'then', 'there', 'these', 'they', 'this', 'those', 'though', 'through', 'thus',
  'today', 'todays', 'toward', 'towards', 'under', 'underlying', 'unless', 'until', 'upon',
  'used', 'using', 'usually', 'various', 'verify', 'very', 'what', 'when', 'where',
  'whether', 'which', 'while', 'whose', 'will', 'with', 'within', 'without', 'work',
  'world', 'would', 'your',
]);

interface DomainProfile {
  name: string;
  triggerPattern: RegExp;
  canonicalQueries: string[];
  contradictoryQuery: string;
  foundationalQuery: string;
  requiredConceptGroups: string[][];
}

const DOMAIN_PROFILES: DomainProfile[] = [
  {
    name: 'Cryptography & Zero-Knowledge Proofs',
    triggerPattern:
      /(zero[- ]knowledge|zkp|snark|stark|post[- ]quantum|signature|cryptograph|blockchain|ownership|falcon|dilithium|ml-dsa|slh-dsa|lattice|commitment|unlinkable|stealth|accumulator)/i,
    canonicalQueries: [
      'zero-knowledge proof post-quantum signature blockchain',
      'post-quantum signature lattice Falcon Dilithium verification',
      'key-evolving unlinkable cryptographic ownership proof',
    ],
    contradictoryQuery: 'zero-knowledge proof verification overhead limitation post-quantum latency',
    foundationalQuery: 'succinct non-interactive zero-knowledge lattice signature foundation',
    requiredConceptGroups: [
      [
        'zero-knowledge', 'zero knowledge', 'zkp', 'snark', 'stark', 'cryptograph',
        'signature', 'post-quantum', 'post quantum', 'lattice', 'falcon', 'dilithium',
        'sphincs', 'ml-dsa', 'slh-dsa', 'merkle', 'commitment', 'pairing', 'proof',
        'verifier', 'prover', 'blockchain', 'consensus', 'elliptic', 'hash-based',
        'stealth', 'unlinkable', 'ring signature', 'blind signature', 'accumulator',
      ],
    ],
  },
  {
    name: 'Decentralized Finance & Market Microstructure',
    triggerPattern:
      /(defi|collateral|liquidation|mev|orderflow|validator|amm|liquidity|lending|borrow|vault|hyperliquid|flash loan|margin|arbitrage)/i,
    canonicalQueries: [
      'decentralized finance collateral liquidity systemic risk',
      'maximal extractable value validator orderflow auction',
      'automated market maker lending pool liquidation cascade',
    ],
    contradictoryQuery: 'decentralized finance protocol liquidity crisis failure empirical',
    foundationalQuery: 'automated market maker lending protocol mechanism design',
    requiredConceptGroups: [
      [
        'defi', 'decentralized finance', 'collateral', 'liquidity', 'liquidation',
        'mev', 'validator', 'arbitrage', 'lending', 'borrow', 'amm', 'orderflow',
        'blockchain', 'smart contract', 'clearing', 'margin', 'leverage', 'vault',
      ],
    ],
  },
  {
    name: 'Physics, Dynamical Systems & Complex Networks',
    triggerPattern:
      /(kuramoto|oscillator|synchronization|phase transition|scale-free|watts-strogatz|entropy|ising|thermodynamic|stochastic resonance|neuron|lotka-volterra)/i,
    canonicalQueries: [
      'complex network synchronization dynamical systems phase transition',
      'stochastic resonance mutual information nonlinear oscillator',
    ],
    contradictoryQuery: 'network synchronization failure finite size effect counterexample',
    foundationalQuery: 'Kuramoto model small-world scale-free network stability',
    requiredConceptGroups: [
      [
        'network', 'synchronization', 'oscillator', 'kuramoto', 'phase', 'entropy',
        'stochastic', 'resonance', 'neuron', 'ecology', 'predator', 'stability',
        'bifurcation', 'dynamical', 'hamiltonian', 'thermodynamic',
      ],
    ],
  },
];

// Explicit out-of-domain false positive patterns for non-physics / non-HR queries
const OFF_TOPIC_PHYSICS_PATTERNS =
  /(b\^0_s|b0s|mu\^?\+mu\^?-|cms and lhcb|atlas detector|atlas experiment|lhc at cern|proton-proton collisions|black hole coalescences|ligo and virgo|gravitational waves|quark|hadron|neutrino|b-tagging|tevatron|tev\b)/i;
const OFF_TOPIC_CORPORATE_PATTERNS =
  /(employee ownership|esop|worker cooperative|real estate tokenization|property ownership.*real estate|state and federal efforts.*ownership transparency)/i;

export function extractScientificTerminology(
  question: string,
  hintDomains: string[] = []
): {
  terms: string[];
  domains: string[];
  queries: string[];
  contradictoryQuery: string;
  foundationalQuery: string;
  matchedProfile?: DomainProfile;
} {
  const lower = question.toLowerCase();
  const matchedProfile = DOMAIN_PROFILES.find((p) => p.triggerPattern.test(lower));

  const rawWords = lower
    .replace(/[^a-z0-9\-\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ''))
    .filter((w) => w.length >= 4 && !CONVERSATIONAL_STOPWORDS.has(w));

  const uniqueWords = Array.from(new Set(rawWords));
  const domainTerms: string[] = [];

  if (matchedProfile?.name === 'Cryptography & Zero-Knowledge Proofs') {
    if (/(blockchain|ledger|on-chain)/.test(lower)) domainTerms.push('blockchain');
    if (/(ownership|authenticate|authentication|verify)/.test(lower)) domainTerms.push('cryptographic ownership');
    if (/(post-quantum|quantum)/.test(lower)) domainTerms.push('post-quantum signature');
    if (/(proof|zero-knowledge|zkp|concealed|secret)/.test(lower)) domainTerms.push('zero-knowledge proof');
    if (/(constantly changing|evolving|unlinkable|rotating)/.test(lower)) domainTerms.push('key-evolving signature');
  }

  const combinedTerms = Array.from(new Set([...domainTerms, ...uniqueWords])).slice(0, 10);
  const domains =
    hintDomains.length > 0
      ? hintDomains
      : matchedProfile
      ? [matchedProfile.name]
      : ['Interdisciplinary Science'];

  const fallbackQuery = combinedTerms.slice(0, 6).join(' ') || question.slice(0, 120);
  const queries = matchedProfile
    ? Array.from(new Set([fallbackQuery, ...matchedProfile.canonicalQueries])).slice(0, 3)
    : [fallbackQuery];

  return {
    terms: combinedTerms,
    domains,
    queries,
    contradictoryQuery:
      matchedProfile?.contradictoryQuery || `${combinedTerms.slice(0, 4).join(' ')} limitations negative`,
    foundationalQuery:
      matchedProfile?.foundationalQuery || `${combinedTerms.slice(0, 4).join(' ')} survey foundation`,
    matchedProfile,
  };
}

export function scoreCitationRelevanceDeterministic(params: {
  question: string;
  terms: string[];
  domains: string[];
  citation: Citation;
  matchedProfile?: DomainProfile;
}): {
  relevanceScore: number;
  accepted: boolean;
  reason: string;
  stance: EvaluatedCitation['stance'];
} {
  const { question, terms, domains, citation, matchedProfile } = params;
  const qLower = question.toLowerCase();
  const hay = `${citation.title} ${citation.abstractExcerpt}`.toLowerCase();

  // Check explicit false-positive off-topic detectors first
  const queryIsParticleOrAstro =
    /(lhc|cern|atlas|cms|lhcb|ligo|gravitational|black hole|quark|muon|particle physics|collider)/i.test(
      qLower
    );
  if (!queryIsParticleOrAstro && OFF_TOPIC_PHYSICS_PATTERNS.test(hay)) {
    return {
      relevanceScore: 5,
      accepted: false,
      reason:
        'Rejected tangential particle/astrophysics match (LHC/ATLAS/CMS/LIGO) unrelated to target query domain.',
      stance: 'tangential',
    };
  }

  const queryIsRealEstateOrHR =
    /(real estate|housing|employee ownership|esop|corporate governance|property tax)/i.test(
      qLower
    );
  if (!queryIsRealEstateOrHR && OFF_TOPIC_CORPORATE_PATTERNS.test(hay)) {
    return {
      relevanceScore: 12,
      accepted: false,
      reason:
        'Rejected tangential corporate/real-estate ownership paper lacking mathematical or cryptographic mechanism overlap.',
      stance: 'tangential',
    };
  }

  // Domain concept coverage check
  let conceptHits = 0;
  if (matchedProfile) {
    const group = matchedProfile.requiredConceptGroups[0] || [];
    conceptHits = group.filter((kw) => hay.includes(kw)).length;
    if (conceptHits === 0) {
      return {
        relevanceScore: 18,
        accepted: false,
        reason: `Abstract lacks core terminology from "${matchedProfile.name}".`,
        stance: 'tangential',
      };
    }
  }

  const termHits = terms.filter((t) => hay.includes(t.toLowerCase())).length;
  const domainTokens = domains
    .join(' ')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);
  const domainHits = domainTokens.filter((d) => hay.includes(d)).length;

  let score = 20 + termHits * 15 + conceptHits * 10 + Math.min(20, domainHits * 8);
  if (
    citation.readDepth === 'metadata_only' ||
    citation.abstractExcerpt.startsWith('Abstract unavailable') ||
    citation.abstractExcerpt.startsWith('Peer-reviewed DOI metadata')
  ) {
    score -= 15;
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  let stance: EvaluatedCitation['stance'] = 'supporting';
  if (/(limitation|overhead|attack|broken|vulnerability|infeasible|lower bound|impossible|drawback|impractical)/.test(hay)) {
    stance = 'contradictory';
  } else if ((citation.citedByCount || 0) >= 80 || /(survey|foundation|lattice|standard|nist|schnorr|groth|stark)/.test(hay)) {
    stance = 'foundational';
  }

  const accepted = score >= 42;
  const reason = accepted
    ? `Matched ${termHits} extracted term(s) and ${conceptHits} domain concept(s); classified as ${stance}.`
    : `Low semantic overlap (score ${score}/100; ${termHits} term hit(s)) — filtered before reasoning.`;

  return { relevanceScore: score, accepted, reason, stance };
}

async function refineEvaluationWithGemini(
  question: string,
  candidates: Citation[],
  deterministicScores: Map<
    string,
    { relevanceScore: number; accepted: boolean; reason: string; stance: EvaluatedCitation['stance'] }
  >
): Promise<
  Map<string, { relevanceScore: number; accepted: boolean; reason: string; stance: EvaluatedCitation['stance'] }>
> {
  if (!process.env.GEMINI_API_KEY || candidates.length === 0) {
    return deterministicScores;
  }

  try {
    const response = await generateWithFreeFallback(
      {
        contents: `Evaluate strict abstract-level relevance of each candidate paper to this research question.
RESEARCH QUESTION: ${question}

CANDIDATE PAPERS:
${candidates
  .slice(0, 14)
  .map(
    (c) =>
      `[${c.id}] Title: ${c.title}\nAbstract: ${c.abstractExcerpt.slice(0, 320)}`
  )
  .join('\n\n')}

Reject off-topic matches (e.g., particle physics, real estate tokenization, employee stock ownership for cryptography questions). Classify relevant hits as supporting, contradictory, or foundational.`,
        config: {
          systemInstruction:
            'You are the Semantic Literature Evaluator of GENESIS Ω. Filter out tangential noise strictly so off-topic abstracts never enter hypothesis reasoning.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              evaluations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    relevanceScore: { type: Type.NUMBER },
                    accepted: { type: Type.BOOLEAN },
                    stance: {
                      type: Type.STRING,
                      enum: ['supporting', 'contradictory', 'foundational', 'tangential'],
                    },
                    reason: { type: Type.STRING },
                  },
                  required: ['id', 'relevanceScore', 'accepted', 'stance', 'reason'],
                },
              },
            },
            required: ['evaluations'],
          },
        },
      },
      25000
    );

    const parsed = JSON.parse(response.text || '{}') as {
      evaluations?: Array<{
        id: string;
        relevanceScore: number;
        accepted: boolean;
        stance: EvaluatedCitation['stance'];
        reason: string;
      }>;
    };

    const merged = new Map(deterministicScores);
    for (const ev of parsed.evaluations || []) {
      const det = merged.get(ev.id);
      if (!det) continue;
      // Never allow Gemini to override an explicit off-topic deterministic rejection (< 25)
      if (!det.accepted && det.relevanceScore <= 25) continue;
      merged.set(ev.id, {
        relevanceScore: Math.min(100, Math.max(0, Math.round(ev.relevanceScore))),
        accepted: Boolean(ev.accepted) && ev.relevanceScore >= 42,
        stance: ev.stance,
        reason: String(ev.reason || det.reason).slice(0, 260),
      });
    }
    return merged;
  } catch {
    return deterministicScores;
  }
}

export async function runSemanticLiteratureRetrieval(params: {
  question: string;
  domains: string[];
  enabledSources?: KnowledgeSourceId[];
  useGeminiRefinement?: boolean;
}): Promise<{
  citations: EvaluatedCitation[];
  report: SemanticRetrievalReport;
  sourcesQueried: number;
  sourceStatuses: KnowledgeSourceStatus[];
  errors: string[];
}> {
  const { question, domains, enabledSources, useGeminiRefinement = true } = params;
  const extracted = extractScientificTerminology(question, domains);

  // 1. Run primary targeted query across enabled sources
  const primaryQuery = extracted.queries[0];
  const primaryRes = await gatherRealLiterature(
    primaryQuery,
    extracted.domains,
    enabledSources
  );

  // 2. Run targeted multi-query searches (canonical mechanism, foundational, contradictory)
  const extraQueries = [
    ...extracted.queries.slice(1),
    extracted.contradictoryQuery,
    extracted.foundationalQuery,
  ].slice(0, 3);

  const activeSet = new Set<KnowledgeSourceId>(
    enabledSources && enabledSources.length > 0
      ? enabledSources
      : ['OpenAlex', 'arXiv', 'Crossref', 'IACRePrint', 'NIST_IETF', 'PubMed', 'Wikidata', 'NASA']
  );

  const extraCalls: Array<Promise<Citation[]>> = [];
  for (const q of extraQueries) {
    if (activeSet.has('OpenAlex')) extraCalls.push(searchOpenAlex(q, 4));
    if (activeSet.has('arXiv')) extraCalls.push(searchArxiv(q, 3));
    if (activeSet.has('Crossref')) extraCalls.push(searchCrossref(q, 3));
    if (activeSet.has('SemanticScholar')) extraCalls.push(searchSemanticScholar(q, 3));
    if (activeSet.has('IACRePrint')) extraCalls.push(searchIacrEprint(q, 3));
    if (activeSet.has('NIST_IETF')) extraCalls.push(searchNistAndIetfStandards(q, 3));
  }

  const extraSettled = await Promise.allSettled(extraCalls);
  const allCandidatesRaw: Citation[] = [...primaryRes.citations];
  for (const r of extraSettled) {
    if (r.status === 'fulfilled') {
      allCandidatesRaw.push(...r.value);
    }
  }

  // Deduplicate by normalized title
  const seen = new Set<string>();
  const uniqueCandidates: Citation[] = [];
  for (const c of allCandidatesRaw) {
    const key = c.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    uniqueCandidates.push(c);
  }

  // 3. Deterministic abstract-level scoring
  const detMap = new Map<
    string,
    { relevanceScore: number; accepted: boolean; reason: string; stance: EvaluatedCitation['stance'] }
  >();
  for (const c of uniqueCandidates) {
    detMap.set(
      c.id,
      scoreCitationRelevanceDeterministic({
        question,
        terms: extracted.terms,
        domains: extracted.domains,
        citation: c,
        matchedProfile: extracted.matchedProfile,
      })
    );
  }

  // 4. Optional Gemini semantic abstract refinement
  const finalScores = useGeminiRefinement
    ? await refineEvaluationWithGemini(question, uniqueCandidates, detMap)
    : detMap;

  const accepted: EvaluatedCitation[] = [];
  const rejected: RejectedCitationLog[] = [];

  for (const c of uniqueCandidates) {
    const ev = finalScores.get(c.id) || detMap.get(c.id)!;
    if (ev.accepted) {
      accepted.push({
        ...c,
        relevanceScore: ev.relevanceScore,
        relevanceReason: ev.reason,
        stance: ev.stance,
      });
    } else {
      rejected.push({
        id: c.id,
        title: c.title,
        source: c.source,
        reason: ev.reason,
        relevanceScore: ev.relevanceScore,
      });
    }
  }

  // 5. Explore citation graph via OpenAlex referenced works on top accepted OpenAlex hits
  let citationGraphExplored = false;
  const topOpenAlexIds = accepted
    .filter((c) => c.source === 'OpenAlex')
    .slice(0, 2)
    .map((c) => c.id.replace(/^OA:/, ''));

  if (topOpenAlexIds.length > 0 && activeSet.has('OpenAlex')) {
    try {
      const refWorks = await fetchOpenAlexWorksByIds(topOpenAlexIds, 4);
      if (refWorks.length > 0) {
        citationGraphExplored = true;
        for (const rw of refWorks) {
          const key = rw.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
          if (seen.has(key)) continue;
          seen.add(key);
          const ev = scoreCitationRelevanceDeterministic({
            question,
            terms: extracted.terms,
            domains: extracted.domains,
            citation: rw,
            matchedProfile: extracted.matchedProfile,
          });
          if (ev.accepted) {
            accepted.push({
              ...rw,
              relevanceScore: ev.relevanceScore,
              relevanceReason: `${ev.reason} (via citation graph)`,
              stance: ev.stance === 'supporting' ? 'foundational' : ev.stance,
            });
          }
        }
      }
    } catch {
      // ignore citation graph fetch errors cleanly
    }
  }

  // Sort accepted citations by relevanceScore + citation count
  accepted.sort((a, b) => {
    const scoreA = a.relevanceScore + Math.log10((a.citedByCount || 0) + 1) * 8;
    const scoreB = b.relevanceScore + Math.log10((b.citedByCount || 0) + 1) * 8;
    return scoreB - scoreA;
  });

  const finalAccepted = accepted.slice(0, 10);
  const contradictoryFound = finalAccepted.filter((c) => c.stance === 'contradictory').length;
  const foundationalFound = finalAccepted.filter((c) => c.stance === 'foundational').length;

  const retrievalStatus: SemanticRetrievalReport['retrievalStatus'] =
    finalAccepted.length >= 2 ? 'complete' : 'incomplete';
  const incompleteReason =
    retrievalStatus === 'incomplete'
      ? `Only ${finalAccepted.length} domain-relevant citation(s) passed abstract filtering (${rejected.length} off-topic hit(s) rejected). Missing relevant hits MUST NOT be interpreted as novelty.`
      : undefined;

  return {
    citations: finalAccepted,
    report: {
      extractedTerms: extracted.terms,
      domainClassification: extracted.domains,
      searchQueriesUsed: [primaryQuery, ...extraQueries],
      retrievalStatus,
      incompleteReason,
      acceptedCitations: finalAccepted,
      rejectedTangential: rejected.slice(0, 20),
      contradictoryFound,
      foundationalFound,
      citationGraphExplored,
    },
    sourcesQueried: primaryRes.sourcesQueried,
    sourceStatuses: primaryRes.sourceStatuses,
    errors: primaryRes.errors,
  };
}
