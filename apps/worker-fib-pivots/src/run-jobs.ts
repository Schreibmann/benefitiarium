import type { MarketDataProvider } from '@moex/contracts';
import type { ChartTimeframe } from '@moex/indicators';
import type { FibonacciPivotLevelsRepository } from '@moex/persistence';
import { ensureFibonacciPivots } from './ensure-pivots.js';
import type { JobLock } from './job-lock.js';
import {
  chartTimeframeForJob,
  type FibonacciPivotJobChartTimeframe,
  type FibonacciPivotJobType,
} from './job-types.js';
import type { FibPivotMetrics } from './metrics.js';
import { withRetries } from './retry.js';

export type RunJobsDeps = {
  marketData: MarketDataProvider;
  pivotLevels: FibonacciPivotLevelsRepository;
  lock: JobLock;
  metrics: FibPivotMetrics;
  instrumentUids: readonly string[];
  maxRetries: number;
  retryBaseMs: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  onInstrumentError?: (input: {
    jobType: FibonacciPivotJobType;
    instrumentUid: string;
    error: unknown;
  }) => void;
};

export type JobRunSummary = {
  jobType: FibonacciPivotJobType;
  instruments: number;
  upserted: number;
  unchanged: number;
  missingExpected: number;
  failed: number;
  lockSkipped: number;
};

function lookbackWindow(
  lookbackDays: number,
  now: Date,
): {
  from: Date;
  to: Date;
} {
  const to = now;
  const from = new Date(to.getTime() - lookbackDays * 24 * 60 * 60 * 1000);
  return { from, to };
}

function lockKey(jobType: FibonacciPivotJobType, instrumentUid: string, tf: string): string {
  return `${jobType}:${instrumentUid}:${tf}`;
}

async function processInstrument(input: {
  deps: RunJobsDeps;
  jobType: FibonacciPivotJobType;
  instrumentUid: string;
  chartTimeframe: ChartTimeframe;
  from: Date;
  to: Date;
}): Promise<{ upserted: number; unchanged: number; missingExpected: number; skipped: boolean }> {
  const release = input.deps.lock.tryAcquire(
    lockKey(input.jobType, input.instrumentUid, input.chartTimeframe),
  );
  if (release === null) {
    input.deps.metrics.inc('lockSkipped');
    return { upserted: 0, unchanged: 0, missingExpected: 0, skipped: true };
  }

  try {
    let attempt = 0;
    const result = await withRetries(
      async () => {
        attempt += 1;
        if (attempt > 1) {
          input.deps.metrics.inc('retries');
        }
        return ensureFibonacciPivots({
          marketData: input.deps.marketData,
          pivotLevels: input.deps.pivotLevels,
          instrumentUid: input.instrumentUid,
          chartTimeframe: input.chartTimeframe,
          from: input.from,
          to: input.to,
          ...(input.deps.now !== undefined ? { now: input.deps.now } : {}),
        });
      },
      {
        maxRetries: input.deps.maxRetries,
        baseDelayMs: input.deps.retryBaseMs,
        ...(input.deps.sleep !== undefined ? { sleep: input.deps.sleep } : {}),
      },
    );
    input.deps.metrics.inc('instrumentsProcessed');
    input.deps.metrics.inc('periodsUpserted', result.upserted);
    input.deps.metrics.inc('periodsUnchanged', result.unchanged);
    input.deps.metrics.inc('periodsMissingExpected', result.missingExpected);
    return {
      upserted: result.upserted,
      unchanged: result.unchanged,
      missingExpected: result.missingExpected,
      skipped: false,
    };
  } finally {
    release();
  }
}

async function runForTimeframes(input: {
  deps: RunJobsDeps;
  jobType: FibonacciPivotJobType;
  timeframes: readonly FibonacciPivotJobChartTimeframe[];
  lookbackDays: number;
}): Promise<JobRunSummary> {
  input.deps.metrics.inc('jobsStarted');
  const now = input.deps.now?.() ?? new Date();
  const { from, to } = lookbackWindow(input.lookbackDays, now);
  let upserted = 0;
  let unchanged = 0;
  let missingExpected = 0;
  let failed = 0;
  let lockSkipped = 0;

  for (const instrumentUid of input.deps.instrumentUids) {
    for (const chartTimeframe of input.timeframes) {
      try {
        const result = await processInstrument({
          deps: input.deps,
          jobType: input.jobType,
          instrumentUid,
          chartTimeframe,
          from,
          to,
        });
        if (result.skipped) {
          lockSkipped += 1;
          continue;
        }
        upserted += result.upserted;
        unchanged += result.unchanged;
        missingExpected += result.missingExpected;
      } catch (error: unknown) {
        failed += 1;
        input.deps.onInstrumentError?.({
          jobType: input.jobType,
          instrumentUid,
          error,
        });
      }
    }
  }

  if (failed === 0) {
    input.deps.metrics.inc('jobsSucceeded');
  } else {
    input.deps.metrics.inc('jobsFailed');
  }

  return {
    jobType: input.jobType,
    instruments: input.deps.instrumentUids.length,
    upserted,
    unchanged,
    missingExpected,
    failed,
    lockSkipped,
  };
}

export async function runDailyUpdateJob(
  deps: RunJobsDeps,
  lookbackDays: number,
): Promise<JobRunSummary> {
  return runForTimeframes({
    deps,
    jobType: 'FIBONACCI_PIVOT_DAILY_UPDATE',
    timeframes: ['5m'],
    lookbackDays,
  });
}

export async function runWeeklyUpdateJob(
  deps: RunJobsDeps,
  lookbackDays: number,
): Promise<JobRunSummary> {
  return runForTimeframes({
    deps,
    jobType: 'FIBONACCI_PIVOT_WEEKLY_UPDATE',
    timeframes: ['1h'],
    lookbackDays,
  });
}

/** Bounded correction pass: recompute both chart TFs in lookback (source-hash refresh). */
export async function runRecalculateJob(
  deps: RunJobsDeps,
  lookbackDays: number,
): Promise<JobRunSummary> {
  return runForTimeframes({
    deps,
    jobType: 'FIBONACCI_PIVOT_RECALCULATE',
    timeframes: ['5m', '1h'],
    lookbackDays,
  });
}

/** Periodic reconcile: same bounded ensure as recalculate; safe to repeat. */
export async function runReconcileJob(
  deps: RunJobsDeps,
  lookbackDays: number,
): Promise<JobRunSummary> {
  return runForTimeframes({
    deps,
    jobType: 'FIBONACCI_PIVOT_RECONCILE',
    timeframes: ['5m', '1h'],
    lookbackDays,
  });
}

export function resolveJobChartTimeframe(
  jobType: FibonacciPivotJobType,
): FibonacciPivotJobChartTimeframe | null {
  return chartTimeframeForJob(jobType);
}
