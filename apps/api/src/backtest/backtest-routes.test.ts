import { createMemoryBacktestRunStore } from '@moex/backtest';
import { loadEnv } from '@moex/config';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../create-app.js';

describe('backtest routes', () => {
  const apps: Array<{ close: () => Promise<void> }> = [];

  afterEach(async () => {
    while (apps.length > 0) {
      const app = apps.pop();
      if (app !== undefined) {
        await app.close();
      }
    }
  });

  it('creates and lists Phase 7 runs without inventing PnL', async () => {
    const env = loadEnv({
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/moex',
      TRADING_MODE: 'paper',
      LIVE_TRADING_ENABLED: 'false',
      ADMIN_API_TOKEN: '',
    });
    const store = createMemoryBacktestRunStore();
    const app = await createApp({ env, backtest: { store } });
    apps.push(app);

    const createResponse = await app.inject({
      method: 'POST',
      url: '/api/v1/backtests',
      payload: {
        strategyName: 'Breakout A',
        ticker: 'SBER',
        timeframe: '15m',
        fromDate: '2024-01-01',
        toDate: '2024-06-01',
      },
    });
    expect(createResponse.statusCode).toBe(201);
    const created = createResponse.json();
    expect(created.summary.metricsAvailable).toBe(true);
    expect(created.summary.metrics.trades).toBe(0);
    expect(created.summary.metrics.sharpe).toBeNull();
    expect(created.report.reproducibleHash).toEqual(expect.any(String));

    const listResponse = await app.inject({ method: 'GET', url: '/api/v1/backtests' });
    expect(listResponse.statusCode).toBe(200);
    expect(listResponse.json().runs).toHaveLength(1);

    const getResponse = await app.inject({
      method: 'GET',
      url: `/api/v1/backtests/${created.summary.id}`,
    });
    expect(getResponse.statusCode).toBe(200);
    expect(getResponse.json().summary.id).toBe(created.summary.id);
  });

  it('rejects invalid events payload', async () => {
    const env = loadEnv({
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/moex',
      TRADING_MODE: 'paper',
      LIVE_TRADING_ENABLED: 'false',
      ADMIN_API_TOKEN: '',
    });
    const store = createMemoryBacktestRunStore();
    const app = await createApp({ env, backtest: { store } });
    apps.push(app);

    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/backtests',
      payload: {
        strategyName: 'Breakout A',
        ticker: 'SBER',
        timeframe: '15m',
        fromDate: '2024-01-01',
        toDate: '2024-06-01',
        events: [{ eventId: 1 }],
      },
    });
    expect(response.statusCode).toBe(400);
  });
});
