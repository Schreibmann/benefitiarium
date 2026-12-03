# Project Status / Статус проекта

**RU.** **Обновлено:** 2026-12-03  
**EN.** **Updated:** 2026-12-03

**RU.** **Версия backlog:** TECHNICAL_BACKLOG **v1.2**  
**EN.** **Backlog version:** TECHNICAL_BACKLOG **v1.2**

**RU.** **Текущий milestone:** M3 realtime + independent Live Runtime · M4 signals (TSE + BL-106…109) · UI foundation  
**EN.** **Current milestone:** M3 realtime + independent Live Runtime · M4 signals (TSE + BL-106…109) · UI foundation

**RU.** **Активная задача:** Recommended STATUS backlog clear (optional polish only)  
**EN.** **Active task:** Recommended STATUS backlog clear (optional polish only)

**RU.** **Следующая задача:** Вне STATUS-optional списка — M2 history, M7 paper runtime, Postgres backtest-run repos, equity UI  
**EN.** **Next task:** Outside STATUS optional list — M2 history, M7 paper runtime, Postgres backtest-run repos, equity UI

**RU.** Статусы живут здесь. Не считайте сообщения агента в чате источником истины без CI/верификации.  
**EN.** Statuses live here. Do not treat agent chat messages as source of truth without CI/verification.

## Milestone / Вехи

| Milestone            | Status / Статус | Notes / Примечания                                                                                            |
| -------------------- | --------------- | ------------------------------------------------------------------------------------------------------------- |
| M0 — Foundation      | DONE            | EPIC E0 verified locally                                                                                      |
| M1 — Providers       | IN_PROGRESS     | E1 nearly complete; BL-017 done                                                                               |
| M2 — Historical Data | TODO            | needs BL-039 live matrix + BL-031                                                                             |
| M3 — Realtime        | IN_PROGRESS     | Hub in `worker-market-data`; Live in `worker-strategy` (HTTP)                                                 |
| M4 — Signals         | IN_PROGRESS     | TSE Phase 0–7 + LiveRuntime + BL-106…109 market triggers / Telegram                                           |
| M5 — Backtesting     | IN_PROGRESS     | Phase 7 orchestrated via `@moex/backtest` + `worker-backtest` + `/api/v1/backtests` / UI; Postgres runs later |
| M6 — Manual Sandbox  | DONE (E7A)      | BL-078…089 on main                                                                                            |
| M7 — Paper           | TODO            | Paper loop in `@moex/strategy-engine` Phase 6; runtime wiring next                                            |
| M8 — Guarded Live    | TODO            | —                                                                                                             |
| UI foundation        | IN_PROGRESS     | UI-001…013, UI-015…017 done; next UI-018 / remaining polish                                                   |

## EPIC E7A (v1.2) / EPIC E7A (v1.2)

| ID     | Status / Статус | Notes / Примечания                                                  |
| ------ | --------------- | ------------------------------------------------------------------- |
| BL-078 | DONE            | Durable command request bodies                                      |
| BL-079 | DONE            | Discovery sync + ACCOUNT_STATUS_ALL                                 |
| BL-087 | DONE            | Safe fund/close                                                     |
| BL-088 | DONE            | Admin API + Postgres durable stores (auto/memory fallback)          |
| BL-089 | DONE            | Admin UI + Playwright e2e (auth gate, create queued, no optimistic) |

## UI design backlog / UI design backlog

**RU.** Spec: [`docs/benefitiarium_visual_concept.md`](benefitiarium_visual_concept.md) · Audit: [`docs/ui/FRONTEND_AUDIT.md`](ui/FRONTEND_AUDIT.md) · Primitives: [`docs/ui/SHARED_PRIMITIVES.md`](ui/SHARED_PRIMITIVES.md) · Responsive: [`docs/ui/RESPONSIVE_PASS.md`](ui/RESPONSIVE_PASS.md) · A11y: [`docs/ui/A11Y_PASS.md`](ui/A11Y_PASS.md) · Visual: [`docs/ui/VISUAL_REGRESSION.md`](ui/VISUAL_REGRESSION.md)  
**EN.** Spec: [`docs/benefitiarium_visual_concept.md`](benefitiarium_visual_concept.md) · Audit: [`docs/ui/FRONTEND_AUDIT.md`](ui/FRONTEND_AUDIT.md) · Primitives: [`docs/ui/SHARED_PRIMITIVES.md`](ui/SHARED_PRIMITIVES.md) · Responsive: [`docs/ui/RESPONSIVE_PASS.md`](ui/RESPONSIVE_PASS.md) · A11y: [`docs/ui/A11Y_PASS.md`](ui/A11Y_PASS.md) · Visual: [`docs/ui/VISUAL_REGRESSION.md`](ui/VISUAL_REGRESSION.md)

