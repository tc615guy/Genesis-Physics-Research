import crypto from 'crypto';
import type {
  BlindModelSubmission,
  CanonicalEvidenceLabel,
  HypothesisData,
  ModelProviderId,
  ModelRoleConfig,
  MultiModelConsensusReport,
  ResearchModelRole,
} from '../src/types/genesis.ts';
import { generateWithFreeFallback } from './geminiClient.ts';

function sha256Text(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * Default Provider & Role Configurations
 * Configured out of the box with the free-tier Gemini models,
 * with standard pluggable endpoints for Claude, OpenAI, and Ollama.
 */
export const DEFAULT_MODEL_ROLE_CONFIGS: ModelRoleConfig[] = [
  {
    role: 'independent_discoverer',
    provider: 'gemini',
    modelName: 'gemini-4-hydrogen',
    temperature: 0.7,
    maxTokens: 2048,
    systemDirective:
      'You are the Independent Discoverer. Reason strictly from first principles. Formulate original hypotheses without bias from established literature.',
    isAvailable: true,
    rateLimitRpm: 15,
    costPerMegaTokenUsd: 0,
  },
  {
    role: 'mathematical_theorist',
    provider: 'gemini',
    modelName: 'gemini-4-hydrogen',
    temperature: 0.2,
    maxTokens: 2048,
    systemDirective:
      'You are the Mathematical Theorist. Derive explicit mathematical equations, specify variable domains, check dimensional homogeneity, and state all assumptions.',
    isAvailable: true,
    rateLimitRpm: 15,
    costPerMegaTokenUsd: 0,
  },
  {
    role: 'proof_developer',
    provider: 'gemini',
    modelName: 'gemini-4-hydrogen',
    temperature: 0.1,
    maxTokens: 2048,
    systemDirective:
      'You are the Formal Proof Developer. Construct proof sketches, reductions, and Lean 4 specifications. Explicitly forbid "sorry" or unapproved axioms.',
    isAvailable: true,
    rateLimitRpm: 15,
    costPerMegaTokenUsd: 0,
  },
  {
    role: 'literature_investigator',
    provider: 'gemini',
    modelName: 'gemini-3.5-flash-lite',
    temperature: 0.3,
    maxTokens: 1536,
    systemDirective:
      'You are the Literature Investigator. Analyze prior art across IACR, NIST, arXiv, and patents. Never claim novelty from zero matches.',
    isAvailable: true,
    rateLimitRpm: 30,
    costPerMegaTokenUsd: 0,
  },
  {
    role: 'experimental_scientist',
    provider: 'gemini',
    modelName: 'gemini-4-hydrogen',
    temperature: 0.2,
    maxTokens: 2048,
    systemDirective:
      'You are the Experimental Scientist. Design falsifiable pre-registered protocols and Python sandbox tests. Separate empirical data from synthetic simulations.',
    isAvailable: true,
    rateLimitRpm: 15,
    costPerMegaTokenUsd: 0,
  },
  {
    role: 'adversarial_critic',
    provider: 'gemini',
    modelName: 'gemini-4-hydrogen',
    temperature: 0.4,
    maxTokens: 2048,
    systemDirective:
      'You are the Adversarial Critic. Search for counterexamples, boundary-condition failures, circular reasoning, and hidden assumptions.',
    isAvailable: true,
    rateLimitRpm: 15,
    costPerMegaTokenUsd: 0,
  },
  {
    role: 'verification_specialist',
    provider: 'gemini',
    modelName: 'gemini-3.5-flash-lite',
    temperature: 0.1,
    maxTokens: 2048,
    systemDirective:
      'You are the Verification Specialist. Audit derivations step by step. Distinguish necessary vs sufficient conditions and audit asymptotic bounds.',
    isAvailable: true,
    rateLimitRpm: 30,
    costPerMegaTokenUsd: 0,
  },
  {
    role: 'research_executive',
    provider: 'gemini',
    modelName: 'gemini-4-hydrogen',
    temperature: 0.2,
    maxTokens: 2048,
    systemDirective:
      'You are the Research Executive. Reassemble evidence from independent submissions. Model agreement never substitutes for empirical proof.',
    isAvailable: true,
    rateLimitRpm: 15,
    costPerMegaTokenUsd: 0,
  },
];

const ALLOWED_PROVIDERS: ReadonlySet<ModelProviderId> = new Set([
  'gemini',
  'openrouter',
  'claude',
  'openai',
  'ollama_local',
  'custom_endpoint',
]);

const ALLOWED_ROLES: ReadonlySet<ResearchModelRole> = new Set([
  'independent_discoverer',
  'mathematical_theorist',
  'proof_developer',
  'literature_investigator',
  'experimental_scientist',
  'adversarial_critic',
  'verification_specialist',
  'research_executive',
]);

const SAFE_MODEL_SLUG_RE = /^[a-zA-Z0-9._:/-]+$/;

export function getProviderAvailability(): Record<ModelProviderId, boolean> {
  return {
    gemini: Boolean(process.env.GEMINI_API_KEY),
    openrouter: Boolean(process.env.OPENROUTER_API_KEY),
    openai: Boolean(process.env.OPENAI_API_KEY),
    claude: Boolean(process.env.ANTHROPIC_API_KEY),
    ollama_local: Boolean(process.env.OLLAMA_BASE_URL),
    custom_endpoint: false,
  };
}

export function sanitizeRoleConfigs(raw: unknown): ModelRoleConfig[] {
  if (!Array.isArray(raw)) {
    throw new Error('Array of model role configs required.');
  }

  const defaultsByRole = new Map<ResearchModelRole, ModelRoleConfig>(
    DEFAULT_MODEL_ROLE_CONFIGS.map((cfg) => [cfg.role, cfg])
  );
  const availability = getProviderAvailability();
  const seen = new Set<ResearchModelRole>();
  const sanitized: ModelRoleConfig[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const role = rec.role as ResearchModelRole;
    if (!ALLOWED_ROLES.has(role) || seen.has(role)) continue;
    seen.add(role);

    const base = defaultsByRole.get(role)!;
    const provider = ALLOWED_PROVIDERS.has(rec.provider as ModelProviderId)
      ? (rec.provider as ModelProviderId)
      : base.provider;

    const rawModel = typeof rec.modelName === 'string' ? rec.modelName.trim() : '';
    const modelName =
      rawModel.length > 0 && rawModel.length <= 120 && SAFE_MODEL_SLUG_RE.test(rawModel)
        ? rawModel
        : provider === 'openrouter'
          ? 'openai/gpt-4o'
          : provider === 'openai'
            ? 'gpt-4o'
            : provider === 'claude'
              ? 'claude-3-7-sonnet-20250219'
              : base.modelName;

    const rawTemp = Number(rec.temperature);
    const temperature = Number.isFinite(rawTemp)
      ? Math.min(2, Math.max(0, rawTemp))
      : base.temperature;

    const rawMaxTokens = Number(rec.maxTokens);
    const maxTokens = Number.isFinite(rawMaxTokens)
      ? Math.min(8192, Math.max(128, Math.round(rawMaxTokens)))
      : base.maxTokens;

    const systemDirective =
      typeof rec.systemDirective === 'string' && rec.systemDirective.trim().length > 0
        ? rec.systemDirective.trim().slice(0, 1000)
        : base.systemDirective;

    sanitized.push({
      ...base,
      role,
      provider,
      modelName,
      temperature,
      maxTokens,
      systemDirective,
      isAvailable: availability[provider],
    });
  }

  for (const base of DEFAULT_MODEL_ROLE_CONFIGS) {
    if (!seen.has(base.role)) {
      sanitized.push({ ...base, isAvailable: availability[base.provider] });
    }
  }

  return sanitized;
}

export async function invokeRoleModel(params: {
  config: ModelRoleConfig;
  prompt: string;
}): Promise<{ text: string; reached: boolean }> {
  const { config, prompt } = params;

  // 1. If provider is Gemini (default free tier):
  if (config.provider === 'gemini') {
    try {
      const response = await generateWithFreeFallback({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `${config.systemDirective}\n\nTask:\n${prompt}`,
              },
            ],
          },
        ],
        config: {
          temperature: config.temperature,
          maxOutputTokens: config.maxTokens,
        },
      });
      return { text: response.text || '', reached: Boolean(response.text) };
    } catch {
      return {
        text: `[${config.role} Unavailable]: Gemini request failed or entered rate-limit cooldown.`,
        reached: false,
      };
    }
  }

  // 2. OpenRouter unified gateway (server-side key only; fixed official endpoint)
  if (config.provider === 'openrouter') {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return {
        text: `[${config.role} Not Configured]: OPENROUTER_API_KEY is not set in server Secrets.`,
        reached: false,
      };
    }
    const modelSlug = SAFE_MODEL_SLUG_RE.test(config.modelName || '')
      ? config.modelName
      : 'openai/gpt-4o';
    try {
      const referer =
        process.env.APP_URL && /^https?:\/\//i.test(process.env.APP_URL)
          ? process.env.APP_URL
          : 'https://genesis-brain.local';
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': referer,
          'X-Title': 'GENESIS BRAIN',
        },
        body: JSON.stringify({
          model: modelSlug,
          messages: [
            { role: 'system', content: config.systemDirective },
            { role: 'user', content: prompt },
          ],
          temperature: config.temperature,
          max_tokens: config.maxTokens,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) {
        return {
          text: `[${config.role} OpenRouter Error]: Request to ${modelSlug} returned HTTP ${res.status}.`,
          reached: false,
        };
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content || '';
      return { text, reached: Boolean(text) };
    } catch {
      return {
        text: `[${config.role} OpenRouter Error]: Network error or timeout calling ${modelSlug}.`,
        reached: false,
      };
    }
  }

  // 3. Direct Claude / OpenAI hooks (server-side keys only)
  if (config.provider === 'claude') {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return {
        text: `[${config.role} Not Configured]: ANTHROPIC_API_KEY is not set in server Secrets.`,
        reached: false,
      };
    }
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: config.modelName || 'claude-3-7-sonnet-20250219',
          max_tokens: config.maxTokens,
          temperature: config.temperature,
          system: config.systemDirective,
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) {
        return {
          text: `[${config.role} Anthropic Error]: HTTP ${res.status}.`,
          reached: false,
        };
      }
      const data = (await res.json()) as { content?: Array<{ text?: string }> };
      const text = data.content?.[0]?.text || '';
      return { text, reached: Boolean(text) };
    } catch {
      return {
        text: `[${config.role} Anthropic Error]: Network error or timeout.`,
        reached: false,
      };
    }
  }

  if (config.provider === 'openai') {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return {
        text: `[${config.role} Not Configured]: OPENAI_API_KEY is not set in server Secrets.`,
        reached: false,
      };
    }
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: config.modelName || 'gpt-4o',
          messages: [
            { role: 'system', content: config.systemDirective },
            { role: 'user', content: prompt },
          ],
          temperature: config.temperature,
          max_tokens: config.maxTokens,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) {
        return {
          text: `[${config.role} OpenAI Error]: HTTP ${res.status}.`,
          reached: false,
        };
      }
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = data.choices?.[0]?.message?.content || '';
      return { text, reached: Boolean(text) };
    } catch {
      return {
        text: `[${config.role} OpenAI Error]: Network error or timeout.`,
        reached: false,
      };
    }
  }

  return {
    text: `[${config.role} Not Configured]: Provider '${config.provider}' is not enabled on this server.`,
    reached: false,
  };
}

