/**
 * Backtest job orchestration for TSE Phase 7 (replay / costs / Evals).
 * Engine primitives live in `@moex/strategy-engine` (`src/replay`);
 * this package wires them into runnable jobs for `worker-backtest` and API.
 */

export {
  type BacktestHookProfile,
  createNoopProcessorHooks,
  resolveHookProfile,
} from './hook-profiles.js';
export { parseEngineMarketEvents } from './parse-events.js';
export {
  type BacktestRunRecord,
  type BacktestRunRequestMeta,
  type BacktestRunStatus,
  type Phase7BacktestInput,
  type Phase7BacktestResult,
  type Phase7ReplaySummary,
  runPhase7Backtest,
  type WalkForwardWindowReports,
} from './run-phase7.js';
export {
  type BacktestRunStore,
  type CreateBacktestRunInput,
  createMemoryBacktestRunStore,
  peekMetrics,
  summarizeStoredResult,
} from './run-store.js';
export {
  type BacktestMetricsSnapshot,
  type BacktestRunSummaryDto,
  metricsSnapshotFromReport,
  toBacktestRunSummary,
  toBacktestRunSummaryFromRecord,
} from './summarize.js';

export const packageName: '@moex/backtest' = '@moex/backtest';
