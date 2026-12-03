import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import {
  type BacktestRunStore,
  parseEngineMarketEvents,
  toBacktestRunSummary,
} from '@moex/backtest';
import type { EngineMarketEvent } from '@moex/strategy-engine';
import { INTERNAL_BACKTEST_PREFIX } from './internal-backtest-protocol.js';

export type InternalBacktestServer = {
  server: Server;
  listen: (port: number, host?: string) => Promise<void>;
  close: () => Promise<void>;
};

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

function logServerError(context: string, error: unknown): void {
  const detail = error instanceof Error ? (error.stack ?? error.message) : String(error);
  console.error(`[worker-backtest] ${context}: ${detail}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (chunks.length === 0) {
    return {};
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (raw.trim().length === 0) {
    return {};
  }
  return JSON.parse(raw) as unknown;
}

function requireString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${key} is required`);
  }
  return value.trim();
}

function optionalString(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Error(`${key} must be a string`);
  }
  return value;
}

/**
 * Host Phase 7 backtest run store for research / API clients.
 */
export function createInternalBacktestServer(store: BacktestRunStore): InternalBacktestServer {
  const server = createServer((req, res) => {
    void handleRequest(req, res);
  });

  async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = req.method ?? 'GET';
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const path = url.pathname;

    try {
      if (method === 'GET' && path === `${INTERNAL_BACKTEST_PREFIX}/health`) {
        sendJson(res, 200, { ok: true, runCount: store.listSummaries().length });
        return;
      }

      if (method === 'GET' && path === `${INTERNAL_BACKTEST_PREFIX}/runs`) {
        sendJson(res, 200, { runs: store.listSummaries() });
        return;
      }

      const runMatch = path.match(new RegExp(`^${INTERNAL_BACKTEST_PREFIX}/runs/([^/]+)$`));
      if (method === 'GET' && runMatch !== null) {
        const id = runMatch[1];
        if (id === undefined) {
          sendJson(res, 404, { error: 'NOT_FOUND' });
          return;
        }
        const summary = store.getSummary(id);
        if (summary === null) {
          sendJson(res, 404, { error: 'NOT_FOUND' });
          return;
        }
        const result = store.getResult(id);
        sendJson(res, 200, {
          summary,
          report: result?.report ?? null,
          walkForwardWindowCount: summary.walkForwardWindowCount,
        });
        return;
      }

      if (method === 'POST' && path === `${INTERNAL_BACKTEST_PREFIX}/runs`) {
        const body = await readJsonBody(req);
        if (!isRecord(body)) {
          sendJson(res, 400, { error: 'INVALID_BODY' });
          return;
        }
        const strategyName = requireString(body, 'strategyName');
        const ticker = requireString(body, 'ticker');
        const timeframe = requireString(body, 'timeframe');
        const fromDate = optionalString(body, 'fromDate') ?? '';
        const toDate = optionalString(body, 'toDate') ?? '';
        const initialCash = optionalString(body, 'initialCash');
        const configVersion = optionalString(body, 'configVersion');
        let events: EngineMarketEvent[];
        try {
          events = parseEngineMarketEvents(body.events);
        } catch (error: unknown) {
          logServerError('invalid events payload', error);
          sendJson(res, 400, { error: 'INVALID_EVENTS' });
          return;
        }

        const result = await store.createAndRun({
          meta: {
            strategyName,
            ticker,
            timeframe,
            fromDate,
            toDate,
            ...(initialCash === undefined || initialCash.trim().length === 0
              ? {}
              : { initialCash }),
          },
          events,
          hookProfile: 'noop',
          ...(configVersion === undefined ? {} : { configVersion }),
        });
        sendJson(res, 201, {
          summary: toBacktestRunSummary(result),
          report: result.report,
          walkForwardWindowCount: result.walkForward === null ? 0 : result.walkForward.length,
        });
        return;
      }

      sendJson(res, 404, { error: 'NOT_FOUND' });
    } catch (error: unknown) {
      logServerError('request failed', error);
      sendJson(res, 500, { error: 'BACKTEST_FAILED' });
    }
  }

  return {
    server,
    listen(port, host = '127.0.0.1') {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.off('error', reject);
          resolve();
        });
      });
    },
    close() {
      return new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      });
    },
  };
}
