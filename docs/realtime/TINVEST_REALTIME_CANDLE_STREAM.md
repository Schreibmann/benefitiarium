# T-Invest Realtime Candle Stream — Implementation Guide

**Project:** Benefitiarium

**Document version:** 1.3

**Doc alignment date:** 10 November 2026

**Purpose:** technical guide for Cursor / AI coding agents on connecting, managing, and operating T-Invest API realtime candle subscriptions for analytics, charts, and trading signals; includes user Start/Stop live stream on the instrument page.

> v1.3 clarifies the realtime `Candle` contract vs historical `HistoricCandle`: `is_complete` exists on `GetCandles` history but is not documented on stream `Candle`. Do not infer realtime bar finality from a non-existent field. Limits: 32 quote stream connections, 300 subscriptions per stream, 100 subscription requests/minute.
>
> This document supplements `Benefitiarium — Technical Backlog v1.2`. It does not replace it or rename task IDs. Main implementation: EPIC E4 `BL-040`–`BL-045`; SDK/contract verification: `BL-013`/`BL-014`.

---

## 0. Brief architecture decision

### One subscription per selected instrument

MVP UX: realtime candles **for one instrument on the instrument page**. One `market.subscribe` carries exactly one internal `instrumentId` and one `interval`. Backend resolves to T-Invest `instrument_uid` and subscribes that pair. The client must not send arbitrary ticker or FIGI to the broker API.

This is not one T-Invest stream per ticker. Distinguish two broker limits:

- **up to 32 active quote stream connections**;
- **up to 300 simultaneous subscriptions on one quote stream** (candles + orderbook + anonymized trades).

Also up to 100 subscribe requests per minute. 300 is not the connection count. One chart (one instrument + one interval) consumes one provider subscription on a shared stream. Timeframe changes release the old lease and create a new one. Tabs/users with the same `instrument_uid + interval` share one provider subscription via reference counting.

