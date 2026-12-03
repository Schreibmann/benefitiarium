# Benefitiarium Development Roadmap

**Document version:** 1.1
**Research date:** 8 November 2026
**Stage statuses updated:** 10 November 2026 (synced with `docs/STATUS.md`)
**Primary stack:** TypeScript / Node.js, React, PostgreSQL
**Broker API for execution:** T-Invest API (T‑Bank)
**Additional exchange data source:** MOEX ISS

---

## 1. Goal and project scope

Develop your own trading platform that combines four circuits:

1. **Market data:** obtaining, normalizing and storing historical and current market data on Moscow Exchange instruments.
2. **Research & analytics:** technical and statistical analysis, indicators, search for market situations, hypothesis research.
3. **Signals & backtesting:** generating explainable signals, checking trading strategies against history and assessing their quality.
4. **Trading:** manual placement of orders from the interface and a gradual transition to automatic execution according to approved strategies.

This is not a high frequency trading terminal. The first version should be suitable for personal systematic trading, analysis of stocks and futures, testing strategies and controlled execution through a broker.

### 1.1. Key architecture decision

It is necessary to separate **exchange data source** and **broker execution channel**:

- **T-Invest API** - T-Bank interface. Through it, the application receives instruments, quotes, candles, order book, transactions, portfolio and sends brokerage orders.
- **MOEX ISS** - information and statistical HTTP API of the Moscow Exchange. It gives the structure of markets and instruments, candles, trades, quotes and historical data. Availability and latency of market information depends on subscription and access conditions.
- **Execution of orders** in the proposed first version is performed through the T-Invest API. MOEX ISS should not be considered a public API for submitting retail orders.

This separation allows you to download history from MOEX ISS, use T‑Bank brokerage realtime streams, and send trading orders through a brokerage account. If necessary, the data provider or broker can be replaced without rewriting strategies.

> Important: T-Invest API is a broker API, not a direct interface to the MOEX trading core. For direct exchange connection, MOEX describes separate interfaces, including FAST for market data and FIX for transactional/trading tasks. This is a different connection class, with separate access and infrastructure conditions, and is not needed for the first version of the personal trading application.

---

## 2. What the studied APIs and SDKs provide

### 2.1. T-Invest API

According to T‑Bank documentation, the API supports gRPC, gRPC-Web, REST proxy and WebSocket. The main production endpoint is `invest-public-api.tbank.ru:443`, the test endpoint is `sandbox-invest-public-api.tbank.ru:443`.

The main services that the project will need:

| | | |
|---|---|---|
| | | |
| | `MarketDataService`: `GetCandles`, `GetLastPrices`, `GetLastTrades`, `GetOrderBook`, `GetTradingStatus`, `GetTechAnalysis` | |
| | `MarketDataStreamService` | |
| | `OrdersService`: `PostOrder`, `PostOrderAsync`, `GetOrders`, `GetOrderState`, `CancelOrder`, `ReplaceOrder` | |
| | `OrdersStreamService`: `OrderStateStream`, `TradesStream` | |
| | `UsersService`, `OperationsService`, | |
| | `StopOrdersService` | |
| | `SandboxService` | |

| Area | Service / methods | Use |
|---|---|---|
| Instruments | `InstrumentsService`: instrument search, shares, futures, specs, trading schedules | Asset catalog, identifiers, lots, tick size, futures expiration |
| History and quotes | `MarketDataService`: `GetCandles`, `GetLastPrices`, `GetLastTrades`, `GetOrderBook`, `GetTradingStatus`, `GetTechAnalysis` | History, realtime snapshot, order book, trades, instrument status |
| Market streams | `MarketDataStreamService` | Candles, order book, anonymous trades, last price and statuses |
| Orders | `OrdersService`: `PostOrder`, `PostOrderAsync`, `GetOrders`, `GetOrderState`, `CancelOrder`, `ReplaceOrder` | Manual and automated trading |
| Order streams | `OrdersStreamService`: `OrderStateStream`, `TradesStream` | Track order and trade status without constant polling |
| Accounts and portfolio | `UsersService`, `OperationsService`, related stream services | Balance, positions, operation availability, operations history |
| Conditional orders | `StopOrdersService` | Stop orders when supported for the instrument and mode |
| Testing | `SandboxService` | Test order submit/lifecycle scenarios without real money |

**Historical candles `GetCandles`.** The request accepts `from` and `to` in UTC, `instrumentId`, interval, optional `limit` and candle source type. Intervals from 5 seconds to a month are available in the API, but the depth of the period and the maximum number of candles depend on the interval and may differ by instrument.

Current guidelines from the documentation:

| | | |
|---|---:|---|
| | 2500 | |
| | 1250 | |
| | 2500 | |
| | 2400 | |
| | 1200 | |
| | 750 | |
| | 2400 | |
| | 1200 | |
| | 2400 | |
| | 1200 | |
| | 2400 | |
| | 2400 | |
| | 700 | |
| | 2400 | |
| | 300 | |
| | 120 | |

| Interval | Approximate max `limit` | Single-request depth |
|---|---:|---|
| 5 seconds | 2500 | up to 200 minutes |
| 10 seconds | 1250 | up to 200 minutes |
| 30 seconds | 2500 | up to 20 hours |
| 1 minute | 2400 | up to 1 day |
| 2 minutes | 1200 | up to 1 day |
| 3 minutes | 750 | up to 1 day |
| 5 minutes | 2400 | up to 1 week |
| 10 minutes | 1200 | up to 1 week |
| 15 minutes | 2400 | up to 3 weeks |
| 30 minutes | 1200 | up to 3 weeks |
| 1 hour | 2400 | up to 3 months |
| 2 hours | 2400 | up to 3 months |
| 4 hours | 700 | up to 3 months |
| 1 day | 2400 | up to 6 years |
| 1 week | 300 | up to 5 years |
| 1 month | 120 | up to 10 years |

For second candles, only the history for approximately the last month is available. Data about the first available minute and daily candle can be obtained from the tools service methods (`first_1min_candle_date`, `first_1day_candle_date`). Do not assume that the history of all instruments begins on the same date.

### 2.2. MOEX ISS

MOEX ISS is an HTTP API that provides data from the Moscow Exchange markets: the structure of trading engines and markets, trading modes, instruments, descriptions, candles, anonymous transactions, quotes and historical results.

Practical role of MOEX ISS in the project:

- an independent source of exchange data for history and reconciliation with broker data;
- obtaining directories `engine/market/board/security`;
- downloading data on instruments that are inconvenient or impossible to fully cover through the brokerage history;
- preparing your own historical samples for research and backtesting.

MOEX documentation notes that some unsubscribed market information is available with a delay; realtime access and individual historical data sets are subject to subscription and data provision terms. The ISS developer manual specifically states that historical data in the `/iss/history` space (except for indexes) is available to subscribers, and anonymous access to current data usually has a delay of 15 minutes; the glass may also require a subscription. These conditions must be checked against the current contract and the specific market/board before designing the download. Do not build a strategy that requires current quotes on free delayed feed.

The general form of requests is REST/HTTP with a JSON response. Introspection must be done from the general to the specific:

```text
https://iss.moex.com/iss/engines.json
https://iss.moex.com/iss/engines/{engine}/markets.json
https://iss.moex.com/iss/engines/{engine}/markets/{market}/boards.json
https://iss.moex.com/iss/engines/{engine}/markets/{market}/boards/{board}/securities/{SECID}.json
```

Historical selections and candles should be requested using the appropriate `/iss/history` space and/or `/candles` object according to the ISS online reference for a specific market. In requests, use the period `from` / `till`, as well as pagination `start`. It is important to read the list of `columns` from each response block rather than relying on a fixed order of fields in the JSON array.

