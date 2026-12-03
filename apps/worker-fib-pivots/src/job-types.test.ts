import { describe, expect, it } from 'vitest';
import { buildIdempotencyKey, chartTimeframeForJob } from './job-types.js';

describe('job-types', () => {
  it('maps daily/weekly jobs to chart timeframes', () => {
    expect(chartTimeframeForJob('FIBONACCI_PIVOT_DAILY_UPDATE')).toBe('5m');
    expect(chartTimeframeForJob('FIBONACCI_PIVOT_WEEKLY_UPDATE')).toBe('1h');
    expect(chartTimeframeForJob('FIBONACCI_PIVOT_BACKFILL')).toBeNull();
    expect(chartTimeframeForJob('FIBONACCI_PIVOT_RECONCILE')).toBeNull();
  });

  it('builds ADR idempotency key shape', () => {
    expect(
      buildIdempotencyKey({
        instrumentUid: 'uid',
        chartTimeframe: '5m',
        validPeriodId: 'valid:open',
        algorithmVersion: '1.0.0',
        configHash: 'abc',
      }),
    ).toBe('fibonacci-pivot:uid:5m:valid:open:1.0.0:abc');
  });
});
