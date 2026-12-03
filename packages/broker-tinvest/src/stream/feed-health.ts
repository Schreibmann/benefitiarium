import type { CandleInterval } from '@moex/domain';
import { computeCandleIntervalEnd } from '../mappers/candles.js';
import type { CanonicalStreamCandle } from './map-stream-candle.js';
import type { StreamConnectionState } from './stream-connection-manager.js';

export type FeedHealthState =
  | 'HEALTHY'
  | 'STALE'
  | 'DEGRADED'
  | 'DISCONNECTED'
  | 'UNKNOWN'
  | 'OUT_OF_SESSION';

export type FeedHealthSnapshot = {
  state: FeedHealthState;
  connectionState: StreamConnectionState;
  lastMessageAt: string | null;
  lastTradeAt: string | null;
  lastReceivedAt: string | null;
  actionable: boolean;
  reason: string;
  evaluatedAt: string;
};

export type FeedHealthPolicy = {
  /** Multiplier of interval length after last receive before STALE while in session. */
  staleIntervalFactor?: number;
  /** Absolute floor for stale detection (ms). */
  staleMinMs?: number;
  /** Connection states that force DISCONNECTED. */
  disconnectedStates?: readonly StreamConnectionState[];
  isInSession?: (nowIso: string) => boolean;
};

export type FeedHealthMonitor = {
  onConnectionState: (state: StreamConnectionState) => void;
  onLastMessageAt: (iso: string | null) => void;
  noteCandle: (candle: CanonicalStreamCandle) => void;
  evaluate: (now?: Date) => FeedHealthSnapshot;
  isActionable: (now?: Date) => boolean;
};

const DEFAULT_DISCONNECTED: readonly StreamConnectionState[] = [
  'DISCONNECTED',
  'FAILED',
  'SHUTTING_DOWN',
];

function intervalMs(interval: CandleInterval): number {
  const end = computeCandleIntervalEnd('2026-01-01T00:00:00.000Z', interval);
  return Date.parse(end) - Date.parse('2026-01-01T00:00:00.000Z');
}

function isActionableState(state: FeedHealthState): boolean {
  return state === 'HEALTHY' || state === 'DEGRADED' || state === 'OUT_OF_SESSION';
}

/**
 * Feed health from connection + receive/trade freshness (RT-07).
 * Quiet no-trade periods inside session use last receive age vs interval×factor;
 * outside session → OUT_OF_SESSION (not STALE).
 */
export function createFeedHealthMonitor(policy: FeedHealthPolicy = {}): FeedHealthMonitor {
  const staleIntervalFactor = policy.staleIntervalFactor ?? 3;
  const staleMinMs = policy.staleMinMs ?? 15_000;
  const disconnectedStates = policy.disconnectedStates ?? DEFAULT_DISCONNECTED;
  const isInSession = policy.isInSession ?? (() => true);

  let connectionState: StreamConnectionState = 'DISCONNECTED';
  let lastMessageAt: string | null = null;
  let lastTradeAt: string | null = null;
  let lastReceivedAt: string | null = null;
  let lastInterval: CandleInterval | null = null;

  const evaluate = (nowInput?: Date): FeedHealthSnapshot => {
    const now = nowInput ?? new Date();
    const evaluatedAt = now.toISOString();
    const nowMs = now.getTime();

    if (disconnectedStates.includes(connectionState)) {
      const snapshot: FeedHealthSnapshot = {
        state: 'DISCONNECTED',
        connectionState,
        lastMessageAt,
        lastTradeAt,
        lastReceivedAt,
        actionable: false,
        reason: `connection ${connectionState}`,
        evaluatedAt,
      };
      return snapshot;
    }

    if (connectionState === 'CONNECTING' || connectionState === 'RECONNECTING') {
      return {
        state: 'UNKNOWN',
        connectionState,
        lastMessageAt,
        lastTradeAt,
        lastReceivedAt,
        actionable: false,
        reason: `connection ${connectionState}`,
        evaluatedAt,
      };
    }

    if (!isInSession(evaluatedAt)) {
      return {
        state: 'OUT_OF_SESSION',
        connectionState,
        lastMessageAt,
        lastTradeAt,
        lastReceivedAt,
        actionable: true,
        reason: 'outside trading session',
        evaluatedAt,
      };
    }

    if (lastReceivedAt === null && lastMessageAt === null) {
      return {
        state: 'UNKNOWN',
        connectionState,
        lastMessageAt,
        lastTradeAt,
        lastReceivedAt,
        actionable: false,
        reason: 'no market data received yet',
        evaluatedAt,
      };
    }

    const referenceIso = lastReceivedAt ?? lastMessageAt;
    if (referenceIso === null) {
      return {
        state: 'UNKNOWN',
        connectionState,
        lastMessageAt,
        lastTradeAt,
        lastReceivedAt,
        actionable: false,
        reason: 'missing receive timestamp',
        evaluatedAt,
      };
    }
    const referenceMs = Date.parse(referenceIso);
    if (Number.isNaN(referenceMs)) {
      return {
        state: 'UNKNOWN',
        connectionState,
        lastMessageAt,
        lastTradeAt,
        lastReceivedAt,
        actionable: false,
        reason: 'invalid receive timestamp',
        evaluatedAt,
      };
    }

    const baseInterval = lastInterval ?? '5m';
    const staleAfter = Math.max(staleMinMs, intervalMs(baseInterval) * staleIntervalFactor);
    const age = nowMs - referenceMs;

    if (age > staleAfter) {
      return {
        state: 'STALE',
        connectionState,
        lastMessageAt,
        lastTradeAt,
        lastReceivedAt,
        actionable: false,
        reason: `no receive for ${age}ms (threshold ${staleAfter}ms)`,
        evaluatedAt,
      };
    }

    if (connectionState === 'CONNECTED' && age > staleAfter / 2) {
      return {
        state: 'DEGRADED',
        connectionState,
        lastMessageAt,
        lastTradeAt,
        lastReceivedAt,
        actionable: true,
        reason: `receive lag ${age}ms`,
        evaluatedAt,
      };
    }

    return {
      state: 'HEALTHY',
      connectionState,
      lastMessageAt,
      lastTradeAt,
      lastReceivedAt,
      actionable: true,
      reason: 'feed fresh',
      evaluatedAt,
    };
  };

  return {
    onConnectionState(state) {
      connectionState = state;
    },
    onLastMessageAt(iso) {
      lastMessageAt = iso;
    },
    noteCandle(candle) {
      lastReceivedAt = candle.receivedAt;
      lastInterval = candle.interval;
      if (candle.lastTradeTs !== null) {
        lastTradeAt = candle.lastTradeTs;
      }
    },
    evaluate,
    isActionable(now) {
      return isActionableState(evaluate(now).state);
    },
  };
}
