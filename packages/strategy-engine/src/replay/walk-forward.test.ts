import { parseDecimalString, parseInstrumentId } from '@moex/domain';
import { describe, expect, it } from 'vitest';
import type { TradeEvaluation } from '../paper/types.js';
import type { EngineCandle, EngineMarketEvent } from '../types.js';
import {
  assertNoHoldoutLeak,
  assignPeriodRole,
  buildWalkForwardPlan,
  filterEvaluationsByRange,
  filterEventsByRange,
} from './walk-forward.js';

const instrumentId = parseInstrumentId('16161616-1616-4161-8161-161616161616');

function candle(timestamp: number): EngineCandle {
  return {
    instrumentId,
    timeframe: '5m',
    timestamp,
    closeTimestamp: timestamp + 300_000,
    open: parseDecimalString('100'),
    high: parseDecimalString('101'),
    low: parseDecimalString('99'),
    close: parseDecimalString('100.5'),
    volume: parseDecimalString('10'),
    sourceEventId: 'src',
    revision: 1,
    status: 'CLOSED',
  };
}

function event(eventId: string, timestamp: number): EngineMarketEvent {
  return {
    eventId,
    kind: 'CANDLE_CLOSED',
    receivedAt: timestamp,
    eventTimestamp: timestamp,
    candle: candle(timestamp),
  };
}

function evaluation(positionId: string, closedAt: number): TradeEvaluation {
  return {
    positionId,
    signalId: 'sig',
    instrumentId,
    strategy: 'TREND_PULLBACK',
    direction: 'LONG',
    openedAt: closedAt - 100,
    closedAt,
    timeInTradeMs: 100,
    barsOpen: 1,
    netPnl: parseDecimalString('1'),
    rMultiple: 1,
    mfeR: 1,
    maeR: -0.2,
    exitReason: 'TAKE_PROFIT',
    hitStopBeforeTarget: false,
    reachedTargetIds: [],
    feesPaid: parseDecimalString('0'),
    slippagePaid: parseDecimalString('0'),
    qualityFlags: [],
  };
}

describe('walk-forward workflows', () => {
  it('builds non-overlapping chronological train/validation/holdout windows', () => {
    const plan = buildWalkForwardPlan({
      historyFrom: 0,
      historyTo: 1_000,
      trainMs: 300,
      validationMs: 200,
      holdoutMs: 100,
      stepMs: 100,
    });

    expect(plan.windows.length).toBeGreaterThan(0);
    const first = plan.windows[0];
    expect(first).toBeDefined();
    if (first === undefined) {
      return;
    }
    expect(first).toEqual({
      index: 0,
      train: { from: 0, to: 300 },
      validation: { from: 300, to: 500 },
      holdout: { from: 500, to: 600 },
    });
    expect(assignPeriodRole(100, first)).toBe('train');
    expect(assignPeriodRole(350, first)).toBe('validation');
    expect(assignPeriodRole(550, first)).toBe('holdout');
    expect(assignPeriodRole(900, first)).toBeNull();
  });

  it('rejects invalid history or durations', () => {
    expect(() =>
      buildWalkForwardPlan({
        historyFrom: 10,
        historyTo: 10,
        trainMs: 1,
        validationMs: 1,
        holdoutMs: 1,
      }),
    ).toThrow(/historyTo/);
    expect(() =>
      buildWalkForwardPlan({
        historyFrom: 0,
        historyTo: 100,
        trainMs: 0,
        validationMs: 1,
        holdoutMs: 1,
      }),
    ).toThrow(/trainMs/);
  });

  it('filters events and evaluations by half-open ranges', () => {
    const events = [event('e1', 10), event('e2', 20), event('e3', 30)];
    const filteredEvents = filterEventsByRange(events, { from: 10, to: 30 });
    expect(filteredEvents.map((item) => item.eventId)).toEqual(['e1', 'e2']);

    const evaluations = [evaluation('p1', 10), evaluation('p2', 20), evaluation('p3', 30)];
    const filteredEvals = filterEvaluationsByRange(evaluations, { from: 10, to: 30 });
    expect(filteredEvals.map((item) => item.positionId)).toEqual(['p1', 'p2']);
  });

  it('guards against holdout leakage during parameter selection', () => {
    const holdout = { from: 500, to: 600 };
    expect(() =>
      assertNoHoldoutLeak({
        selectedUsing: [evaluation('ok', 400), evaluation('leak', 550)],
        holdout,
      }),
    ).toThrow(/holdout leak/);
    expect(() =>
      assertNoHoldoutLeak({
        selectedUsing: [evaluation('ok', 400)],
        holdout,
      }),
    ).not.toThrow();
  });
});
