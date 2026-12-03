import type { BacktestMetricsSnapshot, BacktestRunSummary } from './backtest-types.js';

export type BacktestCreateParams = {
  strategyName: string;
  ticker: string;
  timeframe: string;
  fromDate: string;
  toDate: string;
  initialCash?: string;
};

export type BacktestApiClient = {
  listRuns: () => Promise<BacktestRunSummary[]>;
  createRun: (params: BacktestCreateParams) => Promise<BacktestRunSummary>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== 'string') {
    throw new Error(`Expected string field ${key}`);
  }
  return value;
}

function optionalNumberOrNull(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];
  if (value === null) {
    return null;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Expected number|null field ${key}`);
  }
  return value;
}

function parseMetrics(value: unknown): BacktestMetricsSnapshot | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (!isRecord(value)) {
    throw new Error('Invalid metrics object');
  }
  const totalReturn = requiredString(value, 'totalReturn');
  const maxDrawdown = value.maxDrawdown;
  const sharpe = value.sharpe;
  const trades = value.trades;
  const winRate = value.winRate;
  const profitFactor = value.profitFactor;
  const netProfit = requiredString(value, 'netProfit');
  const feesPaid = requiredString(value, 'feesPaid');
  const slippagePaid = requiredString(value, 'slippagePaid');
  const totalCosts = requiredString(value, 'totalCosts');
  const smallSample = value.smallSample;
  const reproducibleHash = requiredString(value, 'reproducibleHash');
  if (typeof maxDrawdown !== 'number' || !Number.isFinite(maxDrawdown)) {
    throw new Error('Invalid maxDrawdown');
  }
  if (sharpe !== null) {
    throw new Error('Expected sharpe null until Phase 7 computes it');
  }
  if (typeof trades !== 'number' || !Number.isFinite(trades)) {
    throw new Error('Invalid trades');
  }
  if (winRate !== null && typeof winRate !== 'number') {
    throw new Error('Invalid winRate');
  }
  if (profitFactor !== null && profitFactor !== 'Infinity' && typeof profitFactor !== 'number') {
    throw new Error('Invalid profitFactor');
  }
  if (typeof smallSample !== 'boolean') {
    throw new Error('Invalid smallSample');
  }
  return {
    totalReturn,
    maxDrawdown,
    sharpe: null,
    trades,
    winRate: winRate === null ? null : winRate,
    profitFactor:
      profitFactor === null || profitFactor === 'Infinity' || typeof profitFactor === 'number'
        ? profitFactor
        : null,
    netProfit,
    feesPaid,
    slippagePaid,
    totalCosts,
    smallSample,
    reproducibleHash,
  };
}

function parseRunSummary(value: unknown): BacktestRunSummary {
  if (!isRecord(value)) {
    throw new Error('Invalid backtest run summary');
  }
  const status = value.status;
  if (
    status !== 'queued' &&
    status !== 'running' &&
    status !== 'succeeded' &&
    status !== 'failed' &&
    status !== 'cancelled'
  ) {
    throw new Error('Invalid backtest status');
  }
  const metricsAvailable = value.metricsAvailable;
  if (typeof metricsAvailable !== 'boolean') {
    throw new Error('Invalid metricsAvailable');
  }
  return {
    id: requiredString(value, 'id'),
    strategyName: requiredString(value, 'strategyName'),
    ticker: requiredString(value, 'ticker'),
    timeframe: requiredString(value, 'timeframe'),
    fromDate: requiredString(value, 'fromDate'),
    toDate: requiredString(value, 'toDate'),
    status,
    createdAtIso: requiredString(value, 'createdAtIso'),
    progressPercent: optionalNumberOrNull(value, 'progressPercent'),
    metricsAvailable,
    metrics: parseMetrics(value.metrics),
    errorMessage:
      value.errorMessage === null || value.errorMessage === undefined
        ? null
        : requiredString(value, 'errorMessage'),
    reportHash:
      value.reportHash === null || value.reportHash === undefined
        ? null
        : requiredString(value, 'reportHash'),
  };
}

async function request(method: string, path: string, body?: unknown): Promise<unknown> {
  const init: RequestInit = { method, headers: { accept: 'application/json' } };
  if (body !== undefined) {
    init.headers = { ...init.headers, 'content-type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  const response = await fetch(path, init);
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      isRecord(json) && typeof json.message === 'string' ? json.message : response.statusText;
    throw new Error(message);
  }
  return json;
}

export function createBacktestApiClient(): BacktestApiClient {
  return {
    listRuns: async () => {
      const json = await request('GET', '/api/v1/backtests');
      if (!isRecord(json) || !Array.isArray(json.runs)) {
        throw new Error('Invalid backtests list');
      }
      return json.runs.map((item) => parseRunSummary(item));
    },
    createRun: async (params) => {
      const json = await request('POST', '/api/v1/backtests', {
        strategyName: params.strategyName,
        ticker: params.ticker,
        timeframe: params.timeframe,
        fromDate: params.fromDate,
        toDate: params.toDate,
        ...(params.initialCash === undefined || params.initialCash.trim().length === 0
          ? {}
          : { initialCash: params.initialCash }),
      });
      if (!isRecord(json) || !('summary' in json)) {
        throw new Error('Invalid create backtest response');
      }
      return parseRunSummary(json.summary);
    },
  };
}
