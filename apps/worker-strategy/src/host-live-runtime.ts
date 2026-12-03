import {
  createIdentityInstrumentUidResolver,
  createMarketStreamHub,
  createSdkTinvestReadApi,
  createTinvestMarketDataProvider,
  createTinvestSdk,
  createTinvestStreamClient,
  type MarketStreamHub,
  type MarketStreamHubLog,
} from '@moex/broker-tinvest';
import type { AppEnv } from '@moex/config';
import { parseTelegramTopicId, resolveTelegramChatId, resolveTinvestToken } from '@moex/config';
import { createLogger } from '@moex/observability';
import {
  createLiveRuntimeStateRepository,
  createLiveSignalsRepository,
  createMarketSignalsRepository,
  createMemoryLiveRuntimeStateRepository,
  createMemoryLiveSignalsRepository,
  createMemoryMarketSignalsStore,
  createMemoryOutboxStore,
  createOutboxRepository,
  createPsqlDbClient,
  type DbClient,
  type LiveRuntimeStateRepository,
  type LiveSignalsRepository,
  type MarketSignalsRepository,
  type OutboxRepository,
} from '@moex/persistence';
import { createBrokerFavoritesRepository } from './live/broker-favorites.js';
import { createLevelAlertEngine } from './live/level-alert-engine.js';
import { createLiveMarketAnalyzer } from './live/live-market-analyzer.js';
import { createLiveRuntime, type LiveRuntime } from './live/live-runtime.js';
import {
  createQueueTelegramNotifier,
  createStubTelegramNotifier,
  type TelegramNotifier,
} from './live/telegram-notifier.js';
import { createLiveCandleStreamLog } from './market/live-candle-stream-log.js';
import { createRemoteMarketStreamHub } from './market/remote-market-stream-hub.js';
import { createTelegramTopicPublisher } from './notifications/telegram-topic-publisher.js';

async function canReachPostgres(db: DbClient): Promise<boolean> {
  try {
    await db.queryJsonValue(`SELECT to_json(1)`);
    return true;
  } catch {
    return false;
  }
}

async function liveSchemaReady(db: DbClient): Promise<boolean> {
  try {
    const exists = await db.queryJsonValue<boolean | null>(
      `SELECT to_json(to_regclass('public.live_runtime_state') IS NOT NULL)`,
    );
    return exists === true;
  } catch {
    return false;
  }
}

async function marketSignalsSchemaReady(db: DbClient): Promise<boolean> {
  try {
    const exists = await db.queryJsonValue<boolean | null>(
      `SELECT to_json(to_regclass('public.notifications') IS NOT NULL)`,
    );
    return exists === true;
  } catch {
    return false;
  }
}

async function createLivePersistence(): Promise<{
  runtimeState: LiveRuntimeStateRepository;
  signals: LiveSignalsRepository;
  outbox: OutboxRepository;
  marketSignals: MarketSignalsRepository;
}> {
  const db = createPsqlDbClient();
  if (!(await canReachPostgres(db)) || !(await liveSchemaReady(db))) {
    if (db.close !== undefined) {
      await db.close();
    }
    return {
      runtimeState: createMemoryLiveRuntimeStateRepository(),
      signals: createMemoryLiveSignalsRepository(),
      outbox: createMemoryOutboxStore(),
      marketSignals: createMemoryMarketSignalsStore(),
    };
  }
  const marketSignals = (await marketSignalsSchemaReady(db))
    ? createMarketSignalsRepository(db)
    : createMemoryMarketSignalsStore();
  return {
    runtimeState: createLiveRuntimeStateRepository(db),
    signals: createLiveSignalsRepository(db),
    outbox: createOutboxRepository(db),
    marketSignals,
  };
}

function createLiveTelegramWiring(input: {
  env: AppEnv;
  marketSignals: MarketSignalsRepository;
  outbox: OutboxRepository;
  logger: {
    info: (
      message: string,
      fields?: Record<string, string | number | boolean | null | undefined>,
    ) => void;
    warn: (
      message: string,
      fields?: Record<string, string | number | boolean | null | undefined>,
    ) => void;
  };
}): {
  telegram: TelegramNotifier;
  topics: ReturnType<typeof createTelegramTopicPublisher>;
} {
  const chatId = resolveTelegramChatId(input.env);
  const topicAlerts = parseTelegramTopicId(input.env.TELEGRAM_TOPIC_ALERTS);
  const topicLogs = parseTelegramTopicId(input.env.TELEGRAM_TOPIC_LOGS);
  const topicErrors = parseTelegramTopicId(input.env.TELEGRAM_TOPIC_ERRORS);
  const topics = createTelegramTopicPublisher({
    marketSignals: input.marketSignals,
    chatId,
    topicLogs,
    topicErrors,
    logger: input.logger,
  });
  if (chatId !== null && topicAlerts !== null) {
    return {
      telegram: createQueueTelegramNotifier({
        marketSignals: input.marketSignals,
        outbox: input.outbox,
        chatId,
        topicAlerts,
        logger: input.logger,
      }),
      topics,
    };
  }
  return {
    telegram: createStubTelegramNotifier({
      outbox: input.outbox,
      logger: input.logger,
    }),
    topics,
  };
}

