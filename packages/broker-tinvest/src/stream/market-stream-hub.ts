import {
  type CandleScheduleFinalizer,
  createCandleScheduleFinalizer,
} from './candle-schedule-finalizer.js';
import {
  createFeedHealthMonitor,
  type FeedHealthMonitor,
  type FeedHealthPolicy,
  type FeedHealthSnapshot,
} from './feed-health.js';
import {
  createGapBackfillRunner,
  type GapBackfillFetch,
  type GapBackfillRunner,
} from './gap-backfill.js';
import type { CanonicalStreamCandle } from './map-stream-candle.js';
import { isStreamCandleInterval } from './map-subscription-interval.js';
import {
  formatProviderSubscriptionKey,
  type ProviderSubscriptionKey,
} from './provider-subscription-key.js';
import {
  StreamConnectionManager,
  type StreamConnectionManagerOptions,
  type StreamSubscriptionAck,
} from './stream-connection-manager.js';
import {
  type ChartLease,
  type ConsumerRef,
  type LeaseStatus,
  SubscriptionRegistry,
} from './subscription-registry.js';

export type CandleHandler = (candle: CanonicalStreamCandle) => void;
export type AckHandler = (acks: StreamSubscriptionAck[]) => void;

/** Optional structured stream diagnostics (no credentials). */
export type MarketStreamHubLog = {
  candle: (candle: CanonicalStreamCandle, fields?: { leaseCount?: number }) => void;
  subscriptionAcks: (acks: readonly StreamSubscriptionAck[]) => void;
  clientEvent: (
    message: string,
    fields?: Record<string, string | number | boolean | null | undefined>,
  ) => void;
};

/**
 * Registry surface used by chart gateway + Live (local class or remote HTTP facade).
 * Control ops are async so remote hubs can use durable fetch (no sync child-process IPC).
 */
export type MarketStreamRegistryView = {
  getLease: (leaseId: string) => Promise<ChartLease | null>;
  setLeaseStatus: (leaseId: string, status: LeaseStatus, reason?: string | null) => Promise<void>;
  setProviderStatus: (
    providerKey: string,
    status: LeaseStatus,
    providerSubscriptionId?: string | null,
  ) => Promise<void>;
  listActiveLeasesForProvider: (providerKey: string) => Promise<ChartLease[]>;
};

const noopStreamLog: MarketStreamHubLog = {
  candle: () => undefined,
  subscriptionAcks: () => undefined,
  clientEvent: () => undefined,
};

export type MarketStreamHub = {
  registry: MarketStreamRegistryView;
  acquire: (input: {
    connectionId: string;
    requestId: string;
    consumer: ConsumerRef;
    key: ProviderSubscriptionKey;
  }) => Promise<
    | { ok: true; lease: ChartLease; providerCreated: boolean }
    | {
        ok: false;
        reason: 'PROVIDER_LIMIT' | 'DUPLICATE_REQUEST' | 'RATE_LIMITED';
        lease: ChartLease | null;
      }
  >;
  release: (leaseId: string) => Promise<{
    lease: ChartLease | null;
    providerKey: string | null;
    providerRefCount: number;
    shouldUnsubscribeProvider: boolean;
  }>;
  releaseAllForConnection: (connectionId: string) => Promise<
    Array<{
      lease: ChartLease;
      providerKey: string;
      shouldUnsubscribeProvider: boolean;
    }>
  >;
  subscribeCandles: (handler: CandleHandler) => () => void;
  subscribeAcks: (handler: AckHandler) => () => void;
  syncDesired: () => Promise<void>;
  providerRefCount: (providerKey: string) => Promise<number>;
  listLeasesByConsumerType: (consumerType: ConsumerRef['consumerType']) => Promise<ChartLease[]>;
  getFeedHealth: () => Promise<FeedHealthSnapshot>;
  isFeedActionable: () => Promise<boolean>;
  shutdown: () => Promise<void>;
};

export type CreateMarketStreamHubInput = {
  client: StreamConnectionManagerOptions['client'];
  streamLog?: MarketStreamHubLog;
  registry?: SubscriptionRegistry;
  /** RT-05 schedule finalizer; created by default when omitted. */
  finalizer?: CandleScheduleFinalizer;
  finalizerTickMs?: number;
  /** RT-06 reconnect GetCandles overlap backfill; disabled when omitted. */
  gapBackfillFetch?: GapBackfillFetch;
  gapBackfillRunner?: GapBackfillRunner;
  /** RT-07 feed health; created by default when omitted. */
  feedHealth?: FeedHealthMonitor;
  feedHealthPolicy?: FeedHealthPolicy;
};

