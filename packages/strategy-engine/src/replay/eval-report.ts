import { createHash } from 'node:crypto';
import {
  TRADING_SIGNAL_ENGINE_ALGORITHM_ID,
  TRADING_SIGNAL_ENGINE_ALGORITHM_VERSION,
} from '../config.js';
import type { SignalLifecycleEvent, SignalStatus } from '../live/lifecycle.js';
import type { TradeEvaluation } from '../paper/types.js';
import type { EngineMarketEvent, StrategyId } from '../types.js';
import {
  aggregateTradeCosts,
  type ExecutionCostModel,
  parseExecutionCostModel,
} from './cost-model.js';
import {
  computeMetricsByStrategy,
  computePerformanceMetrics,
  isSmallSample,
  type PerformanceMetrics,
  type StrategyMetricsBucket,
} from './metrics.js';
import type { PeriodRole, TimeRange } from './walk-forward.js';

export type DatasetFingerprint = {
  eventCount: number;
  from: number | null;
  to: number | null;
  eventHash: string;
};

export type FeatureEvalSummary = {
  lifecycleEventCount: number;
  statusCounts: Readonly<Record<string, number>>;
  confirmedCount: number;
  invalidatedCount: number;
  expiredCount: number;
  coverageRatio: number | null;
};

export type StrategyEvalSummary = {
  strategy: StrategyId;
  tradeCount: number;
  netProfit: string;
  winRate: number | null;
  averageR: number | null;
  smallSample: boolean;
};

export type EvaluationReport = {
  algorithmId: typeof TRADING_SIGNAL_ENGINE_ALGORITHM_ID;
  algorithmVersion: string;
  configVersion: string;
  costModel: ExecutionCostModel;
  dataset: DatasetFingerprint;
  period: { role: PeriodRole; range: TimeRange } | null;
  metrics: PerformanceMetrics;
  byStrategy: StrategyMetricsBucket[];
  strategyEvals: StrategyEvalSummary[];
  featureEvals: FeatureEvalSummary;
  costs: {
    feesPaid: string;
    slippagePaid: string;
    totalCosts: string;
  };
  smallSample: boolean;
  /** SHA-256 of canonical report payload (excludes wall-clock metadata). */
  reproducibleHash: string;
};

export type BuildEvaluationReportInput = {
  evaluations: readonly TradeEvaluation[];
  events: readonly EngineMarketEvent[];
  lifecycleEvents?: readonly SignalLifecycleEvent[];
  costModel?: Partial<ExecutionCostModel>;
  configVersion: string;
  algorithmVersion?: string;
  period?: { role: PeriodRole; range: TimeRange };
  minimumTradesForConfidence?: number;
};

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const record = value;
  const keys = Object.keys(record).sort();
  const parts: string[] = [];
  for (const key of keys) {
    if (!Object.hasOwn(record, key)) {
      continue;
    }
    const entry = Reflect.get(record, key);
    parts.push(`${JSON.stringify(key)}:${stableStringify(entry)}`);
  }
  return `{${parts.join(',')}}`;
}

export function fingerprintDataset(events: readonly EngineMarketEvent[]): DatasetFingerprint {
  const orderedIds = [...events]
    .map((event) => event.eventId)
    .sort((left, right) => left.localeCompare(right));
  const timestamps = events.map((event) => event.eventTimestamp);
  const from = timestamps.length === 0 ? null : Math.min(...timestamps);
  const to = timestamps.length === 0 ? null : Math.max(...timestamps);
  const eventHash = createHash('sha256').update(orderedIds.join('\n')).digest('hex');
  return {
    eventCount: events.length,
    from,
    to,
    eventHash,
  };
}

function emptyFeatureEvals(): FeatureEvalSummary {
  return {
    lifecycleEventCount: 0,
    statusCounts: {},
    confirmedCount: 0,
    invalidatedCount: 0,
    expiredCount: 0,
    coverageRatio: null,
  };
}

