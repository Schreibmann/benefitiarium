import type { BadgeTone } from '../../shared/ui/Badge.js';
import type { MarketDataStatus } from '../../shared/ui/status.js';
import type { LiveSubscriptionStatus } from '../chart/use-live-candle-subscription.js';

/** Visible Start/Stop health labels (UI-009). */
export type RealtimeHealthLabel = 'STOPPED' | 'CONNECTING' | 'LIVE' | 'STALE' | 'ERROR';

export type RealtimeControlKind = 'stopped' | 'connecting' | 'live' | 'stale' | 'error';

export type RealtimeControlView = {
  kind: RealtimeControlKind;
  buttonLabel: string;
  statusLabel: RealtimeHealthLabel;
  badgeTone: BadgeTone;
  marketStatus: MarketDataStatus;
  busy: boolean;
  /** When true, primary action starts the stream; otherwise it stops. */
  actionIsStart: boolean;
  detail: string | null;
};

/** Mirrors hub feed-health stale floor (RT-07): interval × factor, min 15s. */
export function chartIntervalMs(interval: '1m' | '5m' | '1h'): number {
  switch (interval) {
    case '1m':
      return 60_000;
    case '5m':
      return 5 * 60_000;
    case '1h':
      return 60 * 60_000;
  }
}

export function isLiveReceiveStale(input: {
  lastReceivedAt: string | null;
  intervalMs: number;
  nowMs: number;
  staleIntervalFactor?: number;
  staleMinMs?: number;
}): boolean {
  if (input.lastReceivedAt === null) {
    return false;
  }
  const receivedMs = Date.parse(input.lastReceivedAt);
  if (!Number.isFinite(receivedMs)) {
    return false;
  }
  const factor = input.staleIntervalFactor ?? 3;
  const minMs = input.staleMinMs ?? 15_000;
  const threshold = Math.max(minMs, input.intervalMs * factor);
  return input.nowMs - receivedMs > threshold;
}

export function realtimeControlView(input: {
  wanted: boolean;
  status: LiveSubscriptionStatus;
  error: { code: string; message: string } | null;
  lastReceivedAt?: string | null;
  intervalMs?: number;
  nowMs?: number;
}): RealtimeControlView {
  if (!input.wanted) {
    return {
      kind: 'stopped',
      buttonLabel: 'Запустить realtime',
      statusLabel: 'STOPPED',
      badgeTone: 'neutral',
      marketStatus: 'offline',
      busy: false,
      actionIsStart: true,
      detail: null,
    };
  }

  if (input.status === 'REJECTED' || input.error !== null) {
    const detail =
      input.error !== null ? `${input.error.code} — ${input.error.message}` : 'Подписка отклонена';
    return {
      kind: 'error',
      buttonLabel: 'Повторить realtime',
      statusLabel: 'ERROR',
      badgeTone: 'negative',
      marketStatus: 'offline',
      busy: false,
      actionIsStart: true,
      detail,
    };
  }

  if (input.status === 'UNSUBSCRIBING') {
    return {
      kind: 'connecting',
      buttonLabel: 'Остановка…',
      statusLabel: 'CONNECTING',
      badgeTone: 'info',
      marketStatus: 'connecting',
      busy: true,
      actionIsStart: false,
      detail: null,
    };
  }

  if (input.status === 'PENDING' || input.status === 'SUBSCRIBING') {
    return {
      kind: 'connecting',
      buttonLabel: 'Подключение…',
      statusLabel: 'CONNECTING',
      badgeTone: 'info',
      marketStatus: 'connecting',
      busy: true,
      actionIsStart: false,
      detail: null,
    };
  }

  const receiveStale =
    input.status === 'ACTIVE' &&
    input.intervalMs !== undefined &&
    input.nowMs !== undefined &&
    isLiveReceiveStale({
      lastReceivedAt: input.lastReceivedAt ?? null,
      intervalMs: input.intervalMs,
      nowMs: input.nowMs,
    });

  if (input.status === 'DEGRADED' || receiveStale) {
    const detail =
      input.status === 'DEGRADED'
        ? 'Поток прерван или деградировал — данные могут быть устаревшими'
        : 'Нет свежих тиков дольше порога свежести (STALE)';
    return {
      kind: 'stale',
      buttonLabel: 'Остановить realtime',
      statusLabel: 'STALE',
      badgeTone: 'warning',
      marketStatus: 'stale',
      busy: false,
      actionIsStart: false,
      detail,
    };
  }

  if (input.status === 'ACTIVE') {
    return {
      kind: 'live',
      buttonLabel: 'Остановить realtime',
      statusLabel: 'LIVE',
      badgeTone: 'positive',
      marketStatus: 'realtime',
      busy: false,
      actionIsStart: false,
      detail: null,
    };
  }

  return {
    kind: 'connecting',
    buttonLabel: 'Подключение…',
    statusLabel: 'CONNECTING',
    badgeTone: 'info',
    marketStatus: 'connecting',
    busy: true,
    actionIsStart: false,
    detail: null,
  };
}
