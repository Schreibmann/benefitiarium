import { createMemoryBacktestRunStore } from '@moex/backtest';
import { applyLocalEnvFile, loadEnv } from '@moex/config';
import { createLogger } from '@moex/observability';
import { createInternalBacktestServer } from './internal-backtest-server.js';
import { parseBacktestWorkerConfig } from './parse-config.js';

async function main(): Promise<void> {
  applyLocalEnvFile();
  const env = loadEnv(process.env);
  const logger = createLogger({ service: '@moex/worker-backtest', level: env.LOG_LEVEL });
  const config = parseBacktestWorkerConfig();
  const store = createMemoryBacktestRunStore();
  const server = createInternalBacktestServer(store);

  await server.listen(config.port, config.host);
  logger.info('worker-backtest listening', {
    tradingMode: env.TRADING_MODE,
    host: config.host,
    port: config.port,
    phase7: true,
  });
}

main().catch((error: unknown) => {
  const logger = createLogger({ service: '@moex/worker-backtest' });
  logger.error('worker-backtest failed to start', { error: String(error) });
  process.exit(1);
});