At MOEX, an instrument should not be identified only by a ticker. You need a trading mode context: at least `engine`, `market`, `board`, `SECID`.

### 2.3. SDK `invest-js`: what to use

The user's link leads to the new T‑Bank repository `invest-js`. It is important not to confuse it with the old package `@tinkoff/invest-js`, which was published a long time ago and has a different API model.

The current line of `@ttech-pub/*` packages as of the research date includes:

| | | |
|---|---|---|
| `@ttech-pub/invest-sdk-node` | | |
| `@ttech-pub/invest-sdk-web` | | |
| `@ttech-pub/invest-core` | | |
| `@ttech-pub/grpc-node-client` | | |
| `@ttech-pub/grpc-web-client` | | |
| `@ttech-pub/invest-rest-client` | HTTP/JSON | |
| `@ttech-pub/invest-engine-node` | | |

| Package | Purpose | Recommendation |
|---|---|---|
| `@ttech-pub/invest-sdk-node` | High-level SDK for Node.js | **Primary choice for backend and worker processes** |
| `@ttech-pub/invest-sdk-web` | Browser SDK via gRPC-Web | Read-only browser scenarios only; proxy trading through the backend |
| `@ttech-pub/invest-core` | Shared domain logic, `Decimal`, price converters and common types | Use for money and price calculations |
| `@ttech-pub/grpc-node-client` | Low-level gRPC Node.js client | When you need access below SDK commands or middleware |
| `@ttech-pub/grpc-web-client` | Low-level gRPC-Web client | For low-level browser integration |
| `@ttech-pub/invest-rest-client` | HTTP/JSON REST client | REST alternative where it is simpler or available |
| `@ttech-pub/invest-engine-node` | Strategy and backtesting engine for Node.js | Evaluate before deciding to use whole package or parts only |

As of the date of research, the published npm pages show version `1.61.0` for packages in this line; this is a snapshot as of November 8, 2026, not a promise that the version will remain up to date at the time of installation. Before development, check the `npm view` and release notes, and then commit the agreed upon versions. The new SDK line is focused on TypeScript: commands with typed inputs/outputs, RxJS `Observable` for stream subscriptions and `Decimal` instead of calculating prices in the usual `number`. The package documentation for the web version contains examples of the commands `GetSharesCommand`, `GetCandlesCommand`, `GetOrderBookCommand`, `GetMarketdataStreamCommand`, `CreateOrderCommand` and `GetPositionsCommand`; The Node.js version is intended for server use and additionally contains support for sandbox and certificates from the Ministry of Digital Development.

**Recommended integration strategy:** wrap the SDK with its own `BrokerGateway` interface. Do not use T‑Bank classes directly in strategies, UI and database tables. Then the transition to a new version of the SDK or another broker will not affect the domain model of the application.

Installation example (check peer dependencies and version compatibility according to the README of the selected release):

```bash
pnpm add @ttech-pub/invest-sdk-node @ttech-pub/invest-core
```

If the selected Node SDK version requires a separate transport package, install the consistent version of `@ttech-pub/grpc-node-client`. All packages `@ttech-pub/*` should be fixed in one compatible version, the lock file should be stored in Git. Don't update the SDK automatically without regression tests.

**Key takeaways for choosing an SDK:**

- For the server, use `invest-sdk-node`, and not the web client.
- Do not put full-access token in React/Vite bundle, `VITE_*`, localStorage or browser variables.
- `Decimal` used throughout the financial path: quote → position size calculation → rounding by price step → order → PnL.
- `invest-engine-node` should be considered as a ready-made candidate module. Before accepting, check: what types of data it expects, how commissions/slippage/partial executions are implemented, how strategy versions are serialized, and whether replay is supported. The presence of the name “backtesting engine” does not in itself guarantee correct accounting of futures, sessions and brokerage commissions for MOEX.

---

## 3. Proposed architecture

Start with a **modular TypeScript monolith**, not a dozen microservices. Separate processes by purpose and leave common domain packages. As the load increases, individual worker processes can be carried out independently.

```text
┌─────────────────────────────────────────────────────────┐
│                    React Web UI                         │
│ watchlists · charts · signals · orders · portfolio      │
└───────────────────────────┬─────────────────────────────┘
                            │ REST + WebSocket/SSE
┌───────────────────────────▼─────────────────────────────┐
│                Backend API (Fastify/Nest)                │
│ auth · query API · command API · user settings           │
└─────────┬────────────────┬───────────────────┬───────────┘
          │                │                   │
┌─────────▼──────┐ ┌───────▼────────┐ ┌────────▼─────────┐
│ Market Data    │ │ Strategy       │ │ Execution        │
│ collector      │ │ worker         │ │ worker           │
│ T-Invest       │ │ indicators     │ │ risk checks      │
│ MOEX ISS       │ │ signals        │ │ order lifecycle  │
└─────────┬──────┘ └───────┬────────┘ └────────┬─────────┘
          │                │                   │
          └────────────────┼───────────────────┘
                           │
               ┌───────────▼───────────┐
               │ Persistence & Events  │
               │ PostgreSQL/Timescale  │
               │ Redis (optional)      │
               │ raw files / Parquet   │
               └───────────────────────┘

External providers:
  T-Invest API  ← market data, account, orders, streams
  MOEX ISS      ← exchange metadata, history, verification
```

### 3.1. Components

**Frontend - React + TypeScript.** Market monitoring screen, charts, list of instruments, signal feed, manual order form, positions, active orders, trade log and auto trading status. Frontend should not have direct access to the full-access API token.

**Backend API - Fastify or NestJS.** User authorization, REST endpoints for the UI, broadcasting updates via WebSocket/SSE, managing strategy settings and trading modes. For a small project, Fastify is easier; NestJS is useful if you need a strict modular structure and DI.

**Market Data Worker.** Historical loading, realtime subscriptions, gap checking, normalization, deduplication and data storage.

**Strategy Worker.** Recalculation of indicators, processing of closed candles/market events, launching strategies and creating signals.

**Execution Worker.** The only part of the system that has the right to send real orders. Checks risks and trading restrictions, sends an order, tracks its status and synchronizes transactions.

**Storage.**

- PostgreSQL + TimescaleDB - instruments, candles, signals, orders, deals, positions, settings, backtesting results. At the start, we will accept regular PostgreSQL with time partitioning.
- Redis - cache of latest quotes, blocking, task queues (for example, BullMQ), short-lived states of stream connections. MVP can be started without Redis.
- Object storage (MinIO/S3) or file storage with Parquet - optional for raw archives, large trade/orderbook series and backtesting datasets.

### 3.2. Example monorepo layout

```text
apps/
  api/                    # HTTP API realtime gateway UI
  worker-market-data/     # streaming
  worker-execution/       # risk checks

packages/
  domain/                 # Instrument, Candle, Signal, Order, Position
  broker-tinvest/         # @ttech-pub/invest-sdk-node
  marketdata-moex-iss/    # MOEX ISS
  marketdata/             # backfill
  strategy-engine/        # runtime
  risk-engine/            # sizing, pre-trade controls
  execution/              # order state machine reconciliation
  backtest/               # event-driven simulator
  persistence/            # repositories, migrations, queries
  config/                 # env schema runtime config
  observability/          # logs, metrics, tracing

infra/
  docker-compose.yml
  migrations/
  grafana/
  prometheus/
```

---

## 4. Domain model and instrument identifiers

This is one of the most important sections. A common mistake is to use only `ticker` and treat it as globally unique.

### 4.1. Normalized instrument

Create your own `Instrument` entity, not equal to the structure of a specific API:

```ts
export type Instrument = {
  assetType: 'share' | 'bond' | 'etf' | 'future' | 'currency' | 'index';
  ticker: string;
  name: string;
  exchange: 'MOEX';
  currency?: string;
  lotSize: number;
  minPriceIncrement: string;     // Decimal string
  priceType: 'currency' | 'point';
  brokerUid?: string;            // T-Invest instrument_uid
  brokerPositionUid?: string;
  figi?: string;                 // / legacy
  isin?: string;
  moexEngine?: string;
  moexMarket?: string;
  moexBoard?: string;
  moexSecid?: string;
  tradingStatus?: string;
  expirationDate?: string;
  underlyingInstrumentId?: string;
  contractValue?: string;        // Decimal string
  metadata: Record<string, unknown>;
};
```

T‑Bank recommends using `uid`; FIGI is marked as a deprecated identifier. The combination `ticker + class_code` is important for determining the trading position in the T‑Bank API. In MOEX ISS, `engine`, `market`, `board`, `SECID` are essential. Store all identifiers separately and link them through the `instrument_provider_ids` table.

### 4.2. Catalog tables

`instruments` is the internal entity of the instrument.
`instrument_provider_ids` - matches `provider`, `provider_instrument_id`, `class_code`, `board`, `market`, `engine`.
`instrument_specs` - history of specifications with `valid_from` / `valid_to`: lot size, tick size, currency, multiplier, futures price type.
`trading_sessions` — trading sessions and calendar for the market/instrument.

Don't rewrite a specification without a history. Lot sizes, price increments, futures parameters and trading statuses may change; historical calculations must use parameters current at the date of the transaction.

### 4.3. Futures specifics

For a futures contract, additionally store:

- unique UID of a specific contract and series code (`ticker + class_code`, for T‑Invest class_code is usually `SPBFUT`);
- basic asset (`basic_asset` / `basic_asset_position_uid` in the T‑Bank model);
- underlying asset category: `commodity` | `equity_index` | `currency` | `share` | `other`;
- expiration date and date of last call;
- boundaries of available history (`first_1min_candle_date`, `first_1day_candle_date`);
- price in points or payment currency (`priceType`);
- point value / contract multiplier (`minPriceIncrementAmount`);
- lot size and warranty requirements, if provided;
- open interest, if it is available in the stream;
- rules for moving to the next contract (roll schedule).

`Indicatives` (for example, the IMOEX index) are individual non-executable series of the underlying asset. Their candlesticks cannot be replaced by the history of the futures contract. Load the history of commodity/index futures using the `instrument_uid` of a specific contract; Fix the coating in the coverage matrix (BL-039). An additional source of FORTS candles is MOEX AlgoPack (`boards/rfud/.../candles.json`), not a T‑Invest ingestion blocker.

Do not combine different series of futures into one time series without explicit roll logic. A continuous back-adjusted series is suitable for certain types of analysis, but is not an executable tool. Please indicate the specific contract in your application.

To convert the cost of futures and bond prices, use suitable SDK converters (`FuturesPriceConverter`, `BondsPriceConverter`) or your own implementation that has passed unit tests on the specifications. It cannot be assumed that the futures price in points is equal to the cash price of the contract.

---

## 5. Market data collection and storage

### 5.1. Datasets

Don't try to assemble everything in the first iteration. First you need spark plugs and specifications; further - last price, trades and order book.

| | | |
|---|---|---|
| | tick size, lot size, contract specs | P0 |
| OHLCV candles | | P0 |
| Last price / best bid-ask | | P0 |
| Trading status / schedule | | P0 |
| | | |
| Trades | | P1 |
| Order book | | P1 |
| Open interest | | P1 |
| tick/orderbook history | | P2 |

| Dataset | Why needed | Priority |
|---|---|---|
| Instruments and specifications | Catalog, tick size, lot size, contract specs | P0 |
| OHLCV candles | Charts, indicators, backtesting | P0 |
| Last price / best bid-ask | Price freshness checks and execution | P0 |
| Trading status / schedule | Block trading outside allowed mode | P0 |
| Portfolio and positions | Position size and risk checks | P0 for trading |
| Trades | Trade flow, volume and impulse analysis | P1 |
| Order book | Spread, liquidity, market depth | P1 |
| Open interest (futures) | Derivatives market analysis | P1 |
| Full tick/order book history | Microstructure and precise replay | P2 |

### 5.2. Candle shape

Normalize all sources into a single contract:

```ts
export type Candle = {
  instrumentId: string;
  provider: 't-invest' | 'moex-iss';
  interval: '5s' | '10s' | '30s' | '1m' | '5m' | '15m' |
            '30m' | '1h' | '2h' | '4h' | '1d' | '1w' | '1M';
  timeStart: string;             // ISO UTC
  timeEnd: string;               // ISO UTC
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  volumeUnit: 'lots' | 'contracts' | 'shares' | 'unknown';
  turnover?: string;
  isClosed: boolean;
  sourceRevision?: string;
};
```

Store prices and monetary amounts in the Decimal string or in the exact decimal/numeric database type. Don't use IEEE-754 `number` as the source of truth for price and money. Store all internal timestamps in UTC; For display use `Europe/Moscow` and take into account real trading session schedules.

### 5.3. Historical loading

Implement a unified bootloader interface:

```ts
interface HistoricalMarketDataProvider {
  getCandles(input: {
    instrumentId: string;
    interval: Candle['interval'];
    from: Date;
    to: Date;
  }): Promise<Candle[]>;
}
```

Implement two adapters:

- `TInvestHistoricalProvider` - `GetCandles` and, where useful, annual archives `history-data`.
- `MoexIssHistoricalProvider` - MOEX ISS JSON, pagination, reference books and available historical candles.

Bootstrap algorithm for each tool:

1. Obtain and store the specification and identifiers from both providers.
2. Determine the available history depth for a specific interval.
3. Create a `history_import_job` with a date range and checkpoint.
4. Divide the range into windows that do not exceed the limitations of the corresponding API.
5. Request each range with a rate limiter and retry/backoff for temporary errors.
6. Convert the data to a common format, check the fields and normalize the time.
7. Perform an upsert using the unique key `(instrument_id, interval, time_start, provider)`.
8. Check the number of candles and period boundaries, save cursor/checkpoint.
9. Write gaps in `data_gaps`, rather than creating artificial candles with zero volume.
10. Re-go through the small window at the import border to correct incomplete/late updated data.

For T-Invest, `GetCandles` is limited by interval and `limit`, so the historical depth must be loaded in a loop of non-overlapping or controlled overlapping windows. Don't query one huge range in hopes of getting all the records.

For MOEX ISS use `start` for pagination while the API returns records; `columns` metadata should be used to match values. Check the availability of `/iss/history` for a specific market/instrument in advance - do not assume that historical data is available without a subscription for all instruments.

### 5.4. Current-day catch-up

The T‑Bank historical ZIP archive does not contain the current trading day. Therefore, set up two independent threads:

- nightly/periodic task - downloading archives and backfill for completed days;
- realtime stream - receiving current data during the session.

After the session is completed, do a reconciliation: compare the last realtime candle with the historical source and update the candle if the source has corrected the data. Do not consider the candle final until it closes; for bar closing strategies, pass `waitingClose: true` or check the interval yourself.

### 5.5. Quality validation

For each download, check:

- `low <= open <= high` and `low <= close <= high`;
- non-negative volume;
- absence of duplicates by key;
- chronological order;
- correct correspondence to the timestamp of the trading session;
- reasonableness of gaps and jumps relative to the previous candle;
- sources and versions of specifications;
- the presence of gaps that are explained by non-trading time, and gaps that require backfill.

If data from T‑Invest and MOEX ISS differ, store them separately and keep statistics of discrepancies. Don't mix values ​​without a precedence rule. For backtesting, select one source as canonical at the level of a specific strategy/dataset.

