import type { FibonacciPivotJobType } from './job-types.js';
import type { JobRunSummary, RunJobsDeps } from './run-jobs.js';
import {
  runBackfillJob,
  runDailyUpdateJob,
  runRecalculateJob,
  runReconcileJob,
  runWeeklyUpdateJob,
} from './run-jobs.js';

export type FibPivotSchedulerConfig = {
  dailyPollMs: number;
  weeklyPollMs: number;
  reconcilePollMs: number;
  dailyLookbackDays: number;
  weeklyLookbackDays: number;
  reconcileLookbackDays: number;
  backfillEnabled: boolean;
  backfillLookbackDays: number;
  backfillChunkDays: number;
  backfillPollMs: number;
};

export type FibPivotScheduler = {
  start: () => Promise<void>;
  stop: () => Promise<void>;
  isRunning: () => boolean;
  /** Test/ops helper: run one job once. */
  runOnce: (jobType: FibonacciPivotJobType) => Promise<JobRunSummary>;
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function createFibPivotScheduler(input: {
  deps: RunJobsDeps;
  config: FibPivotSchedulerConfig;
  sleep?: (ms: number) => Promise<void>;
  onJobComplete?: (summary: JobRunSummary) => void;
  onJobError?: (jobType: FibonacciPivotJobType, error: unknown) => void;
}): FibPivotScheduler {
  const sleep = input.sleep ?? defaultSleep;
  let running = false;
  let loops: Promise<void>[] = [];
  let wake: (() => void) | null = null;

  async function interruptibleSleep(ms: number): Promise<void> {
    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = (): void => {
        if (settled) {
          return;
        }
        settled = true;
        if (wake === finish) {
          wake = null;
        }
        resolve();
      };
      wake = finish;
      void sleep(ms).then(finish);
    });
  }

  async function runOnce(jobType: FibonacciPivotJobType): Promise<JobRunSummary> {
    if (jobType === 'FIBONACCI_PIVOT_BACKFILL') {
      return runBackfillJob(input.deps, {
        lookbackDays: input.config.backfillLookbackDays,
        chunkDays: input.config.backfillChunkDays,
      });
    }
    if (jobType === 'FIBONACCI_PIVOT_DAILY_UPDATE') {
      return runDailyUpdateJob(input.deps, input.config.dailyLookbackDays);
    }
    if (jobType === 'FIBONACCI_PIVOT_WEEKLY_UPDATE') {
      return runWeeklyUpdateJob(input.deps, input.config.weeklyLookbackDays);
    }
    if (jobType === 'FIBONACCI_PIVOT_RECALCULATE') {
      return runRecalculateJob(input.deps, input.config.reconcileLookbackDays);
    }
    return runReconcileJob(input.deps, input.config.reconcileLookbackDays);
  }

  async function loop(jobType: FibonacciPivotJobType, intervalMs: number): Promise<void> {
    while (running) {
      try {
        const summary = await runOnce(jobType);
        input.onJobComplete?.(summary);
      } catch (error: unknown) {
        input.onJobError?.(jobType, error);
      }
      if (!running) {
        break;
      }
      await interruptibleSleep(intervalMs);
    }
  }

  return {
    async start() {
      if (running) {
        return;
      }
      running = true;
      loops = [
        loop('FIBONACCI_PIVOT_DAILY_UPDATE', input.config.dailyPollMs),
        loop('FIBONACCI_PIVOT_WEEKLY_UPDATE', input.config.weeklyPollMs),
        loop('FIBONACCI_PIVOT_RECONCILE', input.config.reconcilePollMs),
      ];
      // Kick recalculate on the same cadence as reconcile (correction recovery path).
      loops.push(loop('FIBONACCI_PIVOT_RECALCULATE', input.config.reconcilePollMs));
      if (input.config.backfillEnabled) {
        loops.push(loop('FIBONACCI_PIVOT_BACKFILL', input.config.backfillPollMs));
      }
    },
    async stop() {
      if (!running) {
        return;
      }
      running = false;
      wake?.();
      await Promise.all(loops);
      loops = [];
    },
    isRunning() {
      return running;
    },
    runOnce,
  };
}
