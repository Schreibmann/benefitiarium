import {
  type CandleInterval,
  candleIntervalSchema,
  type DataProvider,
  type InstrumentId,
} from '@moex/domain';
import type { DbExecutor } from '../db/client.js';
import { jsonAggSql } from '../db/sql.js';

export type CandleSourceLabel = 'EXCHANGE' | 'WEEKEND_INCLUDED' | 'UNSPECIFIED' | 'UNKNOWN';

export type CandleDeliveryMode = 'LIVE_UPDATES' | 'WAITING_CLOSE';

export type CandleBarState =
  | 'UPDATING'
  | 'CLOSE_EMITTED'
  | 'FINALIZED_BY_SCHEDULE'
  | 'CORRECTED'
  | 'UNKNOWN';

export type CandleProvider = Exclude<DataProvider, 'paper'>;

export type CandleRow = {
  id: string;
  instrumentId: string;
  provider: CandleProvider;
  intervalCode: CandleInterval;
  timeStart: string;
  timeEnd: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  volumeUnit: string;
  isClosed: boolean;
  quality: string;
  candleSource: CandleSourceLabel;
  historicalProviderIsComplete: boolean | null;
  deliveryMode: CandleDeliveryMode | null;
  barState: CandleBarState;
  lastTradeAt: string | null;
  receivedAt: string | null;
  revision: number;
  eventHash: string | null;
  sourceRevision: string | null;
  rawHash: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CandleUpsertInput = {
  instrumentId: InstrumentId | string;
  provider: CandleProvider;
  intervalCode: CandleInterval;
  timeStart: string;
  timeEnd: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  volumeUnit: string;
  isClosed: boolean;
  quality?: string;
  candleSource: CandleSourceLabel;
  historicalProviderIsComplete?: boolean | null;
  deliveryMode?: CandleDeliveryMode | null;
  barState: CandleBarState;
  lastTradeAt?: string | null;
  receivedAt?: string | null;
  revision: number;
  eventHash: string | null;
};

export type CandleLookupKey = {
  instrumentId: InstrumentId | string;
  provider: CandleProvider;
  intervalCode: CandleInterval;
  timeStart: string;
  candleSource: CandleSourceLabel;
};

export type CandleRepository = {
  upsert: (input: CandleUpsertInput) => Promise<CandleRow>;
  findByKey: (key: CandleLookupKey) => Promise<CandleRow | null>;
};

const INTERVAL_MS: Record<CandleInterval, number | null> = {
  '5s': 5_000,
  '10s': 10_000,
  '30s': 30_000,
  '1m': 60_000,
  '2m': 120_000,
  '3m': 180_000,
  '5m': 300_000,
  '10m': 600_000,
  '15m': 900_000,
  '30m': 1_800_000,
  '1h': 3_600_000,
  '2h': 7_200_000,
  '4h': 14_400_000,
  '1d': 86_400_000,
  '1w': 604_800_000,
  '1M': null,
};

/** Half-open bar end from timeStart + interval (UTC; month = next calendar month). */
export function computeCandleTimeEnd(timeStartIso: string, interval: CandleInterval): string {
  const startMs = Date.parse(timeStartIso);
  if (Number.isNaN(startMs)) {
    throw new Error(`Invalid candle time: ${timeStartIso}`);
  }
  const duration = INTERVAL_MS[interval];
  if (duration === null) {
    const start = new Date(startMs);
    const end = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, start.getUTCDate()),
    );
    return end.toISOString();
  }
  return new Date(startMs + duration).toISOString();
}

