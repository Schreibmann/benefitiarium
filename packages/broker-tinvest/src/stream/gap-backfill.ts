import { type CandleInterval, candleIntervalSchema } from '@moex/domain';
import { computeCandleIntervalEnd } from '../mappers/candles.js';
import {
  buildStreamCandleEventHash,
  type CanonicalStreamCandle,
  deliveryModeFromWaitingClose,
  type StreamCandleSource,
} from './map-stream-candle.js';
import type { ProviderSubscriptionKey } from './provider-subscription-key.js';
import type { StreamConnectionState } from './stream-connection-manager.js';

function parseCandleSource(value: string): StreamCandleSource | null {
  if (
    value === 'EXCHANGE' ||
    value === 'WEEKEND_INCLUDED' ||
    value === 'UNSPECIFIED' ||
    value === 'UNKNOWN'
  ) {
    return value;
  }
  return null;
}

export type CandleWatermarkKey = {
  instrumentUid: string;
  interval: CandleInterval;
  candleSource: StreamCandleSource;
};

export type CandleWatermarkStore = {
  note: (candle: CanonicalStreamCandle) => void;
  get: (key: CandleWatermarkKey) => string | null;
  entries: () => Array<CandleWatermarkKey & { timeStart: string }>;
};

function watermarkKeyString(key: CandleWatermarkKey): string {
  return [key.instrumentUid, key.interval, key.candleSource].join('|');
}

function isClosedForWatermark(candle: CanonicalStreamCandle): boolean {
  return (
    candle.barState === 'CLOSE_EMITTED' ||
    candle.barState === 'FINALIZED_BY_SCHEDULE' ||
    candle.barState === 'CORRECTED'
  );
}

/** In-memory watermarks: latest closed/finalized bar timeStart per instrument+interval+source. */
export function createCandleWatermarkStore(): CandleWatermarkStore {
  const byKey = new Map<string, string>();

  return {
    note(candle) {
      if (!isClosedForWatermark(candle)) {
        return;
      }
      const key = watermarkKeyString({
        instrumentUid: candle.instrumentUid,
        interval: candle.interval,
        candleSource: candle.candleSource,
      });
      const existing = byKey.get(key);
      if (existing === undefined || candle.timeStart > existing) {
        byKey.set(key, candle.timeStart);
      }
    },
    get(key) {
      return byKey.get(watermarkKeyString(key)) ?? null;
    },
    entries() {
      const out: Array<CandleWatermarkKey & { timeStart: string }> = [];
      for (const [raw, timeStart] of byKey) {
        const [instrumentUid, intervalRaw, candleSourceRaw] = raw.split('|');
        if (
          typeof instrumentUid !== 'string' ||
          typeof intervalRaw !== 'string' ||
          typeof candleSourceRaw !== 'string'
        ) {
          continue;
        }
        const intervalParsed = candleIntervalSchema.safeParse(intervalRaw);
        const candleSource = parseCandleSource(candleSourceRaw);
        if (!intervalParsed.success || candleSource === null) {
          continue;
        }
        out.push({
          instrumentUid,
          interval: intervalParsed.data,
          candleSource,
          timeStart,
        });
      }
      return out;
    },
  };
}

export type GapBackfillWindow = {
  instrumentUid: string;
  interval: CandleInterval;
  candleSource: StreamCandleSource;
  waitingClose: boolean;
  from: string;
  to: string;
};

export type PlanGapBackfillInput = {
  desired: readonly ProviderSubscriptionKey[];
  watermarks: CandleWatermarkStore;
  nowIso: string;
  /** Overlap lookback before watermark (default one interval). */
  overlapMs?: number;
};

function intervalDurationMs(interval: CandleInterval): number {
  const end = computeCandleIntervalEnd('2026-01-01T00:00:00.000Z', interval);
  return Date.parse(end) - Date.parse('2026-01-01T00:00:00.000Z');
}

/**
 * Build GetCandles windows for reconnect recovery: watermark − overlap → now.
 * Keys without a watermark are skipped (cold start relies on chart REST history).
 */
export function planGapBackfillWindows(input: PlanGapBackfillInput): GapBackfillWindow[] {
  const nowMs = Date.parse(input.nowIso);
  if (Number.isNaN(nowMs)) {
    return [];
  }
  const windows: GapBackfillWindow[] = [];
  const seen = new Set<string>();

  for (const key of input.desired) {
    const source = key.candleSource;
    const dedupe = `${key.instrumentUid}|${key.interval}|${source}`;
    if (seen.has(dedupe)) {
      continue;
    }
    seen.add(dedupe);

    const watermark = input.watermarks.get({
      instrumentUid: key.instrumentUid,
      interval: key.interval,
      candleSource: source,
    });
    if (watermark === null) {
      continue;
    }
    const watermarkMs = Date.parse(watermark);
    if (Number.isNaN(watermarkMs)) {
      continue;
    }
    const overlap = input.overlapMs ?? intervalDurationMs(key.interval);
    const fromMs = Math.max(0, watermarkMs - overlap);
    if (fromMs >= nowMs) {
      continue;
    }
    windows.push({
      instrumentUid: key.instrumentUid,
      interval: key.interval,
      candleSource: source,
      waitingClose: key.waitingClose,
      from: new Date(fromMs).toISOString(),
      to: input.nowIso,
    });
  }

  return windows;
}

