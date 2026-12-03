import { describe, expect, it, vi } from 'vitest';
import { createBacktestApiClient } from './backtest-api-client.js';

describe('createBacktestApiClient', () => {
  it('parses list and create responses', async () => {
    const summary = {
      id: 'bt-1',
      strategyName: 'Breakout A',
      ticker: 'SBER',
      timeframe: '15m',
      fromDate: '2024-01-01',
      toDate: '2024-06-01',
      status: 'succeeded',
      createdAtIso: '2026-12-03T10:00:00.000Z',
      progressPercent: 100,
      metricsAvailable: true,
      metrics: {
        totalReturn: '0',
        maxDrawdown: 0,
        sharpe: null,
        trades: 0,
        winRate: null,
        profitFactor: null,
        netProfit: '0',
        feesPaid: '0',
        slippagePaid: '0',
        totalCosts: '0',
        smallSample: true,
        reproducibleHash: 'hash-1',
      },
      errorMessage: null,
      reportHash: 'hash-1',
    };

    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (
        url.endsWith('/api/v1/backtests') &&
        (init?.method === undefined || init.method === 'GET')
      ) {
        return new Response(JSON.stringify({ runs: [summary] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.endsWith('/api/v1/backtests') && init?.method === 'POST') {
        return new Response(JSON.stringify({ summary, report: { reproducibleHash: 'hash-1' } }), {
          status: 201,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('not found', { status: 404 });
    });

    const original = globalThis.fetch;
    globalThis.fetch = fetchImpl;
    try {
      const client = createBacktestApiClient();
      const listed = await client.listRuns();
      expect(listed).toHaveLength(1);
      expect(listed[0]?.metrics?.trades).toBe(0);

      const created = await client.createRun({
        strategyName: 'Breakout A',
        ticker: 'SBER',
        timeframe: '15m',
        fromDate: '2024-01-01',
        toDate: '2024-06-01',
      });
      expect(created.id).toBe('bt-1');
      expect(created.reportHash).toBe('hash-1');
    } finally {
      globalThis.fetch = original;
    }
  });
});
