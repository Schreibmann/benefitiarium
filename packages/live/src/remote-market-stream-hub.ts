import {
  type AckHandler,
  type CandleHandler,
  type CanonicalStreamCandle,
  type ChartLease,
  type ConsumerRef,
  type FeedHealthSnapshot,
  INTERNAL_HUB_PREFIX,
  type LeaseStatus,
  type MarketStreamHub,
  type MarketStreamRegistryView,
  type ProviderSubscriptionKey,
  type StreamSubscriptionAck,
} from '@moex/broker-tinvest';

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

async function httpJson(
  baseUrl: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<unknown> {
  const headers: Record<string, string> = { accept: 'application/json' };
  const init: RequestInit =
    body === undefined
      ? { method, headers }
      : {
          method,
          headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify(body),
        };
  const response = await fetch(`${baseUrl}${path}`, init);
  const text = await response.text();
  let parsed: unknown = {};
  if (text.length > 0) {
    parsed = JSON.parse(text);
  }
  if (!response.ok) {
    const message =
      isRecord(parsed) && typeof parsed.message === 'string'
        ? parsed.message
        : `remote hub ${method} ${path} failed: ${response.status}`;
    throw new Error(message);
  }
  return parsed;
}

/**
 * MarketStreamHub client over worker-market-data internal HTTP + SSE.
 * Lease/control ops use async fetch against `/internal/v1/market-stream`; candle/ack fan-in via SSE.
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

  const requestJson = (method: string, path: string, body?: unknown): Promise<unknown> =>
    httpJson(baseUrl, method, path, body);

  const registry: MarketStreamRegistryView = {
    async getLease(leaseId) {
      const cached = leaseCache.get(leaseId);
      if (cached !== undefined) {
        return cached;
      }
      const payload = await requestJson(
        'GET',
        `${INTERNAL_HUB_PREFIX}/lease/${encodeURIComponent(leaseId)}`,
      );
      if (isRecord(payload) && isChartLease(payload.lease)) {
        rememberLease(payload.lease);
        return payload.lease;
      }
      return null;
    },
    async setLeaseStatus(leaseId, status: LeaseStatus, reason = null) {
      await requestJson(
        'POST',
        `${INTERNAL_HUB_PREFIX}/lease/${encodeURIComponent(leaseId)}/status`,
        {
          status,
          reason,
        },
      );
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
    async setProviderStatus(providerKey, status, providerSubscriptionId = null) {
      await requestJson('POST', `${INTERNAL_HUB_PREFIX}/provider-status`, {
        providerKey,
        status,
        providerSubscriptionId,
      });
    },
    async listActiveLeasesForProvider(providerKey) {
      const payload = await requestJson(
        'GET',
        `${INTERNAL_HUB_PREFIX}/leases-for-provider?providerKey=${encodeURIComponent(providerKey)}`,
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
          const response = await fetch(`${baseUrl}${INTERNAL_HUB_PREFIX}/events`, {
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

  const healthPayload = await requestJson('GET', `${INTERNAL_HUB_PREFIX}/feed-health`);
  if (isRecord(healthPayload) && isFeedHealthSnapshot(healthPayload.health)) {
    lastHealth = healthPayload.health;
    if (typeof healthPayload.actionable === 'boolean') {
      lastActionable = healthPayload.actionable;
    }
  }
  startEventStream();

  return {
    registry,
    async acquire(acquireInput: {
      connectionId: string;
      requestId: string;
      consumer: ConsumerRef;
      key: ProviderSubscriptionKey;
    }) {
      const payload = await requestJson('POST', `${INTERNAL_HUB_PREFIX}/acquire`, acquireInput);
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
    async release(leaseId) {
      const payload = await requestJson('POST', `${INTERNAL_HUB_PREFIX}/release`, { leaseId });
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
    async releaseAllForConnection(connectionId) {
      const payload = await requestJson('POST', `${INTERNAL_HUB_PREFIX}/release-connection`, {
        connectionId,
      });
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
      await requestJson('POST', `${INTERNAL_HUB_PREFIX}/sync-desired`);
    },
    async providerRefCount(providerKey) {
      const payload = await requestJson(
        'GET',
        `${INTERNAL_HUB_PREFIX}/provider-ref-count?providerKey=${encodeURIComponent(providerKey)}`,
      );
      if (isRecord(payload) && typeof payload.refCount === 'number') {
        return payload.refCount;
      }
      return 0;
    },
    async listLeasesByConsumerType(consumerType) {
      const payload = await requestJson(
        'GET',
        `${INTERNAL_HUB_PREFIX}/leases?consumerType=${encodeURIComponent(consumerType)}`,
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
    async getFeedHealth() {
      const payload = await requestJson('GET', `${INTERNAL_HUB_PREFIX}/feed-health`);
      if (isRecord(payload) && isFeedHealthSnapshot(payload.health)) {
        lastHealth = payload.health;
        if (typeof payload.actionable === 'boolean') {
          lastActionable = payload.actionable;
        }
      }
      return lastHealth;
    },
    async isFeedActionable() {
      const payload = await requestJson('GET', `${INTERNAL_HUB_PREFIX}/feed-health`);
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