export type HistoricCandleSnapshot = {
  timeStart: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volumeLots: string;
  isComplete: boolean | null;
  candleSource?: StreamCandleSource;
};

export function mapHistoricSnapshotToStreamCandle(input: {
  instrumentUid: string;
  interval: CandleInterval;
  waitingClose: boolean;
  snapshot: HistoricCandleSnapshot;
  receivedAt?: string;
}): CanonicalStreamCandle {
  const candleSource = input.snapshot.candleSource ?? 'EXCHANGE';
  const deliveryMode = deliveryModeFromWaitingClose(input.waitingClose);
  const eventHash = buildStreamCandleEventHash({
    instrumentUid: input.instrumentUid,
    interval: input.interval,
    timeStart: input.snapshot.timeStart,
    open: input.snapshot.open,
    high: input.snapshot.high,
    low: input.snapshot.low,
    close: input.snapshot.close,
    volumeLots: input.snapshot.volumeLots,
    candleSource,
    deliveryMode,
  });
  const barState = input.waitingClose ? 'CLOSE_EMITTED' : 'FINALIZED_BY_SCHEDULE';
  return {
    instrumentUid: input.instrumentUid,
    interval: input.interval,
    timeStart: input.snapshot.timeStart,
    open: input.snapshot.open,
    high: input.snapshot.high,
    low: input.snapshot.low,
    close: input.snapshot.close,
    volumeLots: input.snapshot.volumeLots,
    volumeBuyLots: null,
    volumeSellLots: null,
    deliveryMode,
    barState,
    waitingClose: input.waitingClose,
    candleSource,
    lastTradeTs: null,
    figi: null,
    ticker: null,
    classCode: null,
    receivedAt: input.receivedAt ?? new Date().toISOString(),
    revision: 1,
    eventHash,
    historicalProviderIsComplete: input.snapshot.isComplete,
  };
}

export type GapBackfillFetch = (window: GapBackfillWindow) => Promise<HistoricCandleSnapshot[]>;

export type GapBackfillRunner = {
  noteCandle: (candle: CanonicalStreamCandle) => void;
  onConnectionState: (state: StreamConnectionState) => void;
  runIfNeeded: () => Promise<CanonicalStreamCandle[]>;
};

export type CreateGapBackfillRunnerInput = {
  watermarks?: CandleWatermarkStore;
  fetchCandles: GapBackfillFetch;
  getDesired: () => readonly ProviderSubscriptionKey[];
  now?: () => Date;
};

/**
 * Tracks watermarks and runs GetCandles overlap backfill after reconnect → CONNECTED.
 */
export function createGapBackfillRunner(input: CreateGapBackfillRunnerInput): GapBackfillRunner {
  const watermarks = input.watermarks ?? createCandleWatermarkStore();
  const nowFn = input.now ?? (() => new Date());
  let previousState: StreamConnectionState = 'DISCONNECTED';
  let pendingAfterReconnect = false;

  return {
    noteCandle(candle) {
      watermarks.note(candle);
    },
    onConnectionState(state) {
      if (
        state === 'CONNECTED' &&
        (previousState === 'RECONNECTING' ||
          previousState === 'DISCONNECTED' ||
          previousState === 'FAILED')
      ) {
        // Skip cold first connect (CONNECTING → CONNECTED): only after a reconnect path.
        if (previousState === 'RECONNECTING' || previousState === 'FAILED') {
          pendingAfterReconnect = true;
        }
      }
      previousState = state;
    },
    async runIfNeeded() {
      if (!pendingAfterReconnect) {
        return [];
      }
      pendingAfterReconnect = false;
      const windows = planGapBackfillWindows({
        desired: input.getDesired(),
        watermarks,
        nowIso: nowFn().toISOString(),
      });
      const emitted: CanonicalStreamCandle[] = [];
      for (const window of windows) {
        const snapshots = await input.fetchCandles(window);
        for (const snapshot of snapshots) {
          const candle = mapHistoricSnapshotToStreamCandle({
            instrumentUid: window.instrumentUid,
            interval: window.interval,
            waitingClose: window.waitingClose,
            snapshot: {
              ...snapshot,
              candleSource: snapshot.candleSource ?? window.candleSource,
            },
            receivedAt: nowFn().toISOString(),
          });
          watermarks.note(candle);
          emitted.push(candle);
        }
      }
      return emitted;
    },
  };
}
