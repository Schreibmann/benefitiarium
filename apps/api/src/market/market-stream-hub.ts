import {
  type CandleScheduleFinalizer,
  type CanonicalStreamCandle,
  type ChartLease,
  type ConsumerRef,
  createCandleScheduleFinalizer,
  createFeedHealthMonitor,
  createGapBackfillRunner,
  type FeedHealthMonitor,
  type FeedHealthPolicy,
  type FeedHealthSnapshot,
  formatProviderSubscriptionKey,
  type GapBackfillFetch,
  type GapBackfillRunner,
  isStreamCandleInterval,
  type ProviderSubscriptionKey,
  StreamConnectionManager,
  type StreamConnectionManagerOptions,
  type StreamSubscriptionAck,
  SubscriptionRegistry,
} from '@moex/broker-tinvest';
import { createLiveCandleStreamLog, type LiveCandleStreamLog } from './live-candle-stream-log.js';

export type CandleHandler = (candle: CanonicalStreamCandle) => void;
export type AckHandler = (acks: StreamSubscriptionAck[]) => void;

export type MarketStreamHub = {
  registry: SubscriptionRegistry;
  acquire: (input: {
    connectionId: string;
    requestId: string;
    consumer: ConsumerRef;
    key: ProviderSubscriptionKey;
  }) =>
    | { ok: true; lease: ChartLease; providerCreated: boolean }
    | {
        ok: false;
        reason: 'PROVIDER_LIMIT' | 'DUPLICATE_REQUEST' | 'RATE_LIMITED';
        lease: ChartLease | null;
      };
  release: (leaseId: string) => {
    lease: ChartLease | null;
    providerKey: string | null;
    providerRefCount: number;
    shouldUnsubscribeProvider: boolean;
  };
  releaseAllForConnection: (connectionId: string) => Array<{
    lease: ChartLease;
    providerKey: string;
    shouldUnsubscribeProvider: boolean;
  }>;
  subscribeCandles: (handler: CandleHandler) => () => void;
  subscribeAcks: (handler: AckHandler) => () => void;
  syncDesired: () => Promise<void>;
  providerRefCount: (providerKey: string) => number;
  listLeasesByConsumerType: (consumerType: ConsumerRef['consumerType']) => ChartLease[];
  getFeedHealth: () => FeedHealthSnapshot;
  isFeedActionable: () => boolean;
  shutdown: () => Promise<void>;
};

export type CreateMarketStreamHubInput = {
  client: StreamConnectionManagerOptions['client'];
  streamLog?: LiveCandleStreamLog;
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
  const streamLog =
    input.streamLog ??
    createLiveCandleStreamLog({
      enabled: false,
      logger: {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
        debug: () => undefined,
      },
    });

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

  return {
    registry,
    acquire(acquireInput) {
      return registry.acquire(acquireInput);
    },
    release(leaseId) {
      return registry.release(leaseId);
    },
    releaseAllForConnection(connectionId) {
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
    providerRefCount(providerKey) {
      return registry.providerRefCount(providerKey);
    },
    listLeasesByConsumerType(consumerType) {
      return registry.listActiveLeasesByConsumerType(consumerType);
    },
    getFeedHealth() {
      return feedHealth.evaluate();
    },
    isFeedActionable() {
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
