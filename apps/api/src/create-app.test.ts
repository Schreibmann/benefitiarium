import { loadEnv } from '@moex/config';
import { createMemoryMarketSignalsStore, createTelegramTopicPublisher } from '@moex/persistence';
import { describe, expect, it } from 'vitest';
import { createApp } from './create-app.js';

describe('createApp ERRORS topic wiring', () => {
  it('publishes 5xx route failures to ERRORS topic', async () => {
    const store = createMemoryMarketSignalsStore();
    const topics = createTelegramTopicPublisher({
      marketSignals: store,
      chatId: '-1001',
      topicLogs: 10,
      topicErrors: 20,
      createId: () => '00000000-0000-4000-8000-000000000042',
    });

    const app = await createApp({
      env: loadEnv({
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/moex',
      }),
      topics,
    });

    app.get('/api/v1/boom', async () => {
      throw new Error('hard failure');
    });

    const response = await app.inject({ method: 'GET', url: '/api/v1/boom' });
    expect(response.statusCode).toBe(500);

    const rows = store.snapshotNotifications();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.threadId).toBe(20);
    expect(rows[0]?.signalId).toBeNull();
    expect(rows[0]?.text).toContain('<b>ERROR</b>');
    expect(rows[0]?.text).toContain('api request failed');
    expect(rows[0]?.text).toContain('hard failure');

    await app.close();
  });

  it('does not publish 4xx failures to ERRORS topic', async () => {
    const store = createMemoryMarketSignalsStore();
    const topics = createTelegramTopicPublisher({
      marketSignals: store,
      chatId: '-1001',
      topicLogs: 10,
      topicErrors: 20,
      createId: () => '00000000-0000-4000-8000-000000000043',
    });

    const app = await createApp({
      env: loadEnv({
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/moex',
      }),
      topics,
    });

    app.get('/api/v1/missing-ish', async (_request, reply) => {
      return reply.status(404).send({ statusCode: 404, message: 'nope' });
    });

    const response = await app.inject({ method: 'GET', url: '/api/v1/missing-ish' });
    expect(response.statusCode).toBe(404);
    expect(store.snapshotNotifications()).toHaveLength(0);

    await app.close();
  });
});
