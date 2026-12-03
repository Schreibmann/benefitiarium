import type { AppEnv } from '@moex/config';
import type { ChartMarketDataDeps, LiveRuntime } from '@moex/live';
import type { FavoritesRepository, TelegramTopicPublisher } from '@moex/persistence';
import Fastify from 'fastify';
import { registerSandboxAdminRoutes, type SandboxAdminRouteDeps } from './admin/sandbox-routes.js';
import { type BacktestRouteDeps, registerBacktestRoutes } from './backtest/backtest-routes.js';
import { registerLiveRoutes } from './live/live-routes.js';
import type { ChartLiveGateway } from './market/chart-live-gateway.js';
import { registerMarketRoutes } from './market/market-routes.js';

export type CreateAppOptions = {
  env: AppEnv;
  sandboxAdmin?: Omit<SandboxAdminRouteDeps, 'env'>;
  marketData?: ChartMarketDataDeps;
  chartLive?: ChartLiveGateway;
  liveRuntime?: LiveRuntime;
  favorites?: FavoritesRepository;
  /** Platform ERRORS/LOGS Telegram topic publisher (optional). */
  topics?: TelegramTopicPublisher;
  /** In-process Phase 7 backtest store (optional). */
  backtest?: BacktestRouteDeps;
};

function readErrorStatusCode(error: unknown): number {
  if (typeof error !== 'object' || error === null || !('statusCode' in error)) {
    return 500;
  }
  const raw = error.statusCode;
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 400) {
    return 500;
  }
  return raw;
}

function readErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return 'unknown';
}

export async function createApp(options: CreateAppOptions) {
  const app = Fastify({ logger: false });

  app.setErrorHandler((error, request, reply) => {
    const statusCode = readErrorStatusCode(error);
    const message = readErrorMessage(error);
    if (statusCode >= 500) {
      void options.topics?.publishError('api request failed', {
        method: request.method,
        url: request.url,
        statusCode,
        message,
      });
    }
    void reply.status(statusCode).send({
      statusCode,
      error: statusCode >= 500 ? 'Internal Server Error' : 'Bad Request',
      message,
    });
  });

  app.get('/api/v1/health', async () => ({
    status: 'ok',
    tradingMode: options.env.TRADING_MODE,
    liveTradingEnabled: options.env.LIVE_TRADING_ENABLED,
    marketDataEnabled: options.marketData !== undefined,
    chartLiveEnabled: options.chartLive !== undefined,
    liveRuntimeEnabled: options.liveRuntime !== undefined,
  }));

  if (options.sandboxAdmin !== undefined) {
    await registerSandboxAdminRoutes(app, {
      env: options.env,
      ...options.sandboxAdmin,
    });
  }

  if (options.marketData !== undefined) {
    await registerMarketRoutes(app, options.marketData);
  }

  if (options.liveRuntime !== undefined && options.favorites !== undefined) {
    await registerLiveRoutes(app, {
      liveRuntime: options.liveRuntime,
      favorites: options.favorites,
      ...(options.marketData !== undefined ? { marketData: options.marketData.marketData } : {}),
    });
  }

  if (options.backtest !== undefined) {
    await registerBacktestRoutes(app, options.backtest);
  }

  return app;
}
