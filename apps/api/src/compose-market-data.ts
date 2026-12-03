import {
  createHistoryTradesClient,
  createIdentityInstrumentUidResolver,
  createSdkTinvestReadApi,
  createTinvestMarketDataProvider,
  createTinvestSdk,
  createTinvestStreamClient,
} from '@moex/broker-tinvest';
import type { AppEnv } from '@moex/config';
import { parseTelegramTopicId, resolveTelegramChatId, resolveTinvestToken } from '@moex/config';
import {
  type ChartMarketDataDeps,
  createBrokerFavoritesRepository,
  createLevelAlertEngine,
  createLiveCandleStreamLog,
  createLiveMarketAnalyzer,
  createLiveRuntime,
  createQueueTelegramNotifier,
  createRemoteMarketStreamHub,
  createStubTelegramNotifier,
  type LiveRuntime,
  type TelegramNotifier,
} from '@moex/live';
import { createLogger } from '@moex/observability';
import {
  type CandleRepository,
  createCandleRepository,
  createFibonacciPivotLevelsRepository,
  createFuturesCatalogCacheRepository,
  createInstrumentRepository,
  createLiveRuntimeStateRepository,
  createLiveSignalsRepository,
  createMarketSignalsRepository,
  createMemoryCandleRepository,
  createMemoryLiveRuntimeStateRepository,
  createMemoryLiveSignalsRepository,
  createMemoryMarketSignalsStore,
  createMemoryOutboxStore,
  createOutboxRepository,
  createPsqlDbClient,
  createTelegramTopicPublisher,
  type DbClient,
  type FavoritesRepository,
  type FibonacciPivotLevelsRepository,
  type FuturesCatalogCacheRepository,
  type InstrumentRepository,
  type LiveRuntimeStateRepository,
  type LiveSignalsRepository,
  type MarketSignalsRepository,
  type OutboxRepository,
  type TelegramTopicPublisher,
} from '@moex/persistence';
import { createRemoteLiveRuntime } from './live/remote-live-runtime.js';
import { createCandleStreamMaterializer } from './market/candle-stream-materializer.js';
import { type ChartLiveGateway, createChartLiveGateway } from './market/chart-live-gateway.js';
import { createMarketStreamHub, type MarketStreamHub } from './market/market-stream-hub.js';

async function canReachPostgres(db: DbClient): Promise<boolean> {
  try {
    await db.queryJsonValue(`SELECT to_json(1)`);
    return true;
  } catch {
    return false;
  }
}