| ID     | Status / Статус | Notes / Примечания                                                                      |
| ------ | --------------- | --------------------------------------------------------------------------------------- |
| UI-001 | DONE            | Frontend audit; no duplicate UI kit                                                     |
| UI-002 | DONE            | Tokens + ThemeProvider + FOUC bootstrap                                                 |
| UI-003 | DONE            | App shell sidebar/topbar + `/app` routes                                                |
| UI-004 | DONE            | Shared Button/Card/Badge/Empty/Dialog                                                   |
| UI-005 | DONE            | Landing Page sections + risk disclaimer                                                 |
| UI-006 | DONE            | Dashboard overview empty widgets + layout                                               |
| UI-007 | DONE            | Welcome + onboarding checklist (localStorage)                                           |
| UI-010 | DONE            | Signals filters/list/detail; signal ≠ order                                             |
| UI-011 | DONE            | Strategies create/settings/mode/status shells                                           |
| UI-012 | DONE            | Backtesting params/progress/metrics/compare                                             |
| UI-013 | DONE            | Trading+Portfolio modes; LIVE confirm; empty                                            |
| UI-015 | DONE            | Breakpoints 767/1279/1280; QA 375–1440                                                  |
| UI-016 | DONE            | Skip links, drawer inert, tabs keyboard                                                 |
| UI-008 | DONE            | `/app/market` catalog + `/app/market/:ticker` instrument page (chart embed, Start/Stop) |
| UI-009 | DONE            | Start/Stop + CONNECTING/LIVE/STALE/ERROR badges (subscription + receive freshness)      |
| UI-017 | DONE            | Playwright screenshots Landing/Dashboard × Dark/Light (`test:e2e:visual`)               |

## Fibonacci Pivot Points / chart UX / Fibonacci Pivot Points / UX графика

| Piece / Компонент                      | Status / Статус | Notes / Примечания                                                             |
| -------------------------------------- | --------------- | ------------------------------------------------------------------------------ |
| Pure calculator `@moex/indicators`     | DONE            | ADR formula; 5m→1D / 1h→1W                                                     |
| On-read API candles + pivots           | DONE            | T-Invest via `TINVEST_READ_ONLY_TOKEN` or sandbox token                        |
| Persist `fibonacci_pivot_levels`       | DONE            | Migration 008 + idempotent upsert on API pivot compute                         |
| Pivot workers (ADR Phase 4)            | DONE            | `worker-fib-pivots`: daily/weekly/recalculate/reconcile                        |
| Pivot backfill (ADR Phase 3)           | DONE            | `FIBONACCI_PIVOT_BACKFILL`: bounded lookback + chunked upserts; opt-in via env |
| TanStack Charts UI `/charts/:ticker`   | DONE            | Candles + period-bounded pivot `link`s                                         |
| Timeframes `1m` / `5m` / `1h`          | DONE            | Chart TF switch; pivots on 5m/1h                                               |
| Session X-scale + Reset zoom           | DONE            | Session domain; wheel zoom / drag pan; Reset zoom control                      |
| Preserve viewport across TF            | DONE            | Zoom/pan kept when switching `1m`/`5m`/`1h`                                    |
| Custom wheel zoom / drag pan           | DONE            | Replaces broken TanStack `zoomX` remount loop                                  |
| Futures catalog cache-first picker     | DONE            | Categories + family optgroups; nanostores + API snapshot                       |
| Chart realtime + history REST fallback | DONE            | Chart CHART leases (display only); REJECTED/error → REST                       |
| Independent Live Mode                  | DONE (MVP)      | Futures GetFavorites + live level alerts + TSE closed-bar confirm              |
| Chart route code-split + bootstrap     | DONE            | Lazy admin/chart chunks; skip duplicate warm refresh; catalog UID              |
| Signals                                | DONE            | BL-106…109 market trigger alerts (not trading signals)                         |
| Persist table / workers                | DONE            | BL-107 tables; BL-108/109 workers                                              |

