import { describe, expect, it } from 'vitest';
import { createCandleScheduleFinalizer } from './candle-schedule-finalizer.js';
import type { CanonicalStreamCandle } from './map-stream-candle.js';

function liveBar(overrides: Partial<CanonicalStreamCandle> = {}): CanonicalStreamCandle {
  return {
    instrumentUid: 'uid-1',
    interval: '5m',
    timeStart: '2026-12-03T10:00:00.000Z',
    open: '100',
    high: '101',
    low: '99',
    close: '100.5',
    volumeLots: '10',
    volumeBuyLots: null,
    volumeSellLots: null,
    deliveryMode: 'LIVE_UPDATES',
    barState: 'UPDATING',
    waitingClose: false,
    candleSource: 'EXCHANGE',
    lastTradeTs: '2026-12-03T10:04:30.000Z',
    figi: null,
    ticker: 'BRZ5',
    classCode: 'SPBFUT',
    receivedAt: '2026-12-03T10:04:30.100Z',
    revision: 1,
    eventHash: 'hash-1',
    historicalProviderIsComplete: null,
    ...overrides,
  };
}

describe('candle schedule finalizer (RT-05)', () => {
  it('finalizes LIVE_UPDATES bar after interval end + grace', () => {
    const finalizer = createCandleScheduleFinalizer({ graceMs: 1_000 });
    finalizer.observe(liveBar());

    expect(finalizer.tick(new Date('2026-12-03T10:05:00.500Z'))).toEqual([]);
    expect(finalizer.openCount()).toBe(1);

    const done = finalizer.tick(new Date('2026-12-03T10:05:01.000Z'));
    expect(done).toHaveLength(1);
    expect(done[0]?.barState).toBe('FINALIZED_BY_SCHEDULE');
    expect(done[0]?.close).toBe('100.5');
    expect(finalizer.openCount()).toBe(0);
    expect(finalizer.finalizedCount()).toBe(1);
  });

  it('ignores WAITING_CLOSE bars for schedule finalize', () => {
    const finalizer = createCandleScheduleFinalizer({ graceMs: 0 });
    finalizer.observe(
      liveBar({
        deliveryMode: 'WAITING_CLOSE',
        waitingClose: true,
        barState: 'CLOSE_EMITTED',
      }),
    );
    expect(finalizer.openCount()).toBe(0);
    expect(finalizer.tick(new Date('2026-12-03T11:00:00.000Z'))).toEqual([]);
  });

  it('marks late OHLCV change after finalize as CORRECTED', () => {
    const finalizer = createCandleScheduleFinalizer({ graceMs: 0 });
    finalizer.observe(liveBar());
    finalizer.tick(new Date('2026-12-03T10:05:00.000Z'));

    const corrected = finalizer.observe(
      liveBar({
        close: '101',
        high: '102',
        eventHash: 'hash-2',
        revision: 1,
      }),
    );
    expect(corrected.barState).toBe('CORRECTED');
    expect(corrected.revision).toBe(2);
    expect(corrected.close).toBe('101');
  });

  it('defers finalize when session gate returns false', () => {
    const finalizer = createCandleScheduleFinalizer({
      graceMs: 0,
      isTradableAt: () => false,
    });
    finalizer.observe(liveBar());
    expect(finalizer.tick(new Date('2026-12-03T10:06:00.000Z'))).toEqual([]);
    expect(finalizer.openCount()).toBe(1);
  });

  it('does not invent bars — only finalizes observed ones', () => {
    const finalizer = createCandleScheduleFinalizer({ graceMs: 0 });
    expect(finalizer.tick(new Date('2026-12-03T10:06:00.000Z'))).toEqual([]);
  });
});