export function summarizeFeatureEvals(
  lifecycleEvents: readonly SignalLifecycleEvent[],
): FeatureEvalSummary {
  if (lifecycleEvents.length === 0) {
    return emptyFeatureEvals();
  }
  const statusCounts: Record<string, number> = {};
  let confirmedCount = 0;
  let invalidatedCount = 0;
  let expiredCount = 0;
  for (const event of lifecycleEvents) {
    const status: SignalStatus = event.status;
    const current = statusCounts[status];
    statusCounts[status] = (current === undefined ? 0 : current) + 1;
    if (status === 'CONFIRMED') {
      confirmedCount += 1;
    } else if (status === 'INVALIDATED') {
      invalidatedCount += 1;
    } else if (status === 'EXPIRED') {
      expiredCount += 1;
    }
  }
  const decided = confirmedCount + invalidatedCount + expiredCount;
  return {
    lifecycleEventCount: lifecycleEvents.length,
    statusCounts,
    confirmedCount,
    invalidatedCount,
    expiredCount,
    coverageRatio: decided === 0 ? null : confirmedCount / decided,
  };
}

function toStrategyEvals(
  buckets: readonly StrategyMetricsBucket[],
  minimumTrades: number,
): StrategyEvalSummary[] {
  return buckets.map((bucket) => ({
    strategy: bucket.strategy,
    tradeCount: bucket.metrics.tradeCount,
    netProfit: String(bucket.metrics.netProfit),
    winRate: bucket.metrics.winRate,
    averageR: bucket.metrics.averageR,
    smallSample: isSmallSample(bucket.metrics.tradeCount, minimumTrades),
  }));
}

function hashReportPayload(payload: Omit<EvaluationReport, 'reproducibleHash'>): string {
  return createHash('sha256').update(stableStringify(payload)).digest('hex');
}

/**
 * Build a reproducible evaluation report for a fixed dataset + cost model.
 */
export function buildEvaluationReport(input: BuildEvaluationReportInput): EvaluationReport {
  const costModel = parseExecutionCostModel(input.costModel);
  const algorithmVersion =
    input.algorithmVersion === undefined
      ? TRADING_SIGNAL_ENGINE_ALGORITHM_VERSION
      : input.algorithmVersion;
  const minimumTrades =
    input.minimumTradesForConfidence === undefined ? 30 : input.minimumTradesForConfidence;
  const metrics = computePerformanceMetrics(input.evaluations);
  const byStrategy = computeMetricsByStrategy(input.evaluations);
  const costs = aggregateTradeCosts(input.evaluations);
  const lifecycleEvents = input.lifecycleEvents === undefined ? [] : input.lifecycleEvents;
  const featureEvals = summarizeFeatureEvals(lifecycleEvents);
  const strategyEvals = toStrategyEvals(byStrategy, minimumTrades);
  const dataset = fingerprintDataset(input.events);

  const withoutHash: Omit<EvaluationReport, 'reproducibleHash'> = {
    algorithmId: TRADING_SIGNAL_ENGINE_ALGORITHM_ID,
    algorithmVersion,
    configVersion: input.configVersion,
    costModel,
    dataset,
    period: input.period === undefined ? null : input.period,
    metrics,
    byStrategy,
    strategyEvals,
    featureEvals,
    costs: {
      feesPaid: String(costs.feesPaid),
      slippagePaid: String(costs.slippagePaid),
      totalCosts: String(costs.totalCosts),
    },
    smallSample: isSmallSample(metrics.tradeCount, minimumTrades),
  };

  return {
    ...withoutHash,
    reproducibleHash: hashReportPayload(withoutHash),
  };
}

/**
 * Compare two reports for deterministic replay equality (byte-equivalent hash).
 */
export function reportsAreDeterministic(left: EvaluationReport, right: EvaluationReport): boolean {
  return left.reproducibleHash === right.reproducibleHash;
}
