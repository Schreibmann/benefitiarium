# ADR-011: Independent Live Runtime + shared candle stream

## Status

Accepted

## Context

The early chart “Live” MVP (WebSocket `/ws/market-data` + CHART leases) died with the browser tab and did not analyze an instrument universe. We need an independent 24/7 Live Mode over favorites with signal publishing (Telegram later), without a second T-Invest subscription for the same `instrumentUid+interval`.

## Decision

- **Live Mode ≠ chart realtime.** Live is a durable backend session (`LiveRuntime`); the chart is an ephemeral display consumer.
- One **`MarketStreamHub`** owns `StreamConnectionManager` + `SubscriptionRegistry` (API in-process MVP, or `worker-market-data` via `MARKET_STREAM_WORKER_URL`).
- Consumers: `CHART` (gateway) and `STRATEGY` (LiveRuntime) share provider-key ref-counts.
- Live universe = T-Invest `GetFavorites` (not manual CRUD); start/stop via `/api/v1/live/*` and dashboard UI (proxied to `worker-strategy` when `STRATEGY_WORKER_URL` is set).
- Signals: (A) live APPROACH/CROSS/`LEVEL_CONSOLIDATION` alerts on the unclosed candle vs fib+VP levels; (B) closed-bar TSE confirm → `live_signals`. With Telegram env set — durable `market_signals`+`notifications` (alerts topic); outbox `signal.telegram` is audit-only (`delivery: notifications_queue`). Ops/errors → logs/errors topics.
- Hub hostable in `worker-market-data`; Live hostable in `worker-strategy`; empty URLs keep API in-process MVP.
- Hub control plane: async HTTP (`/internal/v1/market-stream`) between API/worker-strategy and `worker-market-data` (no sync child-process IPC).
- Shared Live modules: `@moex/live` package (LiveRuntime, remote hub client, analyzer/alerts/notifier) — single source for API and `worker-strategy`.
- Deferred: post-deploy autostart, durable setup/alert store.

## Consequences

Stopping Live does not drop CHART leases; closing the chart does not stop Live. One provider subscription per key when Live and chart overlap. Live alerts fire on `UPDATING`; entry confirm runs `@moex/strategy-engine` on bar close; Telegram delivery goes through the notifications queue + Grammy worker-notifier.
