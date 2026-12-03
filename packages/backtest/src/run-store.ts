import type {
  EngineMarketEvent,
  ExecutionCostModel,
  LiveProcessorHooks,
  WalkForwardPlanInput,
} from '@moex/strategy-engine';
import {
  type BacktestHookProfile,
  createNoopProcessorHooks,
  resolveHookProfile,
} from './hook-profiles.js';
import {
  type BacktestRunRecord,
  type BacktestRunRequestMeta,
  type Phase7BacktestResult,
  runPhase7Backtest,
} from './run-phase7.js';
import {
  type BacktestRunSummaryDto,
  metricsSnapshotFromReport,
  toBacktestRunSummary,
  toBacktestRunSummaryFromRecord,
} from './summarize.js';

export type CreateBacktestRunInput = {
  meta: BacktestRunRequestMeta;
  events?: readonly EngineMarketEvent[];
  hooks?: LiveProcessorHooks;
  hookProfile?: BacktestHookProfile;
  configVersion?: string;
  algorithmVersion?: string;
  costModel?: Partial<ExecutionCostModel>;
  walkForward?: WalkForwardPlanInput;
  minimumTradesForConfidence?: number;
};

export type BacktestRunStore = {
  createAndRun: (input: CreateBacktestRunInput) => Promise<Phase7BacktestResult>;
  listSummaries: () => BacktestRunSummaryDto[];
  getResult: (id: string) => Phase7BacktestResult | null;
  getSummary: (id: string) => BacktestRunSummaryDto | null;
};

type StoredEntry = {
  result: Phase7BacktestResult | null;
  failed: BacktestRunRecord | null;
};

function resolveHooks(input: CreateBacktestRunInput): LiveProcessorHooks {
  if (input.hooks !== undefined) {
    return input.hooks;
  }
  if (input.hookProfile !== undefined) {
    return resolveHookProfile(input.hookProfile);
  }
  return createNoopProcessorHooks();
}

/**
 * In-memory Phase 7 run registry for worker-backtest / API (no Postgres yet).
 */
export function createMemoryBacktestRunStore(): BacktestRunStore {
  const byId = new Map<string, StoredEntry>();

  return {
    async createAndRun(input) {
      const id = crypto.randomUUID();
      const createdAtIso = new Date().toISOString();
      const running: BacktestRunRecord = {
        id,
        strategyName: input.meta.strategyName,
        ticker: input.meta.ticker,
        timeframe: input.meta.timeframe,
        fromDate: input.meta.fromDate,
        toDate: input.meta.toDate,
        ...(input.meta.initialCash === undefined ? {} : { initialCash: input.meta.initialCash }),
        status: 'running',
        createdAtIso,
        progressPercent: 0,
        errorMessage: null,
        metricsAvailable: false,
      };
      byId.set(id, { result: null, failed: running });

      try {
        const result = await runPhase7Backtest({
          meta: { ...input.meta, id },
          events: input.events ?? [],
          hooks: resolveHooks(input),
          configVersion: input.configVersion ?? 'backtest-default',
          ...(input.algorithmVersion === undefined
            ? {}
            : { algorithmVersion: input.algorithmVersion }),
          ...(input.costModel === undefined ? {} : { costModel: input.costModel }),
          ...(input.walkForward === undefined ? {} : { walkForward: input.walkForward }),
          ...(input.minimumTradesForConfidence === undefined
            ? {}
            : { minimumTradesForConfidence: input.minimumTradesForConfidence }),
        });
        byId.set(id, { result, failed: null });
        return result;
      } catch (error: unknown) {
        const failed: BacktestRunRecord = {
          ...running,
          status: 'failed',
          progressPercent: null,
          errorMessage: error instanceof Error ? error.message : String(error),
          metricsAvailable: false,
        };
        byId.set(id, { result: null, failed });
        throw error;
      }
    },

    listSummaries() {
      const summaries: BacktestRunSummaryDto[] = [];
      for (const entry of byId.values()) {
        if (entry.result !== null) {
          summaries.push(toBacktestRunSummary(entry.result));
          continue;
        }
        if (entry.failed !== null) {
          summaries.push(toBacktestRunSummaryFromRecord(entry.failed, null, null, 0));
        }
      }
      return summaries.sort((left, right) => right.createdAtIso.localeCompare(left.createdAtIso));
    },

    getResult(id) {
      const entry = byId.get(id);
      if (entry === undefined) {
        return null;
      }
      return entry.result;
    },

    getSummary(id) {
      const entry = byId.get(id);
      if (entry === undefined) {
        return null;
      }
      if (entry.result !== null) {
        return toBacktestRunSummary(entry.result);
      }
      if (entry.failed !== null) {
        return toBacktestRunSummaryFromRecord(entry.failed, null, null, 0);
      }
      return null;
    },
  };
}

export function summarizeStoredResult(result: Phase7BacktestResult): BacktestRunSummaryDto {
  return toBacktestRunSummary(result);
}

export function peekMetrics(result: Phase7BacktestResult) {
  return metricsSnapshotFromReport(result.report);
}
