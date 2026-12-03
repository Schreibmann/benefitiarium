import { applyLocalEnvFile, loadEnv } from '@moex/config';
import { createLogger } from '@moex/observability';
import { hostLiveRuntime } from './host-live-runtime.js';
import { createInternalLiveServer } from './internal-live-server.js';

async function main(): Promise<void> {
  applyLocalEnvFile();
  const env = loadEnv(process.env);
  const logger = createLogger({ service: '@moex/worker-strategy', level: env.LOG_LEVEL });

  const hosted = await hostLiveRuntime(env);
  if (hosted === null) {
    throw new Error(
      'TINVEST_READ_ONLY_TOKEN or TINVEST_SANDBOX_TOKEN is required for worker-strategy Live host',
    );
  }

  const liveServer = createInternalLiveServer(hosted.liveRuntime);
  const port = env.STRATEGY_WORKER_PORT;
  await liveServer.listen(port, '127.0.0.1');
  logger.info('worker-strategy LiveRuntime host listening', {
    port,
    tradingMode: env.TRADING_MODE,
    internalPath: '/internal/v1/live',
    marketStreamWorkerUrl: env.MARKET_STREAM_WORKER_URL.trim() || null,
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info('shutting down', { signal });
    try {
      await liveServer.close();
    } catch (error: unknown) {
      logger.warn('live server close failed', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
    try {
      await hosted.shutdown();
    } catch (error: unknown) {
      logger.warn('live runtime shutdown failed', {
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
  console.error(JSON.stringify({ level: 'error', msg: 'worker-strategy failed', message }));
  process.exit(1);
});
