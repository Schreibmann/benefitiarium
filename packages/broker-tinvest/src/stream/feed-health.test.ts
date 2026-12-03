import { describe, expect, it } from 'vitest';
import { createFeedHealthMonitor } from './feed-health.js';
import type { CanonicalStreamCandle } from './map-stream-candle.js';

function candle(overrides: Partial<CanonicalStreamCandle> = {}): CanonicalStreamCandle {
  return {
    instrumentUid: 'uid-1',
    interval: '5m',
    timeStart: '2026-12-03T10:00:00.000Z',
    open: '1',
    high: '2',
    low: '1',
    close: '1.5',
    volumeLots: '1',
    volumeBuyLots: null,
    volumeSellLots: null,
    deliveryMode: 'LIVE_UPDATES',
    barState: 'UPDATING',
    waitingClose: false,
    candleSource: 'EXCHANGE',
    lastTradeTs: '2026-12-03T10:04:00.000Z',
    figi: null,
    ticker: null,
    classCode: null,
    receivedAt: '2026-12-03T10:04:00.100Z',
    revision: 1,
    eventHash: 'h',
    historicalProviderIsComplete: null,
    ...overrides,
  };
}

describe('feed health (RT-07)', () => {
  it('marks DISCONNECTED and not actionable', () => {
    const monitor = createFeedHealthMonitor();
    monitor.onConnectionState('DISCONNECTED');
    const snap = monitor.evaluate(new Date('2026-12-03T10:05:00.000Z'));
    expect(snap.state).toBe('DISCONNECTED');
    expect(snap.actionable).toBe(false);
  });

  it('marks OUT_OF_SESSION when calendar gate says closed (not STALE)', () => {
    const monitor = createFeedHealthMonitor({
      isInSession: () => false,
    });
    monitor.onConnectionState('CONNECTED');
    monitor.noteCandle(candle());
    const snap = monitor.evaluate(new Date('2026-12-03T12:00:00.000Z'));
    expect(snap.state).toBe('OUT_OF_SESSION');
    expect(snap.state).not.toBe('STALE');
  });

  it('marks STALE after interval×factor without receive while in session', () => {
    const monitor = createFeedHealthMonitor({
      staleIntervalFactor: 2,
      staleMinMs: 1_000,
    });
    monitor.onConnectionState('CONNECTED');
    monitor.noteCandle(candle({ receivedAt: '2026-12-03T10:00:00.000Z', interval: '5m' }));
    // 5m * 2 = 10m → stale after 10 minutes
    const snap = monitor.evaluate(new Date('2026-12-03T10:11:00.000Z'));
    expect(snap.state).toBe('STALE');
    expect(snap.actionable).toBe(false);
  });

  it('stays HEALTHY when candles arrive within threshold', () => {
    const monitor = createFeedHealthMonitor();
    monitor.onConnectionState('CONNECTED');
    monitor.noteCandle(candle({ receivedAt: '2026-12-03T10:04:00.000Z' }));
    const snap = monitor.evaluate(new Date('2026-12-03T10:05:00.000Z'));
    expect(snap.state).toBe('HEALTHY');
    expect(monitor.isActionable(new Date('2026-12-03T10:05:00.000Z'))).toBe(true);
  });

  it('UNKNOWN while reconnecting', () => {
    const monitor = createFeedHealthMonitor();
    monitor.onConnectionState('RECONNECTING');
    expect(monitor.evaluate().state).toBe('UNKNOWN');
    expect(monitor.isActionable()).toBe(false);
  });
});
