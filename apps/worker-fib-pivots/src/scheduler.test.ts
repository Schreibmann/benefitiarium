import type { MarketDataProvider } from '@moex/contracts';
import { createMemoryFibonacciPivotLevelsRepository } from '@moex/persistence';
import { describe, expect, it } from 'vitest';
import { createJobLock } from './job-lock.js';
import { createFibPivotMetrics } from './metrics.js';
import type { RunJobsDeps } from './run-jobs.js';
import { createFibPivotScheduler } from './scheduler.js';

function emptyMarketData(): MarketDataProvider {
  return {
    getCandles: async () => ({ items: [] }),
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

describe('createFibPivotScheduler', () => {
  it('runOnce executes daily job against empty universe', async () => {
    const deps: RunJobsDeps = {
      marketData: emptyMarketData(),
      pivotLevels: createMemoryFibonacciPivotLevelsRepository(),
      lock: createJobLock(),
      metrics: createFibPivotMetrics(),
      instrumentUids: [],
      maxRetries: 0,
      retryBaseMs: 1,
      sleep: async () => undefined,
    };
    const scheduler = createFibPivotScheduler({
      deps,
      config: {
        dailyPollMs: 60_000,
        weeklyPollMs: 60_000,
        reconcilePollMs: 60_000,
        dailyLookbackDays: 5,
        weeklyLookbackDays: 28,
        reconcileLookbackDays: 14,
        backfillEnabled: false,
        backfillLookbackDays: 90,
        backfillChunkDays: 14,
        backfillPollMs: 86_400_000,
      },
      sleep: async () => undefined,
    });
    const summary = await scheduler.runOnce('FIBONACCI_PIVOT_DAILY_UPDATE');
    expect(summary.jobType).toBe('FIBONACCI_PIVOT_DAILY_UPDATE');
    expect(summary.instruments).toBe(0);
  });

  it('runOnce executes backfill job against empty universe', async () => {
    const deps: RunJobsDeps = {
      marketData: emptyMarketData(),
      pivotLevels: createMemoryFibonacciPivotLevelsRepository(),
      lock: createJobLock(),
      metrics: createFibPivotMetrics(),
      instrumentUids: [],
      maxRetries: 0,
      retryBaseMs: 1,
      sleep: async () => undefined,
    };
    const scheduler = createFibPivotScheduler({
      deps,
      config: {
        dailyPollMs: 60_000,
        weeklyPollMs: 60_000,
        reconcilePollMs: 60_000,
        dailyLookbackDays: 5,
        weeklyLookbackDays: 28,
        reconcileLookbackDays: 14,
        backfillEnabled: true,
        backfillLookbackDays: 30,
        backfillChunkDays: 10,
        backfillPollMs: 86_400_000,
      },
      sleep: async () => undefined,
    });
    const summary = await scheduler.runOnce('FIBONACCI_PIVOT_BACKFILL');
    expect(summary.jobType).toBe('FIBONACCI_PIVOT_BACKFILL');
    expect(summary.batches).toBe(3);
    expect(summary.instruments).toBe(0);
  });
});
