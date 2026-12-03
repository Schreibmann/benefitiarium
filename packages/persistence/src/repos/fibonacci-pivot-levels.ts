import type { DbExecutor } from '../db/client.js';
import { jsonAggSql } from '../db/sql.js';

export type FibonacciPivotChartTimeframe = '1m' | '5m' | '1h';
export type FibonacciPivotReferenceTimeframe = '1D' | '1W';
export type FibonacciPivotAggregationMethod = 'NATIVE' | 'AGGREGATED';

export type FibonacciPivotLevelRow = {
  id: string;
  instrumentUid: string;
  chartTimeframe: FibonacciPivotChartTimeframe;
  referenceTimeframe: FibonacciPivotReferenceTimeframe;
  sourcePeriodId: string;
  sourcePeriodStart: string;
  sourcePeriodEnd: string;
  validPeriodId: string;
  validFrom: string;
  validTo: string;
  sourceHigh: string;
  sourceLow: string;
  sourceClose: string;
  pivot: string;
  r1: string;
  r2: string;
  r3: string;
  s1: string;
  s2: string;
  s3: string;
  algorithmId: string;
  algorithmVersion: string;
  configHash: string;
  sourceHash: string;
  sourceProvider: string;
  sourceInterval: string;
  aggregationMethod: FibonacciPivotAggregationMethod;
  calendarVersion: string | null;
  calculatedAt: string;
  createdAt: string;
  updatedAt: string;
};

export type FibonacciPivotLevelUpsertInput = {
  instrumentUid: string;
  chartTimeframe: FibonacciPivotChartTimeframe;
  referenceTimeframe: FibonacciPivotReferenceTimeframe;
  sourcePeriodId: string;
  sourcePeriodStart: string;
  sourcePeriodEnd: string;
  validPeriodId: string;
  validFrom: string;
  validTo: string;
  sourceHigh: string;
  sourceLow: string;
  sourceClose: string;
  pivot: string;
  r1: string;
  r2: string;
  r3: string;
  s1: string;
  s2: string;
  s3: string;
  algorithmId: string;
  algorithmVersion: string;
  configHash: string;
  sourceHash: string;
  sourceProvider: string;
  sourceInterval: string;
  aggregationMethod: FibonacciPivotAggregationMethod;
  calendarVersion?: string | null;
  calculatedAt: string;
};

export type FibonacciPivotLevelLookupKey = {
  instrumentUid: string;
  chartTimeframe: FibonacciPivotChartTimeframe;
  validFrom: string;
  algorithmId: string;
  algorithmVersion: string;
  configHash: string;
};

export type FibonacciPivotLevelRangeQuery = {
  instrumentUid: string;
  chartTimeframe: FibonacciPivotChartTimeframe;
  /** Inclusive lower bound on valid_from (ISO). */
  from: string;
  /** Exclusive upper bound on valid_from (ISO). */
  to: string;
};

export type FibonacciPivotLevelsRepository = {
  upsert: (input: FibonacciPivotLevelUpsertInput) => Promise<FibonacciPivotLevelRow>;
  findByKey: (key: FibonacciPivotLevelLookupKey) => Promise<FibonacciPivotLevelRow | null>;
  /** Bounded range scan for reconcile (valid_from in [from, to)). */
  listInRange: (query: FibonacciPivotLevelRangeQuery) => Promise<FibonacciPivotLevelRow[]>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isChartTimeframe(value: unknown): value is FibonacciPivotChartTimeframe {
  return value === '1m' || value === '5m' || value === '1h';
}

function isReferenceTimeframe(value: unknown): value is FibonacciPivotReferenceTimeframe {
  return value === '1D' || value === '1W';
}

function isAggregationMethod(value: unknown): value is FibonacciPivotAggregationMethod {
  return value === 'NATIVE' || value === 'AGGREGATED';
}

function requiredString(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  if (typeof value !== 'string') {
    throw new Error(`Expected string field ${key}`);
  }
  return value;
}

function optionalString(row: Record<string, unknown>, key: string): string | null {
  const value = row[key];
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new Error(`Expected string|null field ${key}`);
  }
  return value;
}

