export {
  type AppliedEntryCost,
  aggregateTradeCosts,
  applyEntryCosts,
  costsShareOfGrossProfit,
  DEFAULT_EXECUTION_COST_MODEL,
  type ExecutionCostModel,
  estimateRoundTripCostPerUnit,
  feePerUnitPerFill,
  parseExecutionCostModel,
  type TradeCostTotals,
  toPaperFillConfig,
} from './cost-model.js';
export {
  type BuildEvaluationReportInput,
  buildEvaluationReport,
  type DatasetFingerprint,
  type EvaluationReport,
  type FeatureEvalSummary,
  fingerprintDataset,
  reportsAreDeterministic,
  type StrategyEvalSummary,
  summarizeFeatureEvals,
} from './eval-report.js';
export {
  computeMetricsByStrategy,
  computePerformanceMetrics,
  type ExitReasonDistribution,
  isSmallSample,
  type PerformanceMetrics,
  type StrategyMetricsBucket,
} from './metrics.js';
export {
  type HistoricalReplayConfig,
  type HistoricalReplayInput,
  type HistoricalReplayResult,
  replayHistoricalEvents,
} from './replay.js';
export {
  assertNoHoldoutLeak,
  assignPeriodRole,
  buildWalkForwardPlan,
  filterEvaluationsByRange,
  filterEventsByRange,
  type PeriodRole,
  type TimeRange,
  type WalkForwardPlan,
  type WalkForwardPlanInput,
  type WalkForwardWindow,
} from './walk-forward.js';
