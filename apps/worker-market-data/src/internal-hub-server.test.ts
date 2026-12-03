import {
  type CanonicalStreamCandle,
  formatProviderSubscriptionKey,
  type MarketStreamHub,
  type StreamSubscriptionAck,
  SubscriptionRegistry,
} from '@moex/broker-tinvest';
import { afterEach, describe, expect, it } from 'vitest';
import { createInternalHubServer } from './internal-hub-server.js';

const key = {
  instrumentUid: 'uid-1',
  interval: '5m' as const,
  candleSource: 'EXCHANGE' as const,
  waitingClose: false,
};

function createTestHub(registry: SubscriptionRegistry): MarketStreamHub {
  const candleHandlers = new Set<(candle: CanonicalStreamCandle) => void>();
  const ackHandlers = new Set<(acks: StreamSubscriptionAck[]) => void>();
  return {
    registry: {
      getLease: async (leaseId) => registry.getLease(leaseId),
      setLeaseStatus: async (leaseId, status, reason = null) => {
        registry.setLeaseStatus(leaseId, status, reason);
      },
      setProviderStatus: async (providerKey, status, providerSubscriptionId = null) => {
        registry.setProviderStatus(providerKey, status, providerSubscriptionId);
      },
      listActiveLeasesForProvider: async (providerKey) =>
        registry.listActiveLeasesForProvider(providerKey),
    },
    acquire: async (input) => registry.acquire(input),
    release: async (leaseId) => registry.release(leaseId),
    releaseAllForConnection: async (connectionId) => registry.releaseAllForConnection(connectionId),
    subscribeCandles: (handler) => {
      candleHandlers.add(handler);
      return () => {
        candleHandlers.delete(handler);
      };
    },
    subscribeAcks: (handler) => {
      ackHandlers.add(handler);
      return () => {
        ackHandlers.delete(handler);
      };
    },
    syncDesired: async () => undefined,
    providerRefCount: async (providerKey) => registry.providerRefCount(providerKey),
    listLeasesByConsumerType: async (consumerType) =>
      registry.listActiveLeasesByConsumerType(consumerType),
    getFeedHealth: async () => ({
      state: 'HEALTHY',
      connectionState: 'CONNECTED',
      lastMessageAt: null,
      lastTradeAt: null,
      lastReceivedAt: null,
      actionable: true,
      reason: 'test',
      evaluatedAt: new Date().toISOString(),
    }),
    isFeedActionable: async () => true,
    shutdown: async () => undefined,
  };
}

describe('internal hub server', () => {
  const servers: Array<{ close: () => Promise<void> }> = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const server = servers.pop();
      if (server !== undefined) {
        await server.close();
      }
    }
  });

  it('acquire / release / feed-health over HTTP', async () => {
    const registry = new SubscriptionRegistry({
      createId: (() => {
        let n = 0;
        return () => `lease-${++n}`;
      })(),
    });
    const hub = createTestHub(registry);
    const server = createInternalHubServer(hub);
    servers.push(server);
    await server.listen(0, '127.0.0.1');
    const address = server.server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('expected TCP address');
    }
    const base = `http://127.0.0.1:${address.port}`;

    const acquireRes = await fetch(`${base}/internal/v1/market-stream/acquire`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        connectionId: 'ws-1',
        requestId: 'r1',
        consumer: { consumerType: 'CHART', consumerId: 'conn:ws-1' },
        key,
      }),
    });
    expect(acquireRes.status).toBe(200);
    const acquired: unknown = await acquireRes.json();
    expect(acquired).toMatchObject({ ok: true, providerCreated: true });

    const healthRes = await fetch(`${base}/internal/v1/market-stream/feed-health`);
    expect(healthRes.status).toBe(200);
    const health: unknown = await healthRes.json();
    expect(health).toMatchObject({ actionable: expect.any(Boolean) });

    const providerKey = formatProviderSubscriptionKey(key);
    const refRes = await fetch(
      `${base}/internal/v1/market-stream/provider-ref-count?providerKey=${encodeURIComponent(providerKey)}`,
    );
    const refBody: unknown = await refRes.json();
    expect(refBody).toEqual({ refCount: 1 });

    if (
      typeof acquired !== 'object' ||
      acquired === null ||
      !('lease' in acquired) ||
      typeof acquired.lease !== 'object' ||
      acquired.lease === null ||
      !('leaseId' in acquired.lease) ||
      typeof acquired.lease.leaseId !== 'string'
    ) {
      throw new Error('expected lease id');
    }
    const leaseId = acquired.lease.leaseId;
    const leaseLookup = await fetch(
      `${base}/internal/v1/market-stream/lease/${encodeURIComponent(leaseId)}`,
    );
    const leaseBody: unknown = await leaseLookup.json();
    expect(leaseBody).toMatchObject({ lease: { leaseId } });

    const releaseRes = await fetch(`${base}/internal/v1/market-stream/release`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ leaseId }),
    });
    expect(releaseRes.status).toBe(200);
    const released: unknown = await releaseRes.json();
    expect(released).toMatchObject({ shouldUnsubscribeProvider: true });
  });
});
