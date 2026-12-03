import { createMemoryBacktestRunStore } from '@moex/backtest';
import { afterEach, describe, expect, it } from 'vitest';
import { INTERNAL_BACKTEST_PREFIX } from './internal-backtest-protocol.js';
import { createInternalBacktestServer } from './internal-backtest-server.js';

describe('createInternalBacktestServer', () => {
  const servers: Array<{ close: () => Promise<void> }> = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const server = servers.pop();
      if (server !== undefined) {
        await server.close();
      }
    }
  });

  it('creates a Phase 7 run and lists it', async () => {
    const store = createMemoryBacktestRunStore();
    const server = createInternalBacktestServer(store);
    servers.push(server);
    await server.listen(0, '127.0.0.1');
    const address = server.server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('expected TCP address');
    }
    const base = `http://127.0.0.1:${address.port}`;

    const createResponse = await fetch(`${base}${INTERNAL_BACKTEST_PREFIX}/runs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        strategyName: 'Breakout A',
        ticker: 'SBER',
        timeframe: '15m',
        fromDate: '2024-01-01',
        toDate: '2024-06-01',
      }),
    });
    expect(createResponse.status).toBe(201);
    const created = await createResponse.json();
    if (
      typeof created !== 'object' ||
      created === null ||
      !('summary' in created) ||
      typeof created.summary !== 'object' ||
      created.summary === null
    ) {
      throw new Error('invalid create response');
    }
    const summaryRecord = created.summary;
    if (!('id' in summaryRecord) || typeof summaryRecord.id !== 'string') {
      throw new Error('missing id');
    }
    expect('metricsAvailable' in summaryRecord && summaryRecord.metricsAvailable).toBe(true);

    const listResponse = await fetch(`${base}${INTERNAL_BACKTEST_PREFIX}/runs`);
    expect(listResponse.status).toBe(200);
    const listed = await listResponse.json();
    if (
      typeof listed !== 'object' ||
      listed === null ||
      !('runs' in listed) ||
      !Array.isArray(listed.runs)
    ) {
      throw new Error('invalid list response');
    }
    expect(listed.runs).toHaveLength(1);

    const getResponse = await fetch(`${base}${INTERNAL_BACKTEST_PREFIX}/runs/${summaryRecord.id}`);
    expect(getResponse.status).toBe(200);
  });

  it('rejects invalid events without leaking exception details', async () => {
    const store = createMemoryBacktestRunStore();
    const server = createInternalBacktestServer(store);
    servers.push(server);
    await server.listen(0, '127.0.0.1');
    const address = server.server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('expected TCP address');
    }
    const base = `http://127.0.0.1:${address.port}`;

    const response = await fetch(`${base}${INTERNAL_BACKTEST_PREFIX}/runs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        strategyName: 'Breakout A',
        ticker: 'SBER',
        timeframe: '15m',
        events: 'not-an-array',
      }),
    });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body).toEqual({ error: 'INVALID_EVENTS' });
  });

  it('returns generic 500 without exception details', async () => {
    const store = createMemoryBacktestRunStore();
    const server = createInternalBacktestServer(store);
    servers.push(server);
    await server.listen(0, '127.0.0.1');
    const address = server.server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('expected TCP address');
    }
    const base = `http://127.0.0.1:${address.port}`;

    const response = await fetch(`${base}${INTERNAL_BACKTEST_PREFIX}/runs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ticker: 'SBER',
        timeframe: '15m',
      }),
    });
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body).toEqual({ error: 'BACKTEST_FAILED' });
  });
});