async function tryCreateFuturesCatalogCache(): Promise<FuturesCatalogCacheRepository | undefined> {
  const db = createPsqlDbClient();
  if (!(await canReachPostgres(db))) {
    if (db.close !== undefined) {
      await db.close();
    }
    return undefined;
  }
  return createFuturesCatalogCacheRepository(db);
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

async function candlesStreamSchemaReady(db: DbClient): Promise<boolean> {
  try {
    const exists = await db.queryJsonValue<boolean | null>(
      `
      SELECT to_json(
        EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'candles'
            AND column_name = 'candle_source'
        )
      )
      `.trim(),
    );
    return exists === true;
  } catch {
    return false;
  }
}

async function fibonacciPivotLevelsSchemaReady(db: DbClient): Promise<boolean> {
  try {
    const exists = await db.queryJsonValue<boolean | null>(
      `SELECT to_json(to_regclass('public.fibonacci_pivot_levels') IS NOT NULL)`,
    );
    return exists === true;
  } catch {
    return false;
  }
}

async function tryCreateFibonacciPivotLevels(): Promise<
  FibonacciPivotLevelsRepository | undefined
> {
  const db = createPsqlDbClient();
  if (!(await canReachPostgres(db)) || !(await fibonacciPivotLevelsSchemaReady(db))) {
    if (db.close !== undefined) {
      await db.close();
    }
    return undefined;
  }
  return createFibonacciPivotLevelsRepository(db);
}

async function createCandlePersistence(): Promise<{
  candles: CandleRepository;
  instruments: InstrumentRepository | null;
}> {
  const db = createPsqlDbClient();
  if (!(await canReachPostgres(db)) || !(await candlesStreamSchemaReady(db))) {
    if (db.close !== undefined) {
      await db.close();
    }
    return {
      candles: createMemoryCandleRepository(),
      instruments: null,
    };
  }
  return {
    candles: createCandleRepository(db),
    instruments: createInstrumentRepository(db),
  };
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
  topics: TelegramTopicPublisher;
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
  topics: TelegramTopicPublisher;
} {
  const chatId = resolveTelegramChatId(input.env);
  const topicAlerts = parseTelegramTopicId(input.env.TELEGRAM_TOPIC_ALERTS);
  if (chatId !== null && topicAlerts !== null) {
    return {
      telegram: createQueueTelegramNotifier({
        marketSignals: input.marketSignals,
        outbox: input.outbox,
        chatId,
        topicAlerts,
        logger: input.logger,
      }),
      topics: input.topics,
    };
  }
  return {
    telegram: createStubTelegramNotifier({
      outbox: input.outbox,
      logger: input.logger,
    }),
    topics: input.topics,
  };
}

export type ComposedMarketData = {
  chartDeps: ChartMarketDataDeps;
  chartLive: ChartLiveGateway | null;
  streamHub: MarketStreamHub | null;
  liveRuntime: LiveRuntime | null;
  favorites: FavoritesRepository;
  /** Platform-wide LOGS/ERRORS topic publisher (always available when market compose succeeds). */
  topics: TelegramTopicPublisher;
};

/**
 * Compose market-data deps for chart/pivot read routes, shared stream hub, and Live runtime.
 * Prefers TINVEST_READ_ONLY_TOKEN; falls back to sandbox token for sandbox env.
 *
 * When MARKET_STREAM_WORKER_URL is set, MarketStreamHub is hosted in worker-market-data
 * (leases + candles over internal HTTP/SSE). Empty URL keeps the in-process hub.
 * When STRATEGY_WORKER_URL is set, LiveRuntime is hosted in worker-strategy (control over
 * internal HTTP). Empty URL keeps the in-process LiveRuntime (tests / single-process dev).
 */
export async function composeMarketDataDeps(env: AppEnv): Promise<ComposedMarketData | null> {
  const readOnly = resolveTinvestToken(env, 'read_only');
  const sandbox = resolveTinvestToken(env, 'sandbox');
  const token = readOnly ?? sandbox;
  if (token === null) {
    return null;
  }

  const sdkEnv = readOnly !== null ? env.TINVEST_ENV : 'sandbox';
  const sdk = await createTinvestSdk({
    token,
    env: sdkEnv,
    baseUrl: env.TINVEST_BASE_URL,
  });
  const api = createSdkTinvestReadApi(sdk);
  // History MD trades archives need a production-capable token (sandbox often 401/403).
  const historyTrades =
    readOnly !== null ? createHistoryTradesClient({ token: readOnly }) : undefined;
  const marketData = createTinvestMarketDataProvider({
    api,
    resolver: createIdentityInstrumentUidResolver(),
    isSandbox: sdkEnv === 'sandbox',
    ...(historyTrades !== undefined ? { historyTrades } : {}),
  });
  const futuresCatalogCache = await tryCreateFuturesCatalogCache();
  const pivotLevels = await tryCreateFibonacciPivotLevels();
  const chartDeps: ChartMarketDataDeps = {
    marketData,
    ...(futuresCatalogCache !== undefined ? { futuresCatalogCache } : {}),
    ...(pivotLevels !== undefined ? { pivotLevels } : {}),
  };

  const livePersistence = await createLivePersistence();
  const favorites = createBrokerFavoritesRepository(api);
  const liveLogger = createLogger({
    service: '@moex/api/live-runtime',
    level: env.LOG_LEVEL,
  });
  const topics = createTelegramTopicPublisher({
    marketSignals: livePersistence.marketSignals,
    chatId: resolveTelegramChatId(env),
    topicLogs: parseTelegramTopicId(env.TELEGRAM_TOPIC_LOGS),
    topicErrors: parseTelegramTopicId(env.TELEGRAM_TOPIC_ERRORS),
    logger: liveLogger,
  });

  let chartLive: ChartLiveGateway | null = null;
  let streamHub: MarketStreamHub | null = null;
  let liveRuntime: LiveRuntime | null = null;

  try {
    const streamLog = createLiveCandleStreamLog({
      enabled: env.LIVE_CANDLE_STREAM_LOG,
      logger: createLogger({
        service: '@moex/api/live-candle-stream',
        level: env.LOG_LEVEL,
      }),
    });

    const workerUrl = env.MARKET_STREAM_WORKER_URL.trim();
    let hub: MarketStreamHub;
    if (workerUrl.length > 0) {
      hub = await createRemoteMarketStreamHub({ baseUrl: workerUrl });
      liveLogger.info('MarketStreamHub via worker-market-data', { workerUrl });
    } else {
      const streamClient = await createTinvestStreamClient({
        token,
        env: sdkEnv,
        baseUrl: env.TINVEST_BASE_URL,
      });
      hub = createMarketStreamHub({
        client: streamClient,
        streamLog,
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
      const candlePersistence = await createCandlePersistence();
      const instrumentCache = new Map<string, string | null>();
      const materializer = createCandleStreamMaterializer({
        candles: candlePersistence.candles,
        instruments: {
          resolveInstrumentId: async (providerInstrumentUid) => {
            if (candlePersistence.instruments === null) {
              return null;
            }
            if (instrumentCache.has(providerInstrumentUid)) {
              return instrumentCache.get(providerInstrumentUid) ?? null;
            }
            const linked = await candlePersistence.instruments.findByProviderInstrumentId(
              't-invest',
              providerInstrumentUid,
            );
            const id = linked === null ? null : linked.id;
            instrumentCache.set(providerInstrumentUid, id);
            return id;
          },
        },
        onSkip: (reason, candle) => {
          streamLog.clientEvent('candle persist skipped', {
            reason,
            instrumentUid: candle.instrumentUid,
            interval: candle.interval,
            timeStart: candle.timeStart,
          });
        },
        onError: (error, candle) => {
          const message = error instanceof Error ? error.message : 'unknown';
          liveLogger.warn('candle persist failed', {
            instrumentUid: candle.instrumentUid,
            interval: candle.interval,
            timeStart: candle.timeStart,
            error: message,
          });
          void topics.publishError('candle persist failed', {
            instrumentUid: candle.instrumentUid,
            interval: candle.interval,
            timeStart: candle.timeStart,
            message,
          });
        },
      });
      hub.subscribeCandles((candle) => {
        void materializer.persist(candle);
      });
    }

    streamHub = hub;
    chartLive = createChartLiveGateway({ hub, streamLog });
    streamLog.clientEvent('chart live gateway ready', {
      streamHost: workerUrl.length > 0 ? 'worker-market-data' : 'api-in-process',
    });

    try {
      const strategyUrl = env.STRATEGY_WORKER_URL.trim();
      if (strategyUrl.length > 0) {
        liveRuntime = await createRemoteLiveRuntime({ baseUrl: strategyUrl });
        liveLogger.info('LiveRuntime via worker-strategy', {
          strategyUrl,
          streamHost: workerUrl.length > 0 ? 'worker-market-data' : 'api-in-process',
        });
      } else {
        const levelAlerts = createLevelAlertEngine();
        const analyzer = createLiveMarketAnalyzer({
          marketData,
          levelAlerts,
        });
        const telegramWiring = createLiveTelegramWiring({
          env,
          marketSignals: livePersistence.marketSignals,
          outbox: livePersistence.outbox,
          logger: liveLogger,
          topics,
        });
        liveRuntime = createLiveRuntime({
          hub,
          favorites,
          runtimeState: livePersistence.runtimeState,
          signals: livePersistence.signals,
          telegram: telegramWiring.telegram,
          topics,
          streamLog,
          evaluateClosedBar: analyzer.evaluateClosedBar,
          evaluateLiveAlerts: analyzer.evaluateLiveAlerts,
          analysisIntervals: ['5m'],
        });
        // API boot never auto-starts Live Mode — only UI / POST /api/v1/live/start.
        await livePersistence.runtimeState.setDesiredStatus('STOPPED');
        liveLogger.info('Live Mode ready in-process (stopped until UI start)', {
          telegramTopicsConfigured:
            resolveTelegramChatId(env) !== null &&
            parseTelegramTopicId(env.TELEGRAM_TOPIC_LOGS) !== null,
          streamHost: workerUrl.length > 0 ? 'worker-market-data' : 'api-in-process',
        });
      }
      streamLog.clientEvent('live candle stream logging enabled', {
        chartLive: true,
        liveRuntime: true,
        liveHost: strategyUrl.length > 0 ? 'worker-strategy' : 'api-in-process',
      });
    } catch (liveError: unknown) {
      liveRuntime = null;
      const message = liveError instanceof Error ? liveError.message : 'unknown';
      liveLogger.warn('LiveRuntime init failed (chart stream kept)', {
        error: message,
      });
      void topics.publishError('LiveRuntime init failed', { message });
    }
  } catch (error: unknown) {
    chartLive = null;
    streamHub = null;
    liveRuntime = null;
    const message = error instanceof Error ? error.message : 'unknown';
    if (env.LIVE_CANDLE_STREAM_LOG) {
      liveLogger.warn('live candle stream / LiveRuntime init failed', {
        error: message,
      });
    }
    void topics.publishError('live candle stream / hub init failed', { message });
  }

  return {
    chartDeps,
    chartLive,
    streamHub,
    liveRuntime,
    favorites,
    topics,
  };
}