function mapRow(value: unknown): FibonacciPivotLevelRow {
  if (!isRecord(value)) {
    throw new Error('Invalid fibonacci_pivot_levels row');
  }
  const chartTimeframe = value.chartTimeframe;
  const referenceTimeframe = value.referenceTimeframe;
  const aggregationMethod = value.aggregationMethod;
  if (!isChartTimeframe(chartTimeframe)) {
    throw new Error('Invalid fibonacci_pivot_levels chartTimeframe');
  }
  if (!isReferenceTimeframe(referenceTimeframe)) {
    throw new Error('Invalid fibonacci_pivot_levels referenceTimeframe');
  }
  if (!isAggregationMethod(aggregationMethod)) {
    throw new Error('Invalid fibonacci_pivot_levels aggregationMethod');
  }
  return {
    id: requiredString(value, 'id'),
    instrumentUid: requiredString(value, 'instrumentUid'),
    chartTimeframe,
    referenceTimeframe,
    sourcePeriodId: requiredString(value, 'sourcePeriodId'),
    sourcePeriodStart: requiredString(value, 'sourcePeriodStart'),
    sourcePeriodEnd: requiredString(value, 'sourcePeriodEnd'),
    validPeriodId: requiredString(value, 'validPeriodId'),
    validFrom: requiredString(value, 'validFrom'),
    validTo: requiredString(value, 'validTo'),
    sourceHigh: requiredString(value, 'sourceHigh'),
    sourceLow: requiredString(value, 'sourceLow'),
    sourceClose: requiredString(value, 'sourceClose'),
    pivot: requiredString(value, 'pivot'),
    r1: requiredString(value, 'r1'),
    r2: requiredString(value, 'r2'),
    r3: requiredString(value, 'r3'),
    s1: requiredString(value, 's1'),
    s2: requiredString(value, 's2'),
    s3: requiredString(value, 's3'),
    algorithmId: requiredString(value, 'algorithmId'),
    algorithmVersion: requiredString(value, 'algorithmVersion'),
    configHash: requiredString(value, 'configHash'),
    sourceHash: requiredString(value, 'sourceHash'),
    sourceProvider: requiredString(value, 'sourceProvider'),
    sourceInterval: requiredString(value, 'sourceInterval'),
    aggregationMethod,
    calendarVersion: optionalString(value, 'calendarVersion'),
    calculatedAt: requiredString(value, 'calculatedAt'),
    createdAt: requiredString(value, 'createdAt'),
    updatedAt: requiredString(value, 'updatedAt'),
  };
}