export function isClosedBarState(barState: CandleBarState): boolean {
  return (
    barState === 'CLOSE_EMITTED' || barState === 'FINALIZED_BY_SCHEDULE' || barState === 'CORRECTED'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCandleSource(value: unknown): value is CandleSourceLabel {
  return (
    value === 'EXCHANGE' ||
    value === 'WEEKEND_INCLUDED' ||
    value === 'UNSPECIFIED' ||
    value === 'UNKNOWN'
  );
}

function isBarState(value: unknown): value is CandleBarState {
  return (
    value === 'UPDATING' ||
    value === 'CLOSE_EMITTED' ||
    value === 'FINALIZED_BY_SCHEDULE' ||
    value === 'CORRECTED' ||
    value === 'UNKNOWN'
  );
}

function isDeliveryMode(value: unknown): value is CandleDeliveryMode {
  return value === 'LIVE_UPDATES' || value === 'WAITING_CLOSE';
}

function isProvider(value: unknown): value is CandleProvider {
  return value === 't-invest' || value === 'moex-iss' || value === 'manual-import';
}

function parseIntervalCode(value: unknown): CandleInterval | null {
  const parsed = candleIntervalSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function mapRow(value: unknown): CandleRow {
  if (!isRecord(value)) {
    throw new Error('Invalid candles row');
  }
  const id = value.id;
  const instrumentId = value.instrumentId;
  const provider = value.provider;
  const intervalCode = parseIntervalCode(value.intervalCode);
  const timeStart = value.timeStart;
  const timeEnd = value.timeEnd;
  const open = value.open;
  const high = value.high;
  const low = value.low;
  const close = value.close;
  const volume = value.volume;
  const volumeUnit = value.volumeUnit;
  const isClosed = value.isClosed;
  const quality = value.quality;
  const candleSource = value.candleSource;
  const barState = value.barState;
  const revision = value.revision;
  const createdAt = value.createdAt;
  const updatedAt = value.updatedAt;
  if (
    typeof id !== 'string' ||
    typeof instrumentId !== 'string' ||
    !isProvider(provider) ||
    intervalCode === null ||
    typeof timeStart !== 'string' ||
    typeof timeEnd !== 'string' ||
    typeof open !== 'string' ||
    typeof high !== 'string' ||
    typeof low !== 'string' ||
    typeof close !== 'string' ||
    typeof volume !== 'string' ||
    typeof volumeUnit !== 'string' ||
    typeof isClosed !== 'boolean' ||
    typeof quality !== 'string' ||
    !isCandleSource(candleSource) ||
    !isBarState(barState) ||
    typeof revision !== 'number' ||
    typeof createdAt !== 'string' ||
    typeof updatedAt !== 'string'
  ) {
    throw new Error('Invalid candles fields');
  }
  const deliveryModeRaw = value.deliveryMode;
  const deliveryMode =
    deliveryModeRaw === null || deliveryModeRaw === undefined
      ? null
      : isDeliveryMode(deliveryModeRaw)
        ? deliveryModeRaw
        : null;
  const lastTradeAt = value.lastTradeAt;
  const receivedAt = value.receivedAt;
  const eventHash = value.eventHash;
  const sourceRevision = value.sourceRevision;
  const rawHash = value.rawHash;
  const historical = value.historicalProviderIsComplete;
  return {
    id,
    instrumentId,
    provider,
    intervalCode,
    timeStart,
    timeEnd,
    open,
    high,
    low,
    close,
    volume,
    volumeUnit,
    isClosed,
    quality,
    candleSource,
    historicalProviderIsComplete: typeof historical === 'boolean' ? historical : null,
    deliveryMode,
    barState,
    lastTradeAt: typeof lastTradeAt === 'string' ? lastTradeAt : null,
    receivedAt: typeof receivedAt === 'string' ? receivedAt : null,
    revision,
    eventHash: typeof eventHash === 'string' ? eventHash : null,
    sourceRevision: typeof sourceRevision === 'string' ? sourceRevision : null,
    rawHash: typeof rawHash === 'string' ? rawHash : null,
    createdAt,
    updatedAt,
  };
}

const CANDLE_COLS = `
  id::text AS "id",
  instrument_id::text AS "instrumentId",
  provider,
  interval_code AS "intervalCode",
  time_start AS "timeStart",
  time_end AS "timeEnd",
  open::text AS "open",
  high::text AS "high",
  low::text AS "low",
  close::text AS "close",
  volume::text AS "volume",
  volume_unit AS "volumeUnit",
  is_closed AS "isClosed",
  quality,
  candle_source AS "candleSource",
  historical_provider_is_complete AS "historicalProviderIsComplete",
  delivery_mode AS "deliveryMode",
  bar_state AS "barState",
  last_trade_at AS "lastTradeAt",
  received_at AS "receivedAt",
  revision,
  event_hash AS "eventHash",
  source_revision AS "sourceRevision",
  raw_hash AS "rawHash",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export function createCandleRepository(db: DbExecutor): CandleRepository {
  return {
    async upsert(input) {
      const quality = input.quality ?? 'good';
      const historical =
        input.historicalProviderIsComplete === undefined
          ? null
          : input.historicalProviderIsComplete;
      const deliveryMode = input.deliveryMode ?? null;
      const lastTradeAt = input.lastTradeAt ?? null;
      const receivedAt = input.receivedAt ?? null;
      const row = await db.queryJsonValue(
        `
        WITH upserted AS (
          INSERT INTO candles (
            instrument_id, provider, interval_code, time_start, time_end,
            open, high, low, close, volume, volume_unit, is_closed, quality,
            candle_source, historical_provider_is_complete, delivery_mode, bar_state,
            last_trade_at, received_at, revision, event_hash,
            source_revision, raw_hash, updated_at
          ) VALUES (
            $1::uuid, $2, $3, $4::timestamptz, $5::timestamptz,
            $6::numeric, $7::numeric, $8::numeric, $9::numeric, $10::numeric, $11, $12, $13,
            $14, $15, $16, $17,
            $18::timestamptz, $19::timestamptz, $20, $21,
            $22, $23, now()
          )
          ON CONFLICT (instrument_id, provider, interval_code, time_start, candle_source)
          DO UPDATE SET
            time_end = EXCLUDED.time_end,
            open = EXCLUDED.open,
            high = EXCLUDED.high,
            low = EXCLUDED.low,
            close = EXCLUDED.close,
            volume = EXCLUDED.volume,
            volume_unit = EXCLUDED.volume_unit,
            is_closed = EXCLUDED.is_closed,
            quality = EXCLUDED.quality,
            historical_provider_is_complete = EXCLUDED.historical_provider_is_complete,
            delivery_mode = EXCLUDED.delivery_mode,
            bar_state = EXCLUDED.bar_state,
            last_trade_at = EXCLUDED.last_trade_at,
            received_at = EXCLUDED.received_at,
            revision = EXCLUDED.revision,
            event_hash = EXCLUDED.event_hash,
            source_revision = EXCLUDED.source_revision,
            raw_hash = EXCLUDED.raw_hash,
            updated_at = now()
          RETURNING ${CANDLE_COLS}
        )
        SELECT row_to_json(upserted) FROM upserted
        `.trim(),
        [
          String(input.instrumentId),
          input.provider,
          input.intervalCode,
          input.timeStart,
          input.timeEnd,
          input.open,
          input.high,
          input.low,
          input.close,
          input.volume,
          input.volumeUnit,
          input.isClosed,
          quality,
          input.candleSource,
          historical,
          deliveryMode,
          input.barState,
          lastTradeAt,
          receivedAt,
          input.revision,
          input.eventHash,
          String(input.revision),
          input.eventHash,
        ],
      );
      return mapRow(row);
    },

    async findByKey(key) {
      const rows = await db.queryJson(
        jsonAggSql(`
          SELECT ${CANDLE_COLS}
          FROM candles
          WHERE instrument_id = $1::uuid
            AND provider = $2
            AND interval_code = $3
            AND time_start = $4::timestamptz
            AND candle_source = $5
        `),
        [String(key.instrumentId), key.provider, key.intervalCode, key.timeStart, key.candleSource],
      );
      const first = rows[0];
      return first === undefined ? null : mapRow(first);
    },
  };
}

function candleKeyString(key: CandleLookupKey): string {
  return [
    String(key.instrumentId),
    key.provider,
    key.intervalCode,
    key.timeStart,
    key.candleSource,
  ].join('|');
}

export function createMemoryCandleRepository(): CandleRepository {
  const byKey = new Map<string, CandleRow>();
  let nextId = 1;

  return {
    async upsert(input) {
      const key = candleKeyString({
        instrumentId: input.instrumentId,
        provider: input.provider,
        intervalCode: input.intervalCode,
        timeStart: input.timeStart,
        candleSource: input.candleSource,
      });
      const existing = byKey.get(key);
      const now = new Date().toISOString();
      const row: CandleRow = {
        id: existing?.id ?? String(nextId++),
        instrumentId: String(input.instrumentId),
        provider: input.provider,
        intervalCode: input.intervalCode,
        timeStart: input.timeStart,
        timeEnd: input.timeEnd,
        open: input.open,
        high: input.high,
        low: input.low,
        close: input.close,
        volume: input.volume,
        volumeUnit: input.volumeUnit,
        isClosed: input.isClosed,
        quality: input.quality ?? 'good',
        candleSource: input.candleSource,
        historicalProviderIsComplete: input.historicalProviderIsComplete ?? null,
        deliveryMode: input.deliveryMode ?? null,
        barState: input.barState,
        lastTradeAt: input.lastTradeAt ?? null,
        receivedAt: input.receivedAt ?? null,
        revision: input.revision,
        eventHash: input.eventHash,
        sourceRevision: String(input.revision),
        rawHash: input.eventHash,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      byKey.set(key, row);
      return row;
    },

    async findByKey(key) {
      return byKey.get(candleKeyString(key)) ?? null;
    },
  };
}
