import { describe, expect, it } from 'vitest';
import { DEFAULT_BACKTEST_WORKER_PORT } from './internal-backtest-protocol.js';
import { parseBacktestWorkerConfig } from './parse-config.js';

describe('parseBacktestWorkerConfig', () => {
  it('defaults port and host', () => {
    const previousPort = process.env.BACKTEST_WORKER_PORT;
    const previousHost = process.env.BACKTEST_WORKER_HOST;
    delete process.env.BACKTEST_WORKER_PORT;
    delete process.env.BACKTEST_WORKER_HOST;
    try {
      const config = parseBacktestWorkerConfig();
      expect(config.port).toBe(DEFAULT_BACKTEST_WORKER_PORT);
      expect(config.host).toBe('127.0.0.1');
    } finally {
      if (previousPort === undefined) {
        delete process.env.BACKTEST_WORKER_PORT;
      } else {
        process.env.BACKTEST_WORKER_PORT = previousPort;
      }
      if (previousHost === undefined) {
        delete process.env.BACKTEST_WORKER_HOST;
      } else {
        process.env.BACKTEST_WORKER_HOST = previousHost;
      }
    }
  });

  it('reads port override', () => {
    const previousPort = process.env.BACKTEST_WORKER_PORT;
    process.env.BACKTEST_WORKER_PORT = '8801';
    try {
      const config = parseBacktestWorkerConfig();
      expect(config.port).toBe(8801);
    } finally {
      if (previousPort === undefined) {
        delete process.env.BACKTEST_WORKER_PORT;
      } else {
        process.env.BACKTEST_WORKER_PORT = previousPort;
      }
    }
  });
});
