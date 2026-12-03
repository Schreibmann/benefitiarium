import type { MarketDataStatus } from '../../shared/ui/status.js';
import type { LiveSubscriptionStatus } from '../chart/use-live-candle-subscription.js';

export type RealtimeControlKind = 'stopped' | 'connecting' | 'live' | 'degraded' | 'error';

export type RealtimeControlView = {
  kind: RealtimeControlKind;
  buttonLabel: string;
  statusLabel: string;
  marketStatus: MarketDataStatus;
  busy: boolean;
  /** When true, primary action starts the stream; otherwise it stops. */
  actionIsStart: boolean;
  detail: string | null;
};

export function realtimeControlView(input: {
  wanted: boolean;
  status: LiveSubscriptionStatus;
  error: { code: string; message: string } | null;
}): RealtimeControlView {
  if (!input.wanted) {
    return {
      kind: 'stopped',
      buttonLabel: 'Запустить realtime',
      statusLabel: 'STOPPED',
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
      marketStatus: 'offline',
      busy: false,
      actionIsStart: true,
      detail,
    };
  }

  if (
    input.status === 'PENDING' ||
    input.status === 'SUBSCRIBING' ||
    input.status === 'UNSUBSCRIBING'
  ) {
    return {
      kind: 'connecting',
      buttonLabel: 'Подключение…',
      statusLabel: 'CONNECTING',
      marketStatus: 'connecting',
      busy: true,
      actionIsStart: false,
      detail: null,
    };
  }

  if (input.status === 'DEGRADED') {
    return {
      kind: 'degraded',
      buttonLabel: 'Остановить realtime',
      statusLabel: 'DEGRADED',
      marketStatus: 'delayed',
      busy: false,
      actionIsStart: false,
      detail: 'Задержка или пропуски потока',
    };
  }

  if (input.status === 'ACTIVE') {
    return {
      kind: 'live',
      buttonLabel: 'Остановить realtime',
      statusLabel: 'LIVE',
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
    marketStatus: 'connecting',
    busy: true,
    actionIsStart: false,
    detail: null,
  };
}
