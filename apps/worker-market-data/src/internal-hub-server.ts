import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import {
  type ChartLease,
  type ConsumerRef,
  type ConsumerType,
  isStreamCandleInterval,
  type LeaseStatus,
  type MarketStreamHub,
  type ProviderSubscriptionKey,
} from '@moex/broker-tinvest';
import { type HubSseEvent, INTERNAL_HUB_PREFIX } from './internal-hub-protocol.js';

export type InternalHubServer = {
  server: Server;
  listen: (port: number, host?: string) => Promise<void>;
  close: () => Promise<void>;
};

type JsonBody = Record<string, unknown>;

function readJson(req: IncomingMessage): Promise<JsonBody> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          reject(new Error('expected JSON object'));
          return;
        }
        const body: JsonBody = {};
        for (const [key, value] of Object.entries(parsed)) {
          body[key] = value;
        }
        resolve(body);
      } catch (error: unknown) {
        reject(error instanceof Error ? error : new Error('invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

function parseConsumerType(value: unknown): ConsumerType | null {
  if (value === 'CHART' || value === 'STRATEGY' || value === 'ALERT' || value === 'SYSTEM') {
    return value;
  }
  return null;
}

function parseProviderKey(value: unknown): ProviderSubscriptionKey | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  if (
    !('instrumentUid' in value) ||
    !('interval' in value) ||
    !('candleSource' in value) ||
    !('waitingClose' in value)
  ) {
    return null;
  }
  const instrumentUid = value.instrumentUid;
  const interval = value.interval;
  const candleSource = value.candleSource;
  const waitingClose = value.waitingClose;
  if (
    typeof instrumentUid !== 'string' ||
    typeof interval !== 'string' ||
    !isStreamCandleInterval(interval) ||
    candleSource !== 'EXCHANGE' ||
    typeof waitingClose !== 'boolean'
  ) {
    return null;
  }
  return {
    instrumentUid,
    interval,
    candleSource,
    waitingClose,
  };
}

function parseConsumerRef(value: unknown): ConsumerRef | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  if (!('consumerType' in value) || !('consumerId' in value)) {
    return null;
  }
  const consumerType = parseConsumerType(value.consumerType);
  const consumerId = value.consumerId;
  if (consumerType === null || typeof consumerId !== 'string') {
    return null;
  }
  return { consumerType, consumerId };
}

function parseLeaseStatus(value: unknown): LeaseStatus | null {
  if (
    value === 'PENDING' ||
    value === 'SUBSCRIBING' ||
    value === 'ACTIVE' ||
    value === 'DEGRADED' ||
    value === 'REJECTED' ||
    value === 'INACTIVE'
  ) {
    return value;
  }
  return null;
}

/**
 * Host MarketStreamHub control plane for API fan-out (leases + candle/ack SSE).
 */
export function createInternalHubServer(hub: MarketStreamHub): InternalHubServer {
  const sseClients = new Set<ServerResponse>();

  const broadcast = (event: HubSseEvent): void => {
    const payload = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
    for (const client of sseClients) {
      client.write(payload);
    }
  };

  hub.subscribeCandles((candle) => {
    broadcast({ type: 'candle', candle });
  });
  hub.subscribeAcks((acks) => {
    broadcast({ type: 'ack', acks });
  });

  const server = createServer((req, res) => {
    void handleRequest(req, res);
  });

  async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = req.method ?? 'GET';
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const path = url.pathname;

    if (method === 'GET' && path === `${INTERNAL_HUB_PREFIX}/health`) {
      sendJson(res, 200, {
        ok: true,
        feed: await hub.getFeedHealth(),
        actionable: await hub.isFeedActionable(),
      });
      return;
    }

    if (method === 'GET' && path === `${INTERNAL_HUB_PREFIX}/events`) {
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      });
      res.write(': connected\n\n');
      sseClients.add(res);
      req.on('close', () => {
        sseClients.delete(res);
      });
      return;
    }

    if (method === 'POST' && path === `${INTERNAL_HUB_PREFIX}/acquire`) {
      const body = await readJson(req);
      const connectionId = body.connectionId;
      const requestId = body.requestId;
      const consumer = parseConsumerRef(body.consumer);
      const key = parseProviderKey(body.key);
      if (
        typeof connectionId !== 'string' ||
        typeof requestId !== 'string' ||
        consumer === null ||
        key === null
      ) {
        sendJson(res, 400, { error: 'INVALID_ACQUIRE' });
        return;
      }
      sendJson(
        res,
        200,
        await hub.acquire({
          connectionId,
          requestId,
          consumer,
          key,
        }),
      );
      return;
    }

    if (method === 'POST' && path === `${INTERNAL_HUB_PREFIX}/release`) {
      const body = await readJson(req);
      const leaseId = body.leaseId;
      if (typeof leaseId !== 'string') {
        sendJson(res, 400, { error: 'INVALID_RELEASE' });
        return;
      }
      sendJson(res, 200, await hub.release(leaseId));
      return;
    }

    if (method === 'POST' && path === `${INTERNAL_HUB_PREFIX}/release-connection`) {
      const body = await readJson(req);
      const connectionId = body.connectionId;
      if (typeof connectionId !== 'string') {
        sendJson(res, 400, { error: 'INVALID_RELEASE_CONNECTION' });
        return;
      }
      sendJson(res, 200, { released: await hub.releaseAllForConnection(connectionId) });
      return;
    }

    if (method === 'POST' && path === `${INTERNAL_HUB_PREFIX}/sync-desired`) {
      await hub.syncDesired();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (method === 'GET' && path === `${INTERNAL_HUB_PREFIX}/feed-health`) {
      sendJson(res, 200, {
        health: await hub.getFeedHealth(),
        actionable: await hub.isFeedActionable(),
      });
      return;
    }

    if (method === 'GET' && path === `${INTERNAL_HUB_PREFIX}/leases`) {
      const consumerType = url.searchParams.get('consumerType');
      if (consumerType !== 'CHART' && consumerType !== 'STRATEGY') {
        sendJson(res, 400, { error: 'INVALID_CONSUMER_TYPE' });
        return;
      }
      sendJson(res, 200, { leases: await hub.listLeasesByConsumerType(consumerType) });
      return;
    }

    if (method === 'GET' && path.startsWith(`${INTERNAL_HUB_PREFIX}/lease/`)) {
      const leaseId = decodeURIComponent(path.slice(`${INTERNAL_HUB_PREFIX}/lease/`.length));
      const lease: ChartLease | null = await hub.registry.getLease(leaseId);
      sendJson(res, 200, { lease });
      return;
    }

    if (
      method === 'POST' &&
      path.startsWith(`${INTERNAL_HUB_PREFIX}/lease/`) &&
      path.endsWith('/status')
    ) {
      const leaseId = decodeURIComponent(
        path.slice(`${INTERNAL_HUB_PREFIX}/lease/`.length, -'/status'.length),
      );
      const body = await readJson(req);
      const status = parseLeaseStatus(body.status);
      if (status === null) {
        sendJson(res, 400, { error: 'INVALID_LEASE_STATUS' });
        return;
      }
      const reason = typeof body.reason === 'string' || body.reason === null ? body.reason : null;
      await hub.registry.setLeaseStatus(leaseId, status, reason);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (method === 'GET' && path === `${INTERNAL_HUB_PREFIX}/leases-for-provider`) {
      const providerKey = url.searchParams.get('providerKey');
      if (providerKey === null || providerKey.length === 0) {
        sendJson(res, 400, { error: 'INVALID_PROVIDER_KEY' });
        return;
      }
      sendJson(res, 200, {
        leases: await hub.registry.listActiveLeasesForProvider(providerKey),
      });
      return;
    }

    if (method === 'POST' && path === `${INTERNAL_HUB_PREFIX}/provider-status`) {
      const body = await readJson(req);
      const providerKey = body.providerKey;
      const status = parseLeaseStatus(body.status);
      if (typeof providerKey !== 'string' || status === null) {
        sendJson(res, 400, { error: 'INVALID_PROVIDER_STATUS' });
        return;
      }
      const providerSubscriptionId =
        typeof body.providerSubscriptionId === 'string' || body.providerSubscriptionId === null
          ? body.providerSubscriptionId
          : null;
      await hub.registry.setProviderStatus(providerKey, status, providerSubscriptionId);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (method === 'GET' && path === `${INTERNAL_HUB_PREFIX}/provider-ref-count`) {
      const providerKey = url.searchParams.get('providerKey');
      if (providerKey === null || providerKey.length === 0) {
        sendJson(res, 400, { error: 'INVALID_PROVIDER_KEY' });
        return;
      }
      sendJson(res, 200, { refCount: await hub.providerRefCount(providerKey) });
      return;
    }

    sendJson(res, 404, { error: 'NOT_FOUND' });
  }

  return {
    server,
    listen(port, host = '127.0.0.1') {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.off('error', reject);
          resolve();
        });
      });
    },
    close() {
      for (const client of sseClients) {
        client.end();
      }
      sseClients.clear();
      return new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      });
    },
  };
}
