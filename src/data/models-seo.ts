import pricing from './pricing-2026.json';
import { withBase } from './simulators';
import {
  computeSingleLlmModelCost,
  type LlmApiInput,
  type LlmPricingModel,
} from '../lib/calculators/llm-api';

export const ALL_LLM_MODELS: LlmPricingModel[] = pricing.llmApiModels as LlmPricingModel[];

export function toModelShortSlug(id: string): string {
  return id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function toModelSlug(id: string): string {
  return `${toModelShortSlug(id)}-pricing`;
}

export function modelHref(id: string): string {
  return withBase(`/models/${toModelSlug(id)}/`);
}

export function formatRate(usdPer1M: number): string {
  if (usdPer1M >= 1) return `$${usdPer1M.toFixed(2)}`;
  if (usdPer1M >= 0.01) {
    const s = usdPer1M.toFixed(3);
    return `$${s.endsWith('0') ? usdPer1M.toFixed(2) : s}`;
  }
  return `$${usdPer1M.toFixed(3)}`;
}

export function formatContextWindow(tokens?: number): string {
  if (!tokens) return 'Standard (provider default)';
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(2)}M tokens`;
  }
  return `${Math.round(tokens / 1000).toLocaleString('en-US')}K tokens`;
}

export function cacheDiscountPct(m: LlmPricingModel): number {
  if (m.inputPer1M <= 0) return 0;
  return Math.round((1 - m.cachedInputPer1M / m.inputPer1M) * 100);
}

export interface MonthlyScenario {
  label: string;
  dailyRequests: number;
  monthlyRequestsLabel: string;
  standardMonthly: number;
  batchMonthly: number | null;
  costPer1k: number;
}

export const SCENARIO_WORKLOAD_BASE: Omit<LlmApiInput, 'dailyRequests' | 'useBatchApi'> = {
  systemPromptTokens: 1500,
  dynamicInputTokens: 500,
  outputTokens: 500,
  cacheHitRate: 0.75,
  reasoningMultiplier: 1.5,
};

export function getModelScenarios(m: LlmPricingModel): MonthlyScenario[] {
  const volumes = [
    { label: '10K requests / day', dailyRequests: 10_000, monthlyRequestsLabel: '300K req/mo' },
    { label: '100K requests / day', dailyRequests: 100_000, monthlyRequestsLabel: '3M req/mo' },
    { label: '1M requests / day', dailyRequests: 1_000_000, monthlyRequestsLabel: '30M req/mo' },
  ];

  return volumes.map((v) => {
    const std = computeSingleLlmModelCost(m, {
      ...SCENARIO_WORKLOAD_BASE,
      dailyRequests: v.dailyRequests,
      useBatchApi: false,
    });
    const batch = m.supportsBatch
      ? computeSingleLlmModelCost(m, {
          ...SCENARIO_WORKLOAD_BASE,
          dailyRequests: v.dailyRequests,
          useBatchApi: true,
        }).monthlyTotal
      : null;

    return {
      label: v.label,
      dailyRequests: v.dailyRequests,
      monthlyRequestsLabel: v.monthlyRequestsLabel,
      standardMonthly: std.monthlyTotal,
      batchMonthly: batch,
      costPer1k: std.costPer1kRequests,
    };
  });
}

export interface ComparisonPair {
  slug: string;
  href: string;
  modelA: LlmPricingModel;
  modelB: LlmPricingModel;
  tierGroup: string;
}

const CURATED_PAIR_IDS: [string, string, string][] = [
  // Frontier matchups
  ['gpt-6.2-astra', 'claude-opus-5.5', 'Frontier'],
  ['gpt-6.2-astra', 'claude-fable-5.2', 'Frontier'],
  ['gpt-6.2-astra', 'gemini-4-carbon', 'Frontier'],
  ['claude-opus-5.5', 'gemini-4-carbon', 'Frontier'],
  ['claude-fable-5.2', 'gemini-4-carbon', 'Frontier'],
  // Flagship matchups
  ['gpt-6.2-sol', 'claude-sonnet-5.5', 'Flagship'],
  ['gpt-6.2-sol', 'gemini-4-neon', 'Flagship'],
  ['gpt-6.2-sol', 'grok-4.7', 'Flagship'],
  ['gpt-6.2-sol', 'qwen-4-max', 'Flagship'],
  ['claude-sonnet-5.5', 'gemini-4-neon', 'Flagship'],
  ['claude-sonnet-5.5', 'grok-4.7', 'Flagship'],
  ['claude-sonnet-5.5', 'qwen-4-max', 'Flagship'],
  ['gemini-4-neon', 'grok-4.7', 'Flagship'],
  ['gemini-4-neon', 'qwen-4-max', 'Flagship'],
  // Reasoning & Efficient matchups
  ['deepseek-v4-pro', 'claude-sonnet-5.5', 'Reasoning & Efficient'],
  ['deepseek-v4-pro', 'gpt-6.2-sol', 'Reasoning & Efficient'],
  ['gpt-6.1-terra', 'gemini-4-hydrogen', 'Reasoning & Efficient'],
  ['gpt-6.1-terra', 'deepseek-v4-pro', 'Reasoning & Efficient'],
  ['gpt-6.1-terra', 'amazon-ergo-1.0', 'Reasoning & Efficient'],
  ['amazon-ergo-1.0', 'deepseek-v4-pro', 'Reasoning & Efficient'],
  // High-volume & Budget matchups
  ['gemini-3.8-flash', 'deepseek-v4.1-flash', 'High-Volume & Budget'],
  ['claude-haiku-5.5', 'deepseek-v4.1-flash', 'High-Volume & Budget'],
  ['gpt-6-luna', 'claude-haiku-5.5', 'High-Volume & Budget'],
  ['gpt-6-luna', 'gemini-3.5-flash-lite', 'High-Volume & Budget'],
];

export function getComparisonPairs(): ComparisonPair[] {
  const byId = new Map(ALL_LLM_MODELS.map((m) => [m.id, m]));
  const pairs: ComparisonPair[] = [];
  const seen = new Set<string>();

  for (const [idA, idB, tierGroup] of CURATED_PAIR_IDS) {
    const modelA = byId.get(idA);
    const modelB = byId.get(idB);
    if (!modelA || !modelB) continue;
    const slug = `${toModelShortSlug(modelA.id)}-vs-${toModelShortSlug(modelB.id)}`;
    if (seen.has(slug)) continue;
    seen.add(slug);
    pairs.push({
      slug,
      href: withBase(`/compare/${slug}/`),
      modelA,
      modelB,
      tierGroup,
    });
  }

  return pairs;
}

export function getRelatedComparisons(modelId: string): ComparisonPair[] {
  return getComparisonPairs().filter((p) => p.modelA.id === modelId || p.modelB.id === modelId);
}

export function getAlternativeModels(model: LlmPricingModel, limit = 4): LlmPricingModel[] {
  return ALL_LLM_MODELS.filter((m) => m.id !== model.id)
    .sort((a, b) => {
      const aDiff = Math.abs(a.outputPer1M - model.outputPer1M) + Math.abs(a.inputPer1M - model.inputPer1M);
      const bDiff = Math.abs(b.outputPer1M - model.outputPer1M) + Math.abs(b.inputPer1M - model.inputPer1M);
      const aSameProviderPenalty = a.provider === model.provider ? 5 : 0;
      const bSameProviderPenalty = b.provider === model.provider ? 5 : 0;
      return aDiff + aSameProviderPenalty - (bDiff + bSameProviderPenalty);
    })
    .slice(0, limit);
}

export function formatPriceDiff(rateA: number, rateB: number, nameA: string, nameB: string): string {
  if (Math.abs(rateA - rateB) < 1e-6) return 'Equal rate';
  if (rateA < rateB) {
    const pct = Math.round(((rateB - rateA) / rateB) * 100);
    return `${nameA} is ${pct}% cheaper`;
  }
  const pct = Math.round(((rateA - rateB) / rateA) * 100);
  return `${nameB} is ${pct}% cheaper`;
}