---

## 6. Realtime market data

### 6.1. Streams

First of all, implement one management service, market-data subscriptions. It should manage subscriptions centrally, rather than creating a connection for each UI screen.

Recommended types of T‑Invest subscriptions:

- candles for the selected set of instruments and timeframes;
- impersonal transactions;
- a glass with the required depth;
- last price;
- change of instrument status.

T‑Invest has restrictions on the number of simultaneous stream connections and subscriptions. The current table of limits indicates, in particular, a limit of 300 simultaneous subscriptions to candles/glasses/trades in one market-data stream and a limitation on the frequency of sending certain types of messages (for glass and candles - an interval of about 100 ms per subscription). Plan subscriptions with reserve, combine tools into threads and do not re-subscribe every time the interface is rendered.

### 6.2. Stream connection reliability

Stream manager must have the following states:

`DISCONNECTED → CONNECTING → CONNECTED → DEGRADED → RECONNECTING`.

Required features:

- reconnect with exponential backoff and jitter;
- ping/heartbeat and control of the last event;
- restoration of subscriptions after reconnect;
- detection of stale data;
- record the last sequence/timestamp, if available;
- running backfill after missing events;
- metrics for latency, number of reconnects and number of lost/duplicated events.

On the consumer side, all events must be idempotent. For candles, the key is instrument + interval + start time. For transactions, use the transaction id/number if it is provided by the source; if there is no unique identifier, use a careful composite key and store the raw event.

### 6.3. UI data presentation

Show not only the price, but also the quality of the data:

- timestamp of last update;
- source of price;
- stream status;
- delay flag/stale;
- current trading status;
- reconnect/data gap indicator.

Automated trading should be disabled if the critical price is out of date, the connection is lost, the instrument is paused or the trading status is unknown.

---

## 7. Analytics and signals

### 7.1. Analytics layers

Do not mix indicator calculations, market interpretation and order generation.

1. **Features:** technical features (returns, volatility, volume ratio, ATR, spread, open interest delta).
2. **Indicators:** SMA, EMA, RSI, MACD, ATR, Bollinger Bands, VWAP, OBV, etc.
3. **Market context:** trend/flat, volatility, liquidity, session, calendar events.
4. **Strategy rules:** conditions for entry/exit and cancellation of the scenario.
5. **Signal:** an explainable event with direction, price levels, expiration date and reasons.
6. **Trade proposal:** proposal of a transaction with a calculated volume and risk.
7. **Execution:** real brokerage order, executed only after risk checks.

### 7.2. Signal contract

```ts
export type TradingSignal = {
  id: string;
  strategyId: string;
  strategyVersion: string;
  instrumentId: string;
  timeframe: string;
  direction: 'buy' | 'sell' | 'close' | 'hold';
  status: 'new' | 'accepted' | 'rejected' | 'expired' | 'executed';
  createdAt: string;
  validUntil: string;
  referencePrice: string;
  entryZone?: { min: string; max: string };
  stopLoss?: string;
  takeProfit?: string[];
  reasons: string[];
  features: Record<string, string | number | boolean>;
  dataQuality: 'good' | 'delayed' | 'stale' | 'incomplete';
};
```

The signal must contain **why** it appeared and **under what conditions it will cease to be relevant**. The signal should not directly call `PostOrder`.

### 7.3. Starter strategies

For the first version, several transparent algorithms are sufficient:

| | | |
|---|---|---|
| Moving average crossover | EMA(short) EMA(long) | |
| RSI mean reversion | | |
| Breakout | | |
| Volume anomaly | | |
| ATR stop / trailing exit | | |

| Strategy | Example condition | What to verify |
|---|---|---|
| Moving average crossover | EMA(short) crosses EMA(long) | Trend filter, false crosses in ranges |
| RSI mean reversion | RSI leaves extreme zone and confirms reversion | Do not fade strong trends without a filter |
| Breakout | Close above/below lookback high/low | Volume/volatility filter, false breakout |
| Volume anomaly | Volume well above rolling baseline | Compare same session phases |
| ATR stop / trailing exit | Stop at k × ATR distance | Gap risk, tick size and stop feasibility |

An indicator is a sign, not a ready-made strategy. For each rule, set the time frame, calculation moment (closed candle/each event), filters, exit rules and risk parameters.

### 7.4. Signal explanation

For the user to generate a structured explanation:

- what conditions worked;
- which filters passed/failed;
- price and timestamp of the data on which the signal is based;
- expected entry area;
- invalidation level;
- calculated stop, target and risk/profit;
- known restrictions (spread, low liquidity, proximity to expiration, delayed data).

AI/LLM can be added as a layer of explanation and summarization of market context. Do not instruct LLMs to independently select the number of lots or submit applications directly. Critical risk rules must be deterministic and testable.

---

## 8. Backtesting and strategy evaluation

Backtesting is a separate mandatory circuit. Historical candles do not automatically become valid backtests.

### 8.1. Simulator requirements

The simulator must take into account:

- exact time of signal appearance and data availability at this moment;
- execution no earlier than the next possible trading event;
- price step and lot size;
- bid/ask spread and slippage;
- broker/exchange commissions and other applicable costs;
- partial execution and lack of liquidity;
- trading sessions, auctions, breaks and non-trading days;
- stop execution when there is a gap through the level;
- limit orders that could not be executed even if the candle touched the price;
- correct instrument specifications on the date of the event;
- expiration and transfer of futures;
- corporate actions for shares if they affect the series.

**Do not allow look-ahead bias:** a signal at the closing of a candle cannot be executed at the closing price of the same candle, if in reality the price became known only after its completion. For intracandlestick stops, OHLC is not enough to reliably know the high/low order; need a conservative script or tick/orderflow data.

### 8.2. Metrics

Required outcome metrics:

- net PnL after commissions and slippage;
- maximum drawdown and recovery duration;
- Sharpe / Sortino (with a reservation about the frequency of data and the correctness of annualization);
- profit factor;
- expectancy for a deal;
- win rate and average win/loss;
- number of transactions, turnover, market exposure;
- commissions as a share of gross PnL;
- result by instrument, direction, day of week and market regime.

### 8.3. Testing methodology

1. Divide the history into train / validation / out-of-sample by time.
2. Use walk-forward testing.
3. Do not select hundreds of parameters on the same test area.
4. Compare with a simple benchmark (for example, buy-and-hold or zero strategy).
5. Save an unchangeable version of the strategy, configuration and dataset ID for each run.
6. Perform a stability test: change commissions, slippage and input parameters within reasonable limits.
7. After the historical test, move on to paper trading using new data that was not used when developing the strategy.

`@ttech-pub/invest-engine-node` is worth checking out as a possible basis for a strategy/backtest engine. If its simulator does not take into account all the listed features, use it for indicators/rules or a prototype, and implement the execution simulator yourself. T‑Bank API provides historical quotes and trading methods; The application must implement the methodology for testing the trading hypothesis itself.

---

## 9. Manual trading

Manual trading should be implemented before automatic trading and become the basis for a general execution mechanism.

### 9.1. Primary workflow

1. The user selects a tool from the catalog.
2. UI shows price, last updated time, bid/ask, spread, trading status and positions.
3. The user creates an order or opens an offer from a signal.
4. Backend receives the latest specification, account status and current market data.
5. Risk Engine calculates the allowable volume and validates the application.
6. UI shows preview: direction, type, price, number of lots, estimated amount, stop/risk, commission/reservations.
7. The user confirms the action explicitly.
8. Execution Worker sends the request via T‑Invest API and saves `order_id`.
9. The status is tracked through `OrderStateStream`/`TradesStream`, and, if necessary, through `GetOrderState` and `GetOrders`.
10. After the transaction, positions, PnL and execution log are updated.

