import { spawnSync } from 'node:child_process';
import type {
  AckHandler,
  CandleHandler,
  CanonicalStreamCandle,
  ChartLease,
  ConsumerRef,
  FeedHealthSnapshot,
  LeaseStatus,
  MarketStreamHub,
  MarketStreamRegistryView,
  ProviderSubscriptionKey,
  StreamSubscriptionAck,
} from '@moex/broker-tinvest';

const HUB_PREFIX = '/internal/v1/market-stream';

export type CreateRemoteMarketStreamHubInput = {
  baseUrl: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isChartLease(value: unknown): value is ChartLease {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.leaseId === 'string' &&
    typeof value.connectionId === 'string' &&
    typeof value.requestId === 'string' &&
    typeof value.providerKey === 'string' &&
    typeof value.status === 'string' &&
    isRecord(value.consumer) &&
    isRecord(value.key)
  );
}

function isFeedHealthSnapshot(value: unknown): value is FeedHealthSnapshot {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.state === 'string' &&
    typeof value.connectionState === 'string' &&
    typeof value.actionable === 'boolean' &&
    typeof value.reason === 'string' &&
    typeof value.evaluatedAt === 'string'
  );
}

function isCanonicalStreamCandle(value: unknown): value is CanonicalStreamCandle {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.instrumentUid === 'string' &&
    typeof value.interval === 'string' &&
    typeof value.timeStart === 'string' &&
    typeof value.eventHash === 'string' &&
    typeof value.barState === 'string'
  );
}

function isStreamSubscriptionAck(value: unknown): value is StreamSubscriptionAck {
  if (!isRecord(value)) {
    return false;
  }
  return typeof value.instrumentUid === 'string' && typeof value.status === 'string';
}

function syncHttpJson(baseUrl: string, method: string, path: string, body?: unknown): unknown {
  const script = `
const http = require('node:http');
const https = require('node:https');
const u = new URL(process.argv[1]);
const lib = u.protocol === 'https:' ? https : http;
const method = process.argv[2];
const payload = process.argv[3];
const headers = {};
if (payload.length > 0) {
  headers['content-type'] = 'application/json';
  headers['content-length'] = Buffer.byteLength(payload);
}
const req = lib.request(u, { method, headers }, (res) => {
  const chunks = [];
  res.on('data', (c) => chunks.push(c));
  res.on('end', () => {
    process.stdout.write(Buffer.concat(chunks));
    process.exit(res.statusCode && res.statusCode >= 400 ? 1 : 0);
  });
});
req.on('error', (e) => { console.error(e.message); process.exit(2); });
if (payload.length > 0) req.write(payload);
req.end();
`;
  const result = spawnSync(
    process.execPath,
    ['-e', script, `${baseUrl}${path}`, method, body === undefined ? '' : JSON.stringify(body)],
    {
      encoding: 'utf8',
      windowsHide: true,
    },
  );
  if (result.status !== 0) {
    throw new Error(`sync remote hub ${method} ${path} failed: ${result.stderr || result.status}`);
  }
  const raw = result.stdout;
  if (raw.length === 0) {
    return {};
  }
  return JSON.parse(raw);
}

/**
 * MarketStreamHub client over worker-market-data internal HTTP + SSE.
 * Sync lease ops use a short-lived Node child (no extra deps); candle/ack fan-in via fetch SSE.
 */