export type HostedLiveRuntime = {
  liveRuntime: LiveRuntime;
  hub: MarketStreamHub;
  shutdown: () => Promise<void>;
};

/**
 * Host LiveRuntime inside worker-strategy.
 * Prefers MARKET_STREAM_WORKER_URL so STRATEGY leases share the market-data hub with CHART.
 * Empty URL creates an in-process hub (solo / tests only — not shared with API chart).
 */
export async function hostLiveRuntime(env: AppEnv): Promise<HostedLiveRuntime | null> {
  const readOnly = resolveTinvestToken(env, 'read_only');
  const sandbox = resolveTinvestToken(env, 'sandbox');
  const token = readOnly ?? sandbox;
  if (token === null) {
    return null;
  }

  const sdkEnv = readOnly !== null ? env.TINVEST_ENV : 'sandbox';
  const logger = createLogger({
    service: '@moex/worker-strategy/live',
    level: env.LOG_LEVEL,
  });

  const sdk = await createTinvestSdk({
    token,
    env: sdkEnv,
    baseUrl: env.TINVEST_BASE_URL,
  });
  const api = createSdkTinvestReadApi(sdk);
  const marketData = createTinvestMarketDataProvider({
    api,
    resolver: createIdentityInstrumentUidResolver(),
    isSandbox: sdkEnv === 'sandbox',
  });

  const livePersistence = await createLivePersistence();
  const favorites = createBrokerFavoritesRepository(api);
  const streamLog = createLiveCandleStreamLog({
    enabled: env.LIVE_CANDLE_STREAM_LOG,
    logger: createLogger({
      service: '@moex/worker-strategy/live-candle-stream',
      level: env.LOG_LEVEL,
    }),
  });

  const workerUrl = env.MARKET_STREAM_WORKER_URL.trim();
  let hub: MarketStreamHub;
  if (workerUrl.length > 0) {
    hub = await createRemoteMarketStreamHub({ baseUrl: workerUrl });
    logger.info('LiveRuntime attached to worker-market-data hub', { workerUrl });
  } else {
    const hubLog: MarketStreamHubLog = env.LIVE_CANDLE_STREAM_LOG
      ? {
          candle: (candle, fields) => {
            logger.info('stream candle', {
              instrumentUid: candle.instrumentUid,
              interval: candle.interval,
              barState: candle.barState,
              leaseCount: fields?.leaseCount ?? null,
            });
          },
          subscriptionAcks: (acks) => {
            logger.info('stream subscription acks', { count: acks.length });
          },
          clientEvent: (message, fields) => {
            logger.info(message, fields);
          },
        }
      : {
          candle: () => undefined,
          subscriptionAcks: () => undefined,
          clientEvent: () => undefined,
        };
    const streamClient = await createTinvestStreamClient({
      token,
      env: sdkEnv,
      baseUrl: env.TINVEST_BASE_URL,
    });
    hub = createMarketStreamHub({
      client: streamClient,
      streamLog: hubLog,
      gapBackfillFetch: async (window) => {
        const rawCandles = await api.getCandles({
          instrumentUid: window.instrumentUid,
          interval: window.interval,
          from: new Date(window.from),
          to: new Date(window.to),
        });
        return rawCandles.map((candle) => ({
          timeStart: candle.time,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volumeLots: candle.volume,
          isComplete: candle.isComplete,
          candleSource: window.candleSource,
        }));
      },
    });
    logger.warn(
      'LiveRuntime using in-process hub (set MARKET_STREAM_WORKER_URL to share with chart)',
    );
  }

  const levelAlerts = createLevelAlertEngine();
  const analyzer = createLiveMarketAnalyzer({
    marketData,
    levelAlerts,
  });
  const telegramWiring = createLiveTelegramWiring({
    env,
    marketSignals: livePersistence.marketSignals,
    outbox: livePersistence.outbox,
    logger,
  });
  const liveRuntime = createLiveRuntime({
    hub,
    favorites,
    runtimeState: livePersistence.runtimeState,
    signals: livePersistence.signals,
    telegram: telegramWiring.telegram,
    topics: telegramWiring.topics,
    streamLog,
    evaluateClosedBar: analyzer.evaluateClosedBar,
    evaluateLiveAlerts: analyzer.evaluateLiveAlerts,
    analysisIntervals: ['5m'],
  });
  await livePersistence.runtimeState.setDesiredStatus('STOPPED');
  logger.info('LiveRuntime hosted in worker-strategy (stopped until API start)', {
    streamHost: workerUrl.length > 0 ? 'worker-market-data' : 'worker-strategy-in-process',
  });

  return {
    liveRuntime,
    hub,
    async shutdown() {
      await liveRuntime.shutdown();
      await hub.shutdown();
    },
  };
}