/**
 * Single T-Invest stream + subscription registry shared by chart (CHART) and Live (STRATEGY).
 */
export function createMarketStreamHub(input: CreateMarketStreamHubInput): MarketStreamHub {
  const registry = input.registry ?? new SubscriptionRegistry();
  const candleHandlers = new Set<CandleHandler>();
  const ackHandlers = new Set<AckHandler>();
  const finalizer = input.finalizer ?? createCandleScheduleFinalizer();
  const finalizerTickMs = input.finalizerTickMs ?? 500;
  const streamLog = input.streamLog ?? noopStreamLog;

  const gapBackfill: GapBackfillRunner | null =
    input.gapBackfillRunner ??
    (input.gapBackfillFetch !== undefined
      ? createGapBackfillRunner({
          fetchCandles: input.gapBackfillFetch,
          getDesired: () => registry.desiredProviderKeys(),
        })
      : null);

  const feedHealth = input.feedHealth ?? createFeedHealthMonitor(input.feedHealthPolicy ?? {});

  const emitCandle = (candle: CanonicalStreamCandle): void => {
    gapBackfill?.noteCandle(candle);
    feedHealth.noteCandle(candle);
    feedHealth.onLastMessageAt(candle.receivedAt);
    if (isStreamCandleInterval(candle.interval)) {
      const providerKey = formatProviderSubscriptionKey({
        instrumentUid: candle.instrumentUid,
        interval: candle.interval,
        candleSource: 'EXCHANGE',
        waitingClose: candle.waitingClose,
      });
      streamLog.candle(candle, {
        leaseCount: registry.listActiveLeasesForProvider(providerKey).length,
      });
    }
    for (const handler of candleHandlers) {
      handler(candle);
    }
  };

  const streamManager = new StreamConnectionManager({
    client: input.client,
    handlers: {
      onCandle: (candle) => {
        emitCandle(finalizer.observe(candle));
      },
      onSubscriptionAck: (acks) => {
        streamLog.subscriptionAcks(acks);
        for (const handler of ackHandlers) {
          handler(acks);
        }
      },
      onStateChange: (state) => {
        feedHealth.onConnectionState(state);
        feedHealth.onLastMessageAt(streamManager.getLastMessageAt());
        if (gapBackfill === null) {
          return;
        }
        gapBackfill.onConnectionState(state);
        void gapBackfill.runIfNeeded().then((candles) => {
          if (candles.length === 0) {
            return;
          }
          streamLog.clientEvent('gap backfill emitted', { count: candles.length });
          for (const candle of candles) {
            emitCandle(finalizer.observe(candle));
          }
        });
      },
    },
  });

  const tickTimer = setInterval(() => {
    for (const candle of finalizer.tick()) {
      emitCandle(candle);
    }
  }, finalizerTickMs);
  if (typeof tickTimer.unref === 'function') {
    tickTimer.unref();
  }

  const syncDesired = async (): Promise<void> => {
    const desired = registry.desiredProviderKeys();
    streamLog.clientEvent('live candle stream sync desired', {
      desiredCount: desired.length,
      chartLeases: registry.listActiveLeasesByConsumerType('CHART').length,
      strategyLeases: registry.listActiveLeasesByConsumerType('STRATEGY').length,
    });
    await streamManager.syncDesiredSubscriptions(desired);
  };

  const registryView: MarketStreamRegistryView = {
    async getLease(leaseId) {
      return registry.getLease(leaseId);
    },
    async setLeaseStatus(leaseId, status, reason = null) {
      registry.setLeaseStatus(leaseId, status, reason);
    },
    async setProviderStatus(providerKey, status, providerSubscriptionId = null) {
      registry.setProviderStatus(providerKey, status, providerSubscriptionId);
    },
    async listActiveLeasesForProvider(providerKey) {
      return registry.listActiveLeasesForProvider(providerKey);
    },
  };

  return {
    registry: registryView,
    async acquire(acquireInput) {
      return registry.acquire(acquireInput);
    },
    async release(leaseId) {
      return registry.release(leaseId);
    },
    async releaseAllForConnection(connectionId) {
      return registry.releaseAllForConnection(connectionId);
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
    syncDesired,
    async providerRefCount(providerKey) {
      return registry.providerRefCount(providerKey);
    },
    async listLeasesByConsumerType(consumerType) {
      return registry.listActiveLeasesByConsumerType(consumerType);
    },
    async getFeedHealth() {
      return feedHealth.evaluate();
    },
    async isFeedActionable() {
      return feedHealth.isActionable();
    },
    async shutdown() {
      clearInterval(tickTimer);
      candleHandlers.clear();
      ackHandlers.clear();
      await streamManager.shutdown();
    },
  };
}
