import { parseDecimalString, parseInstrumentId } from '@moex/domain';
import { describe, expect, it } from 'vitest';
import type { TradeEvaluation } from '../paper/types.js';
import {
  aggregateTradeCosts,
  applyEntryCosts,
  costsShareOfGrossProfit,
  DEFAULT_EXECUTION_COST_MODEL,
  estimateRoundTripCostPerUnit,
  feePerUnitPerFill,
  parseExecutionCostModel,
  toPaperFillConfig,
} from './cost-model.js';

const instrumentId = parseInstrumentId('16161616-1616-4161-8161-161616161616');

function evaluation(
  overrides: Partial<TradeEvaluation> & Pick<TradeEvaluation, 'positionId'>,
): TradeEvaluation {
  return {
    signalId: 'sig',
    instrumentId,
    strategy: 'TREND_PULLBACK',
    direction: 'LONG',
    openedAt: 1,
    closedAt: 2,
    timeInTradeMs: 1,
    barsOpen: 1,
    netPnl: parseDecimalString('10'),
    rMultiple: 1,
    mfeR: 1,
    maeR: -0.5,
    exitReason: 'TAKE_PROFIT',
    hitStopBeforeTarget: false,
    reachedTargetIds: ['t1'],
    feesPaid: parseDecimalString('0.02'),
    slippagePaid: parseDecimalString('0.04'),
    qualityFlags: [],
    ...overrides,
  };
}

describe('execution cost model', () => {
  it('parses defaults and rejects negative commission', () => {
    const model = parseExecutionCostModel(undefined);
    expect(model).toEqual(DEFAULT_EXECUTION_COST_MODEL);
    expect(() =>
      parseExecutionCostModel({ commissionPerUnitRoundTrip: parseDecimalString('-0.01') }),
    ).toThrow(/commissionPerUnitRoundTrip/);
  });

  it('maps to paper fill config and splits round-trip fee per leg', () => {
    const model = parseExecutionCostModel({
      commissionPerUnitRoundTrip: parseDecimalString('0.04'),
      halfSpreadTicks: 2,
      slippageTicks: 1,
    });
    expect(toPaperFillConfig(model)).toEqual({ halfSpreadTicks: 2, slippageTicks: 1 });
    expect(feePerUnitPerFill(model)).toBe(parseDecimalString('0.02'));
  });

  it('applies adverse entry fill and half of round-trip fee', () => {
    const model = parseExecutionCostModel({
      commissionPerUnitRoundTrip: parseDecimalString('0.04'),
      halfSpreadTicks: 1,
      slippageTicks: 1,
    });
    const applied = applyEntryCosts({
      direction: 'LONG',
      referencePrice: '100.00',
      tickSize: '0.01',
      quantity: 3,
      model,
    });
    expect(applied.fill.fillPrice).toBe(parseDecimalString('100.02'));
    expect(applied.entryFee).toBe(parseDecimalString('0.06'));
  });

  it('estimates round-trip cost including entry and exit adverse ticks', () => {
    const model = parseExecutionCostModel({
      commissionPerUnitRoundTrip: parseDecimalString('0.02'),
      halfSpreadTicks: 1,
      slippageTicks: 1,
    });
    // adverseTicks per leg = 2; both legs => 4 ticks * 0.01 * pointValue 1 = 0.04 + commission 0.02
    expect(
      estimateRoundTripCostPerUnit({
        model,
        tickSize: '0.01',
        pointValue: '1',
      }),
    ).toBe(parseDecimalString('0.06'));
  });

  it('aggregates trade fees/slippage and cost share of gross profit', () => {
    const totals = aggregateTradeCosts([
      evaluation({
        positionId: 'p1',
        feesPaid: parseDecimalString('0.10'),
        slippagePaid: parseDecimalString('0.20'),
      }),
      evaluation({
        positionId: 'p2',
        feesPaid: parseDecimalString('0.05'),
        slippagePaid: parseDecimalString('0.05'),
      }),
    ]);
    expect(totals.feesPaid).toBe(parseDecimalString('0.15'));
    expect(totals.slippagePaid).toBe(parseDecimalString('0.25'));
    expect(totals.totalCosts).toBe(parseDecimalString('0.4'));
    expect(costsShareOfGrossProfit(totals, parseDecimalString('2'))).toBeCloseTo(0.2);
    expect(costsShareOfGrossProfit(totals, parseDecimalString('0'))).toBeNull();
  });
});
