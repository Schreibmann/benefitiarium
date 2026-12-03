import type { LiveRuntime, LiveRuntimeSnapshot, LiveRuntimeStatus } from './live-runtime.js';

const LIVE_PREFIX = '/internal/v1/live';

export type CreateRemoteLiveRuntimeInput = {
  baseUrl: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isLiveRuntimeStatus(value: unknown): value is LiveRuntimeStatus {
  return (
    value === 'STOPPED' ||
    value === 'STARTING' ||
    value === 'RUNNING' ||
    value === 'STOPPING' ||
    value === 'DEGRADED'
  );
}

function parseSnapshot(value: unknown): LiveRuntimeSnapshot {
  if (!isRecord(value)) {
    throw new Error('invalid live snapshot response');
  }
  const status = value.status;
  const desiredStatus = value.desiredStatus;
  if (!isLiveRuntimeStatus(status)) {
    throw new Error('invalid live snapshot status');
  }
  if (desiredStatus !== 'STOPPED' && desiredStatus !== 'RUNNING') {
    throw new Error('invalid live snapshot desiredStatus');
  }
  if (typeof value.favoriteCount !== 'number' || typeof value.strategyLeaseCount !== 'number') {
    throw new Error('invalid live snapshot counts');
  }
  if (!Array.isArray(value.analysisIntervals)) {
    throw new Error('invalid live snapshot analysisIntervals');
  }
  const analysisIntervals: LiveRuntimeSnapshot['analysisIntervals'] = [];
  for (const item of value.analysisIntervals) {
    if (item === '1m' || item === '5m' || item === '1h') {
      analysisIntervals.push(item);
    }
  }
  const lastError =
    typeof value.lastError === 'string' || value.lastError === null ? value.lastError : null;
  if (typeof value.updatedAt !== 'string') {
    throw new Error('invalid live snapshot updatedAt');
  }
  return {
    status,
    desiredStatus,
    favoriteCount: value.favoriteCount,
    strategyLeaseCount: value.strategyLeaseCount,
    analysisIntervals,
    lastError,
    updatedAt: value.updatedAt,
  };
}

async function httpJson(baseUrl: string, method: string, path: string): Promise<unknown> {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { accept: 'application/json' },
  });
  const text = await response.text();
  let parsed: unknown = {};
  if (text.length > 0) {
    parsed = JSON.parse(text);
  }
  if (!response.ok) {
    const message =
      isRecord(parsed) && typeof parsed.message === 'string'
        ? parsed.message
        : `remote live ${method} ${path} failed: ${response.status}`;
    throw new Error(message);
  }
  return parsed;
}

/**
 * LiveRuntime client over worker-strategy internal HTTP control plane.
 */
export async function createRemoteLiveRuntime(
  input: CreateRemoteLiveRuntimeInput,
): Promise<LiveRuntime> {
  const baseUrl = input.baseUrl.replace(/\/$/, '');
  await httpJson(baseUrl, 'GET', `${LIVE_PREFIX}/health`);

  return {
    getSnapshot: async () =>
      parseSnapshot(await httpJson(baseUrl, 'GET', `${LIVE_PREFIX}/snapshot`)),
    start: async () => parseSnapshot(await httpJson(baseUrl, 'POST', `${LIVE_PREFIX}/start`)),
    stop: async () => parseSnapshot(await httpJson(baseUrl, 'POST', `${LIVE_PREFIX}/stop`)),
    resyncFavorites: async () => {
      await httpJson(baseUrl, 'POST', `${LIVE_PREFIX}/resync-favorites`);
    },
    shutdown: async () => undefined,
  };
}