Official sources: [T-Invest API limits](https://developer.tbank.ru/invest/intro/intro/limits), [MarketDataStream](https://developer.tbank.ru/invest/services/quotes/marketdata).

Use **T-Invest `MarketDataStreamService.MarketDataStream` — bidirectional gRPC stream** via server `@ttech-pub/invest-sdk-node`.

Stream is hosted only on backend in `apps/worker-market-data`. The browser never connects to the broker or receives a T-Invest token. User Start/Stop on the instrument page; frontend sends internal WebSocket commands. Backend registers ephemeral `CHART` demand; `SubscriptionRegistry` toggles provider subscriptions with ref counting. Frontend receives only normalized internal WebSocket events.

Recommended pipeline:

```mermaid
flowchart LR
  A[T-Invest MarketDataStream] --> B[MarketDataStreamManager]
  B --> C[SubscriptionRegistry]
  B --> D[Provider Event Mapper]
  D --> E[Realtime Event Queue]
  E --> F[Candle Upsert / Materializer]
  E --> G[Intrabar Analytics]
  F --> H[Finalized / Close-waited Candle Event]
  H --> I[Strategy Worker]
  G --> I
  F --> J[PostgreSQL candles]
  I --> K[Signal Store]
  I --> L[Execution Proposal]
  F --> M[Internal WebSocket Gateway]
  M --> N[React UI / TanStack Charts]
```

**Do not open a separate stream per instrument or chart.** MVP: one ticker + timeframe per page, shared provider connection on the worker. Consumer demands aggregate in the connection manager; one client request must not subscribe the whole watchlist.

### 0.0.1. Live Mode vs chart realtime

**Live Mode** is the independent backend `LiveRuntime` (STRATEGY leases over `favorites`), start/stop via API/UI, 24/7 analysis and signal publish (Telegram stub). **Chart realtime** is CHART leases for candle display only. Both consumers share one `MarketStreamHub` / `SubscriptionRegistry` (ADR-011). Opening the chart does not start Live; stopping Live does not drop the chart subscription.

### 0.1. Primary uses of the candle stream

The stream is used for:

1. update the current candle on the chart;
2. compute indicators and analytic features in near real time;
3. detect conditions inside a still-forming bar — only if the strategy explicitly supports intrabar mode;
4. record a closed bar for calculations that must run strictly once per bar;
5. forward normalized market events to Strategy Worker;
6. recover missing bars after connection loss;
7. on-demand realtime candles on the instrument page after the user clicks **Start realtime**.

Candle stream is aggregated OHLCV, not every tick. For tick/scalping logic use `subscribeTradesRequest`, `subscribeLastPriceRequest`, and/or order book separately.

---

### 0.1.1. Stream `Candle` vs `HistoricCandle` / stream Candle HistoricCandle

Do not copy `is_complete` from `HistoricCandle` into realtime stream DTOs. Per current T-Invest schema:

- `MarketDataResponse.candle` carries stream `Candle` with OHLCV, time, instrument identifiers, and source;
- `GetCandlesResponse.candles[]` carries `HistoricCandle` with documented `is_complete`.

These are different API messages. Code reading `streamCandle.isComplete` is an integration defect. RT-01: contract test on a serialized real response plus a type-level test for the pinned generated SDK shape.

## 1. T-Invest API contract

### 1.1. Method and transport

Method:

```text
MarketDataStreamService/MarketDataStream
```

Type: **bidirectional streaming**. The client sends subscription control messages and receives subscription results and market events on the same stream connection.

Production REST/gRPC gateway per documentation:

```text
https://invest-public-api.tbank.ru/rest/tinkoff.public.invest.api.contract.v1.MarketDataStreamService/MarketDataStream
```

The SDK must configure transport, TLS, metadata, and auth. Do not hand-roll transport unless required for fallback.

For Node.js use the server packages:

```bash
pnpm add @ttech-pub/invest-sdk-node @ttech-pub/invest-core @ttech-pub/grpc-node-client
```

Pin `@ttech-pub/*` versions in `pnpm-lock.yaml`. Do not mix arbitrary SDK/core/grpc versions. Verify peer dependencies and Node runtime from the pinned README before implementation.

### 1.2. Why `MarketDataStream`, not `MarketDataServerSideStream` / `MarketDataStream`, `MarketDataServerSideStream`

- `MarketDataStream` is the primary bidirectional stream. It fits a server Node.js worker that manages subscriptions for the application lifetime.
- `MarketDataServerSideStream` is server-side streaming, mainly useful for browser clients via gRPC-Web, which does not support bidirectional streaming the same way.
- In our architecture the broker stream lives on the backend; the frontend receives events via the internal WebSocket API.

Do not open a broker stream from `apps/web`.

### 1.3. Authorization

Use Bearer T-Invest API token. Store only in backend secret storage / environment secrets.

Example env names:

```dotenv
TINVEST_ENV=production
TINVEST_API_TOKEN=***
TINVEST_API_URL=https://invest-public-api.tbank.ru
```

Requirements:

- do not store plaintext token in DB;
- do not pass token via frontend DTO, URL, query string, or WebSocket;
- do not log `Authorization`, secret metadata, or full SDK config objects;
- keep Sandbox and Production credentials/configuration separate;
- worker must validate environment at startup and forbid implicit endpoint switching.

### 1.4. Instrument identifier

Pass `instrument_id` in each `CandleInstrument`.

Supported forms:

- `instrument_uid` — preferred for the platform;
- `figi` — deprecated; do not use for new integrations;
- `ticker + '_' + class_code` — allowed alternative, e.g. `SiZ6_SPBFUT`, only when unambiguously mapped to an internal instrument.

Use internal UUID `instrument_id` in domain/DB. T-Invest adapter maps `instrument_uid`, ticker, class_code. Do not use ticker alone: futures series differ by expiry and remain distinct instruments.

---

## 2. Supported intervals

Documented `SubscriptionInterval` values:

| SDK/API value                           | Interval | Recommended use                          |
| --------------------------------------- | -------: | ---------------------------------------- |
| `SUBSCRIPTION_INTERVAL_ONE_MINUTE`      |       1m | Primary fast feed for intraday analytics |
| `SUBSCRIPTION_INTERVAL_2_MIN`           |       2m | Short-horizon strategies                 |
| `SUBSCRIPTION_INTERVAL_3_MIN`           |       3m | Short-horizon strategies                 |
| `SUBSCRIPTION_INTERVAL_FIVE_MINUTES`    |       5m | Primary intraday timeframe               |
| `SUBSCRIPTION_INTERVAL_10_MIN`          |      10m | Intraday                                 |
| `SUBSCRIPTION_INTERVAL_FIFTEEN_MINUTES` |      15m | Intraday / swing context                 |
| `SUBSCRIPTION_INTERVAL_30_MIN`          |      30m | Senior intraday timeframe                |
| `SUBSCRIPTION_INTERVAL_ONE_HOUR`        |       1h | Primary senior timeframe                 |
| `SUBSCRIPTION_INTERVAL_2_HOUR`          |       2h | Senior timeframe                         |
| `SUBSCRIPTION_INTERVAL_4_HOUR`          |       4h | Senior timeframe                         |
| `SUBSCRIPTION_INTERVAL_ONE_DAY`         |       1d | Daily context                            |
| `SUBSCRIPTION_INTERVAL_WEEK`            |       1w | Weekly context                           |
| `SUBSCRIPTION_INTERVAL_MONTH`           |       1M | Monthly context                          |

Do not use `SUBSCRIPTION_INTERVAL_UNSPECIFIED`.

**2h and 4h:** bar boundaries in the stream anchor at `00:00 UTC`. Reflect this in normalization and UI; do not anchor from server/browser local timezone.

Recommended MVP realtime set:

- fast-signal instruments: `1m` and `5m`;
- `1h` as senior context only if the strategy uses it;
- enable `15m`, `30m`, `2h`, `4h`, `1d` only via explicit strategy or user subscription config, not automatically per instrument.

Load history via `GetCandles` / historical importer (BL-031); do not expect the stream to backfill history. The stream is live continuation.

---

## 3. Candle subscription

### 3.1. Request structure

Send `subscribeCandlesRequest` to change candle subscription state with these fields:

| Field                | Purpose                                                              |
| -------------------- | -------------------------------------------------------------------- |
| `subscriptionAction` | `SUBSCRIPTION_ACTION_SUBSCRIBE` or `SUBSCRIPTION_ACTION_UNSUBSCRIBE` |
| `instruments`        | List of instruments and intervals                                    |
| `waitingClose`       | Wait for interval close before emitting the candle                   |
| `candleSourceType`   | Candle source                                                        |

Each `instruments` element contains:

```ts
{
  instrumentId: string;
  interval: SubscriptionInterval;
}
```

Do not set deprecated `figi` when `instrumentId` is known.

### 3.2. `waitingClose` parameter

`waitingClose` sets candle delivery mode on the subscription request:

| Value   | Contract behavior                                                                                                        | Use                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `false` | Receive candle updates in realtime as the bar forms; a closing/correcting message may still arrive after the period ends | Live chart, intrabar analytics                                |
| `true`  | Wait for the interval to close before sending the candle                                                                 | Close-based analytics when broker-side close wait is required |

**Critical contract note:** stream `Candle` docs omit `is_complete`. `HistoricCandle` from unary `GetCandles` has it. Do not use `if (streamCandle.isComplete)` or assume the field on stream payload.

Recommendations:

- for a chart with a changing current bar use `waitingClose: false`;
- for a separate feed that emits bars only after interval close use `waitingClose: true`;
- if one consumer needs both intrabar updates and a close-only feed, those are two subscription configurations. Before using both at once, confirm on the SDK contract spike whether the API allows resubscribing to the same `instrument_uid + interval` with different `waitingClose`; count each toward the subscription limit;
- do not treat `waitingClose: true` as immutability: docs warn about late correcting candles after the period ends. Upsert every message by interval start time; treat changes to an already stored bar as revision/correction;
- for `waitingClose: false` the application defines bar lifecycle: `UPDATING`, then `FINALIZED_BY_SCHEDULE` after the interval boundary and grace period; a late update sets `CORRECTED` and triggers controlled re-evaluation.

For automated close-based signals prefer a separate `waitingClose: true` subscription or a server finalizer with trading calendar, interval time, and grace period. Configure per consumer/strategy; do not infer from a non-existent stream field.

### 3.3. Candle source `candleSourceType`

The API selects candle source. For MOEX data strategies default to **exchange candles** (`CANDLE_SOURCE_EXCHANGE`).

Do not mix without an explicit policy:

- exchange data;
- dealer data, including weekend trading when available for the instrument.

Contract docs use different names for the weekend source (`CANDLE_SOURCE_DEALER_WEEKEND` in some protobuf/SDK descriptions and `CANDLE_SOURCE_INCLUDE_WEEKEND` in the current REST view). Therefore:

1. verify the actual enum in the pinned `@ttech-pub/grpc-node-client`;
2. use the enum constant from the installed package, not a magic number;
3. preserve original `candle_source_type` in the canonical event;
4. lock mapping with a dedicated contract test;
5. for MOEX-only data use `CANDLE_SOURCE_EXCHANGE`.

`CANDLE_SOURCE_UNSPECIFIED` is documented as all sources. For production strategies do not leave it as an implicit default when exchange-only purity matters.

### 3.4. Subscription response

A subscribe command yields `subscribeCandlesResponse` containing:

- `trackingId` — request ID;
- `candlesSubscriptions[]` — per-subscription statuses.

Each `CandleSubscription` includes, among others:

- `subscriptionStatus`;
- `instrumentUid` / ticker / classCode;
- `interval`;
- `waitingClose`;
- `subscriptionId`;
- `streamId`;
- `subscriptionAction`;
- `candleSourceType`.

A subscription is active only when `SUBSCRIPTION_STATUS_SUCCESS`. A successful `sdk.send()` without exception does not mean every element subscribed successfully.

Handle statuses:

| Status                           | Application behavior                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| `SUCCESS`                        | Persist confirmed active subscription                                                   |
| `INSTRUMENT_NOT_FOUND`           | Reject that instrument; verify UID/class code                                           |
| `SUBSCRIPTION_ACTION_IS_INVALID` | Client/contract error; do not auto-retry                                                |
| `INTERVAL_IS_INVALID`            | Fix interval configuration                                                              |
| `LIMIT_IS_EXCEEDED`              | Rebalance subscriptions across stream connections within limits; avoid reconnect storms |
| `INTERNAL_ERROR`                 | Limited retry with backoff; log correlation/tracking ID                                 |
| `TOO_MANY_REQUESTS`              | Apply rate limit and defer retry                                                        |
| `SUBSCRIPTION_NOT_FOUND`         | On unsubscribe verify local registry and actual subscriptions                           |
| `SOURCE_IS_INVALID`              | Verify generated enum and source mapping                                                |

Map statuses to an internal enum; do not expose SDK enums into the domain layer.

---

## 4. Node.js / TypeScript SDK connection

Covers `@ttech-pub/invest-sdk-node` selection, bidirectional stream lifecycle (request sink + response consumer), raw subscribe shape, and non-blocking Observable handling.

### 4.1. SDK verification

Use `@ttech-pub/invest-sdk-node` for this project, not legacy `@tinkoff/invest-js`.

In the official JS/TS SDK line:

- `invest-sdk-node` — server SDK;
- `invest-core` — shared domain foundation, Decimal and errors;
- `grpc-node-client` — low-level Node gRPC client and generated API types;
- stream commands return RxJS Observable.

The SDK repo ships separate Node and Web packages. Do not copy Web SDK command/Observable examples into the Node worker automatically: verify the command/export and bidirectional send support exist in the pinned `invest-sdk-node`/`grpc-node-client`. For Node runtime use only the confirmed server client and generated types from the chosen Node package.

### 4.2. Bidirectional stream connection and lifecycle / lifecycle bidirectional stream

`MarketDataStream` is bidirectional RPC: the client sends subscribe/unsubscribe on an open stream and receives acknowledgements and market events on the same stream. One active stream manager needs two independent directions:

1. **request sink** — serially sends `MarketDataRequest` (subscribe, unsubscribe, `GetMySubscriptions`, ping settings);
2. **response consumer** — continuously reads `MarketDataResponse` and routes `subscribeCandlesResponse`, `candle`, `ping`, and other message types.

Do not treat each UI click as a new RPC connection. Do not open a new `MarketDataStream` per ticker, user, or tab.

Use server `@ttech-pub/invest-sdk-node` and/or `@ttech-pub/grpc-node-client`. **Export names, bidi open pattern, and method signatures are not established by package name alone:** confirm them against the pinned `pnpm-lock.yaml`. SDK contract spike is mandatory before the production adapter.

Recommended internal abstraction (not a literal T-Invest SDK signature):

```ts
interface TInvestMarketDataStream {
  connect(): Promise<void>;
  send(request: MarketDataRequest): Promise<void>;
  readonly responses: AsyncIterable<MarketDataResponse>;
  close(): Promise<void>;
}
```

The adapter must guarantee:

- exactly one reader loop per stream;
- serialized send of control messages;
- bounded backpressure between response reader and handlers;
- reader and request sink teardown on shutdown;
- one reconnect coordinator per stream;
- correlate subscribe responses by `trackingId`; active provider state by instrument, interval, source, and `waitingClose`.

If the high-level SDK exposes only Observable, verify how this version sends **subsequent** messages on an already open bidirectional stream. If the high-level command supports only the initial request, use the low-level generated gRPC client from `@ttech-pub/grpc-node-client`. Do not open a new command/connection for every subscribe/unsubscribe without checking limits and SDK behavior.

Smoke test: one candle subscription for one `instrument_uid` and one interval; wait for `subscribeCandlesResponse`; assert `subscriptionStatus === SUCCESS`; receive `candle` events; unsubscribe on the same stream and confirm status.

Do not use legacy `@tinkoff/invest-js`. Do not hard-code unknown SDK enum numeric values.

### 4.3. Raw request shape

Logical contract (protobuf field names are `snake_case`; JS SDK typically uses `camelCase`):

```json
{
  "subscribeCandlesRequest": {
    "subscriptionAction": "SUBSCRIPTION_ACTION_SUBSCRIBE",
    "instruments": [
      {
        "instrumentId": "INSTRUMENT_UID",
        "interval": "SUBSCRIPTION_INTERVAL_ONE_MINUTE"
      }
    ],
    "waitingClose": false,
    "candleSourceType": "CANDLE_SOURCE_EXCHANGE"
  }
}
```

This fragment documents request shape only. In production TypeScript use generated types/enums from the agreed SDK; do not hand-serialize JSON or plug numeric enums manually.

### 4.4. Observable handling

Handler requirements:

- subscribe once to the stream lifecycle;
- do not block the `next` callback with DB work, indicator computation, or network calls;
- enqueue normalized events in a bounded queue;
- cap queue size and expose a backlog metric;
- on queue overflow set feed to `DEGRADED`, alert, and run recovery/backfill; never drop events silently;
- call `unsubscribe()` correctly on graceful shutdown;
- on `error` or `complete` follow a single reconnect flow; do not create parallel duplicate subscriptions.

---

## 5. Candle format and canonical model

Normalize provider `Candle` to `CanonicalCandle`, Decimal prices, safe int64 volume, upsert key including `candle_source`, `deliveryMode`/`barState` without stream `is_complete`.

### 5.1. Do not mix stream `Candle` and `HistoricCandle`

The official schema distinguishes:

- `MarketDataResponse.candle` — `MarketDataStream` stream message;
- `GetCandlesResponse.candles[]` — array of historical `HistoricCandle`.

#### Stream `Candle` fields

| Field                          | Type / value           | Handling                                            |
| ------------------------------ | ---------------------- | --------------------------------------------------- |
| `figi`                         | string, legacy ID      | Do not use as primary ID                            |
| `instrument_uid`               | string                 | Map to internal instrument ID                       |
| `ticker`                       | string                 | Diagnostics / display                               |
| `class_code`                   | string                 | Required metadata for ambiguous tickers and futures |
| `interval`                     | `SubscriptionInterval` | Map to internal interval                            |
| `open`, `high`, `low`, `close` | `Quotation`            | Decimal string / Decimal                            |
| `volume`                       | `int64`                | Volume in lots; safe bigint/string representation   |
| `time`                         | `Timestamp`            | Interval start in UTC                               |
| `last_trade_ts`                | `Timestamp`            | Last trade time in the candle, UTC                  |
| `volume_buy`                   | `int64`                | Buy volume when present                             |
| `volume_sell`                  | `int64`                | Sell volume when present                            |
| `candle_source_type`           | enum                   | Preserve source                                     |

Documented stream `Candle` schema has **no `is_complete`**. Do not add it to raw provider DTOs or expect it from the SDK.

#### `HistoricCandle` fields from `GetCandles`

`HistoricCandle` includes OHLC, `volume`, `time`, `candle_source_type`, `volume_buy`, `volume_sell`, and `is_complete`. That field describes completeness of a historical bar from the unary method. You may store it as `historicalProviderIsComplete` but must not confuse it with a realtime stream event field.

To decide whether the current stream bar is complete, use `waitingClose` and/or the internal candle finalizer in section 6.

### 5.2. Quotation and financial precision

Do not convert financial prices to JS `number` for storage, comparison, or calculation.

Normalize `Quotation` to decimal string/Decimal:

```ts
interface PriceValue {
  value: string; // decimal string, no binary float
  currency?: string;
  unit: 'instrument_price' | 'points';
}
```

For futures T-Invest quotes prices in points. Monetary price change uses contract spec including `min_price_increment` and `min_price_increment_amount`. Do not multiply futures candle price by lot size as for equities.

`volume` on Candle is in lots. If the module needs contracts, convert via the current versioned instrument spec and store original provider volume separately.

Do not assume every `int64` fits in JS `number`. Use bigint/string representation compatible with the chosen SDK.

### 5.3. Canonical candle

Proposed internal contract:

```ts
export type CandleInterval =
  | '1m'
  | '2m'
  | '3m'
  | '5m'
  | '10m'
  | '15m'
  | '30m'
  | '1h'
  | '2h'
  | '4h'
  | '1d'
  | '1w'
  | '1M';

export interface CanonicalCandle {
  instrumentId: string; // internal UUID
  provider: 't-invest';
  providerInstrumentId: string; // instrument_uid
  interval: CandleInterval;
  timeStart: string; // ISO UTC start of interval
  open: string;
  high: string;
  low: string;
  close: string;
  volumeLots: string;
  volumeBuyLots?: string;
  volumeSellLots?: string;
  lastTradeAt?: string; // ISO UTC
  deliveryMode: 'LIVE_UPDATES' | 'WAITING_CLOSE';
  barState: 'UPDATING' | 'CLOSE_EMITTED' | 'FINALIZED_BY_SCHEDULE' | 'CORRECTED' | 'UNKNOWN';
  historicalProviderIsComplete?: boolean; // only populated from GetCandles HistoricCandle
  candleSource: 'EXCHANGE' | 'WEEKEND_INCLUDED' | 'UNSPECIFIED';
  receivedAt: string; // ISO UTC, generated locally
  revision: number;
  eventHash: string;
}
```

If `packages/domain` already has `Candle`, extend that model. Do not introduce a parallel type with incompatible meaning.

### 5.4. Key and upsert

Logical candle key:

```text
(instrument_id, provider, interval, time_start, candle_source)
```

If `candles` lacks `candle_source`, add it to the unique key via migration. Otherwise exchange and weekend-inclusive bars may overwrite each other.

Recommended semantics:

- each stream message updates the current candle version by key;
- `revision` increments on actual OHLCV/source/bar lifecycle change;
- identical payload replay does not create a new business version;
- persist `received_at`, `last_trade_ts`, `provider`, source, `delivery_mode`, and derived `bar_state`;
- `historical_provider_is_complete` is set only from `GetCandles` `HistoricCandle`; for stream `Candle` leave `NULL`;
- do not ignore late correction of a finalized bar.

For correction audit you may keep an append-only `candle_revisions`/raw event log. Without a separate table, keep the current candle and minimal last-revision metadata; do not lose the correction fact in observability/audit.

---

## 6. Open, closed, and correcting candles

`waitingClose=false` live snapshots with local finalizer; `waitingClose=true` close-waited delivery; domain events `updated`/`close_emitted`/`finalized`/`corrected`.

### 6.1. What the stream delivers

T-Invest documents that bidirectional stream candles are built from the anonymized trade feed and are sent at most about once per 100 ms per subscription, plus messages at period end. Late trades after the interval boundary can produce additional correcting candles.

Stream messages carry OHLCV and timestamps but stream `Candle` has no `is_complete`. The backend must treat payload as another bar snapshot/revision, not a trustworthy provider `complete` boolean.

### 6.2. `waitingClose: false` mode — live snapshots / `waitingClose: false` — live snapshots

For the chart:

1. accept stream Candle;
2. compute canonical key `(instrumentId, interval, timeStart, candleSource)`;
3. upsert the same bar; do not append a new point on every update;
4. set `barState=UPDATING` while the bar is inside the interval;
5. on UTC boundary, trading calendar, and configurable grace period move the bar to `FINALIZED_BY_SCHEDULE`;
6. if a late event changes a finalized bar, bump revision, set `barState=CORRECTED`, and emit correction event;
7. never drop corrections only because the bar was previously marked closed.

The local finalizer must consider not only timeframe length but instrument/section schedule, evening and day sessions, weekends and holidays. For 2h/4h, docs anchor boundaries at `00:00 UTC`. Do not create zero candles when there were no trades in the interval.

### 6.3. `waitingClose: true` mode — close-waited delivery / `waitingClose: true` — close-waited delivery

With this configuration the service waits for interval close before sending the candle. Classify the message as `CLOSE_EMITTED` from **subscription configuration**, not `is_complete`.

Late corrections remain possible. Therefore:

- upsert by the same candle key;
- deduplicate identical payload;
- store changed payload as new revision and emit `candle.corrected`;
- close-based strategy needs idempotency key on instrument, strategy version, timeframe, and timeStart;
- correction triggers controlled re-evaluation/audit but must not automatically repeat an executed order.

### 6.4. Internal lifecycle model

Instead of provider `is_complete` use:

```ts
type RealtimeBarState = 'CLOSE_EMITTED'; // waitingClose=true

interface CandleStreamMetadata {
  deliveryMode: 'LIVE_UPDATES' | 'WAITING_CLOSE';
  barState: RealtimeBarState;
  revision: number;
  receivedAt: string;
  lastTradeAt?: string;
}
```

Map historical `HistoricCandle.is_complete` separately to `historicalProviderIsComplete`. Do not rename derived finality to `providerIsComplete`.

### 6.5. Domain events and strategies

- `candle.updated` — new snapshot of the current bar from `waitingClose=false`;
- `candle.close_emitted` — message from `waitingClose=true`;
- `candle.finalized` — internal event from local finalizer;
- `candle.corrected` — late change to an already published bar.

`ON_CANDLE_CLOSE` reacts to `candle.close_emitted` or `candle.finalized` per strategy and feed policy. `INTRABAR` reacts to `candle.updated`. Correcting bars use a separate correction path and must not unconditionally trigger a repeat trade.

## 7. Subscription Registry and demand

Registry aggregates UI/strategy demand, ref-counts provider keys, ephemeral `CHART` leases with TTL, durable `STRATEGY` demand, batched subscribe/unsubscribe.

### 7.1. Why a registry

UI, Strategy Worker, and other consumers must not call T-Invest directly. Each registers demand for market data in an internal service. `SubscriptionRegistry` merges demands into broker subscriptions.

Example: two charts and three strategies may need the same instrument+interval. T-Invest should have one provider subscription; events fan out to multiple consumers.

### 7.2. Logical subscription model

```ts
interface CandleSubscriptionKey {
  provider: 't-invest';
  instrumentId: string;
  interval: CandleInterval;
  candleSource: 'EXCHANGE' | 'WEEKEND_INCLUDED';
  waitingClose: boolean;
}

interface CandleSubscriptionDemand {
  key: CandleSubscriptionKey;
  consumerType: 'CHART' | 'STRATEGY' | 'ALERT' | 'SYSTEM';
  consumerId: string; // CHART — server-generated client lease,
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
  createdAt: string;
  expiresAt?: string; // CHART demand
}
```

Rules:

- one provider subscription per unique subscription key per stream;
- multiple consumers increase reference count;
- broker unsubscribe when demand count reaches 0;
- ephemeral UI subscriptions are leases with TTL/heartbeat; clean WebSocket close releases immediately; abrupt close/network loss — after TTL;
- browser must not supply trusted `consumerId`, `userId`, provider subscription ID, or T-Invest instrument UID; gateway derives owner from auth session and validates internal `instrumentId`;
- UI lease exists only while user explicitly enabled realtime; plain instrument page load must not hold a provider subscription;
- strategy subscriptions must survive frontend disconnect;
- durable demand (`STRATEGY`, `ALERT`, `SYSTEM`) persists in PostgreSQL or restores from durable config after restart;
- ephemeral `CHART` leases live in TTL-capable shared store (e.g. Redis) or a table with mandatory `expiresAt`; do not revive expired browser leases as permanent subscriptions;
- runtime state (stream ID, provider subscription ID, status) updates after broker acknowledgements.

### 7.3. Subscription states

```text
REQUESTED
  -> SUBSCRIBING
  -> ACTIVE
  -> UNSUBSCRIBING
  -> INACTIVE

SUBSCRIBING -> REJECTED
ACTIVE -> DEGRADED
ACTIVE -> LOST (stream disconnected)
LOST -> SUBSCRIBING (after reconnect)
```

Keep broker state and desired state separate:

- desired state — what the application needs;
- actual provider state — what the broker confirmed;
- health state — whether the feed is reliable now.

Do not mark a subscription active from a DB row alone.

### 7.4. Batching and dynamic changes

- for single-instrument UI send one subscribe request with one instrument and chosen interval;
- batch multiple instruments/intervals only for large desired-set recovery or other consumers;
- one request per subscription type: candles separate from orderbook/trades;
- rate-limit subscribe/unsubscribe sends;
- do not send one request per instrument on startup;
- debounce registry changes (e.g. 100–300 ms) except urgent system subscriptions;
- check total stream capacity before send.

---

## 8. Limits and connection strategy

Per T-Invest API limits page as of alignment date:

| Limit                                          |                                  Value | Platform response                                                                                  |
| ---------------------------------------------- | -------------------------------------: | -------------------------------------------------------------------------------------------------- |
| Active quote Market Data stream connections    |                                     32 | Connection limit, not instrument count; keep a small pool of shared connections                    |
| Simultaneous subscriptions on one quote stream | 300 total candles + orderbook + trades | One ticker + one interval = one provider candle subscription; capacity accounting before subscribe |
| Subscription requests                          |                         100 per minute | Batch, debounce, token bucket/rate limiter                                                         |
| Candle update delivery rate                    |               ~100 ms per subscription | Do not expect tick frequency from candle stream                                                    |
| Ping delay                                     |   5 000–180 000 ms, default 120 000 ms | Use ping for stream health, not market freshness                                                   |

Info trading-status subscription is outside the 300 subscription cap but is not unlimited under all other limits.

**MVP architecture:** one shared `MarketDataStreamManager` per credential/environment and minimal `MarketDataStream` connections. No connection per ticker, tab, or user. Add stream shards only when needed within 32 active quote connections. Do not shard prematurely.

Capacity key must include all three categories:

```text
active_candles + active_orderbooks + active_trades <= 300 per stream
```

On `LIMIT_IS_EXCEEDED` the manager must:

1. mark failed subscriptions;
2. decide whether subscriptions can move to another shard;
3. if no capacity — return a clear error to caller/consumer;
4. do not run infinite reconnect/retry.

On `TOO_MANY_REQUESTS` — backoff and reduce command rate. Do not retry immediately.

---

## 9. Reconnect, subscription recovery, and backfill / Reconnect, subscription recovery backfill

### 9.1. Stream connection state machine

Use states from backlog BL-040:

```text
DISCONNECTED
  -> CONNECTING
  -> CONNECTED
  -> DEGRADED
  -> RECONNECTING
  -> CONNECTED
```

Observable completion or transport error starts one reconnect coordinator. At most one reconnect per stream shard at a time.

### 9.2. Reconnect policy

Recommended algorithm:

- exponential backoff with full jitter;
- initial delay e.g. 1 s;
- upper bound e.g. 30 s;
- reset backoff only after stable connection;
- separate permanent errors (invalid token, unsupported method) from transient (network, 5xx, 429);
- do not retry `401/403` forever — raise credential incident;
- on 429 respect rate limit with longer backoff.

Parameters must be configurable and covered by tests.

### 9.3. Subscription recovery

After reconnect:

1. establish stream;
2. call `getMySubscriptions` if supported by client version and applicable to the new connection;
3. restore full desired set from SubscriptionRegistry;
4. batch and send subscribe requests;
5. verify each `subscriptionStatus`;
6. set `ACTIVE` only after success response;
7. run historical backfill from last confirmed watermark;
8. clear DEGRADED only after data freshness and backlog are handled.

`getMySubscriptions` verifies actual subscriptions; it does not replace the durable registry.

### 9.4. Backfill after connection loss

Do not treat MarketDataStream as a replayable event log. After disconnect, missing events will not all arrive automatically.

For each instrument+interval pair store:

- `last_received_at`;
- `last_candle_time_start`;
- `last_complete_candle_time_start`;
- `last_complete_revision`;
- provider/source.

On reconnect:

1. find last complete candle;
2. call `GetCandles` for a small overlapping range from the previous bar to now;
3. use the same candle source/interval;
4. upsert by canonical key;
5. check gaps within trading sessions;
6. only then allow close-based strategy processing for the recovered range;
7. do not treat no trades as an automatic zero candle.

Overlapping range signal dedupe must prevent regenerating an already processed signal.

Backfill must account for API returning a historical/refined bar that differs from the realtime event. Reconcile by provider/source/time/interval; persist differences as correction/reconciliation outcome.

---

## 10. Market data quality and stale state / Market data quality stale state

Missing a new candle event is not necessarily an outage: the instrument may not trade, may be in clearing, may be outside the session, or may have no trades in the interval.

For freshness consider:

- instrument/section trading schedule;
- trading status;
- last trade time on the candle (`last_trade_ts`);
- receive time (`received_at`);
- expected interval;
- stream connection state;
- last activity on other subscriptions on the same stream.

Feed states:

```ts
type FeedHealth = 'HEALTHY' | 'STALE' | 'DEGRADED' | 'DISCONNECTED' | 'UNKNOWN' | 'OUT_OF_SESSION';
```

Do not mark feed stale only because no candle arrived during no trading/no trades. Stale threshold is per instrument class, interval, and session — not one global timeout.

Before actionable signals Strategy Worker must check feed health. For `STALE`, `DISCONNECTED`, `UNKNOWN`, block actionable signals or mark `NON_ACTIONABLE` per explicit policy.

---

## 11. Persistence: minimal PostgreSQL changes

Backlog v1.2 already defines `candles`. Do not add a stream-only table. Extend the existing model and add subscription registry and stream status tables if needed.

### 11.1. Recommended `candles` fields

Verify the following fields and add missing ones via migration:

```sql
-- Illustrative migration fragment; adapt names/types to existing schema.
ALTER TABLE candles
  ADD COLUMN IF NOT EXISTS candle_source TEXT NOT NULL DEFAULT 'UNSPECIFIED',
  ADD COLUMN IF NOT EXISTS historical_provider_is_complete BOOLEAN NULL,
  ADD COLUMN IF NOT EXISTS delivery_mode TEXT NULL,
  ADD COLUMN IF NOT EXISTS bar_state TEXT NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN IF NOT EXISTS last_trade_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS event_hash TEXT;

-- Before applying uniqueness, inspect and reconcile existing duplicates.
-- Final logical uniqueness should include source:
-- (instrument_id, provider, interval, time_start, candle_source)
```

OHLC columns should be `NUMERIC`, volume `BIGINT` (or compatible safe representation), event timestamps `TIMESTAMPTZ`.

Do not apply this fragment blindly: backlog schema is a blueprint; verify actual Drizzle schema before migration.

### 11.2. `market_data_subscriptions` table

Logical structure:

```sql
CREATE TABLE market_data_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL,
  instrument_id UUID NOT NULL REFERENCES instruments(id),
  data_type TEXT NOT NULL CHECK (data_type IN ('CANDLE','ORDERBOOK','TRADES','LAST_PRICE','INFO')),
  interval TEXT,
  candle_source TEXT,
  waiting_close BOOLEAN,
  desired_state TEXT NOT NULL,
  provider_state TEXT NOT NULL,
  health_state TEXT NOT NULL,
  provider_subscription_id TEXT,
  provider_stream_id TEXT,
  last_event_at TIMESTAMPTZ,
  last_error_code TEXT,
  last_error_message TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Implementation may normalize consumers into `market_data_subscription_consumers` with FK to subscription ID — preferred for reference counting.

### 11.3. Stream health table

Heartbeat/connection state may live in Prometheus and runtime memory, but latest operational status must be visible in UI. Optional table `market_data_stream_instances`:

- provider/environment/credential alias;
- stream shard ID;
- state;
- connected_at/disconnected_at;
- last_message_at/last_ping_at;
- active candle/book/trade subscription counts;
- reconnect_count;
- last_error;
- updated_at.

Do not store token in this table.

---

## 12. Internal events and API

Internal `market.*` events, REST demand API, WebSocket chart protocol, mandatory Instrument page Start/Stop live UX (section 12.4).

### 12.1. Internal events

Minimum set:

```text
market.candle.updated
market.candle.close_emitted
market.candle.finalized
market.candle.corrected
market.feed.health_changed
market.subscription.state_changed
market.stream.state_changed
```

Example event envelope:

```ts
interface MarketEventEnvelope<T> {
  eventId: string;
  eventType: string;
  schemaVersion: 1;
  provider: 't-invest';
  environment: 'production' | 'sandbox';
  instrumentId: string;
  occurredAt: string; // provider candle/event time when applicable
  receivedAt: string; // local receive time
  correlationId: string;
  payload: T;
}
```

Events must be versioned. Do not expose provider SDK objects in the public API.

### 12.2. REST API for demand management

Proposed backend endpoints (align with existing route conventions):

```text
POST   /api/market-data/subscriptions
GET    /api/market-data/subscriptions
GET    /api/market-data/subscriptions/:id
DELETE /api/market-data/subscriptions/:id
GET    /api/market-data/health
```

`POST` accepts internal `instrumentId`, interval, dataType, consumerType/consumerId, source, and close/intrabar mode. The endpoint does not call T-Invest synchronously: it registers demand/command; `worker-market-data` manages the provider subscription.

In production users must not subscribe to arbitrary instruments without server-side authorization, instrument validation, and capacity check.

### 12.3. WebSocket API for charts

The internal WebSocket gateway publishes only user-subscribed instruments and timeframes. Broker token and raw provider stream are not sent to the browser. One authorized WebSocket should multiplex user subscriptions when the UI requires it; do not open a browser socket per instrument.

Frontend must distinguish:

- `candle.updated` — new snapshot of current bar (`waitingClose=false`);
- `candle.close_emitted` — message from `waitingClose=true` subscription;
- `candle.finalized` — internal event from server finalizer;
- `candle.corrected` — previously received bar revised;
- `feed.health` — fresh/stale/disconnected/etc.

TanStack Charts receives normalized history and realtime updates. Do not wire the chart library directly to T-Invest SDK.

### 12.4. User button subscription on instrument page

**Mandatory MVP user flow.** On the instrument page the user explicitly enables live updates via a button. A normal page load shows historical chart only; no realtime demand is created automatically.

#### UX flow

1. User opens `/instruments/:instrumentId`.
2. Frontend loads instrument card and historical candles via REST. Chart shows historical mode.
3. User selects chart timeframe (e.g. `1m` or `5m`).
4. Clicks **Start realtime**.
5. Frontend sends internal `market.subscribe` over authorized platform WebSocket.
6. Backend validates user, instrument, timeframe, market data availability, and limits; registers ephemeral `CHART` demand.
7. `SubscriptionRegistry` increments ref count on existing provider subscription or creates one. `worker-market-data` sends T-Invest subscribe only if no active/pending subscription for that provider key.
8. Until T-Invest confirms, UI shows `SUBSCRIBING`. After provider acknowledgement backend sends `ACTIVE`; then candle events flow.
9. On **Stop realtime** frontend sends `market.unsubscribe`. Backend releases only this client lease. Provider unsubscribe only when ref count is zero and no strategy/alert/other client demand remains.
10. On page leave the component releases the lease. On abrupt tab close the lease expires via TTL.

#### Single-ticker semantics

- Instrument page holds one `CHART` lease: one `instrumentId` + one `interval`.
- On timeframe change frontend sends `market.unsubscribe` for the old `subscriptionId`; after `INACTIVE` sends new `market.subscribe` with same `instrumentId` and new `interval`. Optional server `market.switchInterval` must be atomic for lease and provider state.
- On instrument change release old lease and create new one for new `instrumentId`. Drop previous instrument events by `subscriptionId` and `instrumentId`.
- Provider key must include at least environment, credential/account scope, `instrument_uid`, candle interval, and `waiting_close`/processing mode when it affects the actual subscription.
- Send one `instruments[]` element to T-Invest. API may allow multiple instruments per request; this UI scenario does not require that.
- Do not use internal ticker as sole ID: backend resolves via instrument catalog to `instrument_uid`; require class code/market when ticker is ambiguous.
- Reuse provider subscription for one `instrument_uid + interval` pair. UI tabs and strategies are consumers of one provider feed, not separate broker connections.

```mermaid
sequenceDiagram
  actor User
  participant UI as Instrument Page
  participant WS as Internal WebSocket Gateway
  participant Registry as SubscriptionRegistry
  participant Worker as worker-market-data
  participant T as T-Invest MarketDataStream

User->>UI: Click Start realtime
  UI->>WS: market.subscribe(instrumentId, interval, requestId)
  WS->>WS: AuthN/AuthZ + validate instrument/timeframe
  WS->>Registry: acquire CHART lease
  Registry-->>WS: desired demand updated
  WS-->>UI: market.subscription.state = SUBSCRIBING
  Registry->>Worker: ensure provider key is subscribed
  Worker->>T: subscribeCandlesRequest (only if required)
  T-->>Worker: subscribeCandlesResponse SUCCESS
  Worker->>Registry: provider state ACTIVE
  Registry-->>WS: lease ACTIVE
  WS-->>UI: market.subscription.state = ACTIVE
  T-->>Worker: candle event
  Worker-->>WS: normalized candle event
  WS-->>UI: market.candle.updated / close_emitted / finalized
User->>UI: Click Stop realtime
  UI->>WS: market.unsubscribe(subscriptionId)
  WS->>Registry: release this CHART lease
  Registry-->>WS: remaining demand/reference count
  WS-->>UI: market.subscription.state = INACTIVE
  Note over Registry,T: Provider unsubscribe only when no consumers remain
```

#### Client command protocol

Commands go over authorized internal WebSocket `/ws/market-data`. Message names are platform contract, not T-Invest protobuf names.

Enable request (exactly one instrument per command):

```ts
interface ClientMarketSubscribe {
  type: 'market.subscribe';
  requestId: string; // UUID correlation/idempotency
  interval: CandleInterval; // '1m' | '5m' | '1h'
  candleSource?: 'EXCHANGE'; // MVP:
}
```

Successful demand registration response (does not mean T-Invest has confirmed subscription yet):

```ts
interface ClientMarketSubscriptionState {
  type: 'market.subscription.state';
  requestId: string;
  subscriptionId: string; // server-generated lease ID
  instrumentId: string;
  interval: CandleInterval;
  status: 'PENDING' | 'SUBSCRIBING' | 'ACTIVE' | 'DEGRADED' | 'REJECTED' | 'INACTIVE';
  reason?:
    | 'PROVIDER_LIMIT'
    | 'PROVIDER_REJECTED'
    | 'INVALID_INSTRUMENT'
    | 'UNAUTHORIZED'
    | 'UNSUPPORTED_INTERVAL'
    | 'RATE_LIMITED'
    | 'INTERNAL_ERROR';
  message?: string;
  updatedAt: string;
}
```

Disable request:

```ts
interface ClientMarketUnsubscribe {
  type: 'market.unsubscribe';
  requestId: string;
  subscriptionId: string;
}
```

Unsubscribe response uses `market.subscription.state` with `INACTIVE`. Command must be idempotent: repeat unsubscribe on released lease returns `INACTIVE`, not a UI-breaking error.

Market events are sent only after verifying the WebSocket connection owns an active lease:

```ts
interface ClientCandleEvent<T> {
  type:
    | 'market.candle.updated'
    | 'market.candle.close_emitted'
    | 'market.candle.finalized'
    | 'market.candle.corrected';
  subscriptionId: string;
  instrumentId: string;
  interval: CandleInterval;
  eventId: string;
  occurredAt: string;
  receivedAt: string;
  payload: T; // CanonicalCandle; raw SDK object
}
```

`feed.health` is a separate event tied to `subscriptionId`/instrument. Events must include `eventId` for client dedupe. Backend must drop/not send messages for a closed lease.

#### Backend gateway rules

- `userId`, tenant/workspace, `connectionId`, and `consumerId` come from server auth context; client cannot impersonate another user.
- `subscriptionId` is server-generated and owned by the user/session that created the lease.
- `requestId` provides idempotency per user in a short window; repeat command must not create a second lease.
- Before `acquire` verify `instrumentId`, provider mapping (`instrument_uid`), allowed interval, candle source, and user/connection/provider limits.
- If provider subscription is `ACTIVE`, new UI lease gets `ACTIVE` without another T-Invest command.
- If provider subscription is `SUBSCRIBING`, new lease joins the same operation and gets status after provider acknowledgement.
- On provider rejection send `REJECTED` with normalized reason and release demand to free capacity.
- UI demand uses short-lived leases; clean socket close removes immediately. On network loss use configurable TTL (e.g. 60 s) and heartbeat/liveness — application config, not a T-Invest limit.
- Browser reconnect opens new WebSocket. Frontend resends `market.subscribe` for still-enabled user intent; old leases cleared by close handler/TTL.
- `STRATEGY` demand is independent of UI and survives page leave.
- If UI stopped realtime but strategy still uses same instrument+interval, Registry does not send provider unsubscribe.
- On provider capacity limit reject command cleanly; do not set UI `ACTIVE` before provider acknowledgement.

#### Frontend state machine and button

Button state must not rely on local `isLive` alone. Use confirmed server subscription state.

| State                     | Button label                   | Behavior                                                           |
| ------------------------- | ------------------------------ | ------------------------------------------------------------------ |
| `INACTIVE`                | Start realtime                 | Subscribe available                                                |
| `PENDING` / `SUBSCRIBING` | Connecting…                    | Button disabled; spinner; repeat click does not create new request |
| `ACTIVE`                  | Stop realtime + LIVE indicator | Receive candle events and update chart                             |
| `DEGRADED`                | Reconnecting… / warning        | Show stale/degraded and last event time                            |
| `REJECTED`                | Retry or Start realtime        | Show clear reason; do not hide error                               |
| `UNSUBSCRIBING`           | Stopping…                      | Do not send duplicate commands                                     |
| `INACTIVE` after stop     | Start realtime                 | Keep chart and history; stop only live updates                     |

Required UI elements:

- start/stop live subscription button for the selected instrument;
- display selected timeframe used for demand;
- visual `LIVE`, `CONNECTING`, `STALE`, `DISCONNECTED` indicator;
- last received market event time (`receivedAt`), not only candle timestamp;
- clear errors: unavailable instrument, no provider mapping, subscription limit, provider rejection, connection loss;
- on timeframe change release old lease and create new; show transition state; do not mix intervals;
- on instrument change release previous instrument lease;
- on unmount/page close best-effort unsubscribe; TTL is backup for abrupt close, not primary mechanism.

Frontend hook/component contract (match existing project conventions):

```ts
interface UseLiveCandleSubscriptionArgs {
  instrumentId: string;
  interval: CandleInterval;
  enabledByUser: boolean;
}

interface UseLiveCandleSubscriptionResult {
  status:
    | 'INACTIVE'
    | 'PENDING'
    | 'SUBSCRIBING'
    | 'ACTIVE'
    | 'DEGRADED'
    | 'REJECTED'
    | 'UNSUBSCRIBING';
  lastReceivedAt: string | null;
  error: { code: string; message: string } | null;
  start: () => void;
  stop: () => void;
}
```

Implement via existing frontend WebSocket client/store; no WebSocket per React component. Hook must:

- send subscribe only after explicit user action (or `enabledByUser=true` from button);
- preserve user intent on brief reconnect and resubscribe after socket recovery;
- ignore foreign/stale `subscriptionId` events and duplicate `eventId`;
- clean handlers and send unsubscribe on cleanup;
- do not clear chart history on stop/disconnect;
- do not treat `SUBSCRIBING` as successful subscription;
- prevent stale subscribe ack race after instrument/timeframe change (match `requestId` and subscription context).

TanStack Charts gets initial historical dataset and live deltas as separate change streams. Upsert current candle by `(instrumentId, interval, candleTime, source)`; do not append each update as a new candle. `candle.close_emitted` or `candle.finalized` closes the bar per policy; `candle.corrected` updates the matching historical bar.

#### Client data flow

```text
Instrument Page Mount
  -> GET instrument details + historical candles
  -> render historical chart; button = INACTIVE

User clicks Start Realtime
  -> internal WebSocket market.subscribe
  -> Gateway authorization + validation
  -> Registry.acquire(CHART lease)
  -> shared provider subscription (reuse or create)
  -> provider acknowledgement
  -> market.subscription.state = ACTIVE
  -> stream canonical candle events to this client
  -> TanStack Charts upsert current bar

User clicks Stop / navigates away
  -> internal WebSocket market.unsubscribe / cleanup
  -> Registry.release(CHART lease)
  -> provider unsubscribe only if no other demand remains
  -> historical chart remains visible
```

### 12.5. REST API vs WebSocket by demand type

- Use section 12.4 WebSocket control for ephemeral user chart subscription tied to active UI session; auto-expire on disconnect/TTL.
- Keep section 12.2 REST for durable/system demand, diagnostics, admin view, and subscriptions not tied to an open browser socket.
- Do not create both REST demand and WebSocket lease for one button click — double reference count.
- Admin may show merged registry view; ephemeral UI leases must be labeled `CHART` with owner/connection metadata without exposing sensitive auth data.

---

## 13. Candles to analytics and signals

### 13.1. Separation of computation

`worker-market-data` handles transport, normalization, persistence, freshness, and event publication.

`worker-strategy` handles indicators, features, strategy conditions, and signals.

Do not run strategy logic inside the gRPC Observable handler. That couples layers and risks blocking on message bursts.

### 13.2. Close-based strategy pipeline / Pipeline close-based strategy

```text
Provider Candle
  -> Normalize
  -> Upsert candle
  -> Apply waitingClose / server-side candle finalizer
  -> Publish market.candle.close_emitted or market.candle.finalized
  -> Strategy Worker
  -> Load required lookback window
  -> Update indicators
  -> Evaluate strategy version
  -> Persist signal (dedupe)
  -> Risk / freshness validation
  -> Trade proposal (not order)
```

### 13.3. Intrabar strategy pipeline / Pipeline intrabar strategy

```text
Provider Candle (waitingClose=false snapshot)
  -> Normalize
  -> Upsert current candle state
  -> Publish market.candle.updated
  -> Incremental indicator update (if supported)
  -> Evaluate INTRABAR rules
  -> Persist/update provisional signal
  -> UI notification
```

For intrabar mode incrementally update indicators only when correctness is proven. Otherwise recompute a limited bar window; do not reload full history on every update.

### 13.4. Determinism requirements

For reproducibility persist:

- strategy code/config hash;
- indicator version/config;
- canonical candle revision/hash;
- event receive time;
- feed health;
- provider/environment/source;
- evaluation mode;
- lookback data needed to explain the decision.

Backtest and realtime strategy engine must share the same domain indicator implementations. Difference is only event source/scheduler, not indicator math.

---

## 14. Futures-specific rules

The platform targets commodity and index futures among other instruments; verify the stream on real futures UIDs, not equities alone.

Mandatory checks:

1. commodity future, e.g. natural gas or oil;
2. index future, e.g. MOEX index future;
3. active contract;
4. expired contract — only if API and instrument status allow stream; otherwise mark unsupported and use GetCandles/archive for history;
5. `1m`, `5m`, `1h`;
6. exchange-only source;
7. correct `instrument_uid`, ticker, and class code;
8. price in points, volume in lots;
9. session transition and no-trade intervals.

Do not use synthetic continuous futures as provider `instrument_id` automatically: subscribe to a specific real contract. Continuous futures is built by internal marketdata layer across contract series and is not a tradable instrument.

---

## 15. Observability and operational metrics / Observability operational metrics

Minimum metrics:

| Metric                                            | Purpose                            |
| ------------------------------------------------- | ---------------------------------- |
| `marketdata_stream_connected`                     | Stream shard state                 |
| `marketdata_stream_reconnect_total`               | Reconnect count                    |
| `marketdata_stream_last_message_age_seconds`      | Last message age                   |
| `marketdata_stream_events_total{type}`            | Incoming event count               |
| `marketdata_candle_updates_total{interval}`       | Candle update count                |
| `marketdata_candle_close_emitted_total{interval}` | Candles from `waitingClose=true`   |
| `marketdata_candle_finalized_total{interval}`     | Bars finalized by local scheduler  |
| `marketdata_candle_corrections_total`             | Closed bar correction count        |
| `marketdata_subscription_active{type}`            | Active provider subscription count |
| `marketdata_subscription_rejected_total{reason}`  | Subscribe acknowledgement errors   |
| `marketdata_queue_depth`                          | Queue backlog                      |
| `marketdata_persist_latency_seconds`              | Persist latency                    |
| `marketdata_strategy_event_lag_seconds`           | Candle-to-strategy lag             |
| `marketdata_backfill_total{status}`               | Gap recovery outcome               |

Per-event logs are optional. Prefer counters, histograms, sampled debug logs, and structured error logs.

Logs must include instrument ID, interval, stream shard, subscription ID, tracking ID, correlation ID, error code. Must not include API token.

---

## 16. Errors and recovery matrix

| Scenario                          | Response                                                             |
| --------------------------------- | -------------------------------------------------------------------- |
| Invalid token / `UNAUTHENTICATED` | Stop retry loop; credential alert                                    |
| Permission denied                 | Mark credential/scope problem; no infinite retry                     |
| Instrument not found              | Reject that subscription; verify mapping/UID                         |
| Invalid interval                  | Fix configuration; contract test                                     |
| Limit exceeded                    | Capacity rebalance / shard policy                                    |
| Too many requests                 | Rate limiter + backoff                                               |
| Network timeout / stream complete | Reconnect coordinator + restore desired subscriptions + backfill     |
| DB unavailable                    | Bounded queue; go DEGRADED; do not report strategy healthy           |
| Queue full                        | Alert + recovery; no silent drop                                     |
| Duplicate candle event            | Idempotent upsert; no duplicate signal                               |
| Late candle correction            | Increment revision; correction event; no duplicate order             |
| No trades in interval             | Do not generate artificial candle; assess session/data health        |
| Market closed / clearing          | OUT_OF_SESSION per schedule/status; do not treat as automatic outage |

---

## 17. Implementation plan for Cursor / AI Agent

Implement vertical slices. Do not ask the agent to build the entire realtime pipeline at once.

### RT-01 — SDK contract spike

**Related:** BL-013, BL-014.
**Deliverable:** `docs/API_CONTRACTS.md` and a small executable script.

Tasks:

1. `@ttech-pub/invest-sdk-node`, `@ttech-pub/invest-core`, `@ttech-pub/grpc-node-client`.
2. Node runtime/peer dependencies.

3. Pin `@ttech-pub/invest-sdk-node`, `@ttech-pub/invest-core`, `@ttech-pub/grpc-node-client` versions.
4. Verify Node runtime/peer dependencies.
5. Create Node SDK client with token from env.
6. Subscribe to candles for one equity and one futures UID.
7. Exercise `1m`, `5m`, `1h`.
8. Receive `subscribeCandlesResponse`, verify `SUCCESS`.
9. Receive stream `Candle` events; verify OHLCV, `time`, `lastTradeTs`, source, UTC timestamps; confirm stream DTO has no `isComplete`. Separately verify `HistoricCandle.isComplete` via `GetCandles`.
10. Verify exchange candle source enum.
11. Verify unsubscribe.
12. Verify how SDK sends further client messages on an open bidi stream; if high-level API cannot, verify low-level grpc client.
13. Verify graceful shutdown and reconnect.

**Acceptance:** script reliably subscribes/unsubscribes; version/enum/shape/real behavior documented; credentials not in logs/repo.

### RT-02 — StreamConnectionManager

**Related:** BL-040.

Tasks:

1. One manager per credential/environment.
2. Lifecycle state machine.
3. Reconnect backoff + jitter.
4. Ping/last message monitoring.
5. Graceful shutdown.
6. Forbid parallel connections for one manager instance.

**Acceptance:** unit and integration tests for disconnect, network error, duplicate reconnect, token failure, and clean shutdown.

### RT-03 — SubscriptionRegistry

**Related:** BL-041.

Tasks:

1. Desired subscriptions and consumer references.
2. Deduplicate same instrument+interval+source+waitingClose.
3. Batch subscribe/unsubscribe.
4. Capacity accounting 300/stream and rate limiter 100/min.
5. Store provider ack/status/subscription ID.
6. Restore desired set after restart.
7. Dynamic subscription control on one bidi stream.

**Acceptance:** multiple consumers share one broker subscription; after reconnect all desired subscriptions restore; limit breach yields controlled rejection/sharding.

### RT-04 — Candle Mapper & Persistence

**Related:** BL-030, BL-042.

Tasks:

1. Map provider Candle → CanonicalCandle.
2. Store source/provider timestamps/receive time and bar lifecycle metadata; do not expect stream `is_complete`.
3. Normalize Decimal without JS `number`.
4. Store volume as safe int64; document `lots` unit.
5. Upsert by logical key including source.
6. Handle revision/correction.
7. Fixtures from sanitized provider responses.

**Acceptance:** repeat event does not duplicate candle; correction updates revision; futures keep points/lots semantics; timezone tests pass.

### RT-05 — Closed vs intrabar event processing

**Related:** BL-042, BL-052/BL-053 of the corresponding E5.

Tasks:

1. Publish `candle.updated`, `candle.close_emitted`, `candle.finalized`, `candle.corrected`.
2. Implement `ON_CANDLE_CLOSE` and `INTRABAR`.
3. Strategy signal dedupe.
4. No repeat trade proposal on duplicate/replayed candle.
5. Store source candle revision/hash on signal.

**Acceptance:** one closed bar yields at most one initial evaluation per strategy version; intrabar updates do not duplicate signals; correction has separate handling.

### RT-06 — Reconnect & Gap Backfill

**Related:** BL-045.

Tasks:

1. Watermarks per instrument+interval.
2. On reconnect call GetCandles overlapping range.
3. Recover missed events via canonical upsert.
4. Check gaps against trading calendar/status.
5. Strategy reprocessing in defined order.

**Acceptance:** intentional network loss does not skip closed candles in DB or produce duplicate signals.

### RT-07 — Feed Health

**Related:** BL-043.

Tasks:

1. Tie stream health, session schedule, last trade and last receive timestamps.
2. Implement HEALTHY/STALE/DEGRADED/DISCONNECTED/UNKNOWN/OUT_OF_SESSION.
3. Block actionable signals on unknown/stale feed.
4. Export metrics.

**Acceptance:** no trades outside trading activity is not flagged as outage; real stream loss is detected; Strategy Worker receives health state.

### RT-08 — UI fan-out

**Related:** BL-044.

Tasks:

1. WebSocket API publishes internal events.
2. Client subscribes by instrument/timeframe with authorization.
3. Frontend reconnect restores subscriptions without broker subscription per tab.
4. TanStack Charts gets current candle updates and closed bars.
5. Show `receivedAt`, provider, source, and feed health.

**Acceptance:** two browser clients receive one shared feed; closing one client does not unsubscribe strategy or the other client.

### RT-09 — Client-triggered live candle subscription on Instrument Page

**Related:** BL-041, BL-044, BL-045; depends on RT-03, RT-04, RT-08.
**Priority:** P1 for chart realtime MVP.
**Deliverable:** user Start/Stop live candles on instrument page; backend reuses shared T-Invest subscription and sends events only to clients with an active lease.

Tasks:

1. Internal WebSocket `market.subscribe` / `market.unsubscribe` with `requestId` correlation.
2. Server-owned ephemeral lease `consumerType=CHART`; reject `userId`/`consumerId` from payload.
3. User/session ownership for `subscriptionId`; instrument/timeframe access checks.
4. Lease + SubscriptionRegistry ref counting; no duplicate provider subscription when strategy/other client exists.
5. Lease cleanup on clean disconnect and TTL on abrupt disconnect.
6. Frontend hook/store and Instrument Details button with section 12.4 state machine.
7. Resubscribe user intent after WebSocket reconnect; guard stale ack and duplicate events.
8. TanStack Charts adapter: historical dataset + live upsert/correction.
9. Instrument/timeframe change handling and unmount cleanup.
10. No T-Invest unsubscribe while other consumers remain on provider key.

**Acceptance:**

- Instrument page shows history by default without realtime demand.
- One page `market.subscribe` has exactly one `instrumentId` and one timeframe; arbitrary ticker lists from UI rejected.
- One ticker + timeframe yields one provider candle subscription; no new T-Invest connection per click/ticker.
- Only explicit user click starts `CHART` lease.
- UI shows `SUBSCRIBING` until provider acknowledgement, then `ACTIVE`.
- Active button stops live updates without clearing historical chart.
- Two users/tabs may share one provider feed; stopping one lease does not affect others.
- Strategy on same instrument+interval survives UI stop.
- Tab close releases lease via clean close or TTL.
- After WebSocket reconnect user intent restores without duplicate provider subscription.
- Timeframe/instrument change does not mix old and new subscription events.
- Client cannot subscribe as another user or send arbitrary provider identifiers.
- Browser bundle/network payloads contain no T-Invest credentials or raw SDK messages.

---

## 18. Required test cases

### Unit tests

- map each `SubscriptionInterval` to internal interval;
- map `SubscriptionStatus` enum;
- map CandleSource enum;
- Quotation → Decimal;
- Timestamp → UTC ISO;
- volume int64 → safe string/bigint;
- dedupe key;
- candle upsert;
- revision on payload change;
- `waitingClose=false` stream update → candle.updated;
- `waitingClose=true` stream event → candle.close_emitted;
- local calendar/grace finalizer → candle.finalized;
- late correction → candle.corrected;
- 2h/4h UTC boundary;
- futures point/lot metadata.

### Integration tests with mocked stream

- successful subscribe ack;
  one instrument rejected, others success;
- 429 / TOO_MANY_REQUESTS;
- limit exceeded;
- duplicate candle;
- provisional → complete;
- complete → corrected;
- disconnect → reconnect → restore subscriptions;
- reconnect → historical backfill;
- shutdown Observable/stream / shutdown closes Observable/stream;
  two consumer demands share one provider subscription;
  browser has no access to provider token.

### Frontend / WebSocket client-subscription tests

- initial Instrument Page load fetches history but creates no `CHART` demand;
- click Start sends exactly one `market.subscribe` command;
- repeated click while `SUBSCRIBING` does not create duplicate lease;
- `PENDING`/`SUBSCRIBING` is not rendered as `LIVE`;
- provider SUCCESS transitions UI to `ACTIVE`;
- provider rejection transitions UI to `REJECTED` and renders normalized error;
- click Stop sends one unsubscribe and retains chart history;
- repeated unsubscribe is idempotent;
- lease cleanup happens on component unmount/navigation;
- clean socket close releases all connection-owned UI leases;
- abrupt disconnect releases lease after configured TTL;
- reconnect resubscribes only current user intents;
- stale acknowledgement from previous instrument/timeframe is ignored;
- duplicate `eventId` does not cause duplicate chart points;
- repeated updates to same candle time upsert the same bar;
- timeframe switch releases old lease and only renders new interval events;
- two clients sharing provider key increment/decrement reference count correctly;
- stop UI lease does not unsubscribe provider while a strategy demand remains;
- unauthorized `subscriptionId` cannot be used to receive events or unsubscribe another user's lease;
- capacity rejection displays useful UI error and does not leave an orphan lease.

### Sandbox / real market smoke tests

Do not treat the sandbox trade environment as a synthetic quote generator. Test market data on the available market-data endpoint and real instruments per token mode/permissions.

For first smoke tests use a small instrument whitelist, e.g. one liquid equity and one active future. Do not subscribe hundreds of instruments before confirming limits and backpressure.

---

## 19. Definition of Done

Candle stream integration is ready for realtime analytics when all items below are satisfied:

- [ ] `MarketDataStream` is used on the backend.
- [ ] T-Invest SDK and all `@ttech-pub/*` versions are pinned.
- [ ] Real `instrument_uid` is used instead of deprecated FIGI.
- [ ] Subscribe/unsubscribe acknowledgements are per instrument.
- [ ] All used intervals and mapping are implemented.
- [ ] `waitingClose` controls delivery mode; realtime stream `Candle` does not assume `is_complete`; live bar close uses local finalizer.
- [ ] Candle source is explicit and stored.
- [ ] Prices and volumes normalize without precision loss.
- [ ] Futures price unit/volume lots handled correctly.
- [ ] Shared stream manager and SubscriptionRegistry exist.
- [ ] Limits respected: 32 connections, 300 subscriptions per stream, 100 subscribe requests/min.
- [ ] Reconnect, restore subscriptions, and gap backfill exist.
- [ ] Duplicates and corrections do not create repeat orders.
- [ ] Feed health affects actionable signals.
- [ ] UI receives events only via internal WebSocket API.
- [ ] Instrument Details has explicit Start/Stop realtime; initial load does not create CHART demand.
- [ ] UI subscribes to exactly one instrument and one timeframe; backend resolves ticker to `instrument_uid`; no separate provider connection per ticker.
- [ ] Client `market.subscribe` creates server-owned ephemeral lease with authorization, idempotency, TTL cleanup.
- [ ] Provider subscription shared/ref-counted between CHART and STRATEGY; one client stop does not disconnect others.
- [ ] Frontend restores user intent after WebSocket reconnect.
- [ ] TanStack Charts upserts current candle and handles updated/close_emitted/finalized/corrected without duplication.
- [ ] No broker token in logs or browser.
- [ ] Unit/integration/E2E tests and operational metrics implemented.
- [ ] Real smoke tests on equity, commodity future, and index future.

Before DoD, chart feed display in development is allowed but must not be the sole source for automated LIVE trading.

---

## 20. Recommended MVP defaults

| Parameter              | Value                                                                                                    |
| ---------------------- | -------------------------------------------------------------------------------------------------------- |
| Provider               | `t-invest`                                                                                               |
| Runtime                | Node.js worker                                                                                           |
| SDK                    | `@ttech-pub/invest-sdk-node`                                                                             |
| Stream                 | `MarketDataStream` bidirectional                                                                         |
| ID                     | `instrument_uid`                                                                                         |
| Candle source          | `CANDLE_SOURCE_EXCHANGE`                                                                                 |
| Fast interval          | `1m`                                                                                                     |
| Main intraday interval | `5m`                                                                                                     |
| Context interval       | `1h` (on demand only)                                                                                    |
| `waitingClose`         | `false` for live chart feed; Strategy Worker uses `waitingClose=true` or server calendar/grace finalizer |
| Storage                | PostgreSQL `candles` upsert                                                                              |
| Event distribution     | internal queue / outbox, then Strategy Worker + WS gateway                                               |
| Browser access         | internal API/WebSocket only; subscribe on explicit button click                                          |
| UI demand              | ephemeral `CHART` lease; clean-close + configurable TTL cleanup                                          |
| Client transport       | one multiplexed internal WebSocket per app session (not per chart)                                       |
| Reconnect              | exponential backoff + jitter                                                                             |
| Recovery               | resubscribe + `GetCandles` overlap backfill                                                              |
| Signal default         | `ON_CANDLE_CLOSE`                                                                                        |
| Intrabar trading       | disabled by default                                                                                      |

Values above are project defaults, not universal API limits. Intervals/instruments enable only when a consumer exists and subscription capacity is available.

---

## 21. Instructions for Cursor / AI Agent

Use the following prompt for RT-01, then RT-02, one stage at a time.

Prompt text (English):

```text
You work on Benefitiarium. Before implementing, read:
- docs/TECHNICAL_BACKLOG.md;
- docs/API_CONTRACTS.md;
- docs/realtime/TINVEST_REALTIME_CANDLE_STREAM.md;
- relevant ADRs and existing domain/provider contracts.

Goal: implement only the specified RT stage. For user realtime on the instrument page follow RT-09 and sections 7.2, 12.4–12.5.

Rules:
1. Do not invent T-Invest SDK signatures. Verify pinned @ttech-pub/* packages, exports, types, examples.
2. Use instrument_uid; FIGI is deprecated.
3. No T-Invest SDK in frontend; browser sends only internal market.subscribe/market.unsubscribe over authorized WebSocket.
4. Do not mix Sandbox and Production endpoints/credentials.
5. No JS number for financial values.
6. Do not expect is_complete on stream Candle; use waitingClose or server finalizer; accept late corrections.
7. Do not generate artificial zero candles when there are no trades.
8. Verify subscribe acknowledgements per instrument.
9. Respect stream connection/subscription/request limits.
10. No duplicate signals or orders from duplicate/replayed events.
11. UI chart demand: server-owned ephemeral lease and ref counting; no provider unsubscribe while consumers remain.
12. No unrelated module refactors.

Workflow: explore codebase and contracts; list files to change; implement; add tests; run typecheck, lint, tests, build; update docs/API_CONTRACTS.md and docs/STATUS.md without changing task IDs; report what was done, commands run, limits, and open acceptance items.

Do not mark DONE unless acceptance criteria pass.
```

---

## Change log

### v1.3 — 10 November 2026

- Clarified limits: 32 quote stream connections, 300 subscriptions per stream (candles + orderbook + trades), 100 subscribe requests/minute.
- User scope: one `market.subscribe` carries one internal `instrumentId` and one timeframe; backend resolves to `instrument_uid`.
- Data model: stream `Candle` vs `HistoricCandle` are different messages; `is_complete` is for `GetCandles` history, not stream payload.
- Realtime lifecycle, domain events, DB metadata, strategy pipeline, and tests no longer assume stream `is_complete`.
- `waitingClose=false` for intrabar snapshots; `waitingClose=true` for post-interval delivery; late corrections in both modes.
- SDK snippet replaced with contract abstraction: verify exports and bidi request-sink on pinned `@ttech-pub/*`; do not invent SDK signatures.

## 22. Official sources

Re-verify all contracts against the pinned SDK before merge: protobuf enum names and public exports may differ between REST/OpenAPI docs and the generated Node package.

1. [T-Invest — MarketDataService and MarketDataStreamService gRPC; `Candle` vs `HistoricCandle` schemas](https://developer.tbank.ru/invest/services/quotes/marketdata)
2. [T-Invest — quotes service, `waiting_close`, corrections, active subscription control](https://developer.tbank.ru/invest/services/quotes/head-marketdata)
3. [MarketDataStream — bidirectional stream API](https://developer.tbank.ru/invest/api/market-data-stream-service-market-data-stream)
4. [MarketDataServerSideStream — server-side stream API](https://developer.tbank.ru/invest/api/market-data-stream-service-market-data-server-side-stream)
5. [T-Invest API limits — 32 quote stream connections, 300 subscriptions per stream, 100 subscribe requests/min](https://developer.tbank.ru/invest/intro/intro/limits)
6. [Market data FAQ — prices, points, lots, historical candles](https://developer.tbank.ru/invest/services/quotes/faq_marketdata)
7. [JS/TS SDK FAQ](https://developer.tbank.ru/invest/sdk/faq_js)
8. [invest-js repository](https://opensource.tbank.ru/invest/invest-js)
9. [@ttech-pub/invest-sdk-node](https://www.npmjs.com/package/@ttech-pub/invest-sdk-node)
10. [@ttech-pub/invest-sdk-web — public stream command and RxJS Observable example](https://www.npmjs.com/package/@ttech-pub/invest-sdk-web)
11. [@ttech-pub/grpc-node-client](https://www.npmjs.com/package/@ttech-pub/grpc-node-client)

---

## 23. Final decision

T-Invest realtime candles belong in the shared market-data pipeline, not as a chart-only feature.

**One provider subscription serves multiple consumers:** chart, indicators, strategies, alerts. UI: one instrument screen, one `instrument_uid` and timeframe; user Start creates ephemeral `CHART` lease over internal WebSocket. Stream manager: connections and limits; SubscriptionRegistry: desired/actual and ref counting; Candle Mapper: canonical data; Strategy Worker: analytics and signals. UI Stop releases only the user lease; broker unsubscribe when no consumers remain.

Close-based strategies: separate `waitingClose=true` subscription or server finalizer on `waitingClose=false` feed. Do not read `is_complete` from stream `Candle` (it belongs to `HistoricCandle` from `GetCandles`). Treat intrabar signals as provisional. After disconnect, restore subscriptions and gap-fill via `GetCandles`; do not treat the stream as a replay log.

This yields reproducible analytics, prevents duplicate signals, and lets one feed serve charts, indicators, signals, and later automated trading.
