import { DEFAULT_BACKTEST_WORKER_PORT } from './internal-backtest-protocol.js';

export type BacktestWorkerConfig = {
  port: number;
  host: string;
};

export function parseBacktestWorkerConfig(): BacktestWorkerConfig {
  const rawPort = process.env.BACKTEST_WORKER_PORT;
  let port = DEFAULT_BACKTEST_WORKER_PORT;
  if (rawPort !== undefined && rawPort.trim().length > 0) {
    const parsed = Number.parseInt(rawPort, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw new Error('BACKTEST_WORKER_PORT must be a positive integer');
    }
    port = parsed;
  }
  const host =
    process.env.BACKTEST_WORKER_HOST !== undefined &&
    process.env.BACKTEST_WORKER_HOST.trim().length > 0
      ? process.env.BACKTEST_WORKER_HOST.trim()
      : '127.0.0.1';
  return { port, host };
}