### 9.2. Order types

T‑Invest API documents limit, market and best price orders, as well as time-in-force options `DAY`, `FILL_AND_KILL`, `FILL_OR_KILL` (with restrictions on individual modes/instruments). A separate `StopOrdersService` is responsible for stop orders.

Recommendations for the interface:

- by default offer a **limit** order;
- mark a market order as potentially dangerous due to slippage;
- before confirmation, show the spread and available liquidity of the order book;
- do not promise execution of the stop price in the event of a gap or lack of counter liquidity;
- for futures, explicitly display the price in points/currency, point value and contract size.

T‑Bank documentation warns that a market order may be executed at several order book levels and at a less favorable price if there is insufficient liquidity at the best level. Therefore, a market order should not be considered a guaranteed execution at the last price.

### 9.3. Order state machine

Store the request state as its own state machine:

```text
CREATED
  └─> SUBMITTING
        ├─> NEW / ACTIVE
        │     ├─> PARTIALLY_FILLED
        │     │     ├─> FILLED
        │     │     └─> CANCELLED
        │     ├─> FILLED
        │     ├─> CANCEL_PENDING ─> CANCELLED
        │     ├─> REJECTED
        │     └─> EXPIRED
```

`UNKNOWN` is fundamentally important. If the `PostOrder` call has timeoutd, you cannot blindly repeat the request - the first request could have been accepted. First, check `order_id`, active orders, order status and stream events.

For a `PostOrder` request, generate a unique UID `orderId` and store it until the result is confirmed. In the API, this field is used for idempotency; maximum length is 36 characters. At the database level, additionally ensure the uniqueness of the internal `clientOrderId`.

---

## 10. Controlled automated trading

Enable automatic execution only after backtesting, sandbox and paper trading. Strategy Worker **must not have permission to submit applications**. It publishes `TradeProposal`; Execution Worker accepts it and carries out all checks independently.

### 10.1. Run modes

| | | |
|---|---|---|
| `RESEARCH` | | |
| `MANUAL` | | |
| `PAPER` | | |
| `SANDBOX` | | |
| `LIVE_GUARDED` | | |
| `LIVE` | | |

| Mode | What happens | Requirement |
|---|---|---|
| `RESEARCH` | History, indicators, signals | No broker orders |
| `MANUAL` | Signals → proposal → user confirmation | Primary safe operating mode |
| `PAPER` | Simulate orders on realtime data | Compare with realistic fills |
| `SANDBOX` | Send orders to T‑Bank sandbox | Validate API/order lifecycle, not real liquidity quality |
| `LIVE_GUARDED` | Live trading with tight limits and controls | Allowed whitelist, low size cap, kill switch |
| `LIVE` | Auto execution within approved limits | Only after risk review and extended paper test |

In production, start with `LIVE_GUARDED`: one strategy, one or two tools, minimum volume, loss limit and manual control.

### 10.2. Pre-trade Risk Engine

Before each application, check:

1. Global `kill switch` is disabled.
2. Is live mode allowed for this strategy, account and instrument?
3. The signal is not expired and has not been executed earlier.
4. Market data is fresh; There is no stale flag and active data gaps.
5. The trading status of the instrument allows the operation.
6. The current session is open for the corresponding mode.
7. The tool complies with the whitelist and the specification is not outdated.
8. The price corresponds to the price step and acceptable price limits.
9. The quantity is a multiple of the lot and does not exceed the application limit.
10. Sufficient cash/assets/margin; current positions and active orders are taken into account.
11. Limits for instrument, strategy, account and daily risk have not been exceeded.
12. There is no other conflicting order or opening transaction for the same instrument.
13. The estimated spread/slippage does not exceed the established threshold.
14. There is an available connection to the broker API and correct authorization.

An example of an abstract position size calculation:

```text
riskBudget = accountEquity × maxRiskPerTrade
lossPerLot = abs(entryPrice - stopPrice) × valuePerPricePointPerLot
             + estimatedFeesPerLot + estimatedSlippagePerLot
quantityLots = floor(riskBudget / lossPerLot)
quantityLots = min(quantityLots, maxLotsByRisk, maxLotsByExposure,
                   maxLotsByBrokerLimits)
```

For stocks and futures, `valuePerPricePointPerLot` is calculated according to the specification of a particular instrument. For the derivatives market, additionally check the guarantee and risk parameters of the account. Do not use a conditional contract value formula that is the same for all futures.

### 10.3. Global and local limits

Recommended configuration parameters (set the values ​​separately, do not include them in the code):

- max risk per trade;
- max daily loss;
- max total drawdown;
- max open positions;
- max notional / max lots per instrument;
- max orders per minute;
- max order value;
- max spread and slippage;
- min liquidity / min book depth;
- allowed trading sessions;
- allowed instruments and strategies;
- max consecutive losses;
- cooldown after rejection, disconnect or abnormal slippage.

When a critical limit is triggered, the system must stop opening new positions, send a notification and go into safe mode. Separately define a policy for already open positions: leave without action, close manually, or execute a pre-agreed scenario. Automatic failure closure can be just as dangerous as no action.

### 10.4. Sandbox: what it validates and what it does not

T‑Bank's Sandbox is a test circuit with virtual accounts and no influence on real funds. It is useful for checking authorization, methods, application formats, status processing and application logic.

However, the documentation has limitations: the sandbox does not calculate some real account metrics, risk rates, margins, and portfolio liquidity. Accounts can be deleted and are stored for a limited period after their last use. Therefore, successful work in the sandbox **does not prove** that the strategy is profitable or that real orders will be executed with the same quality.

A full-fledged PAPER mode on live market data is required separately from sandbox.

---

## 11. API limits, retries, and deduplication

The current T‑Bank documentation contains limits on unary calls, individual trading methods and stream subscriptions. Examples of published limits: quote service - up to 600 unary requests/min, instrument service - up to 200/min, order service - up to 100/min; for `PostOrder` the limit is up to 15 requests/sec, for `CancelOrder` - up to 300/min, for `ReplaceOrder` - up to 300/min, for `PostOrderAsync` - up to 600/min. Actual limits may vary by method, client type, and workload; Before production, double-check the current table.

Implement:

- separate rate limiter for each API class;
- queue of tasks for historical downloads;
- exponential backoff with jitter for `429`, `5xx` and temporary network errors;
- circuit breaker for a degraded provider;
- limiting the number of parallel requests;
- priority of realtime/execution over backfill;
- separate retry policy for read and write methods.

**You cannot automatically retrace a record like a normal GET.** With timeout after `PostOrder` the result is unknown. First, reconciliation based on client order ID, data from active requests and order stream, then the decision to send.

---

## 12. Security

1. Create a separate read-only token for the downloader/analytics, if this corresponds to the current account rights.
2. Keep the full-access token only in the backend execution worker. Do not pass it to the frontend and do not log it.
3. Store secrets in a secret manager or at least in protected environment variables outside the repository.
4. Separate sandbox and production credentials, URLs and configurations.
5. If possible, limit the token to a specific account.
6. Restrict access to the live trading management interface: strong authentication, activity auditing, CSRF protection and session control.
7. Record every action: user, strategy, incoming signal, risk checks, payload orders (without token), broker order ID, status changes.
8. Make an emergency button to stop new requests, and not just hide the button in the UI. The kill switch must be checked by the backend before each send.
9. Periodically check the relevance of T‑Bank certificates and network requirements. The documentation specifically mentions the need for CA certificates from the Ministry of Digital Development of the Russian Federation for some connection configurations.
10. Protect database backups and secrets; restrict access to logs and portfolio uploads.

---

## 13. Application UI

### 13.1. Main sections

