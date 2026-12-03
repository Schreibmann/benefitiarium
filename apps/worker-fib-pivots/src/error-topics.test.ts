import { loadEnv } from '@moex/config';
import { createMemoryMarketSignalsStore } from '@moex/persistence';
import { describe, expect, it } from 'vitest';
import { createFibPivotErrorTopics, publishFibPivotJobFailure } from './error-topics.js';

describe('fib pivot ERRORS topic wiring', () => {
  it('publishes job crash to ERRORS topic', async () => {
    const store = createMemoryMarketSignalsStore();
    const topics = createFibPivotErrorTopics({
      env: loadEnv({
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/moex',
        TELEGRAM_CHAT_ID: '-1001',
        TELEGRAM_TOPIC_ERRORS: '20',
        TELEGRAM_TOPIC_LOGS: '10',
      }),
      marketSignals: store,
    });

    await publishFibPivotJobFailure({
      topics,
      jobType: 'FIBONACCI_PIVOT_DAILY_UPDATE',
      error: new Error('ensure failed'),
    });

    const rows = store.snapshotNotifications();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.threadId).toBe(20);
    expect(rows[0]?.text).toContain('<b>ERROR</b>');
    expect(rows[0]?.text).toContain('fib pivot job crashed');
    expect(rows[0]?.text).toContain('ensure failed');
  });

  it('publishes non-zero failure summary to ERRORS topic', async () => {
    const store = createMemoryMarketSignalsStore();
    const topics = createFibPivotErrorTopics({
      env: loadEnv({
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/moex',
        TELEGRAM_CHAT_ID: '-1001',
        TELEGRAM_TOPIC_ERRORS: '33',
      }),
      marketSignals: store,
    });

    await publishFibPivotJobFailure({
      topics,
      jobType: 'FIBONACCI_PIVOT_RECONCILE',
      summary: {
        jobType: 'FIBONACCI_PIVOT_RECONCILE',
        instruments: 4,
        upserted: 1,
        unchanged: 1,
        missingExpected: 0,
        failed: 2,
        lockSkipped: 0,
        batches: 1,
        durationMs: 12,
      },
    });

    const rows = store.snapshotNotifications();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.threadId).toBe(33);
    expect(rows[0]?.text).toContain('fib pivot job had instrument failures');
    expect(rows[0]?.text).toContain('failed=<code>2</code>');
  });

  it('no-ops when ERRORS topic is not configured', async () => {
    const store = createMemoryMarketSignalsStore();
    const topics = createFibPivotErrorTopics({
      env: loadEnv({
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/moex',
      }),
      marketSignals: store,
    });

    await publishFibPivotJobFailure({
      topics,
      jobType: 'FIBONACCI_PIVOT_WEEKLY_UPDATE',
      error: new Error('ignored'),
    });
    expect(store.snapshotNotifications()).toHaveLength(0);
  });
});
