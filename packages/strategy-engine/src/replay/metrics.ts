import { add, compare, divide } from '@moex/decimal';
import { type DecimalString, parseDecimalString } from '@moex/domain';
import { absDecimal, medianDecimal, toNumber } from '../features/math.js';
import type { ExitReason, TradeEvaluation } from '../paper/types.js';
import type { StrategyId } from '../types.js';

export type ExitReasonDistribution = Readonly<Record<string, number>>;

export type PerformanceMetrics = {
  tradeCount: number;
  winCount: number;
  lossCount: number;
  flatCount: number;
  winRate: number | null;
  grossProfit: DecimalString;
  grossLoss: DecimalString;
  netProfit: DecimalString;
  /** Finite profit factor, or the string `"Infinity"` when there are wins and no losses. */
  profitFactor: number | 'Infinity' | null;
  expectancyPerTrade: number | null;
  expectancyR: number | null;
  averageR: number | null;
  medianR: number | null;
  maxDrawdown: number;
  averageHoldingTimeMs: number | null;
  feesPaid: DecimalString;
  slippagePaid: DecimalString;
  exitReasons: ExitReasonDistribution;
};

export type StrategyMetricsBucket = {
  strategy: StrategyId;
  metrics: PerformanceMetrics;
};

const EMPTY_METRICS: PerformanceMetrics = {
  tradeCount: 0,
  winCount: 0,
  lossCount: 0,
  flatCount: 0,
  winRate: null,
  grossProfit: parseDecimalString('0'),
  grossLoss: parseDecimalString('0'),
  netProfit: parseDecimalString('0'),
  profitFactor: null,
  expectancyPerTrade: null,
  expectancyR: null,
  averageR: null,
  medianR: null,
  maxDrawdown: 0,
  averageHoldingTimeMs: null,
  feesPaid: parseDecimalString('0'),
  slippagePaid: parseDecimalString('0'),
  exitReasons: {},
};

function sortedByClose(evaluations: readonly TradeEvaluation[]): TradeEvaluation[] {
  return [...evaluations].sort((left, right) => {
    if (left.closedAt !== right.closedAt) {
      return left.closedAt < right.closedAt ? -1 : 1;
    }
    if (left.openedAt !== right.openedAt) {
      return left.openedAt < right.openedAt ? -1 : 1;
    }
    return left.positionId.localeCompare(right.positionId);
  });
}

function maxDrawdownFromEquity(netPnls: readonly number[]): number {
  let peak = 0;
  let equity = 0;
  let maxDd = 0;
  for (const pnl of netPnls) {
    equity += pnl;
    if (equity > peak) {
      peak = equity;
    }
    const drawdown = peak - equity;
    if (drawdown > maxDd) {
      maxDd = drawdown;
    }
  }
  return maxDd;
}

function incrementReason(distribution: Record<string, number>, reason: ExitReason): void {
  const current = distribution[reason];
  distribution[reason] = (current === undefined ? 0 : current) + 1;
}

/**
 * Aggregate trade evaluations into the §22.4 performance metrics set.
 * Sharpe/Sortino are omitted until return sampling assumptions are configured.
 */
export function computePerformanceMetrics(
  evaluations: readonly TradeEvaluation[],
): PerformanceMetrics {
  if (evaluations.length === 0) {
    return { ...EMPTY_METRICS, exitReasons: {} };
  }

  const ordered = sortedByClose(evaluations);
  let grossProfit = parseDecimalString('0');
  let grossLoss = parseDecimalString('0');
  let netProfit = parseDecimalString('0');
  let feesPaid = parseDecimalString('0');
  let slippagePaid = parseDecimalString('0');
  let winCount = 0;
  let lossCount = 0;
  let flatCount = 0;
  let holdingSum = 0;
  const rValues: number[] = [];
  const netNumbers: number[] = [];
  const exitReasons: Record<string, number> = {};

  for (const evaluation of ordered) {
    const pnl = evaluation.netPnl;
    netProfit = add(netProfit, pnl);
    feesPaid = add(feesPaid, evaluation.feesPaid);
    slippagePaid = add(slippagePaid, evaluation.slippagePaid);
    holdingSum += evaluation.timeInTradeMs;
    netNumbers.push(toNumber(pnl));
    incrementReason(exitReasons, evaluation.exitReason);

    if (compare(pnl, '0') > 0) {
      winCount += 1;
      grossProfit = add(grossProfit, pnl);
    } else if (compare(pnl, '0') < 0) {
      lossCount += 1;
      grossLoss = add(grossLoss, pnl);
    } else {
      flatCount += 1;
    }

    if (evaluation.rMultiple !== null && Number.isFinite(evaluation.rMultiple)) {
      rValues.push(evaluation.rMultiple);
    }
  }

  const tradeCount = ordered.length;
  const winRate = tradeCount === 0 ? null : winCount / tradeCount;
  const absGrossLoss = absDecimal(grossLoss);
  const profitFactor: number | 'Infinity' | null =
    compare(absGrossLoss, '0') === 0
      ? compare(grossProfit, '0') > 0
        ? 'Infinity'
        : null
      : toNumber(divide(grossProfit, absGrossLoss));

  const expectancyPerTrade =
    tradeCount === 0 ? null : toNumber(divide(netProfit, String(tradeCount)));

  let averageR: number | null = null;
  let expectancyR: number | null = null;
  let medianR: number | null = null;
  if (rValues.length > 0) {
    const rSum = rValues.reduce((acc, value) => acc + value, 0);
    averageR = rSum / rValues.length;
    expectancyR = averageR;
    const median = medianDecimal(rValues.map((value) => String(value)));
    medianR = median === null ? null : toNumber(median);
  }

  return {
    tradeCount,
    winCount,
    lossCount,
    flatCount,
    winRate,
    grossProfit,
    grossLoss,
    netProfit,
    profitFactor,
    expectancyPerTrade,
    expectancyR,
    averageR,
    medianR,
    maxDrawdown: maxDrawdownFromEquity(netNumbers),
    averageHoldingTimeMs: tradeCount === 0 ? null : holdingSum / tradeCount,
    feesPaid,
    slippagePaid,
    exitReasons,
  };
}

export function computeMetricsByStrategy(
  evaluations: readonly TradeEvaluation[],
): StrategyMetricsBucket[] {
  const byStrategy = new Map<StrategyId, TradeEvaluation[]>();
  for (const evaluation of evaluations) {
    const existing = byStrategy.get(evaluation.strategy);
    if (existing === undefined) {
      byStrategy.set(evaluation.strategy, [evaluation]);
    } else {
      existing.push(evaluation);
    }
  }
  return [...byStrategy.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([strategy, rows]) => ({
      strategy,
      metrics: computePerformanceMetrics(rows),
    }));
}

/** Flag small samples so high win-rate is not presented as reliable. */
export function isSmallSample(tradeCount: number, minimumTrades = 30): boolean {
  return tradeCount < minimumTrades;
}
