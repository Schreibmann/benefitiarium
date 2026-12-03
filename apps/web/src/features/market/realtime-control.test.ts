import { describe, expect, it } from 'vitest';
import { chartIntervalMs, isLiveReceiveStale, realtimeControlView } from './realtime-control.js';

describe('realtimeControlView', () => {
  it('shows stopped when the user has not started the stream', () => {
    const view = realtimeControlView({
      wanted: false,
      status: 'INACTIVE',
      error: null,
    });
    expect(view.kind).toBe('stopped');
    expect(view.statusLabel).toBe('STOPPED');
    expect(view.actionIsStart).toBe(true);
    expect(view.marketStatus).toBe('offline');
  });

  it('maps ACTIVE to LIVE stop control', () => {
    const view = realtimeControlView({
      wanted: true,
      status: 'ACTIVE',
      error: null,
      lastReceivedAt: '2026-12-03T10:00:00.000Z',
      intervalMs: chartIntervalMs('5m'),
      nowMs: Date.parse('2026-12-03T10:01:00.000Z'),
    });
    expect(view.kind).toBe('live');
    expect(view.statusLabel).toBe('LIVE');
    expect(view.badgeTone).toBe('positive');
    expect(view.actionIsStart).toBe(false);
    expect(view.marketStatus).toBe('realtime');
  });

  it('maps REJECTED / error to ERROR retry', () => {
    const view = realtimeControlView({
      wanted: true,
      status: 'REJECTED',
      error: { code: 'CAPACITY', message: 'limit' },
    });
    expect(view.kind).toBe('error');
    expect(view.statusLabel).toBe('ERROR');
    expect(view.badgeTone).toBe('negative');
    expect(view.actionIsStart).toBe(true);
    expect(view.detail).toContain('CAPACITY');
  });

  it('maps SUBSCRIBING to CONNECTING busy state', () => {
    const view = realtimeControlView({
      wanted: true,
      status: 'SUBSCRIBING',
      error: null,
    });
    expect(view.kind).toBe('connecting');
    expect(view.statusLabel).toBe('CONNECTING');
    expect(view.busy).toBe(true);
  });

  it('maps DEGRADED hub/subscription status to STALE', () => {
    const view = realtimeControlView({
      wanted: true,
      status: 'DEGRADED',
      error: null,
      lastReceivedAt: '2026-12-03T10:00:00.000Z',
    });
    expect(view.kind).toBe('stale');
    expect(view.statusLabel).toBe('STALE');
    expect(view.badgeTone).toBe('warning');
    expect(view.marketStatus).toBe('stale');
    expect(view.actionIsStart).toBe(false);
    expect(view.detail).not.toBeNull();
  });

  it('maps ACTIVE with aged lastReceivedAt to STALE (feed freshness)', () => {
    const view = realtimeControlView({
      wanted: true,
      status: 'ACTIVE',
      error: null,
      lastReceivedAt: '2026-12-03T10:00:00.000Z',
      intervalMs: chartIntervalMs('1m'),
      nowMs: Date.parse('2026-12-03T10:05:00.000Z'),
    });
    expect(view.kind).toBe('stale');
    expect(view.statusLabel).toBe('STALE');
    expect(view.detail).toContain('STALE');
  });

  it('maps UNSUBSCRIBING to busy CONNECTING stop transition', () => {
    const view = realtimeControlView({
      wanted: true,
      status: 'UNSUBSCRIBING',
      error: null,
    });
    expect(view.kind).toBe('connecting');
    expect(view.statusLabel).toBe('CONNECTING');
    expect(view.busy).toBe(true);
    expect(view.buttonLabel).toContain('Остановка');
  });
});

describe('isLiveReceiveStale', () => {
  it('stays fresh within interval × 3', () => {
    expect(
      isLiveReceiveStale({
        lastReceivedAt: '2026-12-03T10:00:00.000Z',
        intervalMs: 60_000,
        nowMs: Date.parse('2026-12-03T10:02:00.000Z'),
      }),
    ).toBe(false);
  });

  it('marks stale past interval × 3', () => {
    expect(
      isLiveReceiveStale({
        lastReceivedAt: '2026-12-03T10:00:00.000Z',
        intervalMs: 60_000,
        nowMs: Date.parse('2026-12-03T10:03:01.000Z'),
      }),
    ).toBe(true);
  });

  it('ignores missing lastReceivedAt', () => {
    expect(
      isLiveReceiveStale({
        lastReceivedAt: null,
        intervalMs: 60_000,
        nowMs: Date.parse('2026-12-03T10:10:00.000Z'),
      }),
    ).toBe(false);
  });
});
