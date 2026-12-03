import type { MarketDataProvider } from '@moex/contracts';
import { parseInstrumentId } from '@moex/domain';
import {
  type CalculatedPivotPeriod,
  type ChartTimeframe,
  FIBONACCI_PIVOT_ALGORITHM_ID,
  FIBONACCI_PIVOT_ALGORITHM_VERSION,
  FIBONACCI_PIVOT_TIMEFRAME_MAP,
  generateHistoricalPivots,
  type ReferencePeriodOHLC,
} from '@moex/indicators';
import { referencePeriodsFromCandles, tradingPeriodsFromReference } from '@moex/live';
import type {
  FibonacciPivotLevelsRepository,
  FibonacciPivotLevelUpsertInput,
} from '@moex/persistence';

export type EnsurePivotsResult = {
  upserted: number;
  unchanged: number;
  missingExpected: number;
  periods: readonly CalculatedPivotPeriod[];
};

function toApiReferenceTimeframe(value: '1d' | '1w'): '1D' | '1W' {
  return value === '1d' ? '1D' : '1W';
}

function toUpsertInput(
  period: CalculatedPivotPeriod,
  source: ReferencePeriodOHLC | undefined,
): FibonacciPivotLevelUpsertInput {
  return {
    instrumentUid: period.instrumentUid,
    chartTimeframe: period.chartTimeframe,
    referenceTimeframe: toApiReferenceTimeframe(period.referenceTimeframe),
    sourcePeriodId: period.sourcePeriodId,
    sourcePeriodStart: period.sourcePeriodStart.toISOString(),
    sourcePeriodEnd: period.sourcePeriodEnd.toISOString(),
    validPeriodId: period.validPeriodId,
    validFrom: period.validFrom.toISOString(),
    validTo: period.validTo.toISOString(),
    sourceHigh: period.sourceOHLC.high,
    sourceLow: period.sourceOHLC.low,
    sourceClose: period.sourceOHLC.close,
    pivot: period.levels.p,
    r1: period.levels.r1,
    r2: period.levels.r2,
    r3: period.levels.r3,
    s1: period.levels.s1,
    s2: period.levels.s2,
    s3: period.levels.s3,
    algorithmId: period.algorithmId,
    algorithmVersion: period.algorithmVersion,
    configHash: period.configHash,
    sourceHash: period.sourceHash,
    sourceProvider: source?.source.provider ?? 't-invest',
    sourceInterval: source?.source.interval ?? period.referenceTimeframe,
    aggregationMethod: source?.source.aggregationMethod ?? 'NATIVE',
    calculatedAt: period.calculatedAt.toISOString(),
  };
}

/**
 * Compute Fibonacci pivots for a bounded window and upsert missing/stale rows.
 * Only complete source candles are used (no look-ahead / incomplete bars).
 */
export async function ensureFibonacciPivots(input: {
  marketData: MarketDataProvider;
  pivotLevels: FibonacciPivotLevelsRepository;
  instrumentUid: string;
  chartTimeframe: ChartTimeframe;
  from: Date;
  to: Date;
  now?: () => Date;
}): Promise<EnsurePivotsResult> {
  const referenceTimeframe = FIBONACCI_PIVOT_TIMEFRAME_MAP[input.chartTimeframe];
  const lookbackMs =
    referenceTimeframe === '1d' ? 10 * 24 * 60 * 60 * 1000 : 21 * 24 * 60 * 60 * 1000;
  const sourceFrom = new Date(input.from.getTime() - lookbackMs);
  const instrumentId = parseInstrumentId(input.instrumentUid);

  const sourceCandles = await input.marketData.getCandles({
    instrumentId,
    interval: referenceTimeframe,
    from: sourceFrom,
    to: input.to,
  });

  const sources = referencePeriodsFromCandles({
    instrumentUid: input.instrumentUid,
    timeframe: referenceTimeframe,
    candles: sourceCandles.items,
  });
  const targets = tradingPeriodsFromReference(sources, { openPeriodEnd: input.to }).filter(
    (period) => period.start < input.to && period.end > input.from,
  );

  const generated = generateHistoricalPivots({
    instrumentUid: input.instrumentUid,
    chartTimeframe: input.chartTimeframe,
    sourcePeriods: sources,
    targetPeriods: targets,
    ...(input.now !== undefined ? { now: input.now } : {}),
  });

  let upserted = 0;
  let unchanged = 0;

  for (const period of generated.periods) {
    const source = sources.find((row) => row.periodId === period.sourcePeriodId);
    const existing = await input.pivotLevels.findByKey({
      instrumentUid: period.instrumentUid,
      chartTimeframe: period.chartTimeframe,
      validFrom: period.validFrom.toISOString(),
      algorithmId: FIBONACCI_PIVOT_ALGORITHM_ID,
      algorithmVersion: FIBONACCI_PIVOT_ALGORITHM_VERSION,
      configHash: period.configHash,
    });
    if (existing !== null && existing.sourceHash === period.sourceHash) {
      unchanged += 1;
      continue;
    }
    await input.pivotLevels.upsert(toUpsertInput(period, source));
    upserted += 1;
  }

  return {
    upserted,
    unchanged,
    missingExpected: generated.missingPeriodIds.length,
    periods: generated.periods,
  };
}
