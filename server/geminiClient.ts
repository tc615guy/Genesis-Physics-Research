import { GoogleGenAI, type GenerateContentParameters, type GenerateContentResponse } from '@google/genai';

export const PRIMARY_FREE_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_FREE_MODEL = 'gemini-3.5-flash-lite';

let primaryCooldownUntil = 0;

function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.toLowerCase().includes('quota')
  );
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('500') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('DEADLINE_EXCEEDED') ||
    msg.toLowerCase().includes('aborted')
  );
}

export function getGeminiClient(timeoutMs = 60000): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: timeoutMs,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function getActiveGeminiModel(): {
  primaryModel: string;
  fallbackModel: string;
  activeModel: string;
  usingFallback: boolean;
} {
  const usingFallback = Date.now() < primaryCooldownUntil;
  return {
    primaryModel: PRIMARY_FREE_MODEL,
    fallbackModel: FALLBACK_FREE_MODEL,
    activeModel: usingFallback ? FALLBACK_FREE_MODEL : PRIMARY_FREE_MODEL,
    usingFallback,
  };
}

async function callWithTransientRetry(
  ai: GoogleGenAI,
  params: GenerateContentParameters,
  maxRetries = 2
): Promise<GenerateContentResponse> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err) {
      lastErr = err;
      if (!isTransientError(err) || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
    }
  }
  throw lastErr;
}

export async function generateWithFreeFallback(
  params: Omit<GenerateContentParameters, 'model'>,
  timeoutMs = 45000
): Promise<GenerateContentResponse> {
  const useFallbackImmediately = Date.now() < primaryCooldownUntil;

  if (!useFallbackImmediately) {
    try {
      const primaryAi = getGeminiClient(Math.min(timeoutMs, 22000));
      return await callWithTransientRetry(
        primaryAi,
        {
          ...params,
          model: PRIMARY_FREE_MODEL,
        },
        0
      );
    } catch (err) {
      if (!isRateLimitError(err) && !isTransientError(err)) {
        throw err;
      }
      // Switch to free-tier fallback for 10 minutes before re-probing primary
      primaryCooldownUntil = Date.now() + 10 * 60 * 1000;
    }
  }

  const fallbackAi = getGeminiClient(timeoutMs);
  return await callWithTransientRetry(
    fallbackAi,
    {
      ...params,
      model: FALLBACK_FREE_MODEL,
    },
    2
  );
}
