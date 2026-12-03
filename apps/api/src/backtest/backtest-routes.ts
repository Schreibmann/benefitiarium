import {
  type BacktestRunStore,
  parseEngineMarketEvents,
  toBacktestRunSummary,
} from '@moex/backtest';
import type { EngineMarketEvent } from '@moex/strategy-engine';
import type { FastifyInstance } from 'fastify';

export type BacktestRouteDeps = {
  store: BacktestRunStore;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw Object.assign(new Error(`${key} is required`), { statusCode: 400 });
  }
  return value.trim();
}

function optionalString(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw Object.assign(new Error(`${key} must be a string`), { statusCode: 400 });
  }
  return value;
}

/**
 * Thin Phase 7 backtest surface for the UI backtesting page.
 * Runs in-process via `@moex/backtest` (same engine as worker-backtest).
 */
export async function registerBacktestRoutes(
  app: FastifyInstance,
  deps: BacktestRouteDeps,
): Promise<void> {
  app.get('/api/v1/backtests', async () => ({
    runs: deps.store.listSummaries(),
  }));

  app.get<{ Params: { id: string } }>('/api/v1/backtests/:id', async (request, reply) => {
    const summary = deps.store.getSummary(request.params.id);
    if (summary === null) {
      return reply.status(404).send({
        statusCode: 404,
        error: 'Not Found',
        message: 'backtest run not found',
      });
    }
    const result = deps.store.getResult(request.params.id);
    return {
      summary,
      report: result?.report ?? null,
      walkForwardWindowCount: summary.walkForwardWindowCount,
    };
  });

  app.post('/api/v1/backtests', async (request, reply) => {
    const body = request.body;
    if (!isRecord(body)) {
      return reply.status(400).send({
        statusCode: 400,
        error: 'Bad Request',
        message: 'JSON object body required',
      });
    }

    let events: EngineMarketEvent[];
    try {
      events = parseEngineMarketEvents(body.events);
    } catch (error: unknown) {
      return reply.status(400).send({
        statusCode: 400,
        error: 'Bad Request',
        message: error instanceof Error ? error.message : String(error),
      });
    }

    const strategyName = requireString(body, 'strategyName');
    const ticker = requireString(body, 'ticker');
    const timeframe = requireString(body, 'timeframe');
    const fromDateRaw = optionalString(body, 'fromDate');
    const toDateRaw = optionalString(body, 'toDate');
    const fromDate = fromDateRaw ?? '';
    const toDate = toDateRaw ?? '';
    const initialCash = optionalString(body, 'initialCash');
    const configVersion = optionalString(body, 'configVersion');

    const result = await deps.store.createAndRun({
      meta: {
        strategyName,
        ticker,
        timeframe,
        fromDate,
        toDate,
        ...(initialCash === undefined || initialCash.trim().length === 0 ? {} : { initialCash }),
      },
      events,
      hookProfile: 'noop',
      ...(configVersion === undefined ? {} : { configVersion }),
    });

    return reply.status(201).send({
      summary: toBacktestRunSummary(result),
      report: result.report,
      walkForwardWindowCount: result.walkForward === null ? 0 : result.walkForward.length,
    });
  });
}
