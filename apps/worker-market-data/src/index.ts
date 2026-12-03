import { INTERNAL_HUB_PREFIX } from '@moex/broker-tinvest';
import { applyLocalEnvFile, loadEnv } from '@moex/config';
import { createLogger } from '@moex/observability';
import { hostMarketStream } from './host-market-stream.js';
import { createInternalHubServer } from './internal-hub-server.js';

async function main(): Promise<void> {
  applyLocalEnvFile();
  const env = loadEnv(process.env);
  const logger = createLogger({ service: '@moex/worker-market-data', level: env.LOG_LEVEL });

  const hosted = await hostMarketStream(env);
  if (hosted === null) {
    throw new Error(
      'TINVEST_READ_ONLY_TOKEN or TINVEST_SANDBOX_TOKEN is required for worker-market-data stream host',
    );
  }

  const hubServer = createInternalHubServer(hosted.hub);
  const port = env.MARKET_STREAM_WORKER_PORT;
  await hubServer.listen(port, '127.0.0.1');
  logger.info('worker-market-data stream host listening', {
    port,
    tradingMode: env.TRADING_MODE,
    internalPath: INTERNAL_HUB_PREFIX,
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info('shutting down', { signal });
    try {
      await hubServer.close();
    } catch (error: unknown) {
      logger.warn('hub server close failed', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
    try {
      await hosted.shutdown();
    } catch (error: unknown) {
      logger.warn('stream hub shutdown failed', {
        message: error instanceof Error ? error.message : String(error),
      });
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
  console.error(JSON.stringify({ level: 'error', msg: 'worker-market-data failed', message }));
  process.exit(1);
});
