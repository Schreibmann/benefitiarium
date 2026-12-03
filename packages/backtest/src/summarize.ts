import type { EvaluationReport } from '@moex/strategy-engine';
import type { BacktestRunRecord, Phase7BacktestResult } from './run-phase7.js';

/**
 * Compact metrics surface for API / UI backtesting page (no fake Sharpe).
 */
export type BacktestMetricsSnapshot = {
  totalReturn: string;
  maxDrawdown: number;
  /** Sharpe is not computed by Phase 7 metrics yet — always null. */
  sharpe: null;
  trades: number;
  winRate: number | null;
  profitFactor: number | 'Infinity' | null;
  netProfit: string;
  feesPaid: string;
  slippagePaid: string;
  totalCosts: string;
  smallSample: boolean;
  reproducibleHash: string;
};

export type BacktestRunSummaryDto = {
  id: string;
  strategyName: string;
  ticker: string;
  timeframe: string;
  fromDate: string;
  toDate: string;
  status: BacktestRunRecord['status'];
  createdAtIso: string;
  progressPercent: number | null;
  metricsAvailable: boolean;
  metrics: BacktestMetricsSnapshot | null;
  errorMessage: string | null;
  reportHash: string | null;
  walkForwardWindowCount: number;
};

export function metricsSnapshotFromReport(report: EvaluationReport): BacktestMetricsSnapshot {
  return {
    totalReturn: String(report.metrics.netProfit),
    maxDrawdown: report.metrics.maxDrawdown,
    sharpe: null,
    trades: report.metrics.tradeCount,
    winRate: report.metrics.winRate,
    profitFactor: report.metrics.profitFactor,
    netProfit: String(report.metrics.netProfit),
    feesPaid: report.costs.feesPaid,
    slippagePaid: report.costs.slippagePaid,
    totalCosts: report.costs.totalCosts,
    smallSample: report.smallSample,
    reproducibleHash: report.reproducibleHash,
  };
}

export function toBacktestRunSummary(result: Phase7BacktestResult): BacktestRunSummaryDto {
  return {
    id: result.run.id,
    strategyName: result.run.strategyName,
    ticker: result.run.ticker,
    timeframe: result.run.timeframe,
    fromDate: result.run.fromDate,
    toDate: result.run.toDate,
    status: result.run.status,
    createdAtIso: result.run.createdAtIso,
    progressPercent: result.run.progressPercent,
    metricsAvailable: result.run.metricsAvailable,
    metrics: metricsSnapshotFromReport(result.report),
    errorMessage: result.run.errorMessage,
    reportHash: result.report.reproducibleHash,
    walkForwardWindowCount: result.walkForward === null ? 0 : result.walkForward.length,
  };
}

export function toBacktestRunSummaryFromRecord(
  run: BacktestRunRecord,
  metrics: BacktestMetricsSnapshot | null,
  reportHash: string | null,
  walkForwardWindowCount: number,
): BacktestRunSummaryDto {
  return {
    id: run.id,
    strategyName: run.strategyName,
    ticker: run.ticker,
    timeframe: run.timeframe,
    fromDate: run.fromDate,
    toDate: run.toDate,
    status: run.status,
    createdAtIso: run.createdAtIso,
    progressPercent: run.progressPercent,
    metricsAvailable: run.metricsAvailable,
    metrics,
    errorMessage: run.errorMessage,
    reportHash,
    walkForwardWindowCount,
  };
}