export async function createRemoteMarketStreamHub(
  input: CreateRemoteMarketStreamHubInput,
): Promise<MarketStreamHub> {
  const baseUrl = input.baseUrl.replace(/\/$/, '');
  const candleHandlers = new Set<CandleHandler>();
  const ackHandlers = new Set<AckHandler>();
  const leaseCache = new Map<string, ChartLease>();
  const providerLeaseCache = new Map<string, ChartLease[]>();
  let closed = false;
  let abort: AbortController | null = null;
  let lastHealth: FeedHealthSnapshot = {
    state: 'UNKNOWN',
    connectionState: 'CONNECTING',
    lastMessageAt: null,
    lastTradeAt: null,
    lastReceivedAt: null,
    actionable: false,
    reason: 'remote hub connecting',
    evaluatedAt: new Date().toISOString(),
  };
  let lastActionable = false;

  const rememberLease = (lease: ChartLease | null): void => {
    if (lease === null) {
      return;
    }
    leaseCache.set(lease.leaseId, lease);
  };

  const syncJson = (method: string, path: string, body?: unknown): unknown =>
    syncHttpJson(baseUrl, method, path, body);

  const registry: MarketStreamRegistryView = {
    getLease(leaseId) {
      const cached = leaseCache.get(leaseId);
      if (cached !== undefined) {
        return cached;
      }
      const payload = syncJson('GET', `${HUB_PREFIX}/lease/${encodeURIComponent(leaseId)}`);
      if (isRecord(payload) && isChartLease(payload.lease)) {
        rememberLease(payload.lease);
        return payload.lease;
      }
      return null;
    },
    setLeaseStatus(leaseId, status: LeaseStatus, reason = null) {
      syncJson('POST', `${HUB_PREFIX}/lease/${encodeURIComponent(leaseId)}/status`, {
        status,
        reason,
      });
      const cached = leaseCache.get(leaseId);
      if (cached !== undefined) {
        leaseCache.set(leaseId, {
          ...cached,
          status,
          reason,
          updatedAt: new Date().toISOString(),
        });
      }
    },
    setProviderStatus(providerKey, status, providerSubscriptionId = null) {
      syncJson('POST', `${HUB_PREFIX}/provider-status`, {
        providerKey,
        status,
        providerSubscriptionId,
      });
    },
    listActiveLeasesForProvider(providerKey) {
      const payload = syncJson(
        'GET',
        `${HUB_PREFIX}/leases-for-provider?providerKey=${encodeURIComponent(providerKey)}`,
      );
      if (!isRecord(payload) || !Array.isArray(payload.leases)) {
        return providerLeaseCache.get(providerKey) ?? [];
      }
      const leases: ChartLease[] = [];
      for (const item of payload.leases) {
        if (isChartLease(item)) {
          rememberLease(item);
          leases.push(item);
        }
      }
      providerLeaseCache.set(providerKey, leases);
      return leases;
    },
  };

  const startEventStream = (): void => {
    abort = new AbortController();
    void (async () => {
      while (!closed) {
        try {
          const response = await fetch(`${baseUrl}${HUB_PREFIX}/events`, {
            method: 'GET',
            headers: { accept: 'text/event-stream' },
            signal: abort.signal,
          });
          if (!response.ok || response.body === null) {
            throw new Error(`SSE connect failed: ${response.status}`);
          }
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let eventName = 'message';
          for (;;) {
            const chunk = await reader.read();
            if (chunk.done) {
              break;
            }
            buffer += decoder.decode(chunk.value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventName = line.slice('event:'.length).trim();
                continue;
              }
              if (line.startsWith('data:')) {
                const data = line.slice('data:'.length).trim();
                if (data.length === 0) {
                  continue;
                }
                let parsed: unknown;
                try {
                  parsed = JSON.parse(data);
                } catch {
                  continue;
                }
                if (!isRecord(parsed)) {
                  continue;
                }
                if (eventName === 'candle' && isCanonicalStreamCandle(parsed.candle)) {
                  for (const handler of candleHandlers) {
                    handler(parsed.candle);
                  }
                } else if (eventName === 'ack' && Array.isArray(parsed.acks)) {
                  const acks: StreamSubscriptionAck[] = [];
                  for (const item of parsed.acks) {
                    if (isStreamSubscriptionAck(item)) {
                      acks.push(item);
                    }
                  }
                  if (acks.length > 0) {
                    for (const handler of ackHandlers) {
                      handler(acks);
                    }
                  }
                }
              }
              if (line === '') {
                eventName = 'message';
              }
            }
          }
        } catch {
          if (closed) {
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
      }
    })();
  };

  const healthPayload = syncJson('GET', `${HUB_PREFIX}/feed-health`);
  if (isRecord(healthPayload) && isFeedHealthSnapshot(healthPayload.health)) {
    lastHealth = healthPayload.health;
    if (typeof healthPayload.actionable === 'boolean') {
      lastActionable = healthPayload.actionable;
    }
  }
  startEventStream();

  return {
    registry,
    acquire(acquireInput: {
      connectionId: string;
      requestId: string;
      consumer: ConsumerRef;
      key: ProviderSubscriptionKey;
    }) {
      const payload = syncJson('POST', `${HUB_PREFIX}/acquire`, acquireInput);
      if (!isRecord(payload) || typeof payload.ok !== 'boolean') {
        throw new Error('invalid acquire response');
      }
      if (payload.ok === true && isChartLease(payload.lease)) {
        rememberLease(payload.lease);
        return {
          ok: true,
          lease: payload.lease,
          providerCreated: payload.providerCreated === true,
        };
      }
      const lease = isChartLease(payload.lease) ? payload.lease : null;
      rememberLease(lease);
      const reason =
        payload.reason === 'PROVIDER_LIMIT' ||
        payload.reason === 'DUPLICATE_REQUEST' ||
        payload.reason === 'RATE_LIMITED'
          ? payload.reason
          : 'PROVIDER_LIMIT';
      return { ok: false, reason, lease };
    },
    release(leaseId) {
      const payload = syncJson('POST', `${HUB_PREFIX}/release`, { leaseId });
      if (!isRecord(payload)) {
        throw new Error('invalid release response');
      }
      leaseCache.delete(leaseId);
      return {
        lease: isChartLease(payload.lease) ? payload.lease : null,
        providerKey: typeof payload.providerKey === 'string' ? payload.providerKey : null,
        providerRefCount:
          typeof payload.providerRefCount === 'number' ? payload.providerRefCount : 0,
        shouldUnsubscribeProvider: payload.shouldUnsubscribeProvider === true,
      };
    },
    releaseAllForConnection(connectionId) {
      const payload = syncJson('POST', `${HUB_PREFIX}/release-connection`, { connectionId });
      if (!isRecord(payload) || !Array.isArray(payload.released)) {
        return [];
      }
      const out: Array<{
        lease: ChartLease;
        providerKey: string;
        shouldUnsubscribeProvider: boolean;
      }> = [];
      for (const item of payload.released) {
        if (
          !isRecord(item) ||
          !isChartLease(item.lease) ||
          typeof item.providerKey !== 'string' ||
          typeof item.shouldUnsubscribeProvider !== 'boolean'
        ) {
          continue;
        }
        leaseCache.delete(item.lease.leaseId);
        out.push({
          lease: item.lease,
          providerKey: item.providerKey,
          shouldUnsubscribeProvider: item.shouldUnsubscribeProvider,
        });
      }
      return out;
    },
    subscribeCandles(handler) {
      candleHandlers.add(handler);
      return () => {
        candleHandlers.delete(handler);
      };
    },
    subscribeAcks(handler) {
      ackHandlers.add(handler);
      return () => {
        ackHandlers.delete(handler);
      };
    },
    async syncDesired() {
      syncJson('POST', `${HUB_PREFIX}/sync-desired`);
    },
    providerRefCount(providerKey) {
      const payload = syncJson(
        'GET',
        `${HUB_PREFIX}/provider-ref-count?providerKey=${encodeURIComponent(providerKey)}`,
      );
      if (isRecord(payload) && typeof payload.refCount === 'number') {
        return payload.refCount;
      }
      return 0;
    },
    listLeasesByConsumerType(consumerType) {
      const payload = syncJson(
        'GET',
        `${HUB_PREFIX}/leases?consumerType=${encodeURIComponent(consumerType)}`,
      );
      if (!isRecord(payload) || !Array.isArray(payload.leases)) {
        return [];
      }
      const leases: ChartLease[] = [];
      for (const item of payload.leases) {
        if (isChartLease(item)) {
          rememberLease(item);
          leases.push(item);
        }
      }
      return leases;
    },
    getFeedHealth() {
      const payload = syncJson('GET', `${HUB_PREFIX}/feed-health`);
      if (isRecord(payload) && isFeedHealthSnapshot(payload.health)) {
        lastHealth = payload.health;
        if (typeof payload.actionable === 'boolean') {
          lastActionable = payload.actionable;
        }
      }
      return lastHealth;
    },
    isFeedActionable() {
      const payload = syncJson('GET', `${HUB_PREFIX}/feed-health`);
      if (isRecord(payload) && typeof payload.actionable === 'boolean') {
        lastActionable = payload.actionable;
        if (isFeedHealthSnapshot(payload.health)) {
          lastHealth = payload.health;
        }
      }
      return lastActionable;
    },
    async shutdown() {
      closed = true;
      abort?.abort();
      candleHandlers.clear();
      ackHandlers.clear();
    },
  };
}
