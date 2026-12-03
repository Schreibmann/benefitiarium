import { parseDecimalString, parseInstrumentId } from '@moex/domain';
import { describe, expect, it } from 'vitest';
import type { LiveProcessorHooks } from '../live/processor.js';
import type { TradingSetup } from '../strategies/types.js';
import type { EngineCandle, EngineInstrumentSpec, EngineMarketEvent } from '../types.js';
import { buildEvaluationReport, reportsAreDeterministic } from './eval-report.js';
import { replayHistoricalEvents } from './replay.js';

const instrumentId = parseInstrumentId('16161616-1616-4161-8161-161616161616');

const instrument: EngineInstrumentSpec = {
  instrumentId,
  exchange: 'MOEX',
  tickSize: parseDecimalString('0.01'),
  lotSize: 1,
  pointValue: parseDecimalString('1'),
  minQuantity: 1,
  quantityStep: 1,
  quoteCurrency: 'RUB',
  priceCurrency: 'RUB',
  tradingCalendarId: null,
  sessionProfile: 'SESSION_BASED',
};

function candle(
  overrides: Partial<EngineCandle> & Pick<EngineCandle, 'timestamp' | 'revision' | 'status'>,
): EngineCandle {
  return {
    instrumentId,
    timeframe: '5m',
    closeTimestamp: overrides.timestamp + 300_000,
    open: parseDecimalString('100'),
    high: parseDecimalString('101'),
    low: parseDecimalString('99'),
    close: parseDecimalString('100.5'),
    volume: parseDecimalString('10'),
    sourceEventId: 'src',
    ...overrides,
  };
}

function event(
  overrides: Partial<EngineMarketEvent> & Pick<EngineMarketEvent, 'eventId' | 'candle' | 'kind'>,
): EngineMarketEvent {
  return {
    receivedAt: overrides.candle.timestamp,
    eventTimestamp: overrides.candle.timestamp,
    ...overrides,
  };
}

function approachingSetup(updatedAt: number): TradingSetup {
  return {
    id: 'setup-1',
    instrumentId,
    strategy: 'TREND_PULLBACK',
    direction: 'LONG',
    setupTimeframe: '5m',
    createdAt: 1,
    updatedAt,
    status: 'APPROACHING',
    zoneId: 'z1',
    triggerLevel: parseDecimalString('100'),
    invalidationLevel: parseDecimalString('95'),
    referencePrice: parseDecimalString('100'),
    referenceSwingIds: [],
    referenceProfileIds: [],
    referencePivotSetIds: [],
    reasonCodes: ['SETUP_ZONE_APPROACHED'],
    expiresAt: null,
  };
}

function triggeredSetup(updatedAt: number): TradingSetup {
  return { ...approachingSetup(updatedAt), status: 'TRIGGERED' };
}

function paperHooks(): LiveProcessorHooks {
  return {
    evaluateLive: ({ event: marketEvent }) => {
      const setup = approachingSetup(marketEvent.eventTimestamp);
      return {
        setups: [setup],
        signals: [
          {
            setupId: setup.id,
            signalId: 'sig-1',
            score: null,
            confirm: false,
            triggerCandleTimestamp: marketEvent.candle.timestamp,
          },
        ],
      };
    },
    evaluateConfirmed: ({ event: marketEvent, state }) => {
      const open = [...state.positionsById.values()].some(
        (position) => position.status === 'OPEN' || position.status === 'PARTIALLY_CLOSED',
      );
      const setup = triggeredSetup(marketEvent.eventTimestamp);
      if (open) {
        return {
          setups: [],
          signals: [],
          paperTrading: {
            atr: '2',
            feePerUnit: '0.01',
            instrument,
          },
        };
      }
      return {
        setups: [setup],
        signals: [
          {
            setupId: setup.id,
            signalId: 'sig-1',
            score: null,
            confirm: true,
            triggerCandleTimestamp: 1_000,
          },
        ],
        paperTrading: {
          atr: '2',
          feePerUnit: '0.01',
          instrument,
          entriesToOpen: [
            {
              positionId: 'pos-1',
              signalId: 'sig-1',
              instrumentId,
              timeframe: setup.setupTimeframe,
              strategy: setup.strategy,
              direction: setup.direction,
              timestamp: marketEvent.eventTimestamp,
              referencePrice: '100',
              tickSize: '0.01',
              stop: '95',
              targets: ['110'],
              quantity: 2,
              pointValue: '1',
              feePerUnit: '0.01',
              algorithmVersion: '1.0.0',
              configVersion: 'cfg-1',
              fillConfig: { halfSpreadTicks: 1, slippageTicks: 1 },
            },
          ],
        },
      };
    },
  };
}

function fixtureEvents(): EngineMarketEvent[] {
  return [
    event({
      eventId: 'close-stop',
      kind: 'CANDLE_CLOSED',
      candle: candle({
        timestamp: 2_000,
        revision: 1,
        status: 'CLOSED',
        low: parseDecimalString('94'),
        high: parseDecimalString('100'),
        close: parseDecimalString('95'),
      }),
    }),
    event({
      eventId: 'close-open',
      kind: 'CANDLE_CLOSED',
      candle: candle({ timestamp: 1_000, revision: 1, status: 'CLOSED' }),
    }),
  ];
}

describe('replayHistoricalEvents', () => {
  it('orders events chronologically and counts duplicates', async () => {
    const hooks = paperHooks();
    const result = await replayHistoricalEvents({
      events: [
        ...fixtureEvents(),
        event({
          eventId: 'close-open',
          kind: 'CANDLE_CLOSED',
          candle: candle({ timestamp: 1_000, revision: 1, status: 'CLOSED' }),
        }),
      ],
      hooks,
      config: { configVersion: 'cfg-1' },
    });

    expect(result.orderedEventIds).toEqual(['close-open', 'close-open', 'close-stop']);
    expect(result.processedCount).toBe(2);
    expect(result.duplicateCount).toBe(1);
    expect(result.evaluations).toHaveLength(1);
    expect(result.datasetFrom).toBe(1_000);
    expect(result.datasetTo).toBe(2_000);
  });

  it('produces deterministic evaluation reports across identical replays', async () => {
    const events = fixtureEvents();
    const first = await replayHistoricalEvents({
      events,
      hooks: paperHooks(),
      config: { configVersion: 'cfg-1' },
    });
    const second = await replayHistoricalEvents({
      events,
      hooks: paperHooks(),
      config: { configVersion: 'cfg-1' },
    });

    expect(first.evaluations).toHaveLength(1);
    expect(second.evaluations).toHaveLength(1);
    expect(first.evaluations[0]?.netPnl).toBe(second.evaluations[0]?.netPnl);
    expect(first.lifecycleEvents.map((item) => item.eventType)).toEqual(
      second.lifecycleEvents.map((item) => item.eventType),
    );

    const reportA = buildEvaluationReport({
      evaluations: first.evaluations,
      events,
      lifecycleEvents: first.lifecycleEvents,
      configVersion: 'cfg-1',
      costModel: {
        commissionPerUnitRoundTrip: parseDecimalString('0.02'),
        halfSpreadTicks: 1,
        slippageTicks: 1,
      },
    });
    const reportB = buildEvaluationReport({
      evaluations: second.evaluations,
      events,
      lifecycleEvents: second.lifecycleEvents,
      configVersion: 'cfg-1',
      costModel: {
        commissionPerUnitRoundTrip: parseDecimalString('0.02'),
        halfSpreadTicks: 1,
        slippageTicks: 1,
      },
    });
    expect(reportsAreDeterministic(reportA, reportB)).toBe(true);
  });
});