**1. Dashboard** - index/watchlist tools, market status, PnL, risk indicators, latest signals, status of data sources.

**2. Market Watch** - table of instruments: ticker, price, change, bid/ask, spread, volume, status, time of last update.

**3. Instrument page** - candlestick chart, volumes, indicators, trades/order of book, fundamental/contract parameters, signals and instrument history.

**4. Signals** - a feed of new signals, filters by strategy/timeframe/instrument, reasons, entry/stop/target, relevance, execution status.

**5. Strategy Lab** - strategy settings, version, parameters, running backtest, comparison of runs, equity curve, drawdown, report.

**6. Trading** — application form, preview, active orders, order history, cancellation/change, execution log.

**7. Portfolio & Risk** - money, positions, average price, unrealized/realized PnL, exposure, margin and risk limits.

**8. Automation** — system mode, allowed strategies/instruments, trading limits, last event, kill switch.

**9. Data Health** - connection status, latency, errors, history omissions, source discrepancy statistics.

### 13.2. UI is not a safety barrier

Trading prohibition, limits and transaction validity checks must be performed on the server. Hiding a button, disabling a form, or checking limits in React alone is not enough.

---

## 14. Application API

An example of an external REST API for the UI (these are the application’s own endpoints, not the T‑Invest API):

```text
GET    /api/instruments
GET    /api/instruments/:id
GET    /api/market/:instrumentId/candles?interval=5m&from=...&to=...
GET    /api/market/:instrumentId/orderbook
GET    /api/market/:instrumentId/trades
GET    /api/signals
GET    /api/signals/:id
POST   /api/signals/:id/accept
POST   /api/signals/:id/reject

GET    /api/strategies
POST   /api/strategies
POST   /api/strategies/:id/backtests
GET    /api/backtests/:id

GET    /api/trading/accounts
GET    /api/trading/positions
GET    /api/trading/orders
POST   /api/trading/order-preview
POST   /api/trading/orders
POST   /api/trading/orders/:id/cancel
POST   /api/trading/orders/:id/replace

GET    /api/automation/status
POST   /api/automation/mode
POST   /api/automation/kill-switch
GET    /api/system/data-health
```

The `POST /api/trading/orders` request must require explicit confirmation and re-run server-side risk checks. In `MANUAL` mode, the server does not accept a trade order without a confirming user action. In `LIVE_GUARDED` orders are initiated only through a separate internal interface with allowed strategies.

For WebSocket/SSE, publish UI events: `quote.updated`, `candle.closed`, `signal.created`, `order.updated`, `trade.executed`, `position.updated`, `data.health.changed`, `automation.state.changed`.

---

## 15. Development plan by stages

The estimates below are a guideline for a single developer with TypeScript/React experience, not a promise of a calendar date. The steps can be adjusted after the technical prototype.

**Readiness indication** (synchronized with [`docs/STATUS.md`](STATUS.md), slice 2026-11-10):

- the stage has the line `Status: DONE | PARTIAL | IN_PROGRESS | TODO`;
- for tasks - `[x]` done, `[~]` partially / MVP, `[ ]` not started.

### Stage 0. Integration readiness and validation

**Status:** DONE

**Goal:** prove that all external integrations are accessible and properly understood.

Tasks:

- [x] create a repository and pnpm workspace;
- [x] configure TypeScript strict, Biome, Vitest (instead of ESLint/Prettier);
- [x] make sure that a brokerage account accessible to the T-Invest API is opened and identified;
- [x] get read-only and sandbox tokens (env schema + `.env.example`);
- [x] install `@ttech-pub/invest-sdk-node` and consistent dependencies;
- [x] make POC requests: list of stocks, list of futures, instrument specification, `GetCandles`, last price, GetAccounts;
- [~] check the stream connection and recovery after disconnect (full stream circuit - stage 3);
- [x] make one request to MOEX ISS for market structure, one instrument and historical candles;
- [x] check certificates and API access from the target runtime;
- [ ] study the sources/README `invest-engine-node` and make a mini-benchmark of its capabilities.

**Result:** a small CLI/script that gets the catalog, history, current price and demonstrates a test connection to the sandbox.

**Acceptance criteria:** no tokens in Git; all requests have typed responses; prices are correctly presented by Decimal; the depth of history from the test list of instruments is known; sandbox and rate limits are documented.

### Stage 1. Instrument catalog and provider layer

**Status:** PARTIAL

**Goal:** uniform identification of instruments across multiple sources.

Tasks:

- [x] design `Instrument`, `InstrumentSpec`, `ProviderInstrumentId`;
- [x] implement `BrokerGateway` and `MarketDataProvider` interfaces;
- [x] implement the T‑Invest API adapter;
- [x] implement MOEX ISS adapter for the structure of markets/regimes/instruments;
- [~] map broker UID to `SECID/BOARDID` (basic mapping is available; full mode coverage is not);
- [~] update the catalog on a schedule and store the history of specification changes (futures catalog snapshot/cache-first; full schedule/versioning - no);
- [~] add filters: stocks, futures, bonds, currencies, active/expired (futures picker by category on chart UI; full multi-asset catalog UI - no).

**Acceptance criteria:** selected instruments can be found by ticker, UID, FIGI (legacy), SECID and exchange mode; an ambiguous ticker does not lead to the selection of the wrong instrument.

### Stage 2. Historical data and storage

**Status:** PARTIAL

**Goal:** reliable import and repeatable history.

Tasks:

- [x] raise PostgreSQL and migrations;
- [~] create catalog tables, candles, import jobs and data gaps (catalog/admin persistence is present; full candle store + jobs/gaps is not);
- [~] implement `GetCandles` with window loading and rate limiter (on-read via T-Invest for chart; durable windowed import - no);
- [ ] implement downloading of annual ZIP archives if it covers the target tool;
- [~] implement MOEX ISS history/candles with pagination (client/path helpers are present; full history import is not);
- [x] normalize times to UTC and values ​​to Decimal;
- [ ] add backfill and nightly reconciliation;
- [x] create an API for reading candles and a chart page (`/charts`, TF `1m|5m|1h`, Fibonacci pivots overlay, session X-scale, zoom/pan).

**Acceptance criteria:** re-import does not create duplicates; gaps are visible; import may continue after restart; volume and intervals were checked using manual sampling; You can build a daily and intraday chart.

### Stage 3. Realtime quotes and data health

**Status:** IN_PROGRESS

**Goal:** stable receipt of current market information.

Tasks:

- [x] create a single stream manager (`StreamConnectionManager` + reconnect backoff);
- [~] implement subscription to last price, candles, trades, book and trading status (candle stream MVP; other channels - none);
- [x] restoration of stream subscriptions (`SubscriptionRegistry`);
- [ ] stale data detection / feed health (RT-07);
- [ ] backfill after reconnect / gap backfill (RT-06);
- [~] sending data to the UI via WebSocket (`/ws/market-data` in API process; chart auto-live + history REST fallback; host in `worker-market-data` - no);
- [ ] monitoring of delays and source status;
- [ ] durable DB upsert stream candles (RT-04 deferred).

**Acceptance criteria:** after the network is disconnected, the connection is restored and subscriptions are returned; omissions are not masked; UI shows the source and time of the update; automatic trading cannot use stale data.

### Stage 4. Indicators and signals

**Status:** PARTIAL

**Goal:** implement a transparent analytical loop.

Tasks:

- [~] select a library/custom implementation of indicators (`@moex/indicators`: Fibonacci Pivot Points; classic SMA/RSI/… - stubs);
- [x] write unit tests on control data sets (for Fibonacci pivots);
- [ ] implement SMA/EMA, RSI, MACD, ATR, Bollinger, VWAP and volume statistics;
- [x] Fibonacci Pivot Points overlay on chart (5m→1D / 1h→1W; on-read API);
- [ ] make a unified Strategy interface;
- [ ] implement 2–3 baseline strategies;
- [ ] save strategy versions and input parameters;
- [ ] generate signals with explanations, action time and data-quality;
- [ ] add UI list of signals and details.

