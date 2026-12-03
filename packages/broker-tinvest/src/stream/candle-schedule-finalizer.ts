import type { CandleInterval } from '@moex/domain';
import { computeCandleIntervalEnd } from '../mappers/candles.js';
import type { CanonicalStreamCandle } from './map-stream-candle.js';

export type CandleScheduleFinalizerOptions = {
  /** Delay after interval end before FINALIZED_BY_SCHEDULE (default 2000ms). */
  graceMs?: number;
  computeTimeEnd?: (timeStartIso: string, interval: CandleInterval) => string;
  /**
   * Trading calendar / session gate. Default always true (calendar adapter is BL-018).
   * Return false to defer finalize until the session allows it.
   */
  isTradableAt?: (candle: CanonicalStreamCandle, nowIso: string) => boolean;
  now?: () => Date;
};

export type CandleScheduleFinalizer = {
  /** Track LIVE_UPDATES bars; emit CORRECTED when a finalized bar changes. */
  observe: (candle: CanonicalStreamCandle) => CanonicalStreamCandle;
  /** Finalize open bars past interval end + grace. */
  tick: (now?: Date) => CanonicalStreamCandle[];
  openCount: () => number;
  finalizedCount: () => number;
};

type TrackedBar = {
  candle: CanonicalStreamCandle;
  timeEndIso: string;
};

function barKey(candle: CanonicalStreamCandle): string {
  return [candle.instrumentUid, candle.interval, candle.timeStart, candle.candleSource].join('|');
}

/**
 * Local schedule finalizer for `waitingClose=false` / LIVE_UPDATES bars (RT-05).
 * Does not invent zero-volume bars — only finalizes bars already observed from the stream.
 */
export function createCandleScheduleFinalizer(
  options: CandleScheduleFinalizerOptions = {},
): CandleScheduleFinalizer {
  const graceMs = options.graceMs ?? 2_000;
  const computeTimeEnd = options.computeTimeEnd ?? computeCandleIntervalEnd;
  const isTradableAt = options.isTradableAt ?? (() => true);
  const nowFn = options.now ?? (() => new Date());

  const open = new Map<string, TrackedBar>();
  const finalized = new Map<string, CanonicalStreamCandle>();

  return {
    observe(candle) {
      if (candle.deliveryMode !== 'LIVE_UPDATES') {
        return candle;
      }

      const key = barKey(candle);
      const priorFinal = finalized.get(key);
      if (priorFinal !== undefined) {
        if (priorFinal.eventHash === candle.eventHash) {
          return {
            ...candle,
            barState: 'FINALIZED_BY_SCHEDULE',
            revision: priorFinal.revision,
          };
        }
        const corrected: CanonicalStreamCandle = {
          ...candle,
          barState: 'CORRECTED',
          revision: priorFinal.revision + 1,
        };
        finalized.set(key, corrected);
        open.delete(key);
        return corrected;
      }

      open.set(key, {
        candle,
        timeEndIso: computeTimeEnd(candle.timeStart, candle.interval),
      });
      return candle;
    },

    tick(nowInput) {
      const now = nowInput ?? nowFn();
      const nowMs = now.getTime();
      const nowIso = now.toISOString();
      const emitted: CanonicalStreamCandle[] = [];

      for (const [key, tracked] of open) {
        const endMs = Date.parse(tracked.timeEndIso);
        if (Number.isNaN(endMs)) {
          continue;
        }
        if (nowMs < endMs + graceMs) {
          continue;
        }
        if (!isTradableAt(tracked.candle, nowIso)) {
          continue;
        }
        const finalizedCandle: CanonicalStreamCandle = {
          ...tracked.candle,
          barState: 'FINALIZED_BY_SCHEDULE',
          receivedAt: nowIso,
        };
        finalized.set(key, finalizedCandle);
        open.delete(key);
        emitted.push(finalizedCandle);
      }

      return emitted;
    },

    openCount() {
      return open.size;
    },

    finalizedCount() {
      return finalized.size;
    },
  };
}
