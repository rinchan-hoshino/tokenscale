import pricing from '../../data/pricing-2026.json';

export interface LlmApiInput {
  dailyRequests: number;
  systemPromptTokens: number;
  dynamicInputTokens: number;
  outputTokens: number;
  cacheHitRate: number; // 0 to 0.95
  reasoningMultiplier: number; // 1.0 to 5.0
  useBatchApi: boolean;
}

export interface LlmModelCost {
  id: string;
  name: string;
  provider: string;
  tier: string;
  isReasoning: boolean;
  monthlyInputCost: number;
  monthlyCachedCost: number;
  monthlyOutputCost: number;
  monthlyTotal: number;
  monthlyWithoutCache: number;
  cacheSavingsUsd: number;
  costPer1kRequests: number;
}

export interface LlmApiResult {
  monthlyRequests: number;
  monthlyInputTokensM: number;
  monthlyOutputTokensM: number;
  models: LlmModelCost[];
  cheapestModel: LlmModelCost;
  flagshipModel: LlmModelCost;
  cacheSensitivity: {
    cacheRates: number[];
    series: {
      id: string;
      name: string;
      costs: number[];
    }[];
  };
}

export const LLM_API_PRESETS: Record<string, LlmApiInput> = {
  mvp: {
    dailyRequests: 2500,
    systemPromptTokens: 1500,
    dynamicInputTokens: 600,
    outputTokens: 450,
    cacheHitRate: 0.60,
    reasoningMultiplier: 1.5,
    useBatchApi: false,
  },
  scaleup: {
    dailyRequests: 45000,
    systemPromptTokens: 3200,
    dynamicInputTokens: 1200,
    outputTokens: 700,
    cacheHitRate: 0.75,
    reasoningMultiplier: 2.0,
    useBatchApi: false,
  },
  enterprise: {
    dailyRequests: 350000,
    systemPromptTokens: 6000,
    dynamicInputTokens: 2000,
    outputTokens: 900,
    cacheHitRate: 0.85,
    reasoningMultiplier: 2.5,
    useBatchApi: true,
  },
};

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));
}

export interface LongContextTier {
  thresholdTokens: number;
  inclusive: boolean;
  inputPer1M: number;
  cachedInputPer1M: number;
  outputPer1M: number;
}

export interface LlmPricingModel {
  id: string;
  name: string;
  provider: string;
  tier: string;
  contextWindow?: number;
  inputPer1M: number;
  cachedInputPer1M: number;
  outputPer1M: number;
  supportsBatch: boolean;
  batchDiscount: number;
  isReasoning: boolean;
  longContextTier?: LongContextTier;
  tierNote?: string;
}

