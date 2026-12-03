/**
 * Internal HTTP/SSE contract between API/Live clients and worker-market-data stream host.
 * Not a public API — localhost / private network only.
 */

export const INTERNAL_HUB_PREFIX = '/internal/v1/market-stream';

export type HubSseCandleEvent = {
  type: 'candle';
  candle: unknown;
};

export type HubSseAckEvent = {
  type: 'ack';
  acks: unknown;
};

export type HubSseEvent = HubSseCandleEvent | HubSseAckEvent;
