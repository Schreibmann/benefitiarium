export type FibonacciPivotJobType =
  | 'FIBONACCI_PIVOT_BACKFILL'
  | 'FIBONACCI_PIVOT_DAILY_UPDATE'
  | 'FIBONACCI_PIVOT_WEEKLY_UPDATE'
  | 'FIBONACCI_PIVOT_RECALCULATE'
  | 'FIBONACCI_PIVOT_RECONCILE';

export const FIBONACCI_PIVOT_JOB_TYPES: readonly FibonacciPivotJobType[] = [
  'FIBONACCI_PIVOT_BACKFILL',
  'FIBONACCI_PIVOT_DAILY_UPDATE',
  'FIBONACCI_PIVOT_WEEKLY_UPDATE',
  'FIBONACCI_PIVOT_RECALCULATE',
  'FIBONACCI_PIVOT_RECONCILE',
];

export type FibonacciPivotJobChartTimeframe = '5m' | '1h';

export function chartTimeframeForJob(
  jobType: FibonacciPivotJobType,
): FibonacciPivotJobChartTimeframe | null {
  if (jobType === 'FIBONACCI_PIVOT_DAILY_UPDATE') {
    return '5m';
  }
  if (jobType === 'FIBONACCI_PIVOT_WEEKLY_UPDATE') {
    return '1h';
  }
  return null;
}

export function buildIdempotencyKey(input: {
  instrumentUid: string;
  chartTimeframe: string;
  validPeriodId: string;
  algorithmVersion: string;
  configHash: string;
}): string {
  return [
    'fibonacci-pivot',
    input.instrumentUid,
    input.chartTimeframe,
    input.validPeriodId,
    input.algorithmVersion,
    input.configHash,
  ].join(':');
}