## Horizontal volume (trades VP) / Горизонтальный объём (VP по сделкам)

| Piece / Компонент                            | Status / Статус | Notes / Примечания                                                                                    |
| -------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------- |
| Pure calculator `@moex/indicators`           | DONE            | `HORIZONTAL_VOLUME_TRADES` (+ OHLCV research fallback); POC / VAH / VAL                               |
| History MD day archives                      | DONE            | `GET /history-trades/{YYYY-MM-DD}`; week/month ranges; ~30 files/min throttle                         |
| On-read API `…/indicators/horizontal-volume` | DONE            | `MarketDataProvider.getTrades` → trades VP; meta: `historyTradeDays` / `tradesSource` / `missingDays` |
| Chart overlay                                | DONE            | Right-anchored histogram + POC/VA guides on `/charts/:ticker`                                         |
| OHLCV uniform approximation                  | DONE (research) | Kept in `@moex/indicators` as `HORIZONTAL_VOLUME_OHLCV`; not used by the chart API route              |

**RU.** GetTechAnalysis не отдаёт volume profile. API строит профиль из анонимизированных сделок History MD (дневные архивы за неделю/месяц) плюс опциональный фрагмент `GetLastTrades` за текущий UTC-день. Нужен production read-only токен.  
**EN.** GetTechAnalysis has no volume profile. The API builds VP from History MD anonymized day-trade archives (week/month) plus an optional `GetLastTrades` fragment for the current UTC day. Requires a production read-only token.

## Market trigger signals (BL-106…109) / Рыночные триггер-сигналы (BL-106…109)

| ID     | Status / Статус | Notes / Примечания                                                                                                                          |
| ------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| BL-106 | DONE            | `@moex/signal-triggers`; fib approach/cross; reference-periods in indicators                                                                |
| BL-107 | DONE            | `market_signals` + `notifications` migration and repos                                                                                      |
| BL-108 | DONE            | `apps/worker-signals` favorites 5m/1h evaluator                                                                                             |
| BL-109 | DONE            | `worker-notifier` Grammy + forum topics (alerts/logs/errors); Live queue wire                                                               |
| —      | DONE            | ERRORS topic platform-wide: `@moex/persistence` publisher; API 5xx + candle/Live init; `worker-signals` / `worker-fib-pivots` hard failures |

## Realtime candle stream (E4 / RT slices) / Realtime поток свечей (E4 / срезы RT)

| Slice | Status / Статус | Notes / Примечания                                                                            |
| ----- | --------------- | --------------------------------------------------------------------------------------------- |
| RT-01 | DONE            | SDK note + Candle/HistoricCandle contract test (no stream `is_complete`)                      |
| RT-02 | DONE            | `StreamConnectionManager` + reconnect backoff                                                 |
| RT-03 | DONE            | `SubscriptionRegistry` ref-count / 300 cap / 100 req·min⁻¹                                    |
| RT-04 | DONE            | Mapper + `candles` upsert (`candle_source` key, revision/hash); hub materializer              |
| RT-05 | DONE            | Schedule finalizer (`FINALIZED_BY_SCHEDULE` + late `CORRECTED`); hub tick; calendar gate hook |
| RT-06 | DONE            | Watermarks + GetCandles overlap backfill on reconnect; hub emits recovered closed bars        |
| RT-07 | DONE            | Feed health monitor (HEALTHY/STALE/…); hub snapshot; Live blocks non-actionable               |
| RT-08 | DONE (MVP)      | Internal `/ws/market-data` fan-out; hub local or via `MARKET_STREAM_WORKER_URL`               |
| RT-09 | DONE (MVP)      | Chart CHART leases (display); Independent Live = STRATEGY leases (ADR-011)                    |
| RT-10 | DONE (MVP)      | LiveRuntime: level alerts + TSE entry confirm → notifications queue (Grammy topics)           |
| WS-01 | DONE (slice)    | Stream host in `worker-market-data` + internal HTTP/SSE; Live still in API                    |
| WS-02 | DONE (slice)    | LiveRuntime host in `worker-strategy` + internal HTTP; API proxies `/api/v1/live/*`           |
| WS-03 | DONE (slice)    | Async hub control plane (`fetch` ↔ `/internal/v1/market-stream`); no sync child-process IPC   |
| WS-04 | DONE            | Shared Live modules in `@moex/live` (LiveRuntime + remote hub client; API/worker import)      |
| WS-05 | DONE            | Market helpers dedupe: candle materializer → `@moex/persistence`; hub protocol → broker       |

