import { describe, expect, it } from 'vitest';
import { createFibPivotMetrics } from './metrics.js';

describe('createFibPivotMetrics', () => {
  it('increments and snapshots counters', () => {
    const metrics = createFibPivotMetrics();
    metrics.inc('jobsStarted');
    metrics.inc('periodsUpserted', 3);
    expect(metrics.snapshot()).toMatchObject({
      jobsStarted: 1,
      periodsUpserted: 3,
    });
    metrics.reset();
    expect(metrics.snapshot().jobsStarted).toBe(0);
  });
});
