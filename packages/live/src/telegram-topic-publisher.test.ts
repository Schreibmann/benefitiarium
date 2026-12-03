import { createMemoryMarketSignalsStore } from '@moex/persistence';
import { describe, expect, it } from 'vitest';
import { createTelegramTopicPublisher } from './telegram-topic-publisher.js';

describe('createTelegramTopicPublisher (@moex/live re-export)', () => {
  it('enqueues ERRORS topic notifications via persistence publisher', async () => {
    const store = createMemoryMarketSignalsStore(() => new Date('2026-11-16T12:00:00.000Z'));
    const publisher = createTelegramTopicPublisher({
      marketSignals: store,
      chatId: '-1001',
      topicLogs: 10,
      topicErrors: 20,
      createId: () => '00000000-0000-4000-8000-000000000001',
    });

    await publisher.publishError('platform failure', { service: 'api' });

    const rows = store.snapshotNotifications();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.threadId).toBe(20);
    expect(rows[0]?.signalId).toBeNull();
    expect(rows[0]?.text).toContain('<b>ERROR</b>');
    expect(rows[0]?.text).toContain('platform failure');
  });
});
