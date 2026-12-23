/**
 * AI provider configuration.
 *
 * Everything provider/model related is env-driven — no hard-coded model names
 * in business logic. All keys are server-only; nothing here is exported to
 * client-side code.
 */

import type { ProviderId, TaskType } from './types';

export interface ProviderConfig {
  apiKey?: string;
  defaultModel: string;
  baseURL: string;
}

function pick(...values: Array<string | undefined>): string | undefined {
  return values.find((v) => v && v.trim().length > 0);
}

export const AI_CONFIG: Record<ProviderId, ProviderConfig> = {
  groq: {
    apiKey: process.env.GROQ_API_KEY,
    // GROQ_DEFAULT_MODEL is the new explicit knob; falls back to the legacy
    // AI_MODEL / AI_MODEL_FAST vars so existing deploys keep working.
    defaultModel:
      pick(
        process.env.GROQ_DEFAULT_MODEL,
        process.env.GROQ_FAST_MODEL,
        process.env.AI_MODEL,
        process.env.AI_MODEL_FAST,
      ) || 'llama-3.3-70b-versatile',
    baseURL: 'https://api.groq.com/openai/v1',
  },
  mistral: {
    apiKey: process.env.MISTRAL_API_KEY,
    // MISTRAL_MODEL is the primary knob; MISTRAL_DEFAULT_MODEL kept as legacy alias.
    defaultModel:
      pick(process.env.MISTRAL_MODEL, process.env.MISTRAL_DEFAULT_MODEL) ||
      'mistral-small-latest',
    baseURL: 'https://api.mistral.ai/v1',
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    defaultModel: process.env.OPENAI_DEFAULT_MODEL || 'gpt-4o-mini',
    baseURL: 'https://api.openai.com/v1',
  },
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY,
    defaultModel: process.env.ANTHROPIC_DEFAULT_MODEL || 'claude-sonnet-4-5',
    baseURL: 'https://api.anthropic.com/v1',
  },
};

/**
 * Master switch for task/complexity routing.
 *
 * Defaults to ON so the router picks the best provider (Mistral first). Set
 * AI_ROUTING_ENABLED=false to skip complexity routing (still Mistral first,
 * Groq fallback). Providers without
 * a configured key are filtered out, so enabling routing is safe even when
 * only one provider is available.
 */
export const AI_ROUTING_ENABLED =
  process.env.AI_ROUTING_ENABLED !== 'false';

/**
 * Optional global override: 'auto' (router) | 'groq' | 'mistral' | 'openai'.
 * Lets operators force one provider for testing without touching code.
 */
export const AI_PROVIDER_OVERRIDE = (process.env.AI_PROVIDER ||
  'auto') as ProviderId | 'auto';

export const MISTRAL_ENABLED =
  (process.env.MISTRAL_ENABLED ?? 'true') !== 'false' &&
  Boolean(AI_CONFIG.mistral.apiKey);

export const OPENAI_ENABLED =
  (process.env.OPENAI_ENABLED ?? 'true') !== 'false' &&
  Boolean(AI_CONFIG.openai.apiKey);

export const GROQ_ENABLED =
  (process.env.GROQ_ENABLED ?? 'true') !== 'false' &&
  Boolean(AI_CONFIG.groq.apiKey);

export const ANTHROPIC_ENABLED =
  (process.env.ANTHROPIC_ENABLED ?? 'true') !== 'false' &&
  Boolean(AI_CONFIG.anthropic.apiKey);

// ─── Token & cost guards (Phase 17) ──────────────────────────────────────────

export const AI_LIMITS = {
  /** Per-request caps. */
  MAX_INPUT_TOKENS_PER_REQUEST: Number(
    process.env.MAX_INPUT_TOKENS_PER_REQUEST || 12000,
  ),
  MAX_OUTPUT_TOKENS_PER_REQUEST: Number(
    process.env.MAX_OUTPUT_TOKENS_PER_REQUEST || 8192,
  ),
  /** OpenAI has the strictest limits. */
  MAX_OPENAI_REQUESTS_PER_USER_PER_DAY: Number(
    process.env.MAX_OPENAI_REQUESTS_PER_USER_PER_DAY || 20,
  ),
  MAX_OPENAI_REQUESTS_PER_BUSINESS_PER_DAY: Number(
    process.env.MAX_OPENAI_REQUESTS_PER_BUSINESS_PER_DAY || 40,
  ),
} as const;

/** $ per 1M tokens — used only for estimated-cost reporting. */
export const MODEL_PRICE_PER_1M: Record<string, { input: number; output: number }> = {
  'llama-3.3-70b-versatile': { input: 0.59, output: 0.79 },
  'llama-3.1-8b-instant': { input: 0.05, output: 0.08 },
  'open-mistral-nemo': { input: 0.15, output: 0.15 },
  'mistral-small-latest': { input: 0.1, output: 0.3 },
  'mistral-medium-latest': { input: 0.4, output: 2 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'claude-sonnet-4-5': { input: 3, output: 15 },
  'claude-3-5-haiku-20241022': { input: 0.8, output: 4 },
};

/** Router policy: preferred provider per complexity (Phase 5). */
export const ROUTING_POLICY: Record<
  'LOW' | 'MEDIUM' | 'HIGH',
  ProviderId[]
> = {
  // Mistral is the provider for all tiers. Groq remains only as a secondary
  // fallback if Mistral fails or its key is not configured yet (downtime
  // protection during the switch); it is never preferred. OpenAI/Anthropic
  // are out of the chains entirely (cost).
  LOW: ['mistral', 'groq'],
  MEDIUM: ['mistral', 'groq'],
  HIGH: ['mistral', 'groq'],
};

/** Tasks that prefer a specific provider regardless of complexity. */
export const TASK_PROVIDER_PREFERENCE: Partial<Record<TaskType, ProviderId>> = {
  // No task is pinned away from Mistral anymore. PDF ebooks previously used
  // Claude (Anthropic) and history summaries Groq; both now run on Mistral
  // (PDF on the larger model tier, see TASK_MODELS below).
};

/**
 * Per-task model overrides per provider. Mistral PDFs use the medium tier;
 * the Groq entries only apply if the Groq fallback is ever used. Model names
 * stay configurable (never hard-coded in business logic).
 */
export const TASK_MODELS: Partial<Record<ProviderId, Partial<Record<TaskType, string>>>> = {
  mistral: {
    // Paid, token-gated strict-JSON ebook generation keeps a larger tier
    // (previously Claude Sonnet); everything else uses mistral-small-latest.
    pdf_ebook: process.env.MISTRAL_PDF_MODEL || 'mistral-medium-latest',
  },
  groq: {
    ask_mo_chat: pick(process.env.GROQ_FAST_MODEL, process.env.AI_MODEL_FAST) || 'llama-3.1-8b-instant',
    pdf_ebook: process.env.PDF_MODEL || 'llama-3.3-70b-versatile',
  },
};