**RU.** Guide: [`docs/realtime/TINVEST_REALTIME_CANDLE_STREAM.md`](realtime/TINVEST_REALTIME_CANDLE_STREAM.md) (**v1.3**) · ADR: [`docs/ADR/011-independent-live-runtime-shared-stream.md`](ADR/011-independent-live-runtime-shared-stream.md)  
**EN.** Guide: [`docs/realtime/TINVEST_REALTIME_CANDLE_STREAM.md`](realtime/TINVEST_REALTIME_CANDLE_STREAM.md) (**v1.3**) · ADR: [`docs/ADR/011-independent-live-runtime-shared-stream.md`](ADR/011-independent-live-runtime-shared-stream.md)

**RU.** **Live Mode ≠ chart realtime.** Live анализирует избранное 24/7 независимо от UI; график только отображает свечи через CHART leases на том же hub.  
**EN.** **Live Mode ≠ chart realtime.** Live analyzes favorites 24/7 independent of the UI; the chart only displays candles via CHART leases on the same hub.

## Trading Signal Engine / Движок торговых сигналов

**RU.** Spec: [`docs/BENEFITIARIUM_TRADING_SIGNAL_ENGINE_SPEC.md`](BENEFITIARIUM_TRADING_SIGNAL_ENGINE_SPEC.md) · Map: [`docs/trading-signal-engine/REPOSITORY_MAP.md`](trading-signal-engine/REPOSITORY_MAP.md) · Package: `@moex/strategy-engine` (Phase 1–7) · Orchestration: `@moex/backtest` → `worker-backtest` (`/internal/backtest/*`) + API `/api/v1/backtests` + UI `/app/backtesting`.  
**EN.** Spec: [`docs/BENEFITIARIUM_TRADING_SIGNAL_ENGINE_SPEC.md`](BENEFITIARIUM_TRADING_SIGNAL_ENGINE_SPEC.md) · Map: [`docs/trading-signal-engine/REPOSITORY_MAP.md`](trading-signal-engine/REPOSITORY_MAP.md) · Package: `@moex/strategy-engine` (Phase 1–7) · Orchestration: `@moex/backtest` → `worker-backtest` (`/internal/backtest/*`) + API `/api/v1/backtests` + UI `/app/backtesting`.

## Notes / Заметки

**RU.**

