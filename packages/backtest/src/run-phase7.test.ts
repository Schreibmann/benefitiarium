import { parseDecimalString, parseInstrumentId } from '@moex/domain';
import type {
  EngineCandle,
  EngineInstrumentSpec,
  EngineMarketEvent,
  LiveProcessorHooks,
  TradingSetup,
} from '@moex/strategy-engine';
import { describe, expect, it } from 'vitest';
import { createNoopProcessorHooks } from './hook-profiles.js';
import { runPhase7Backtest } from './run-phase7.js';
import { createMemoryBacktestRunStore } from './run-store.js';
import { metricsSnapshotFromReport, toBacktestRunSummary } from './summarize.js';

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

describe('runPhase7Backtest', () => {
  it('runs replay and builds a deterministic eval report', async () => {
    const first = await runPhase7Backtest({
      meta: {
        strategyName: 'Breakout A',
        ticker: 'SBER',
        timeframe: '5m',
        fromDate: '2024-01-01',
        toDate: '2024-02-01',
      },
      events: fixtureEvents(),
      hooks: paperHooks(),
      configVersion: 'cfg-1',
      costModel: {
        commissionPerUnitRoundTrip: parseDecimalString('0.02'),
        halfSpreadTicks: 1,
        slippageTicks: 1,
      },
    });
    const second = await runPhase7Backtest({
      meta: {
        strategyName: 'Breakout A',
        ticker: 'SBER',
        timeframe: '5m',
        fromDate: '2024-01-01',
        toDate: '2024-02-01',
        id: 'fixed-id',
      },
      events: fixtureEvents(),
      hooks: paperHooks(),
      configVersion: 'cfg-1',
      costModel: {
        commissionPerUnitRoundTrip: parseDecimalString('0.02'),
        halfSpreadTicks: 1,
        slippageTicks: 1,
      },
    });

    expect(first.run.status).toBe('succeeded');
    expect(first.run.metricsAvailable).toBe(true);
    expect(first.replay.processedCount).toBeGreaterThan(0);
    expect(first.report.reproducibleHash).toBe(second.report.reproducibleHash);
    expect(second.run.id).toBe('fixed-id');

    const summary = toBacktestRunSummary(first);
    expect(summary.metricsAvailable).toBe(true);
    expect(summary.metrics?.trades).toBe(first.report.metrics.tradeCount);
    expect(summary.metrics?.sharpe).toBeNull();
    expect(metricsSnapshotFromReport(first.report).totalCosts).toBe(first.report.costs.totalCosts);
  });

  it('supports empty events with noop hooks and walk-forward windows', async () => {
    const result = await runPhase7Backtest({
      meta: {
        strategyName: 'Empty',
        ticker: 'GAZP',
        timeframe: '15m',
        fromDate: '2024-01-01',
        toDate: '2024-06-01',
      },
      events: [],
      hooks: createNoopProcessorHooks(),
      configVersion: 'cfg-empty',
      walkForward: {
        historyFrom: 0,
        historyTo: 300,
        trainMs: 100,
        validationMs: 100,
        holdoutMs: 100,
      },
    });

    expect(result.report.metrics.tradeCount).toBe(0);
    expect(result.walkForward).not.toBeNull();
    expect(result.walkForward?.length).toBe(1);
    expect(result.walkForward?.[0]?.holdout.period?.role).toBe('holdout');
  });
});

describe('createMemoryBacktestRunStore', () => {
  it('lists succeeded runs and surfaces metrics for UI', async () => {
    const store = createMemoryBacktestRunStore();
    const created = await store.createAndRun({
      meta: {
        strategyName: 'Lab',
        ticker: 'SBER',
        timeframe: '15m',
        fromDate: '2024-01-01',
        toDate: '2024-02-01',
      },
      events: [],
      hookProfile: 'noop',
    });
    const listed = store.listSummaries();
    expect(listed).toHaveLength(1);
    expect(listed[0]?.id).toBe(created.run.id);
    expect(listed[0]?.metricsAvailable).toBe(true);
    expect(store.getSummary(created.run.id)?.reportHash).toBe(created.report.reproducibleHash);
  });
});
