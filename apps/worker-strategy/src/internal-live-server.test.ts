import { afterEach, describe, expect, it } from 'vitest';
import { createInternalLiveServer } from './internal-live-server.js';
import type { LiveRuntime, LiveRuntimeSnapshot } from './live/live-runtime.js';

function snapshot(overrides?: Partial<LiveRuntimeSnapshot>): LiveRuntimeSnapshot {
  return {
    status: 'STOPPED',
    desiredStatus: 'STOPPED',
    favoriteCount: 0,
    strategyLeaseCount: 0,
    analysisIntervals: ['5m'],
    lastError: null,
    updatedAt: '2026-12-03T00:00:00.000Z',
    ...overrides,
  };
}

function createTestRuntime(): LiveRuntime {
  let current = snapshot();
  return {
    getSnapshot: async () => current,
    start: async () => {
      current = snapshot({ status: 'RUNNING', desiredStatus: 'RUNNING', favoriteCount: 2 });
      return current;
    },
    stop: async () => {
      current = snapshot({ status: 'STOPPED', desiredStatus: 'STOPPED' });
      return current;
    },
    resyncFavorites: async () => {
      current = snapshot({
        status: current.status,
        desiredStatus: current.desiredStatus,
        favoriteCount: current.favoriteCount + 1,
        strategyLeaseCount: current.strategyLeaseCount,
        lastError: current.lastError,
        updatedAt: '2026-12-03T00:01:00.000Z',
      });
    },
    shutdown: async () => undefined,
  };
}

describe('internal live server', () => {
  const servers: Array<{ close: () => Promise<void> }> = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const server = servers.pop();
      if (server !== undefined) {
        await server.close();
      }
    }
  });

  it('snapshot / start / stop / resync over HTTP', async () => {
    const runtime = createTestRuntime();
    const server = createInternalLiveServer(runtime);
    servers.push(server);
    await server.listen(0, '127.0.0.1');
    const address = server.server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('expected TCP address');
    }
    const base = `http://127.0.0.1:${address.port}`;

    const before = await fetch(`${base}/internal/v1/live/snapshot`);
    expect(before.status).toBe(200);
    const beforeBody: unknown = await before.json();
    expect(beforeBody).toMatchObject({ status: 'STOPPED', desiredStatus: 'STOPPED' });

    const started = await fetch(`${base}/internal/v1/live/start`, { method: 'POST' });
    expect(started.status).toBe(200);
    const startedBody: unknown = await started.json();
    expect(startedBody).toMatchObject({
      status: 'RUNNING',
      desiredStatus: 'RUNNING',
      favoriteCount: 2,
    });

    const resync = await fetch(`${base}/internal/v1/live/resync-favorites`, { method: 'POST' });
    expect(resync.status).toBe(200);

    const stopped = await fetch(`${base}/internal/v1/live/stop`, { method: 'POST' });
    expect(stopped.status).toBe(200);
    const stoppedBody: unknown = await stopped.json();
    expect(stoppedBody).toMatchObject({ status: 'STOPPED', desiredStatus: 'STOPPED' });

    const health = await fetch(`${base}/internal/v1/live/health`);
    expect(health.status).toBe(200);
    const healthBody: unknown = await health.json();
    expect(healthBody).toMatchObject({ ok: true });
  });
});
