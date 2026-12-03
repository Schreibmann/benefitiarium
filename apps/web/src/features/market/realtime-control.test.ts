import { describe, expect, it } from 'vitest';
import { realtimeControlView } from './realtime-control.js';

describe('realtimeControlView', () => {
  it('shows stopped when the user has not started the stream', () => {
    const view = realtimeControlView({
      wanted: false,
      status: 'INACTIVE',
      error: null,
    });
    expect(view.kind).toBe('stopped');
    expect(view.actionIsStart).toBe(true);
    expect(view.marketStatus).toBe('offline');
  });

  it('maps ACTIVE to live stop control', () => {
    const view = realtimeControlView({
      wanted: true,
      status: 'ACTIVE',
      error: null,
    });
    expect(view.kind).toBe('live');
    expect(view.actionIsStart).toBe(false);
    expect(view.marketStatus).toBe('realtime');
  });

  it('maps REJECTED / error to retry', () => {
    const view = realtimeControlView({
      wanted: true,
      status: 'REJECTED',
      error: { code: 'CAPACITY', message: 'limit' },
    });
    expect(view.kind).toBe('error');
    expect(view.actionIsStart).toBe(true);
    expect(view.detail).toContain('CAPACITY');
  });

  it('maps SUBSCRIBING to connecting busy state', () => {
    const view = realtimeControlView({
      wanted: true,
      status: 'SUBSCRIBING',
      error: null,
    });
    expect(view.kind).toBe('connecting');
    expect(view.busy).toBe(true);
  });
});
