import { add, compare, divide, multiply } from '@moex/decimal';
import { type DecimalString, parseDecimalString } from '@moex/domain';
import { toNumber } from '../features/math.js';
import {
  DEFAULT_PAPER_FILL_CONFIG,
  type PaperFillConfig,
  type PaperFillResult,
  simulatePaperFill,
} from '../paper/fill-simulator.js';
import type { TradeEvaluation } from '../paper/types.js';
import type { EngineDirection } from '../types.js';

/**
 * Documented conservative execution cost model for historical replay / backtests.
 * Fills never improve on the reference price; fees and adverse ticks are explicit.
 */
export type ExecutionCostModel = {
  /** Round-trip commission charged once across entry+exit (per unit). */
  commissionPerUnitRoundTrip: DecimalString;
  halfSpreadTicks: number;
  slippageTicks: number;
};

export const DEFAULT_EXECUTION_COST_MODEL: ExecutionCostModel = {
  commissionPerUnitRoundTrip: parseDecimalString('0.02'),
  halfSpreadTicks: DEFAULT_PAPER_FILL_CONFIG.halfSpreadTicks,
  slippageTicks: DEFAULT_PAPER_FILL_CONFIG.slippageTicks,
};

export type AppliedEntryCost = {
  fill: PaperFillResult;
  /** Fee attributed to the entry leg (half of round-trip commission × quantity). */
  entryFee: DecimalString;
  feePerUnit: DecimalString;
  fillConfig: PaperFillConfig;
};

export type TradeCostTotals = {
  feesPaid: DecimalString;
  slippagePaid: DecimalString;
  totalCosts: DecimalString;
  tradeCount: number;
};

export function parseExecutionCostModel(
  input: Partial<ExecutionCostModel> | undefined,
): ExecutionCostModel {
  const commission =
    input?.commissionPerUnitRoundTrip === undefined
      ? DEFAULT_EXECUTION_COST_MODEL.commissionPerUnitRoundTrip
      : parseDecimalString(String(input.commissionPerUnitRoundTrip));
  if (compare(commission, '0') < 0) {
    throw new Error('commissionPerUnitRoundTrip must be >= 0');
  }
  const halfSpreadTicks =
    input?.halfSpreadTicks === undefined
      ? DEFAULT_EXECUTION_COST_MODEL.halfSpreadTicks
      : input.halfSpreadTicks;
  const slippageTicks =
    input?.slippageTicks === undefined
      ? DEFAULT_EXECUTION_COST_MODEL.slippageTicks
      : input.slippageTicks;
  if (!Number.isFinite(halfSpreadTicks) || halfSpreadTicks < 0) {
    throw new Error('halfSpreadTicks must be a finite number >= 0');
  }
  if (!Number.isFinite(slippageTicks) || slippageTicks < 0) {
    throw new Error('slippageTicks must be a finite number >= 0');
  }
  return {
    commissionPerUnitRoundTrip: commission,
    halfSpreadTicks,
    slippageTicks,
  };
}

/** Fee charged per unit on each fill leg (entry or exit). */
export function feePerUnitPerFill(model: ExecutionCostModel): DecimalString {
  return divide(model.commissionPerUnitRoundTrip, '2');
}

export function toPaperFillConfig(model: ExecutionCostModel): PaperFillConfig {
  return {
    halfSpreadTicks: model.halfSpreadTicks,
    slippageTicks: model.slippageTicks,
  };
}

/**
 * Apply conservative entry costs: adverse spread/slippage fill + half round-trip fee.
 */
export function applyEntryCosts(input: {
  direction: EngineDirection;
  referencePrice: DecimalString | string;
  tickSize: DecimalString | string;
  quantity: number;
  model: ExecutionCostModel;
}): AppliedEntryCost {
  if (input.quantity <= 0) {
    throw new Error('quantity must be > 0');
  }
  const fillConfig = toPaperFillConfig(input.model);
  const fill = simulatePaperFill({
    direction: input.direction,
    referencePrice: input.referencePrice,
    tickSize: input.tickSize,
    config: fillConfig,
  });
  const feePerUnit = feePerUnitPerFill(input.model);
  const entryFee = multiply(feePerUnit, String(input.quantity));
  return { fill, entryFee, feePerUnit, fillConfig };
}

/**
 * Estimate round-trip monetary cost per unit (commission + adverse ticks × tick × pointValue).
 */
export function estimateRoundTripCostPerUnit(input: {
  model: ExecutionCostModel;
  tickSize: DecimalString | string;
  pointValue: DecimalString | string;
}): DecimalString {
  const tick = parseDecimalString(String(input.tickSize));
  const pointValue = parseDecimalString(String(input.pointValue));
  if (compare(tick, '0') <= 0) {
    throw new Error('tickSize must be > 0');
  }
  if (compare(pointValue, '0') <= 0) {
    throw new Error('pointValue must be > 0');
  }
  const adverseTicks = input.model.halfSpreadTicks + input.model.slippageTicks;
  // Entry + exit each pay adverse ticks once under the conservative model.
  const adversePrice = multiply(tick, String(adverseTicks * 2));
  const adverseCost = multiply(adversePrice, pointValue);
  return add(input.model.commissionPerUnitRoundTrip, adverseCost);
}

export function aggregateTradeCosts(evaluations: readonly TradeEvaluation[]): TradeCostTotals {
  let feesPaid = parseDecimalString('0');
  let slippagePaid = parseDecimalString('0');
  for (const evaluation of evaluations) {
    feesPaid = add(feesPaid, evaluation.feesPaid);
    slippagePaid = add(slippagePaid, evaluation.slippagePaid);
  }
  return {
    feesPaid,
    slippagePaid,
    totalCosts: add(feesPaid, slippagePaid),
    tradeCount: evaluations.length,
  };
}

export function costsShareOfGrossProfit(
  totals: TradeCostTotals,
  grossProfit: DecimalString,
): number | null {
  if (compare(grossProfit, '0') <= 0) {
    return null;
  }
  return toNumber(divide(totals.totalCosts, grossProfit));
}