export function computeSingleLlmModelCost(
  m: LlmPricingModel,
  raw: LlmApiInput,
  hitRateOverride?: number
): LlmModelCost {
  const dailyRequests = clamp(raw.dailyRequests, 1, 10_000_000);
  const systemPromptTokens = clamp(raw.systemPromptTokens, 0, 200_000);
  const dynamicInputTokens = clamp(raw.dynamicInputTokens, 0, 200_000);
  const outputTokens = clamp(raw.outputTokens, 1, 100_000);
  const hitRate = clamp(hitRateOverride ?? raw.cacheHitRate, 0, 0.95);
  const reasoningMultiplier = clamp(raw.reasoningMultiplier, 1, 10);
  const useBatchApi = Boolean(raw.useBatchApi);

  const monthlyRequests = dailyRequests * 30;
  const totalInputPerReq = systemPromptTokens + dynamicInputTokens;
  const monthlyInputTokensM = (monthlyRequests * totalInputPerReq) / 1_000_000;

  const discountMultiplier = useBatchApi && m.supportsBatch ? 1 - m.batchDiscount : 1.0;
  const useLongContext = Boolean(
    m.longContextTier &&
      (m.longContextTier.inclusive
        ? totalInputPerReq >= m.longContextTier.thresholdTokens
        : totalInputPerReq > m.longContextTier.thresholdTokens)
  );
  const inputPer1M = useLongContext ? m.longContextTier!.inputPer1M : m.inputPer1M;
  const cachedInputPer1M = useLongContext ? m.longContextTier!.cachedInputPer1M : m.cachedInputPer1M;
  const outputPer1M = useLongContext ? m.longContextTier!.outputPer1M : m.outputPer1M;

  const cachedSystemTokensM = (monthlyRequests * systemPromptTokens * hitRate) / 1_000_000;
  const uncachedInputTokensM =
    (monthlyRequests * (systemPromptTokens * (1 - hitRate) + dynamicInputTokens)) / 1_000_000;
  const effectiveOutputTokensM =
    (monthlyRequests * outputTokens * (m.isReasoning ? reasoningMultiplier : 1.0)) / 1_000_000;

  const monthlyInputCost = uncachedInputTokensM * inputPer1M * discountMultiplier;
  const monthlyCachedCost = cachedSystemTokensM * cachedInputPer1M * discountMultiplier;
  const monthlyOutputCost = effectiveOutputTokensM * outputPer1M * discountMultiplier;
  const monthlyTotal = monthlyInputCost + monthlyCachedCost + monthlyOutputCost;

  const monthlyWithoutCache =
    (monthlyInputTokensM * inputPer1M + effectiveOutputTokensM * outputPer1M) * discountMultiplier;
  const cacheSavingsUsd = Math.max(0, monthlyWithoutCache - monthlyTotal);
  const costPer1kRequests = (monthlyTotal / monthlyRequests) * 1000;

  return {
    id: m.id,
    name: m.name,
    provider: m.provider,
    tier: m.tier,
    isReasoning: m.isReasoning,
    monthlyInputCost,
    monthlyCachedCost,
    monthlyOutputCost,
    monthlyTotal,
    monthlyWithoutCache,
    cacheSavingsUsd,
    costPer1kRequests,
  };
}

export function calculateLlmApiCost(raw: LlmApiInput): LlmApiResult {
  const dailyRequests = clamp(raw.dailyRequests, 1, 10_000_000);
  const systemPromptTokens = clamp(raw.systemPromptTokens, 0, 200_000);
  const dynamicInputTokens = clamp(raw.dynamicInputTokens, 0, 200_000);
  const outputTokens = clamp(raw.outputTokens, 1, 100_000);
  const cacheHitRate = clamp(raw.cacheHitRate, 0, 0.95);

  const monthlyRequests = dailyRequests * 30;
  const totalInputPerReq = systemPromptTokens + dynamicInputTokens;
  const monthlyInputTokensM = (monthlyRequests * totalInputPerReq) / 1_000_000;
  const monthlyOutputTokensM = (monthlyRequests * outputTokens) / 1_000_000;

  const catalog = pricing.llmApiModels as LlmPricingModel[];

  const models = catalog
    .map((m) => computeSingleLlmModelCost(m, raw, cacheHitRate))
    .sort((a, b) => a.monthlyTotal - b.monthlyTotal);

  const cheapestModel = models[0];
  const flagshipModel = models.find((m) => m.id === 'claude-sonnet-5.5') ?? models[models.length - 1];

  const cacheRates = [0, 0.25, 0.5, 0.75, 0.95];
  const sensitivityIds = ['claude-sonnet-5.5', 'gpt-6.2-sol', 'gemini-4-carbon', 'gpt-6.1-terra'];
  const series = sensitivityIds
    .map((id) => catalog.find((m) => m.id === id))
    .filter((m): m is NonNullable<typeof m> => Boolean(m))
    .map((m) => ({
      id: m.id,
      name: m.name,
      costs: cacheRates.map((r) => computeSingleLlmModelCost(m, raw, r).monthlyTotal),
    }));

  return {
    monthlyRequests,
    monthlyInputTokensM,
    monthlyOutputTokensM,
    models,
    cheapestModel,
    flagshipModel,
    cacheSensitivity: {
      cacheRates,
      series,
    },
  };
}
