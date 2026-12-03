import type { AppEnv } from '@moex/config';

export type FibPivotWorkerConfig = {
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
  instrumentUids: string[];
  maxRetries: number;
  retryBaseMs: number;
};

function splitCsv(raw: string): string[] {
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function parseFibPivotWorkerConfig(env: AppEnv): FibPivotWorkerConfig {
  const backfillLookbackDays = env.FIB_PIVOT_BACKFILL_LOOKBACK_DAYS;
  const backfillChunkDays = Math.min(env.FIB_PIVOT_BACKFILL_CHUNK_DAYS, backfillLookbackDays);
  return {
    dailyPollMs: env.FIB_PIVOT_DAILY_POLL_MS,
    weeklyPollMs: env.FIB_PIVOT_WEEKLY_POLL_MS,
    reconcilePollMs: env.FIB_PIVOT_RECONCILE_POLL_MS,
    dailyLookbackDays: env.FIB_PIVOT_DAILY_LOOKBACK_DAYS,
    weeklyLookbackDays: env.FIB_PIVOT_WEEKLY_LOOKBACK_DAYS,
    reconcileLookbackDays: env.FIB_PIVOT_RECONCILE_LOOKBACK_DAYS,
    backfillEnabled: env.FIB_PIVOT_BACKFILL_ENABLED,
    backfillLookbackDays,
    backfillChunkDays,
    backfillPollMs: env.FIB_PIVOT_BACKFILL_POLL_MS,
    instrumentUids: splitCsv(env.FIB_PIVOT_INSTRUMENT_UIDS),
    maxRetries: env.FIB_PIVOT_MAX_RETRIES,
    retryBaseMs: env.FIB_PIVOT_RETRY_BASE_MS,
  };
}
