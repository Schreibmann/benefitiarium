import {
  buildEvaluationReport,
  buildWalkForwardPlan,
  type EngineMarketEvent,
  type EvaluationReport,
  type ExecutionCostModel,
  filterEventsByRange,
  type HistoricalReplayResult,
  type LiveProcessorHooks,
  parseExecutionCostModel,
  replayHistoricalEvents,
  type WalkForwardPlanInput,
  type WalkForwardWindow,
} from '@moex/strategy-engine';

export type BacktestRunStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';

export type BacktestRunRequestMeta = {
  strategyName: string;
  ticker: string;
  timeframe: string;
  fromDate: string;
  toDate: string;
  initialCash?: string;
};

export type BacktestRunRecord = BacktestRunRequestMeta & {
  id: string;
  status: BacktestRunStatus;
  createdAtIso: string;
  progressPercent: number | null;
  errorMessage: string | null;
  metricsAvailable: boolean;
};

export type WalkForwardWindowReports = {
  window: WalkForwardWindow;
  train: EvaluationReport;
  validation: EvaluationReport;
  holdout: EvaluationReport;
};

export type Phase7ReplaySummary = {
  eventCount: number;
  processedCount: number;
  duplicateCount: number;
  quarantinedCount: number;
  datasetFrom: number | null;
  datasetTo: number | null;
  orderedEventIds: string[];
};

export type Phase7BacktestInput = {
  meta: BacktestRunRequestMeta & { id?: string };
  events: readonly EngineMarketEvent[];
  hooks: LiveProcessorHooks;
  configVersion: string;
  algorithmVersion?: string;
  costModel?: Partial<ExecutionCostModel>;
  walkForward?: WalkForwardPlanInput;
  minimumTradesForConfidence?: number;
};

export type Phase7BacktestResult = {
  run: BacktestRunRecord;
  replay: Phase7ReplaySummary;
  report: EvaluationReport;
  walkForward: WalkForwardWindowReports[] | null;
  costModel: ExecutionCostModel;
};

function summarizeReplay(result: HistoricalReplayResult): Phase7ReplaySummary {
  return {
    eventCount: result.eventCount,
    processedCount: result.processedCount,
    duplicateCount: result.duplicateCount,
    quarantinedCount: result.quarantinedCount,
    datasetFrom: result.datasetFrom,
    datasetTo: result.datasetTo,
    orderedEventIds: result.orderedEventIds,
  };
}

async function reportForWindowRange(input: {
  events: readonly EngineMarketEvent[];
  hooks: LiveProcessorHooks;
  configVersion: string;
  algorithmVersion?: string;
  costModel: Partial<ExecutionCostModel> | undefined;
  minimumTradesForConfidence: number | undefined;
  role: 'train' | 'validation' | 'holdout';
  range: { from: number; to: number };
}): Promise<EvaluationReport> {
  const sliced = filterEventsByRange(input.events, input.range);
  const replay = await replayHistoricalEvents({
    events: sliced,
    hooks: input.hooks,
    config: {
      configVersion: input.configVersion,
      ...(input.algorithmVersion === undefined ? {} : { algorithmVersion: input.algorithmVersion }),
    },
  });
  return buildEvaluationReport({
    evaluations: replay.evaluations,
    events: sliced,
    lifecycleEvents: replay.lifecycleEvents,
    configVersion: input.configVersion,
    ...(input.algorithmVersion === undefined ? {} : { algorithmVersion: input.algorithmVersion }),
    ...(input.costModel === undefined ? {} : { costModel: input.costModel }),
    ...(input.minimumTradesForConfidence === undefined
      ? {}
      : { minimumTradesForConfidence: input.minimumTradesForConfidence }),
    period: { role: input.role, range: input.range },
  });
}

/**
 * Orchestrate TSE Phase 7: historical replay → cost-aware Evals report,
 * optionally with chronological walk-forward window reports.
 */
export async function runPhase7Backtest(input: Phase7BacktestInput): Promise<Phase7BacktestResult> {
  const id = input.meta.id ?? crypto.randomUUID();
  const createdAtIso = new Date().toISOString();
  const costModel = parseExecutionCostModel(input.costModel);

  const replay = await replayHistoricalEvents({
    events: input.events,
    hooks: input.hooks,
    config: {
      configVersion: input.configVersion,
      ...(input.algorithmVersion === undefined ? {} : { algorithmVersion: input.algorithmVersion }),
    },
  });

  const report = buildEvaluationReport({
    evaluations: replay.evaluations,
    events: input.events,
    lifecycleEvents: replay.lifecycleEvents,
    configVersion: input.configVersion,
    ...(input.algorithmVersion === undefined ? {} : { algorithmVersion: input.algorithmVersion }),
    costModel,
    ...(input.minimumTradesForConfidence === undefined
      ? {}
      : { minimumTradesForConfidence: input.minimumTradesForConfidence }),
  });

  let walkForward: WalkForwardWindowReports[] | null = null;
  if (input.walkForward !== undefined) {
    const plan = buildWalkForwardPlan(input.walkForward);
    const windows: WalkForwardWindowReports[] = [];
    for (const window of plan.windows) {
      const train = await reportForWindowRange({
        events: input.events,
        hooks: input.hooks,
        configVersion: input.configVersion,
        ...(input.algorithmVersion === undefined
          ? {}
          : { algorithmVersion: input.algorithmVersion }),
        costModel: input.costModel,
        minimumTradesForConfidence: input.minimumTradesForConfidence,
        role: 'train',
        range: window.train,
      });
      const validation = await reportForWindowRange({
        events: input.events,
        hooks: input.hooks,
        configVersion: input.configVersion,
        ...(input.algorithmVersion === undefined
          ? {}
          : { algorithmVersion: input.algorithmVersion }),
        costModel: input.costModel,
        minimumTradesForConfidence: input.minimumTradesForConfidence,
        role: 'validation',
        range: window.validation,
      });
      const holdout = await reportForWindowRange({
        events: input.events,
        hooks: input.hooks,
        configVersion: input.configVersion,
        ...(input.algorithmVersion === undefined
          ? {}
          : { algorithmVersion: input.algorithmVersion }),
        costModel: input.costModel,
        minimumTradesForConfidence: input.minimumTradesForConfidence,
        role: 'holdout',
        range: window.holdout,
      });
      windows.push({ window, train, validation, holdout });
    }
    walkForward = windows;
  }

  const run: BacktestRunRecord = {
    id,
    strategyName: input.meta.strategyName,
    ticker: input.meta.ticker,
    timeframe: input.meta.timeframe,
    fromDate: input.meta.fromDate,
    toDate: input.meta.toDate,
    ...(input.meta.initialCash === undefined ? {} : { initialCash: input.meta.initialCash }),
    status: 'succeeded',
    createdAtIso,
    progressPercent: 100,
    errorMessage: null,
    metricsAvailable: true,
  };

  return {
    run,
    replay: summarizeReplay(replay),
    report,
    walkForward,
    costModel,
  };
}