- E2E: `pnpm --filter @moex/web test:e2e` (CI installs Chromium); visual: `test:e2e:visual` / `test:e2e:update-snapshots` ([`docs/ui/VISUAL_REGRESSION.md`](ui/VISUAL_REGRESSION.md))
- Admin stores: `SANDBOX_ADMIN_STORE=auto|memory|postgres`
- Quality: Biome + `pnpm precommit`
- Web: `/` Landing · `/app` overview · `/app/market` · `/app/market/:ticker` · `/app/signals` · `/app/strategies` · `/app/backtesting` · `/app/trading` · `/app/portfolio` · `/charts/:ticker` · `/admin/sandbox`
- `pnpm dev` поднимает API + web + `worker-notifier`; Live стартует только из UI; остальные воркеры — `pnpm dev:workers`
- Fibonacci pivots worker: `pnpm dev:worker-fib-pivots` (daily/weekly/reconcile/backfill; favorites or `FIB_PIVOT_INSTRUMENT_UIDS`; backfill via `FIB_PIVOT_BACKFILL_ENABLED`)
- Stream host: `pnpm dev:worker-market-data` + `MARKET_STREAM_WORKER_URL=http://127.0.0.1:8791` (иначе hub in-process в API)
- Live host: `pnpm dev:worker-strategy` + `STRATEGY_WORKER_URL=http://127.0.0.1:8792` (иначе Live in-process в API); для shared hub задайте также `MARKET_STREAM_WORKER_URL`
- Shared Live: пакет `@moex/live` (LiveRuntime, remote hub client, analyzer/alerts/notifier) — единый источник для API и `worker-strategy`
- Shared market helpers: `createCandleStreamMaterializer` в `@moex/persistence`; `INTERNAL_HUB_PREFIX` / hub SSE types в `@moex/broker-tinvest` (API + `worker-market-data`)
- ERRORS topic: `createTelegramTopicPublisher` в `@moex/persistence` (re-export `@moex/live`); API 5xx / candle persist / Live init; hard failures в `worker-signals` и `worker-fib-pivots` → `TELEGRAM_TOPIC_ERRORS`
- Backtest Phase 7: `@moex/backtest` (`runPhase7Backtest` + memory store); API `/api/v1/backtests`; worker `pnpm dev:worker-backtest` на `:8793` (`/internal/backtest/*`); UI `/app/backtesting` показывает real metrics (noop hooks / empty events → 0 trades, без DEMO PnL)

**EN.**

- E2E: `pnpm --filter @moex/web test:e2e` (CI installs Chromium); visual: `test:e2e:visual` / `test:e2e:update-snapshots` ([`docs/ui/VISUAL_REGRESSION.md`](ui/VISUAL_REGRESSION.md))
- Admin stores: `SANDBOX_ADMIN_STORE=auto|memory|postgres`
- Quality: Biome + `pnpm precommit`
- Web: `/` Landing · `/app` overview · `/app/market` · `/app/market/:ticker` · `/app/signals` · `/app/strategies` · `/app/backtesting` · `/app/trading` · `/app/portfolio` · `/charts/:ticker` · `/admin/sandbox`
- `pnpm dev` starts API + web + `worker-notifier`; Live starts only from UI; other workers via `pnpm dev:workers`
- Fibonacci pivots worker: `pnpm dev:worker-fib-pivots` (daily/weekly/reconcile/backfill; favorites or `FIB_PIVOT_INSTRUMENT_UIDS`; backfill via `FIB_PIVOT_BACKFILL_ENABLED`)
- Stream host: `pnpm dev:worker-market-data` + `MARKET_STREAM_WORKER_URL=http://127.0.0.1:8791` (else in-process hub in API)
- Live host: `pnpm dev:worker-strategy` + `STRATEGY_WORKER_URL=http://127.0.0.1:8792` (else Live in-process in API); also set `MARKET_STREAM_WORKER_URL` so STRATEGY/CHART share one hub
- Shared Live: `@moex/live` package (LiveRuntime, remote hub client, analyzer/alerts/notifier) — single source for API and `worker-strategy`
- Shared market helpers: `createCandleStreamMaterializer` in `@moex/persistence`; `INTERNAL_HUB_PREFIX` / hub SSE types in `@moex/broker-tinvest` (API + `worker-market-data`)
- ERRORS topic: `createTelegramTopicPublisher` in `@moex/persistence` (re-exported by `@moex/live`); API 5xx / candle persist / Live init; `worker-signals` + `worker-fib-pivots` hard failures → `TELEGRAM_TOPIC_ERRORS`
- Backtest Phase 7: `@moex/backtest` (`runPhase7Backtest` + memory store); API `/api/v1/backtests`; worker `pnpm dev:worker-backtest` on `:8793` (`/internal/backtest/*`); UI `/app/backtesting` shows real metrics (noop hooks / empty events → 0 trades, no DEMO PnL)

## Next / Дальше

**RU.**

1. _(STATUS optional backlog empty)_ Дальше вне списка: M2 history gate, M7 paper runtime wiring, durable backtest-run repos, equity-curve UI, strategy hook registry для non-noop прогонов

**EN.**

1. _(STATUS optional backlog empty)_ Outside list next: M2 history gate, M7 paper runtime wiring, durable backtest-run repos, equity-curve UI, strategy hook registry for non-noop runs