/**
 * Phase 1: Blind Independent Evaluation
 * Runs the selected models/roles in isolation without cross-agent contamination.
 */
export async function executeBlindMultiModelEvaluation(params: {
  investigationId: string;
  question: string;
  hypothesis: HypothesisData;
  mathIntegrityPassed: boolean;
  roleConfigs?: ModelRoleConfig[];
}): Promise<MultiModelConsensusReport> {
  const { investigationId, question, hypothesis, mathIntegrityPassed, roleConfigs = DEFAULT_MODEL_ROLE_CONFIGS } = params;
  const submissions: BlindModelSubmission[] = [];
  const now = new Date().toISOString();

  // Prompt that provides only the raw question, statement, and mathematical form — zero peer answers!
  const blindPrompt = `Research Question: "${question}"
Hypothesis Statement: "${hypothesis.statement}"
Mathematical Form: "${hypothesis.mathematicalForm || 'None specified'}"
Declared Assumptions: ${(hypothesis.assumptions || []).join('; ') || 'None'}
Declared Invariants: ${(hypothesis.invariants || []).join('; ') || 'None'}
Mathematical Model Consistency Audit: ${mathIntegrityPassed ? 'PASSED (deterministic symbolic check)' : 'FAILED / UNVERIFIED'}

CRITICAL INSTRUCTIONS:
1. Provide your substantive analysis from your specific role's perspective.
2. State your proposed evidence label (one of: SPECULATIVE_HYPOTHESIS, MATHEMATICALLY_CONSISTENT_CANDIDATE, EXPERIMENTALLY_SUPPORTED, CONDITIONALLY_PROVEN, FORMALLY_VERIFIED, FALSIFIED, INCONCLUSIVE).
3. List 1-3 specific objections or potential counterexamples.
4. Estimate your confidence (0-100%).
Provide your answer cleanly.`;

  const reachedSubmissions: BlindModelSubmission[] = [];

  for (const cfg of roleConfigs.slice(0, 8)) {
    let outputText = '';
    let reached = false;
    try {
      const result = await invokeRoleModel({ config: cfg, prompt: blindPrompt });
      outputText = result.text;
      reached = result.reached;
    } catch (err) {
      outputText = `Role evaluation skipped due to quota or transient error: ${err instanceof Error ? err.message : String(err)}`;
      reached = false;
    }

    const blindHash = sha256Text(`${cfg.role}:${cfg.provider}:${cfg.modelName}:${outputText}`);

    // Parse verdict honestly: unreached models must remain INCONCLUSIVE with 0 confidence
    let verdict: CanonicalEvidenceLabel = reached ? 'SPECULATIVE_HYPOTHESIS' : 'INCONCLUSIVE';
    if (reached) {
      if (/\bFALSIFIED\b/i.test(outputText)) verdict = 'FALSIFIED';
      else if (/\bFORMALLY_VERIFIED\b/i.test(outputText)) verdict = 'CONDITIONALLY_PROVEN'; // Guard against premature claim
      else if (/\bCONDITIONALLY_PROVEN\b/i.test(outputText)) verdict = 'CONDITIONALLY_PROVEN';
      else if (/\bEXPERIMENTALLY_SUPPORTED\b/i.test(outputText)) verdict = 'EXPERIMENTALLY_SUPPORTED';
      else if (/\bMATHEMATICALLY_CONSISTENT_CANDIDATE\b/i.test(outputText)) verdict = 'MATHEMATICALLY_CONSISTENT_CANDIDATE';
      else if (/\bINCONCLUSIVE\b/i.test(outputText)) verdict = 'INCONCLUSIVE';
    }

    // Parse objections
    const objections: string[] = [];
    if (reached) {
      const lines = outputText.split('\n');
      lines.forEach((l) => {
        if (/^[*-]\s*(objection|counterexample|risk|limitation|flaw)/i.test(l.trim())) {
          objections.push(l.trim().slice(0, 240));
        }
      });
      if (objections.length === 0) {
        objections.push(`Requires machine-checked Lean 4 verification and independent benchmark replication.`);
      }
    } else {
      objections.push(`Provider '${cfg.provider}' (${cfg.modelName}) was not reached; configure its server Secret or switch this role to an available provider.`);
    }

    const sub: BlindModelSubmission = {
      id: `sub_${cfg.role}_${Date.now()}`,
      role: cfg.role,
      provider: cfg.provider,
      modelName: cfg.modelName,
      submittedAt: now,
      claim: outputText.slice(0, 800),
      evidenceCited: reached ? hypothesis.assumptions || [] : [],
      objections: objections.slice(0, 4),
      verdictProposed: verdict,
      confidence: reached ? (mathIntegrityPassed ? 70 : 35) : 0,
      blindSha256: blindHash,
    };
    submissions.push(sub);
    if (reached) reachedSubmissions.push(sub);
  }

  // Phase 2: Post-Submission Evidence Comparison (only across reached models)
  const verdictCounts: Record<string, number> = {};
  reachedSubmissions.forEach((s) => {
    verdictCounts[s.verdictProposed] = (verdictCounts[s.verdictProposed] || 0) + 1;
  });

  const maxAgreementCount = Math.max(...Object.values(verdictCounts), 0);
  const agreementRate =
    reachedSubmissions.length > 0
      ? Math.round((maxAgreementCount / reachedSubmissions.length) * 100)
      : 0;

  // Extract explicit pairwise disagreements across reached models
  const disagreements: MultiModelConsensusReport['disagreements'] = [];
  for (let i = 0; i < reachedSubmissions.length; i++) {
    for (let j = i + 1; j < reachedSubmissions.length; j++) {
      if (reachedSubmissions[i].verdictProposed !== reachedSubmissions[j].verdictProposed) {
        disagreements.push({
          roleA: reachedSubmissions[i].role,
          roleB: reachedSubmissions[j].role,
          topic: 'Evidence Classification',
          divergence: `${reachedSubmissions[i].role} (${reachedSubmissions[i].provider}) proposed ${reachedSubmissions[i].verdictProposed} vs ${reachedSubmissions[j].role} (${reachedSubmissions[j].provider}) proposed ${reachedSubmissions[j].verdictProposed}`,
        });
      }
    }
  }

  const consensusDisclaimer =
    'EPISTEMIC RULE: Model consensus or multi-agent agreement NEVER substitutes for empirical evidence or machine-checked formal proof. Consensus measures deliberative convergence, not ground truth.';

  const resolution =
    reachedSubmissions.length === 0
      ? 'No configured model providers returned a response. Check server Secrets (GEMINI_API_KEY / OPENROUTER_API_KEY) and retry.'
      : agreementRate >= 75
        ? `High deliberative convergence (${agreementRate}%) across ${reachedSubmissions.length}/${submissions.length} responding role models. Dominant classification: ${Object.entries(verdictCounts).sort((a, b) => b[1] - a[1])[0]?.[0]}.`
        : `Deliberative divergence observed (${disagreements.length} cross-role disagreements across ${reachedSubmissions.length}/${submissions.length} responding models). Further formal proof and empirical benchmarks required.`;

  return {
    investigationId,
    evaluatedAt: now,
    submissions,
    agreementRate,
    disagreements: disagreements.slice(0, 10),
    evidenceWeightedResolution: resolution,
    consensusDisclaimer,
  };
}
