import type { MarketDataProvider } from '@moex/contracts';
import type { Candle } from '@moex/domain';
import { parseDecimalString, parseInstrumentId, parseIsoDateTime } from '@moex/domain';
import { createMemoryFibonacciPivotLevelsRepository } from '@moex/persistence';
import { describe, expect, it } from 'vitest';
import { createJobLock } from './job-lock.js';
import { createFibPivotMetrics } from './metrics.js';
import type { RunJobsDeps } from './run-jobs.js';
import { runBackfillJob, runDailyUpdateJob, runReconcileJob } from './run-jobs.js';

const INSTRUMENT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function closedDay(input: {
  start: string;
  end: string;
  high: string;
  low: string;
  close: string;
}): Candle {
  return {
    instrumentId: parseInstrumentId(INSTRUMENT),
    provider: 't-invest',
    interval: '1d',
    timeStart: parseIsoDateTime(input.start),
    timeEnd: parseIsoDateTime(input.end),
    open: parseDecimalString(input.low),
    high: parseDecimalString(input.high),
    low: parseDecimalString(input.low),
    close: parseDecimalString(input.close),
    volume: parseDecimalString('1'),
    volumeUnit: 'contracts',
    turnover: null,
    isClosed: true,
    quality: 'good',
    sourceRevision: null,
  };
}

function createMarketData(candles: Candle[]): MarketDataProvider {
  return {
    getCandles: async () => ({ items: candles }),
    getInstrumentCatalog: async () => [],
    getInstrumentSpec: async () => {
      throw new Error('unused');
    },
    getLastPrices: async () => [],
    getTrades: async () => {
      throw new Error('unused');
    },
  };
}

function createDeps(overrides: Partial<RunJobsDeps> = {}): RunJobsDeps {
  const candles = [
    closedDay({
      start: '2026-11-03T07:00:00.000Z',
      end: '2026-11-04T07:00:00.000Z',
      high: '110',
      low: '100',
      close: '105',
    }),
    closedDay({
      start: '2026-11-04T07:00:00.000Z',
      end: '2026-11-05T07:00:00.000Z',
      high: '120',
      low: '110',
      close: '115',
    }),
    closedDay({
      start: '2026-11-05T07:00:00.000Z',
      end: '2026-11-06T07:00:00.000Z',
      high: '125',
      low: '115',
      close: '120',
    }),
  ];
  return {
    marketData: createMarketData(candles),
    pivotLevels: createMemoryFibonacciPivotLevelsRepository(),
    lock: createJobLock(),
    metrics: createFibPivotMetrics(),
    instrumentUids: [INSTRUMENT],
    maxRetries: 1,
    retryBaseMs: 1,
    sleep: async () => undefined,
    now: () => new Date('2026-11-06T12:00:00.000Z'),
    ...overrides,
  };
}

describe('runDailyUpdateJob / runReconcileJob', () => {
  it('daily update persists 5m pivots for the instrument universe', async () => {
    const deps = createDeps();
    const summary = await runDailyUpdateJob(deps, 5);
    expect(summary.jobType).toBe('FIBONACCI_PIVOT_DAILY_UPDATE');
    expect(summary.failed).toBe(0);
    expect(summary.upserted).toBeGreaterThan(0);

    const again = await runDailyUpdateJob(deps, 5);
    expect(again.upserted).toBe(0);
    expect(again.unchanged).toBeGreaterThan(0);
  });

  it('reconcile recovers after a missed daily run', async () => {
    const sharedRepo = createMemoryFibonacciPivotLevelsRepository();
    const emptyDeps = createDeps({
      instrumentUids: [],
      pivotLevels: sharedRepo,
    });
    const missed = await runDailyUpdateJob(emptyDeps, 5);
    expect(missed.upserted).toBe(0);

    const recovered = await runReconcileJob(
      createDeps({
        pivotLevels: sharedRepo,
      }),
      14,
    );
    expect(recovered.upserted).toBeGreaterThan(0);
    expect(recovered.failed).toBe(0);
  });

  it('skips when lock is held', async () => {
    const lock = createJobLock();
    const held = lock.tryAcquire(
      'FIBONACCI_PIVOT_DAILY_UPDATE:aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee:5m',
    );
    expect(held).not.toBeNull();
    const deps = createDeps({ lock });
    const summary = await runDailyUpdateJob(deps, 5);
    expect(summary.lockSkipped).toBe(1);
    expect(summary.upserted).toBe(0);
    held?.();
  });
});

describe('runBackfillJob', () => {
  it('fills missing pivots in chunked lookback and is idempotent', async () => {
    const deps = createDeps();
    const summary = await runBackfillJob(deps, { lookbackDays: 5, chunkDays: 2 });
    expect(summary.jobType).toBe('FIBONACCI_PIVOT_BACKFILL');
    expect(summary.failed).toBe(0);
    expect(summary.batches).toBe(3);
    expect(summary.upserted).toBeGreaterThan(0);
    expect(deps.metrics.snapshot().backfillBatches).toBe(3);
    expect(deps.metrics.snapshot().backfillDurationMs).toBeGreaterThanOrEqual(0);

    const again = await runBackfillJob(deps, { lookbackDays: 5, chunkDays: 2 });
    expect(again.upserted).toBe(0);
    expect(again.unchanged).toBeGreaterThan(0);
    expect(again.failed).toBe(0);
  });

  it('skips instrument timeframe when lock is held', async () => {
    const lock = createJobLock();
    const held5m = lock.tryAcquire(
      'FIBONACCI_PIVOT_BACKFILL:aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee:5m',
    );
    const held1h = lock.tryAcquire(
      'FIBONACCI_PIVOT_BACKFILL:aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee:1h',
    );
    expect(held5m).not.toBeNull();
    expect(held1h).not.toBeNull();
    const deps = createDeps({ lock });
    const summary = await runBackfillJob(deps, { lookbackDays: 5, chunkDays: 5 });
    expect(summary.lockSkipped).toBe(2);
    expect(summary.upserted).toBe(0);
    held5m?.();
    held1h?.();
  });

  it('does not issue unbounded lookback requests', async () => {
    const candleCalls: Array<{ from: Date; to: Date }> = [];
    const base = createDeps();
    const marketData: MarketDataProvider = {
      getCandles: async (query) => {
        candleCalls.push({ from: query.from, to: query.to });
        return base.marketData.getCandles(query);
      },
      getInstrumentCatalog: async () => [],
      getInstrumentSpec: async () => {
        throw new Error('unused');
      },
      getLastPrices: async () => [],
      getTrades: async () => {
        throw new Error('unused');
      },
    };
    const now = new Date('2026-11-06T12:00:00.000Z');
    const lookbackDays = 10;
    const deps = createDeps({
      marketData,
      now: () => now,
    });
    await runBackfillJob(deps, { lookbackDays, chunkDays: 4 });

    const windowStart = now.getTime() - lookbackDays * 24 * 60 * 60 * 1000;
    // ensureFibonacciPivots may extend sourceFrom by at most ~21d for weekly prior reference.
    const maxPriorMs = 21 * 24 * 60 * 60 * 1000;
    for (const call of candleCalls) {
      expect(call.from.getTime()).toBeGreaterThanOrEqual(windowStart - maxPriorMs);
      expect(call.to.getTime()).toBeLessThanOrEqual(now.getTime());
    }
    expect(candleCalls.length).toBeGreaterThan(0);
  });
});