**Acceptance criteria:** the same set of data and one version of the strategy give the same result; the signal is explainable; Receiving the same candle repeatedly does not create a duplicate signal.

### Stage 5. Backtesting and Strategy Lab / 5. Backtesting Strategy Lab

**Status:** TODO

**Goal:** Separate the hypothesis from the simulation result.

Tasks:

- [ ] check `invest-engine-node` using the checklist in section 8;
- [ ] choose: use a ready-made engine, adapt or write a simulator;
- [ ] implement a commission model, slippage, lot size, tick size, trading schedule;
- [ ] implement execution on the next available event;
- [ ] save results and dataset version;
- [ ] create a report with equity, drawdown, PnL and trading statistics;
- [ ] add out-of-sample and walk-forward scenarios.

**Acceptance Criteria:** The simulator does not use future data; commissions and slippage are taken into account; we reproduce the same launch; There are tests for gap, partial fill, expiry and no-liquidity cases.

### Stage 6. Manual trading

**Status:** PARTIAL

**Purpose:** Securely send instructions upon user confirmation.

Tasks:

- [~] connect accounts, positions, order state and operations (Sandbox Admin reads; live order ticket - no);
- [ ] implement preview applications (trade preview; close-preview for sandbox accounts available);
- [ ] implement server-side pre-trade checks for orders;
- [ ] integrate `PostOrder`, `GetOrderState`, `GetOrders`, `CancelOrder`, `ReplaceOrder`;
- [ ] subscribe to order/trade streams;
- [~] implement state machine and `UNKNOWN` state (for sandbox durable ops / timeout→unknown; not full order SM);
- [x] add operation and audit log (Sandbox Admin);
- [~] test partial execution, failure, timeout and cancel race (sandbox fund/close/timeout paths; not live orders).

**Acceptance criteria:** the user sees the confirmed status; timeout does not result in a duplicate request; number of lots/price are validated; Trading is not available when there is a stale quote/closed market/limit limit.

### Stage 7. Paper and Sandbox / 7. Paper Sandbox

**Status:** PARTIAL

**Goal:** test the entire pipeline without risk using real means.

Tasks:

- [ ] implement PAPER broker simulator on live data;
- [x] implement sandbox gateway / Sandbox Admin (E7A: create/sync/fund/close, durable journal/outbox/audit, Admin UI + e2e);
- [ ] run strategies for at least several trading weeks;
- [ ] compare expected and actual signals;
- [~] check reconnect, restart, database outage, provider outage (partially on sandbox/admin and stream MVP);
- [~] test kill switch and daily limits (env defaults safe; full runtime enforcement - no);
- [ ] build a report on errors and execution discrepancies;
- [ ] worker outbox drain for sandbox writes.

**Acceptance criteria:** the system can withstand network failures; applications are not duplicated; all status changes are audited; paper results do not depend on repeated reading of one event.

### Stage 8. Limited LIVE

**Status:** TODO

**Goal:** Real execution of one proven strategy under limited conditions.

Preconditions:

- [ ] strategy frozen and versioned;
- [ ] there are out-of-sample results and paper trading track record;
- [ ] defined max daily loss / per-trade risk / allowed instruments;
- [ ] specifications and margins were checked;
- [ ] there is an emergency shutdown and notifications;
- [ ] configured backup, monitoring, health checks and reconciliation;
- [ ] live token exists only in Execution Worker.

Start with the minimum allowable volume and limited whitelist. In the first weeks, do not enable automatic position increases, averaging, and complex multi-instrument scenarios. After each deviation from the expected performance, conduct a review.

### Stage 9. Expansion

**Status:** TODO

After core stabilization:

- [ ] futures roll strategies and open interest analysis;
- [ ] extended order-flow features;
- [ ] portfolio-level risk and correlations;
- [ ] additional broker adapters;
- [ ] ML models for classifying market modes/searching for anomalies;
- [ ] Telegram/email notifications;
- [ ] multi-account and multi-strategy orchestration.

ML is added after high-quality data has been collected, baseline metrics have been determined, and there is a reproducible benchmark. The neural network should not bypass the risk engine.

---

## 16. Recommended tests

### Unit tests

- Decimal arithmetic and rounding to min price increment;
- calculation of lots and item cost;
- futures conversion point/currency;
- indicators on standard series;
- strategy on a known artificial chart;
- order state machine transitions;
- risk limits and kill switch.

### Integration tests

- requests to T‑Invest sandbox;
- correct choice of production/sandbox URL;
- processing 401/403/429/5xx;
- stream reconnect and subscription restoration;
- download MOEX ISS with pagination;
- saving and re-importing candles;
- reconciliation of positions and orders with the broker.

### E2E / failure tests

- creating a proposal from a signal → preview → confirmation → application → execution;
- timeout after sending the application and subsequent reconciliation;
- partial execution → cancellation of the balance;
- closing of trading/suspension of the instrument;
- stale quote → trade blocking;
- excess daily loss → kill switch;
- restarting Execution Worker with active orders;
- loss of database/Redis/Internet connection.

---

## 17. Operations and monitoring

Minimum metrics:

- API request count, latency, error rate and rate-limit events;
- stream connected/disconnected, reconnect count, last event age;
- number of subscriptions, candles/trades/books per second;
- import lag, jobs failed, data gaps, candle duplicates;
- signal count, rejected/expired signals;
- order submit latency, time-to-ack, partial fills, rejects, unknown order states;
- realized/unrealized PnL, daily loss, exposure, margin;
- worker health, DB connections, queue depth.

Structured JSON logs with `correlationId`, `instrumentId`, `strategyId`, `signalId`, `clientOrderId`, `brokerOrderId`. Do not record tokens, secrets, or full private headers.

Critical alerts: broker API unavailable, stream lost, daily risk exceeded, unknown status of real order, discrepancy between local and broker portfolio, massive data errors.

For live mode, provide daily reconciliation:

1. request active orders;
2. check the status of local requests;
3. download transactions and operations;
4. reconcile positions and balances;
5. detect unknown/lost events;
6. record discrepancies and prohibit new entries until critical discrepancies are resolved.

---

## 18. MVP: what to build in v1

There is no need to immediately build a universal platform. Optimal MVP:

1. Catalog of MOEX instruments: stocks + several selected futures.
2. T‑Invest API adapter and MOEX ISS adapter.
3. Loading historical daily and minute candles.
4. PostgreSQL storage and data quality control.
5. Current price, trading status and stream subscription.
6. Instrument chart and basic indicators.
7. 2 simple strategies and explainable signals.
8. Backtest with commissions and slippage.
9. Manual application with preview and confirmation in sandbox.
10. Journal of orders, transactions and results.

**Do not include auto trading in the MVP.** First, prove the quality of historical data and the correctness of the manual order lifecycle. Next add PAPER and sandbox. Live automation is a separate stage with independent acceptance.

### MVP acceptance exercise

Make an end-to-end script:

- select one liquid MOEX instrument and one futures;
- download at least 12 months of daily candles and available minute history;
- build a chart, EMA(20), EMA(50), RSI(14), ATR(14);
- generate a signal at the intersection of EMA with the RSI/ATR filter;
- run the strategy on history with commissions and slippage;
- when a new signal appears in real time, create a trade proposal;
- show explanation, calculated volume and risk in the UI;
- manually confirm the test application in the sandbox;
- track the status and save the result in a log.

The result of such a task tests most architectural nodes and can become a demo script for the project.

---

