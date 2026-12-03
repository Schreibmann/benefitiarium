import { describe, expect, it } from 'vitest';
import {
  createCandleWatermarkStore,
  createGapBackfillRunner,
  mapHistoricSnapshotToStreamCandle,
  planGapBackfillWindows,
} from './gap-backfill.js';
import type { CanonicalStreamCandle } from './map-stream-candle.js';
import type { ProviderSubscriptionKey } from './provider-subscription-key.js';

function closedBar(overrides: Partial<CanonicalStreamCandle> = {}): CanonicalStreamCandle {
  return {
    instrumentUid: 'uid-1',
    interval: '5m',
    timeStart: '2026-12-03T10:00:00.000Z',
    open: '1',
    high: '2',
    low: '1',
    close: '1.5',
    volumeLots: '3',
    volumeBuyLots: null,
    volumeSellLots: null,
    deliveryMode: 'WAITING_CLOSE',
    barState: 'CLOSE_EMITTED',
    waitingClose: true,
    candleSource: 'EXCHANGE',
    lastTradeTs: null,
    figi: null,
    ticker: null,
    classCode: null,
    receivedAt: '2026-12-03T10:05:00.100Z',
    revision: 1,
    eventHash: 'h1',
    historicalProviderIsComplete: null,
    ...overrides,
  };
}

describe('gap backfill (RT-06)', () => {
  it('stores watermarks only for closed/finalized bars', () => {
    const store = createCandleWatermarkStore();
    store.note(
      closedBar({ barState: 'UPDATING', deliveryMode: 'LIVE_UPDATES', waitingClose: false }),
    );
    expect(
      store.get({ instrumentUid: 'uid-1', interval: '5m', candleSource: 'EXCHANGE' }),
    ).toBeNull();

    store.note(closedBar());
    expect(store.get({ instrumentUid: 'uid-1', interval: '5m', candleSource: 'EXCHANGE' })).toBe(
      '2026-12-03T10:00:00.000Z',
    );

    store.note(closedBar({ timeStart: '2026-12-03T10:05:00.000Z', eventHash: 'h2' }));
    expect(store.get({ instrumentUid: 'uid-1', interval: '5m', candleSource: 'EXCHANGE' })).toBe(
      '2026-12-03T10:05:00.000Z',
    );
  });

  it('plans overlapping GetCandles window from watermark', () => {
    const store = createCandleWatermarkStore();
    store.note(closedBar({ timeStart: '2026-12-03T10:00:00.000Z' }));
    const desired: ProviderSubscriptionKey[] = [
      {
        instrumentUid: 'uid-1',
        interval: '5m',
        candleSource: 'EXCHANGE',
        waitingClose: true,
      },
    ];
    const windows = planGapBackfillWindows({
      desired,
      watermarks: store,
      nowIso: '2026-12-03T10:12:00.000Z',
    });
    expect(windows).toHaveLength(1);
    expect(windows[0]?.from).toBe('2026-12-03T09:55:00.000Z');
    expect(windows[0]?.to).toBe('2026-12-03T10:12:00.000Z');
  });

  it('runs backfill after RECONNECTING → CONNECTED and upserts via mapped candles', async () => {
    const store = createCandleWatermarkStore();
    store.note(closedBar());
    const fetched: string[] = [];
    const runner = createGapBackfillRunner({
      watermarks: store,
      getDesired: () => [
        {
          instrumentUid: 'uid-1',
          interval: '5m',
          candleSource: 'EXCHANGE',
          waitingClose: true,
        },
      ],
      fetchCandles: async (window) => {
        fetched.push(`${window.from}|${window.to}`);
        return [
          {
            timeStart: '2026-12-03T10:00:00.000Z',
            open: '1',
            high: '2',
            low: '1',
            close: '1.5',
            volumeLots: '3',
            isComplete: true,
          },
          {
            timeStart: '2026-12-03T10:05:00.000Z',
            open: '1.5',
            high: '2.5',
            low: '1.4',
            close: '2',
            volumeLots: '4',
            isComplete: true,
          },
        ];
      },
      now: () => new Date('2026-12-03T10:12:00.000Z'),
    });

    runner.onConnectionState('CONNECTING');
    runner.onConnectionState('CONNECTED');
    expect(await runner.runIfNeeded()).toEqual([]);

    runner.onConnectionState('DISCONNECTED');
    runner.onConnectionState('RECONNECTING');
    runner.onConnectionState('CONNECTED');
    const candles = await runner.runIfNeeded();
    expect(fetched).toHaveLength(1);
    expect(candles).toHaveLength(2);
    expect(candles[1]?.timeStart).toBe('2026-12-03T10:05:00.000Z');
    expect(candles[1]?.barState).toBe('CLOSE_EMITTED');
    expect(candles[1]?.historicalProviderIsComplete).toBe(true);
    expect(store.get({ instrumentUid: 'uid-1', interval: '5m', candleSource: 'EXCHANGE' })).toBe(
      '2026-12-03T10:05:00.000Z',
    );
  });

  it('mapHistoricSnapshotToStreamCandle sets historical completeness', () => {
    const candle = mapHistoricSnapshotToStreamCandle({
      instrumentUid: 'uid-1',
      interval: '1h',
      waitingClose: false,
      snapshot: {
        timeStart: '2026-12-03T09:00:00.000Z',
        open: '10',
        high: '11',
        low: '9',
        close: '10.5',
        volumeLots: '8',
        isComplete: false,
      },
    });
    expect(candle.barState).toBe('FINALIZED_BY_SCHEDULE');
    expect(candle.historicalProviderIsComplete).toBe(false);
    expect(candle.deliveryMode).toBe('LIVE_UPDATES');
  });
});