const PIVOT_COLS = `
  id::text AS "id",
  instrument_uid AS "instrumentUid",
  chart_timeframe AS "chartTimeframe",
  reference_timeframe AS "referenceTimeframe",
  source_period_id AS "sourcePeriodId",
  source_period_start AS "sourcePeriodStart",
  source_period_end AS "sourcePeriodEnd",
  valid_period_id AS "validPeriodId",
  valid_from AS "validFrom",
  valid_to AS "validTo",
  source_high::text AS "sourceHigh",
  source_low::text AS "sourceLow",
  source_close::text AS "sourceClose",
  pivot::text AS "pivot",
  r1::text AS "r1",
  r2::text AS "r2",
  r3::text AS "r3",
  s1::text AS "s1",
  s2::text AS "s2",
  s3::text AS "s3",
  algorithm_id AS "algorithmId",
  algorithm_version AS "algorithmVersion",
  config_hash AS "configHash",
  source_hash AS "sourceHash",
  source_provider AS "sourceProvider",
  source_interval AS "sourceInterval",
  aggregation_method AS "aggregationMethod",
  calendar_version AS "calendarVersion",
  calculated_at AS "calculatedAt",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

function logicalKeyString(key: FibonacciPivotLevelLookupKey): string {
  return [
    key.instrumentUid,
    key.chartTimeframe,
    key.validFrom,
    key.algorithmId,
    key.algorithmVersion,
    key.configHash,
  ].join('|');
}

export function createFibonacciPivotLevelsRepository(
  db: DbExecutor,
): FibonacciPivotLevelsRepository {
  return {
    async upsert(input) {
      const calendarVersion = input.calendarVersion ?? null;
      const row = await db.queryJsonValue(
        `
        WITH upserted AS (
          INSERT INTO fibonacci_pivot_levels (
            instrument_uid, chart_timeframe, reference_timeframe,
            source_period_id, source_period_start, source_period_end,
            valid_period_id, valid_from, valid_to,
            source_high, source_low, source_close,
            pivot, r1, r2, r3, s1, s2, s3,
            algorithm_id, algorithm_version, config_hash, source_hash,
            source_provider, source_interval, aggregation_method, calendar_version,
            calculated_at, updated_at
          ) VALUES (
            $1, $2, $3,
            $4, $5::timestamptz, $6::timestamptz,
            $7, $8::timestamptz, $9::timestamptz,
            $10::numeric, $11::numeric, $12::numeric,
            $13::numeric, $14::numeric, $15::numeric, $16::numeric,
            $17::numeric, $18::numeric, $19::numeric,
            $20, $21, $22, $23,
            $24, $25, $26, $27,
            $28::timestamptz, now()
          )
          ON CONFLICT (
            instrument_uid,
            chart_timeframe,
            valid_from,
            algorithm_id,
            algorithm_version,
            config_hash
          )
          DO UPDATE SET
            reference_timeframe = EXCLUDED.reference_timeframe,
            source_period_id = EXCLUDED.source_period_id,
            source_period_start = EXCLUDED.source_period_start,
            source_period_end = EXCLUDED.source_period_end,
            valid_period_id = EXCLUDED.valid_period_id,
            valid_to = EXCLUDED.valid_to,
            source_high = EXCLUDED.source_high,
            source_low = EXCLUDED.source_low,
            source_close = EXCLUDED.source_close,
            pivot = EXCLUDED.pivot,
            r1 = EXCLUDED.r1,
            r2 = EXCLUDED.r2,
            r3 = EXCLUDED.r3,
            s1 = EXCLUDED.s1,
            s2 = EXCLUDED.s2,
            s3 = EXCLUDED.s3,
            source_provider = EXCLUDED.source_provider,
            source_interval = EXCLUDED.source_interval,
            aggregation_method = EXCLUDED.aggregation_method,
            calendar_version = EXCLUDED.calendar_version,
            source_hash = EXCLUDED.source_hash,
            calculated_at = CASE
              WHEN fibonacci_pivot_levels.source_hash = EXCLUDED.source_hash
              THEN fibonacci_pivot_levels.calculated_at
              ELSE EXCLUDED.calculated_at
            END,
            updated_at = CASE
              WHEN fibonacci_pivot_levels.source_hash = EXCLUDED.source_hash
              THEN fibonacci_pivot_levels.updated_at
              ELSE now()
            END
          RETURNING ${PIVOT_COLS}
        )
        SELECT row_to_json(upserted) FROM upserted
        `.trim(),
        [
          input.instrumentUid,
          input.chartTimeframe,
          input.referenceTimeframe,
          input.sourcePeriodId,
          input.sourcePeriodStart,
          input.sourcePeriodEnd,
          input.validPeriodId,
          input.validFrom,
          input.validTo,
          input.sourceHigh,
          input.sourceLow,
          input.sourceClose,
          input.pivot,
          input.r1,
          input.r2,
          input.r3,
          input.s1,
          input.s2,
          input.s3,
          input.algorithmId,
          input.algorithmVersion,
          input.configHash,
          input.sourceHash,
          input.sourceProvider,
          input.sourceInterval,
          input.aggregationMethod,
          calendarVersion,
          input.calculatedAt,
        ],
      );
      return mapRow(row);
    },

    async findByKey(key) {
      const rows = await db.queryJson(
        jsonAggSql(`
          SELECT ${PIVOT_COLS}
          FROM fibonacci_pivot_levels
          WHERE instrument_uid = $1
            AND chart_timeframe = $2
            AND valid_from = $3::timestamptz
            AND algorithm_id = $4
            AND algorithm_version = $5
            AND config_hash = $6
        `),
        [
          key.instrumentUid,
          key.chartTimeframe,
          key.validFrom,
          key.algorithmId,
          key.algorithmVersion,
          key.configHash,
        ],
      );
      const first = rows[0];
      return first === undefined ? null : mapRow(first);
    },

    async listInRange(query) {
      const rows = await db.queryJson(
        jsonAggSql(`
          SELECT ${PIVOT_COLS}
          FROM fibonacci_pivot_levels
          WHERE instrument_uid = $1
            AND chart_timeframe = $2
            AND valid_from >= $3::timestamptz
            AND valid_from < $4::timestamptz
          ORDER BY valid_from ASC
        `),
        [query.instrumentUid, query.chartTimeframe, query.from, query.to],
      );
      return rows.map(mapRow);
    },
  };
}

export function createMemoryFibonacciPivotLevelsRepository(
  now: () => Date = () => new Date(),
): FibonacciPivotLevelsRepository {
  const byKey = new Map<string, FibonacciPivotLevelRow>();
  let nextId = 1;

  return {
    async upsert(input) {
      const key = logicalKeyString({
        instrumentUid: input.instrumentUid,
        chartTimeframe: input.chartTimeframe,
        validFrom: input.validFrom,
        algorithmId: input.algorithmId,
        algorithmVersion: input.algorithmVersion,
        configHash: input.configHash,
      });
      const existing = byKey.get(key);
      const stamp = now().toISOString();
      if (existing !== undefined && existing.sourceHash === input.sourceHash) {
        return existing;
      }
      const row: FibonacciPivotLevelRow = {
        id: existing?.id ?? String(nextId++),
        instrumentUid: input.instrumentUid,
        chartTimeframe: input.chartTimeframe,
        referenceTimeframe: input.referenceTimeframe,
        sourcePeriodId: input.sourcePeriodId,
        sourcePeriodStart: input.sourcePeriodStart,
        sourcePeriodEnd: input.sourcePeriodEnd,
        validPeriodId: input.validPeriodId,
        validFrom: input.validFrom,
        validTo: input.validTo,
        sourceHigh: input.sourceHigh,
        sourceLow: input.sourceLow,
        sourceClose: input.sourceClose,
        pivot: input.pivot,
        r1: input.r1,
        r2: input.r2,
        r3: input.r3,
        s1: input.s1,
        s2: input.s2,
        s3: input.s3,
        algorithmId: input.algorithmId,
        algorithmVersion: input.algorithmVersion,
        configHash: input.configHash,
        sourceHash: input.sourceHash,
        sourceProvider: input.sourceProvider,
        sourceInterval: input.sourceInterval,
        aggregationMethod: input.aggregationMethod,
        calendarVersion: input.calendarVersion ?? null,
        calculatedAt: input.calculatedAt,
        createdAt: existing?.createdAt ?? stamp,
        updatedAt: stamp,
      };
      byKey.set(key, row);
      return row;
    },

    async findByKey(key) {
      return byKey.get(logicalKeyString(key)) ?? null;
    },

    async listInRange(query) {
      const fromMs = Date.parse(query.from);
      const toMs = Date.parse(query.to);
      const rows: FibonacciPivotLevelRow[] = [];
      for (const row of byKey.values()) {
        if (row.instrumentUid !== query.instrumentUid) {
          continue;
        }
        if (row.chartTimeframe !== query.chartTimeframe) {
          continue;
        }
        const validFromMs = Date.parse(row.validFrom);
        if (validFromMs >= fromMs && validFromMs < toMs) {
          rows.push(row);
        }
      }
      return rows.sort((a, b) => a.validFrom.localeCompare(b.validFrom));
    },
  };
}
