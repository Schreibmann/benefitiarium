import {
  createIdentityInstrumentUidResolver,
  createSdkTinvestReadApi,
  createTinvestMarketDataProvider,
  createTinvestSdk,
} from '@moex/broker-tinvest';
import { applyLocalEnvFile, loadEnv, requireTinvestToken } from '@moex/config';
import { createBrokerFavoritesRepository } from '@moex/live';
import { createLogger } from '@moex/observability';
import {
  createFibonacciPivotLevelsRepository,
  createMarketSignalsRepository,
  createPsqlDbClient,
} from '@moex/persistence';
import { createFibPivotErrorTopics, publishFibPivotJobFailure } from './error-topics.js';
import { resolveInstrumentUniverse } from './instrument-universe.js';
import { createJobLock } from './job-lock.js';
import { createFibPivotMetrics } from './metrics.js';
import { parseFibPivotWorkerConfig } from './parse-config.js';
import { createFibPivotScheduler } from './scheduler.js';

async function main(): Promise<void> {
  applyLocalEnvFile();
  const env = loadEnv(process.env);
  const config = parseFibPivotWorkerConfig(env);
  const logger = createLogger({ service: '@moex/worker-fib-pivots', level: env.LOG_LEVEL });

  const token = requireTinvestToken(
    env,
    env.TINVEST_READ_ONLY_TOKEN.trim().length > 0 ? 'read_only' : 'sandbox',
  );
  const sdkEnv = env.TINVEST_READ_ONLY_TOKEN.trim().length > 0 ? env.TINVEST_ENV : 'sandbox';

  const sdk = await createTinvestSdk({
    token,
    env: sdkEnv,
    baseUrl: env.TINVEST_BASE_URL,
  });
  const readApi = createSdkTinvestReadApi(sdk);
  const marketData = createTinvestMarketDataProvider({
    api: readApi,
    resolver: createIdentityInstrumentUidResolver(),
    isSandbox: sdkEnv === 'sandbox',
  });
  const favorites = createBrokerFavoritesRepository(readApi);

  const db = createPsqlDbClient();
  const pivotLevels = createFibonacciPivotLevelsRepository(db);
  const marketSignals = createMarketSignalsRepository(db);
  const topics = createFibPivotErrorTopics({
    env,
    marketSignals,
    logger,
  });
  const metrics = createFibPivotMetrics();
  const lock = createJobLock();

  const instrumentUids = await resolveInstrumentUniverse({
    configuredUids: config.instrumentUids,
    favorites,
  });
  if (instrumentUids.length === 0) {
    logger.warn(
      'instrument universe empty; jobs will no-op until favorites or FIB_PIVOT_INSTRUMENT_UIDS set',
    );
  }

  const deps = {
    marketData,
    pivotLevels,
    lock,
    metrics,
    instrumentUids,
    maxRetries: config.maxRetries,
    retryBaseMs: config.retryBaseMs,
    onInstrumentError: (event: { jobType: string; instrumentUid: string; error: unknown }) => {
      logger.warn('instrument job failed', {
        jobType: event.jobType,
        instrumentUid: event.instrumentUid,
        message: event.error instanceof Error ? event.error.message : String(event.error),
      });
    },
  };

  const scheduler = createFibPivotScheduler({
    deps,
    config: {
      dailyPollMs: config.dailyPollMs,
      weeklyPollMs: config.weeklyPollMs,
      reconcilePollMs: config.reconcilePollMs,
      dailyLookbackDays: config.dailyLookbackDays,
      weeklyLookbackDays: config.weeklyLookbackDays,
      reconcileLookbackDays: config.reconcileLookbackDays,
      backfillEnabled: config.backfillEnabled,
      backfillLookbackDays: config.backfillLookbackDays,
      backfillChunkDays: config.backfillChunkDays,
      backfillPollMs: config.backfillPollMs,
    },
    onJobComplete: (summary) => {
      const snap = metrics.snapshot();
      logger.info('fib pivot job complete', {
        jobType: summary.jobType,
        instruments: summary.instruments,
        upserted: summary.upserted,
        unchanged: summary.unchanged,
        missingExpected: summary.missingExpected,
        failed: summary.failed,
        lockSkipped: summary.lockSkipped,
        batches: summary.batches,
        durationMs: summary.durationMs,
        metricsJobsStarted: snap.jobsStarted,
        metricsJobsSucceeded: snap.jobsSucceeded,
        metricsJobsFailed: snap.jobsFailed,
        metricsRetries: snap.retries,
        metricsBackfillBatches: snap.backfillBatches,
        metricsBackfillDurationMs: snap.backfillDurationMs,
      });
      void publishFibPivotJobFailure({ topics, jobType: summary.jobType, summary });
    },
    onJobError: (jobType, error) => {
      logger.error('fib pivot job crashed', {
        jobType,
        message: error instanceof Error ? error.message : String(error),
      });
      void publishFibPivotJobFailure({ topics, jobType, error });
    },
  });

  await scheduler.start();
  logger.info('worker-fib-pivots started', {
    tradingMode: env.TRADING_MODE,
    instruments: instrumentUids.length,
    dailyPollMs: config.dailyPollMs,
    weeklyPollMs: config.weeklyPollMs,
    reconcilePollMs: config.reconcilePollMs,
    backfillEnabled: config.backfillEnabled,
    backfillLookbackDays: config.backfillLookbackDays,
    backfillChunkDays: config.backfillChunkDays,
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info('shutting down', { signal });
    try {
      await scheduler.stop();
    } catch (error: unknown) {
      logger.warn('scheduler stop failed', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
    if (db.close !== undefined) {
      await db.close();
    }
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(JSON.stringify({ level: 'error', msg: 'worker-fib-pivots failed', message }));
  process.exit(1);
});
