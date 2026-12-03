import { parseDecimalString, parseInstrumentId } from '@moex/domain';
import { describe, expect, it } from 'vitest';
import type { SignalLifecycleEvent } from '../live/lifecycle.js';
import type { TradeEvaluation } from '../paper/types.js';
import type { EngineMarketEvent } from '../types.js';
import {
  buildEvaluationReport,
  fingerprintDataset,
  reportsAreDeterministic,
  summarizeFeatureEvals,
} from './eval-report.js';

const instrumentId = parseInstrumentId('16161616-1616-4161-8161-161616161616');

describe('evaluation report', () => {
  it('fingerprints datasets by sorted event ids', () => {
    const events: EngineMarketEvent[] = [
      {
        eventId: 'b',
        receivedAt: 2,
        eventTimestamp: 2,
        kind: 'CANDLE_CLOSED',
        candle: {
          instrumentId,
          timeframe: '5m',
          timestamp: 2,
          closeTimestamp: 302,
          open: parseDecimalString('1'),
          high: parseDecimalString('1'),
          low: parseDecimalString('1'),
          close: parseDecimalString('1'),
          volume: parseDecimalString('1'),
          status: 'CLOSED',
          revision: 1,
          sourceEventId: 'b',
        },
      },
      {
        eventId: 'a',
        receivedAt: 1,
        eventTimestamp: 1,
        kind: 'CANDLE_CLOSED',
        candle: {
          instrumentId,
          timeframe: '5m',
          timestamp: 1,
          closeTimestamp: 301,
          open: parseDecimalString('1'),
          high: parseDecimalString('1'),
          low: parseDecimalString('1'),
          close: parseDecimalString('1'),
          volume: parseDecimalString('1'),
          status: 'CLOSED',
          revision: 1,
          sourceEventId: 'a',
        },
      },
    ];
    const fingerprint = fingerprintDataset(events);
    expect(fingerprint.eventCount).toBe(2);
    expect(fingerprint.from).toBe(1);
    expect(fingerprint.to).toBe(2);
    expect(fingerprint.eventHash).toBe(fingerprintDataset([...events].reverse()).eventHash);
  });

  it('summarizes feature lifecycle coverage and strategy evals', () => {
    const lifecycle: SignalLifecycleEvent[] = [
      {
        id: '1',
        signalId: 'sig-1',
        eventType: 'SIGNAL_CONFIRMED',
        instrumentId,
        timeframe: '5m',
        strategy: 'TREND_PULLBACK',
        direction: 'LONG',
        timestamp: 1,
        status: 'CONFIRMED',
        score: null,
        payload: {},
        reasonCodes: [],
        deduplicationKey: 'k1',
        algorithmVersion: '1.0.0',
        configVersion: 'cfg',
      },
      {
        id: '2',
        signalId: 'sig-2',
        eventType: 'SIGNAL_INVALIDATED',
        instrumentId,
        timeframe: '5m',
        strategy: 'TREND_PULLBACK',
        direction: 'LONG',
        timestamp: 2,
        status: 'INVALIDATED',
        score: null,
        payload: {},
        reasonCodes: [],
        deduplicationKey: 'k2',
        algorithmVersion: '1.0.0',
        configVersion: 'cfg',
      },
    ];
    const feature = summarizeFeatureEvals(lifecycle);
    expect(feature.confirmedCount).toBe(1);
    expect(feature.invalidatedCount).toBe(1);
    expect(feature.coverageRatio).toBe(0.5);

    const evaluations: TradeEvaluation[] = [
      {
        positionId: 'p1',
        signalId: 'sig-1',
        instrumentId,
        strategy: 'TREND_PULLBACK',
        direction: 'LONG',
        openedAt: 1,
        closedAt: 2,
        timeInTradeMs: 1,
        barsOpen: 1,
        netPnl: parseDecimalString('3'),
        rMultiple: 1.5,
        mfeR: 2,
        maeR: -0.2,
        exitReason: 'TAKE_PROFIT',
        hitStopBeforeTarget: false,
        reachedTargetIds: ['TP1'],
        feesPaid: parseDecimalString('0.1'),
        slippagePaid: parseDecimalString('0.05'),
        qualityFlags: [],
      },
    ];
    const report = buildEvaluationReport({
      evaluations,
      events: [],
      lifecycleEvents: lifecycle,
      configVersion: 'cfg',
      period: { role: 'holdout', range: { from: 0, to: 10 } },
      minimumTradesForConfidence: 30,
      costModel: {
        commissionPerUnitRoundTrip: parseDecimalString('0.02'),
        halfSpreadTicks: 1,
        slippageTicks: 0,
      },
    });
    expect(report.period?.role).toBe('holdout');
    expect(report.smallSample).toBe(true);
    expect(report.strategyEvals[0]?.strategy).toBe('TREND_PULLBACK');
    expect(report.costs.feesPaid).toBe('0.1');
    expect(report.featureEvals.confirmedCount).toBe(1);

    const again = buildEvaluationReport({
      evaluations,
      events: [],
      lifecycleEvents: lifecycle,
      configVersion: 'cfg',
      period: { role: 'holdout', range: { from: 0, to: 10 } },
      minimumTradesForConfidence: 30,
      costModel: {
        commissionPerUnitRoundTrip: parseDecimalString('0.02'),
        halfSpreadTicks: 1,
        slippageTicks: 0,
      },
    });
    expect(reportsAreDeterministic(report, again)).toBe(true);
  });
});
