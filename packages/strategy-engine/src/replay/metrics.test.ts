import { parseDecimalString, parseInstrumentId } from '@moex/domain';
import { describe, expect, it } from 'vitest';
import type { TradeEvaluation } from '../paper/types.js';
import { computeMetricsByStrategy, computePerformanceMetrics, isSmallSample } from './metrics.js';

const instrumentId = parseInstrumentId('16161616-1616-4161-8161-161616161616');

function evaluation(
  overrides: Partial<TradeEvaluation> & Pick<TradeEvaluation, 'positionId' | 'netPnl' | 'closedAt'>,
): TradeEvaluation {
  return {
    signalId: 'sig',
    instrumentId,
    strategy: 'TREND_PULLBACK',
    direction: 'LONG',
    openedAt: overrides.closedAt - 1_000,
    timeInTradeMs: 1_000,
    barsOpen: 1,
    rMultiple: 1,
    mfeR: 1.5,
    maeR: -0.5,
    exitReason: 'TAKE_PROFIT',
    hitStopBeforeTarget: false,
    reachedTargetIds: [],
    feesPaid: parseDecimalString('0.01'),
    slippagePaid: parseDecimalString('0.02'),
    qualityFlags: [],
    ...overrides,
  };
}

describe('computePerformanceMetrics', () => {
  it('returns empty metrics for no trades', () => {
    const metrics = computePerformanceMetrics([]);
    expect(metrics.tradeCount).toBe(0);
    expect(metrics.winRate).toBeNull();
    expect(metrics.profitFactor).toBeNull();
    expect(metrics.maxDrawdown).toBe(0);
  });

  it('aggregates wins, losses, costs, drawdown, and exit reasons', () => {
    const metrics = computePerformanceMetrics([
      evaluation({
        positionId: 'p1',
        netPnl: parseDecimalString('10'),
        closedAt: 100,
        rMultiple: 2,
        exitReason: 'TAKE_PROFIT',
      }),
      evaluation({
        positionId: 'p2',
        netPnl: parseDecimalString('-4'),
        closedAt: 200,
        rMultiple: -0.8,
        exitReason: 'STOP_LOSS',
        hitStopBeforeTarget: true,
      }),
      evaluation({
        positionId: 'p3',
        netPnl: parseDecimalString('0'),
        closedAt: 300,
        rMultiple: 0,
        exitReason: 'TIME_STOP',
      }),
    ]);

    expect(metrics.tradeCount).toBe(3);
    expect(metrics.winCount).toBe(1);
    expect(metrics.lossCount).toBe(1);
    expect(metrics.flatCount).toBe(1);
    expect(metrics.winRate).toBeCloseTo(1 / 3);
    expect(metrics.grossProfit).toBe(parseDecimalString('10'));
    expect(metrics.grossLoss).toBe(parseDecimalString('-4'));
    expect(metrics.netProfit).toBe(parseDecimalString('6'));
    expect(metrics.profitFactor).toBeCloseTo(2.5);
    expect(metrics.expectancyPerTrade).toBeCloseTo(2);
    expect(metrics.averageR).toBeCloseTo((2 - 0.8 + 0) / 3);
    expect(metrics.maxDrawdown).toBe(4);
    expect(metrics.exitReasons).toEqual({
      TAKE_PROFIT: 1,
      STOP_LOSS: 1,
      TIME_STOP: 1,
    });
    expect(metrics.feesPaid).toBe(parseDecimalString('0.03'));
    expect(metrics.slippagePaid).toBe(parseDecimalString('0.06'));
  });

  it('reports Infinity profit factor when there are wins and no losses', () => {
    const metrics = computePerformanceMetrics([
      evaluation({
        positionId: 'p1',
        netPnl: parseDecimalString('5'),
        closedAt: 1,
      }),
    ]);
    expect(metrics.profitFactor).toBe('Infinity');
  });

  it('buckets metrics by strategy and flags small samples', () => {
    const buckets = computeMetricsByStrategy([
      evaluation({
        positionId: 'a',
        netPnl: parseDecimalString('1'),
        closedAt: 1,
        strategy: 'BREAKOUT_RETEST',
      }),
      evaluation({
        positionId: 'b',
        netPnl: parseDecimalString('2'),
        closedAt: 2,
        strategy: 'TREND_PULLBACK',
      }),
      evaluation({
        positionId: 'c',
        netPnl: parseDecimalString('-1'),
        closedAt: 3,
        strategy: 'TREND_PULLBACK',
      }),
    ]);
    expect(buckets.map((bucket) => bucket.strategy)).toEqual(['BREAKOUT_RETEST', 'TREND_PULLBACK']);
    expect(buckets[1]?.metrics.tradeCount).toBe(2);
    expect(isSmallSample(2, 30)).toBe(true);
    expect(isSmallSample(30, 30)).toBe(false);
  });
});
