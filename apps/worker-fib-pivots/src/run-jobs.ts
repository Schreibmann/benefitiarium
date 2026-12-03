import type { MarketDataProvider } from '@moex/contracts';
import type { ChartTimeframe } from '@moex/indicators';
import type { FibonacciPivotLevelsRepository } from '@moex/persistence';
import { buildBackfillChunks } from './backfill-chunks.js';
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
  batches: number;
  durationMs: number;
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

async function processInstrumentWindow(input: {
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
  const startedAt = Date.now();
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
        const result = await processInstrumentWindow({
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
    batches: 1,
    durationMs: Date.now() - startedAt,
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

/**
 * ADR Phase 3 bounded historical backfill: walk lookback in chunks for both chart TFs.
 * Idempotent via repository upsert; includes one prior reference period per chunk via ensure.
 */
export async function runBackfillJob(
  deps: RunJobsDeps,
  options: { lookbackDays: number; chunkDays: number },
): Promise<JobRunSummary> {
  const jobType: FibonacciPivotJobType = 'FIBONACCI_PIVOT_BACKFILL';
  const timeframes: readonly FibonacciPivotJobChartTimeframe[] = ['5m', '1h'];
  deps.metrics.inc('jobsStarted');
  const startedAt = Date.now();
  const now = deps.now?.() ?? new Date();
  const chunks = buildBackfillChunks({
    lookbackDays: options.lookbackDays,
    chunkDays: options.chunkDays,
    now,
  });
  deps.metrics.inc('backfillBatches', chunks.length);

  let upserted = 0;
  let unchanged = 0;
  let missingExpected = 0;
  let failed = 0;
  let lockSkipped = 0;

  for (const instrumentUid of deps.instrumentUids) {
    for (const chartTimeframe of timeframes) {
      const release = deps.lock.tryAcquire(lockKey(jobType, instrumentUid, chartTimeframe));
      if (release === null) {
        deps.metrics.inc('lockSkipped');
        lockSkipped += 1;
        continue;
      }
      try {
        for (const chunk of chunks) {
          try {
            let attempt = 0;
            const result = await withRetries(
              async () => {
                attempt += 1;
                if (attempt > 1) {
                  deps.metrics.inc('retries');
                }
                return ensureFibonacciPivots({
                  marketData: deps.marketData,
                  pivotLevels: deps.pivotLevels,
                  instrumentUid,
                  chartTimeframe,
                  from: chunk.from,
                  to: chunk.to,
                  ...(deps.now !== undefined ? { now: deps.now } : {}),
                });
              },
              {
                maxRetries: deps.maxRetries,
                baseDelayMs: deps.retryBaseMs,
                ...(deps.sleep !== undefined ? { sleep: deps.sleep } : {}),
              },
            );
            upserted += result.upserted;
            unchanged += result.unchanged;
            missingExpected += result.missingExpected;
            deps.metrics.inc('periodsUpserted', result.upserted);
            deps.metrics.inc('periodsUnchanged', result.unchanged);
            deps.metrics.inc('periodsMissingExpected', result.missingExpected);
          } catch (error: unknown) {
            failed += 1;
            deps.onInstrumentError?.({
              jobType,
              instrumentUid,
              error,
            });
            break;
          }
        }
        deps.metrics.inc('instrumentsProcessed');
      } finally {
        release();
      }
    }
  }

  const durationMs = Date.now() - startedAt;
  deps.metrics.inc('backfillDurationMs', durationMs);
  if (failed === 0) {
    deps.metrics.inc('jobsSucceeded');
  } else {
    deps.metrics.inc('jobsFailed');
  }

  return {
    jobType,
    instruments: deps.instrumentUids.length,
    upserted,
    unchanged,
    missingExpected,
    failed,
    lockSkipped,
    batches: chunks.length,
    durationMs,
  };
}

export function resolveJobChartTimeframe(
  jobType: FibonacciPivotJobType,
): FibonacciPivotJobChartTimeframe | null {
  return chartTimeframeForJob(jobType);
}
