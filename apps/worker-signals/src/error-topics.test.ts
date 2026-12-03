import { loadEnv } from '@moex/config';
import { createMemoryMarketSignalsStore } from '@moex/persistence';
import { describe, expect, it } from 'vitest';
import { createSignalsErrorTopics, publishSignalsHardFailure } from './error-topics.js';

describe('worker-signals ERRORS topic wiring', () => {
  it('publishes stream/favorites/eval failures to ERRORS topic', async () => {
    const store = createMemoryMarketSignalsStore();
    const topics = createSignalsErrorTopics({
      env: loadEnv({
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/moex',
        TELEGRAM_CHAT_ID: '-1001',
        TELEGRAM_TOPIC_ERRORS: '20',
      }),
      marketSignals: store,
    });

    await publishSignalsHardFailure({
      topics,
      kind: 'stream',
      error: new Error('socket reset'),
    });
    await publishSignalsHardFailure({
      topics,
      kind: 'favorites_sync',
      error: new Error('favorites 503'),
    });
    await publishSignalsHardFailure({
      topics,
      kind: 'trigger_eval',
      error: new Error('pivot missing'),
    });

    const rows = store.snapshotNotifications();
    expect(rows).toHaveLength(3);
    expect(rows.every((row) => row.threadId === 20)).toBe(true);
    expect(rows[0]?.text).toContain('signals stream error');
    expect(rows[1]?.text).toContain('signals favorites sync failed');
    expect(rows[2]?.text).toContain('signals trigger evaluation failed');
  });

  it('no-ops when ERRORS topic is not configured', async () => {
    const store = createMemoryMarketSignalsStore();
    const topics = createSignalsErrorTopics({
      env: loadEnv({
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/moex',
        TELEGRAM_CHAT_ID: '-1001',
      }),
      marketSignals: store,
    });

    await publishSignalsHardFailure({
      topics,
      kind: 'stream',
      error: new Error('ignored'),
    });
    expect(store.snapshotNotifications()).toHaveLength(0);
  });
});
