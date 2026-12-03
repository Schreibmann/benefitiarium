export type FibPivotMetricsSnapshot = {
  jobsStarted: number;
  jobsSucceeded: number;
  jobsFailed: number;
  instrumentsProcessed: number;
  periodsUpserted: number;
  periodsUnchanged: number;
  periodsMissingExpected: number;
  retries: number;
  lockSkipped: number;
  backfillBatches: number;
  backfillDurationMs: number;
};

export type FibPivotMetrics = {
  snapshot: () => FibPivotMetricsSnapshot;
  reset: () => void;
  inc: (field: keyof FibPivotMetricsSnapshot, by?: number) => void;
};

export function createFibPivotMetrics(): FibPivotMetrics {
  const state: FibPivotMetricsSnapshot = {
    jobsStarted: 0,
    jobsSucceeded: 0,
    jobsFailed: 0,
    instrumentsProcessed: 0,
    periodsUpserted: 0,
    periodsUnchanged: 0,
    periodsMissingExpected: 0,
    retries: 0,
    lockSkipped: 0,
    backfillBatches: 0,
    backfillDurationMs: 0,
  };

  return {
    snapshot() {
      return { ...state };
    },
    reset() {
      state.jobsStarted = 0;
      state.jobsSucceeded = 0;
      state.jobsFailed = 0;
      state.instrumentsProcessed = 0;
      state.periodsUpserted = 0;
      state.periodsUnchanged = 0;
      state.periodsMissingExpected = 0;
      state.retries = 0;
      state.lockSkipped = 0;
      state.backfillBatches = 0;
      state.backfillDurationMs = 0;
    },
    inc(field, by = 1) {
      state[field] += by;
    },
  };
}
