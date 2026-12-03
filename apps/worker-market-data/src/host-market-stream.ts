import {
  createMarketStreamHub,
  createSdkTinvestReadApi,
  createTinvestSdk,
  createTinvestStreamClient,
  type MarketStreamHub,
  type MarketStreamHubLog,
} from '@moex/broker-tinvest';
import type { AppEnv } from '@moex/config';
import { resolveTinvestToken } from '@moex/config';
import { createLogger } from '@moex/observability';
import {
  type CandleRepository,
  createCandleRepository,
  createInstrumentRepository,
  createMemoryCandleRepository,
  createPsqlDbClient,
  type DbClient,
  type InstrumentRepository,
} from '@moex/persistence';
import { createCandleStreamMaterializer } from './candle-stream-materializer.js';

async function canReachPostgres(db: DbClient): Promise<boolean> {
  try {
    await db.queryJsonValue(`SELECT to_json(1)`);
    return true;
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

export type HostedMarketStream = {
  hub: MarketStreamHub;
  shutdown: () => Promise<void>;
};

/**
 * Host MarketStreamHub (stream + finalizer + gap backfill + materializer + feed health)
 * inside worker-market-data.
 */
export async function hostMarketStream(env: AppEnv): Promise<HostedMarketStream | null> {
  const readOnly = resolveTinvestToken(env, 'read_only');
  const sandbox = resolveTinvestToken(env, 'sandbox');
  const token = readOnly ?? sandbox;
  if (token === null) {
    return null;
  }

  const sdkEnv = readOnly !== null ? env.TINVEST_ENV : 'sandbox';
  const logger = createLogger({
    service: '@moex/worker-market-data/stream',
    level: env.LOG_LEVEL,
  });
  const streamLog: MarketStreamHubLog = env.LIVE_CANDLE_STREAM_LOG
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

  const sdk = await createTinvestSdk({
    token,
    env: sdkEnv,
    baseUrl: env.TINVEST_BASE_URL,
  });
  const api = createSdkTinvestReadApi(sdk);
  const streamClient = await createTinvestStreamClient({
    token,
    env: sdkEnv,
    baseUrl: env.TINVEST_BASE_URL,
  });

  const hub = createMarketStreamHub({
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
      logger.warn('candle persist failed', {
        instrumentUid: candle.instrumentUid,
        interval: candle.interval,
        timeStart: candle.timeStart,
        error: error instanceof Error ? error.message : 'unknown',
      });
    },
  });
  hub.subscribeCandles((candle) => {
    void materializer.persist(candle);
  });

  return {
    hub,
    async shutdown() {
      await hub.shutdown();
    },
  };
}