## 19. Key technical decisions and anti-patterns

| | |
|---|---|
| | |
| | |
| Signal TradeProposal Order | |
| Execution Worker full-access | |
| | |
| | |
| | |
| | |
| | |
| | |
| | |

| Do | Don't |
|---|---|
| Keep internal instrument UUID and per-provider mapping | Use one ticker as the global unique key |
| Use `Decimal` for prices, money, fees | Do financial math in JS `number` |
| Separate Signal from TradeProposal and Order | Submit orders directly from a strategy |
| Dedicated Execution Worker with full-access token | Give full-access token to the browser |
| Retry reads with backoff; reconcile writes | Auto-retry `PostOrder` after any timeout |
| Respect step price, lot size and futures specs | Assume all instruments trade the same way |
| Store data source and timestamp | Merge feeds without provenance labels |
| Account for delay and stale data | Trade on a price without knowing its age |
| Validate out-of-sample and paper | Treat profitable in-sample backtest as enough for live |
| Use sandbox together with separate PAPER mode | Equate sandbox fills to real market conditions |
| Enforce kill switch on the server | Treat a hidden UI button as trading protection |

---

## 20. Initial technical backlog

Below is the order of tasks from which you can begin implementation.

### Foundation

- [x] Create monorepo `apps/*` and `packages/*`.
- [x] Set up TypeScript strict, lint, format, unit tests.
- [x] Raise PostgreSQL and migrations. _(Compose + SQL migrations via `@moex/persistence`)_
- [x] Describe env schema for T‑Invest production/sandbox and MOEX ISS.
- [x] Add secrets to local `.env`, exclude it from Git. _(`.env.example` + gitignore; local `.env` is operator-owned)_
- [x] Implement `Decimal` helpers and unit tests. _(BL-011)_

### Providers

- [x] Implement `BrokerGateway` interface.
- [x] Connect `@ttech-pub/invest-sdk-node`.
- [x] Get accounts and a catalog of stocks/futures.
- [~] Implement obtaining specifications and trading status. _(spec mapping yes; trading status stream — no)_
- [x] Implement `MoexIssClient` with timeout, pagination and retry.
- [~] Make mapping `instrument_uid ↔ SECID/BOARD/engine/market/board`.

### Data

- [~] Create schema for instruments/specs/candles/jobs/gaps. _(instruments/specs/admin; candles jobs/gaps - none)_
- [~] Implement `GetCandles` import with window loading. _(on-read chart path; durable import - no)_
- [ ] Implement import of annual archives, if the necessary tool is available.
- [~] Implement MOEX ISS history/candles.
- [ ] Add idempotent upsert and data quality checks.
- [x] Build an API and history graph. _(`/charts`, pivots, live WS MVP)_

### Analysis

- [~] Implement basic indicators. _(Fibonacci Pivot Points DONE; classic set - no)_
- [ ] Add baseline strategy interface.
- [ ] Add signal store and deduplication.
- [ ] Make signal detail in the UI.
- [ ] Create the first report backtest.

### Trading

- [~] Connect positions, orders, order state and trades streams. _(Sandbox Admin reads)_
- [ ] Implement `OrderPreview` and risk checks.
- [~] Implement manual requests only in sandbox. _(Sandbox Admin account lifecycle; order ticket - no)_
- [~] Implement state machine and reconciliation. _(sandbox ops UNKNOWN/timeout)_
- [ ] Implement PAPER executor.
- [x] Add kill switch defaults and audit log. _(env + Sandbox Admin audit)_

---

## 21. References and sources used

Document review date: November 8, 2026. External APIs and limits are subject to change; Before implementing a specific method, check its contract with the current reference book.

### T-Invest API — official documentation

- [Getting started and the general model of the T-Invest API](https://developer.tbank-online.com/invest/intro/intro/)
- [Documentation of all API services](https://developer.tbank-online.com/invest/api)
- [Historical quotes and restrictions GetCandles](https://developer.tbank-online.com/invest/intro/intro/load_history)
- [GetCandles - request contract](https://developer.tbank-online.com/invest/api/market-data-service-get-candles)
- [Archive of historical market data](https://developer.tbank-online.com/invest/services/quotes/get_history)
- [Identification of trading instruments](https://developer.tbank-online.com/invest/intro/intro/faq_identification)
- [API and stream subscription limits](https://developer.tbank-online.com/invest/intro/intro/limits)
- [Available protocols: gRPC, gRPC-Web, REST, WebSocket](https://developer.tbank-online.com/invest/intro/developer/protocols/)
- [Tokens and their rights](https://developer.tbank-online.com/invest/intro/intro/token)
- [Sandbox T-Invest API](https://developer.tbank-online.com/invest/intro/developer/sandbox/)
- [Algorithm and features of order execution](https://developer.tbank-online.com/invest/intro/intro/orders_details)
- [Examples of typical scenarios](https://developer.tbank-online.com/invest/intro/intro/cases)
- [MarketDataService](https://developer.tbank-online.com/invest/api/market-data-service)
- [OrdersService](https://developer.tbank-online.com/invest/api/orders-service)
- [MarketDataServerSideStream](https://developer.tbank-online.com/invest/api/market-data-stream-service-market-data-server-side-stream)
- [OrderStateStream](https://developer.tbank-online.com/invest/api/orders-stream-service-order-state-stream)
- [PostOrder - creating an order](https://developer.tbank-online.com/invest/api/orders-service-post-order)
- [GetOrderState - checking order status](https://developer.tbank-online.com/invest/api/orders-service-get-order-state)
- [JS SDK in T‑Bank documentation](https://developer.tbank-online.com/invest/sdk/faq_js)

### SDK `invest-js`

- [T‑Bank invest-js repository](https://opensource.tbank.ru/invest/invest-js)
- [Package `@ttech-pub/invest-sdk-web` and its README/API usage](https://www.npmjs.com/package/@ttech-pub/invest-sdk-web)
- [npm profile with packages `@ttech-pub/*`](https://www.npmjs.com/~ttech-pub?activeTab=packages)
- [Official publication of T‑Bank about the new JS/TS SDK line](https://www.tbank.ru/invest/social/profile/T_InvestAPI/e1c40aaa-72d3-4c75-9e2a-f55491f89a37/)
- [Old package `@tinkoff/invest-js` - not to be confused with the new SDK](https://www.npmjs.com/package/@tinkoff/invest-js)

### MOEX

- [MOEX ISS - official API description](https://www.moex.com/a8531)
- [MOEX Programming interface to the ISS](https://www.moex.com/a2920)
- [MOEX Interfaces - ISS, FAST and other interfaces](https://www.moex.com/a7939)
- [MOEX Trading API / transactional connectivity interfaces](https://www.moex.com/a8589)
- [MOEX ISS interactive API reference](https://iss.moex.com/iss/reference/)

---

## 22. Final recommendation

For the first working version, the following combination is optimal:

- **TypeScript / Node.js backend** - business logic and all brokerage operations.
- **`@ttech-pub/invest-sdk-node` + `@ttech-pub/invest-core`** - the main client of the T‑Invest API and accurate calculations.
- **MOEX ISS adapter** - additional history, exchange structure and independent data reconciliation.
- **PostgreSQL/TimescaleDB** — catalog, candles, signals, orders, deals, positions and backtest results.
- **React UI** - market watch, charts, analytics, signals, manual trading and monitoring.
- **Separate Strategy and Execution Workers** - the strategy only creates an offer, execution separately validates the risk and sends the order.

Recommended order: **history and catalog → realtime → analytics and signals → backtesting → manual trading → paper/sandbox → limited live**. Don't start with automated trading. Quality data, correct tool specifications and a repeatable order lifecycle are more important than the number of indicators and the complexity of the strategy.

