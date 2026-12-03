# Benefitiarium

## Русский

Локальный TypeScript-монорепозиторий для торговли на MOEX (T‑Invest / AlgoPack). Сейчас основной вертикальный срез — **E7A Sandbox Admin** плюс market data / Live / pivots / TSE / backtest wiring. **Живая торговля по умолчанию выключена.**

### Риск и ответственность

Торговля на финансовых рынках сопряжена с риском потери капитала. Программное обеспечение предоставляется «как есть», без гарантий. Авторы и контрибьюторы не несут ответственности за убытки от использования. Вы сами принимаете торговые решения и соблюдаете применимое право. Это не инвестиционный совет.

### Что есть сейчас

| Область                  | Состояние                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------- |
| Foundation (M0)          | CI, Postgres, Zod-домен, контракты, stub-воркеры, Vite/React                                       |
| Providers (M1)           | T‑Invest + MOEX ISS адаптеры, `HistoryImportService` (read-only)                                   |
| Sandbox Admin (E7A / M6) | Защищённый CRUD sandbox-аккаунтов через Admin API/UI                                               |
| Futures history coverage | Импорт истории фьючерсов + coverage API/UI                                                         |
| Realtime + Live Mode     | Shared candle stream, LiveRuntime, алерты + TSE confirm → Telegram                                 |
| Workers                  | `worker-market-data`, `worker-strategy`, `worker-fib-pivots`, `worker-backtest`, `worker-notifier` |
| Fibonacci pivots         | Персистентные daily/weekly уровни + reconcile/backfill                                             |
| `@moex/live`             | Out-of-process Live host + hub HTTP/SSE                                                            |
| UI market                | Market pages + visual regression (Playwright)                                                      |
| TSE Phase 7              | Confirm path + `worker-backtest` / `/api/v1/backtests` / `/app/backtesting`                        |
| ERRORS topic             | Worker / pipeline wiring для Telegram **errors**                                                   |

Актуальное DONE / TODO: [docs/STATUS.md](docs/STATUS.md).

### Не сделано / открыто

- M2 / M7 и остальные roadmap-вехи вне текущего вертикаля
- Postgres-backed backtest repositories (часть пути ещё memory / wire)
- Equity curve UI и полный backtest UX
- Durable setup/alert store across restarts
- Autostart Live / полный workers-host productization
- Исполнение ордеров в live (сигнал ≠ ордер, ADR-006)

### Как работают Live Mode и сигналы

**Live Mode ≠ realtime графика.** График держит эфемерные `CHART` leases через `/ws/market-data` и умирает с вкладкой. Live — независимая backend-сессия `LiveRuntime` с `STRATEGY` leases: анализирует вселенную фьючерсов из избранного T-Invest, пока процесс запущен и Live в статусе `RUNNING` / `DEGRADED`. ADR: [docs/ADR/011-independent-live-runtime-shared-stream.md](docs/ADR/011-independent-live-runtime-shared-stream.md). Host может жить в API или в `@moex/live` (HTTP/SSE hub).

#### Алгоритм

Две дорожки: **live-алерты по незакрытой свече** (Telegram) и **подтверждённый вход по закрытию бара** (TSE → `live_signals`).

1. **Вселенная.** Live читает `GetFavorites` и оставляет **только фьючерсы**. CRUD избранного в API = `405`; правки в приложении T-Invest + `POST /api/v1/favorites/sync`.
2. **Start / stream.** `POST /api/v1/live/start` → `STRATEGY` leases на каждый фьючерс × `5m`. Один `MarketStreamHub` с ref-count (общий с CHART). Лимиты T-Invest: 300 подписок / stream, 100 subscribe/min.
3. **Уровни.** Кэш из персистентных Fibonacci pivots (`worker-fib-pivots`: daily/weekly + reconcile/backfill) + volume profile (POC/VAH/VAL). Без VP алерты/setups работают на fib; для TSE `requireSecondaryFamily` ослабляется.
4. **Lane A — live alerts (`UPDATING`).** На актуальную незакрытую свечу: **APPROACH** (дистанция ≤ 0.15 ATR), **CROSS** (смена стороны уровня или новый span бара). Дедуп `(instrument, level, kind)` ≈ 5 мин. Если ≥ **3 CROSS за 15 мин** → один алерт **`LEVEL_CONSOLIDATION`**, дальше approach/cross по уровню глушатся на 15 мин «тишины». При настроенных `TELEGRAM_*` — atomic `market_signals`+`notifications` (topic **alerts**); outbox `signal.telegram` audit-only.
5. **Lane B — entry confirm (closed bar).** На `CLOSE_EMITTED` / `FINALIZED_BY_SCHEDULE`: история → `buildAnalysisSnapshot` → confluence → `TREND_PULLBACK` / `BREAKOUT_RETEST` → `confirmSignal` → `live_signals` (`buy`/`sell`) + Telegram `entry_confirm` (topic alerts) при `accepted`. Сигнал ≠ ордер (ADR-006).
6. **Telegram delivery.** `worker-notifier` (Grammy) доставляет очередь в forum: **alerts** / **logs** / **errors**. Live start/stop → logs; hard failures → errors. Env: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_TOPIC_ALERTS|LOGS|ERRORS`.
7. **Ops.** Dashboard Live: Start / Stop / Sync / Refresh. `LIVE_CANDLE_STREAM_LOG=true` — lifecycle/candle логи.

| Уже есть                                 | Отложено                                               |
| ---------------------------------------- | ------------------------------------------------------ |
| Live alerts + TSE → notifications queue  | Durable setup/alert store across restarts              |
| Grammy forum topics (alerts/logs/errors) | Full MTF context opposition / workers host / autostart |
| Persisted fib pivots + best-effort VP    | Equity curve UI / Postgres backtest repos              |

#### Live API

| Method | Path                     | Notes                                                 |
| ------ | ------------------------ | ----------------------------------------------------- |
| GET    | `/api/v1/live`           | Снимок LiveRuntime                                    |
| POST   | `/api/v1/live/start`     | Запуск Live                                           |
| POST   | `/api/v1/live/stop`      | Остановка Live                                        |
| GET    | `/api/v1/favorites`      | Только фьючерсы GetFavorites                          |
| POST   | `/api/v1/favorites/sync` | Re-pull favorites + resync STRATEGY leases if running |

### Что работает сейчас (E7A Sandbox Admin)

Локально можно прогнать защищённый цикл **Sandbox Account Management**:

1. Разблокируйте Admin UI серверным bearer token (`ADMIN_API_TOKEN`).
2. Создавайте / синхронизируйте / пополняйте / закрывайте **sandbox**-аккаунты через Admin API.
3. Команды долговечные (operation journal + audit + outbox), не fire-and-forget из UI.
4. Записи провайдера **не** выполняет процесс API — только enqueue; worker-execution — путь записи (composition готов; drain ещё развивается).
5. Таймауты → `unknown` (без слепого retry). Close требует preview + confirmation. Funding не может списывать.

#### Маршруты Admin UI

- `/admin/sandbox` — обзор, создание аккаунта, sync all
- `/admin/sandbox/accounts` — список / фильтр
- `/admin/sandbox/accounts/:id` — деталь, fund, close preview
- `/admin/sandbox/operations` — журнал операций

#### Admin API (нужен `Authorization: Bearer <ADMIN_API_TOKEN>`)

| Method | Path                                               | Notes                                    |
| ------ | -------------------------------------------------- | ---------------------------------------- |
| GET    | `/api/v1/health`                                   | Публичный liveness                       |
| GET    | `/api/v1/admin/sandbox/overview`                   | Host, counters, fund policy notes        |
| GET    | `/api/v1/admin/sandbox/accounts`                   | Optional `?status=`                      |
| GET    | `/api/v1/admin/sandbox/accounts/:id`               | Account + portfolio/positions/orders     |
| GET    | `/api/v1/admin/sandbox/operations`                 | Очищенные ошибки                         |
| GET    | `/api/v1/admin/sandbox/operations/:id`             | Polling target after POST                |
| GET    | `/api/v1/admin/sandbox/accounts/:id/audit`         | Append-only audit trail                  |
| POST   | `/api/v1/admin/sandbox/accounts`                   | Create (needs `Idempotency-Key`) → `202` |
| POST   | `/api/v1/admin/sandbox/sync`                       | Global sync → `202`                      |
| POST   | `/api/v1/admin/sandbox/accounts/:id/sync`          | Account sync → `202`                     |
| POST   | `/api/v1/admin/sandbox/accounts/:id/fund`          | RUB amount as decimal string → `202`     |
| POST   | `/api/v1/admin/sandbox/accounts/:id/close/preview` | Open orders/positions snapshot           |
| POST   | `/api/v1/admin/sandbox/accounts/:id/close`         | Preview + confirmation → `202`           |

Production T‑Invest base URL отклоняется для Sandbox Admin. Токены не попадают в ответы API.

### Документация

- [Язык документации](docs/DOC_LANGUAGE.md) — README RU→EN; остальное EN-only
- [Technical backlog](docs/TECHNICAL_BACKLOG.md) (**v1.2**)
- [Roadmap](docs/ROADMAP.md)
- [Status](docs/STATUS.md) — источник истины DONE / TODO
- [ADR-011 Independent Live Runtime](docs/ADR/011-independent-live-runtime-shared-stream.md)
- [Futures history coverage](docs/FUTURES_HISTORY_COVERAGE.md)
- [API contracts](docs/API_CONTRACTS.md)
- [Security](docs/SECURITY.md)
- [ADR index](docs/ADR/)

### Требования

- Node.js 22+ (см. `.node-version`)
- pnpm 10.20+ (`packageManager` в корневом `package.json`)
- Docker Desktop (локальный PostgreSQL)
- Опционально: `psql` в PATH (миграции также через `docker compose exec`)

### Установка

```bash
pnpm install
cp .env.example .env
# edit .env — at minimum set ADMIN_API_TOKEN for Sandbox Admin
docker compose up -d
pnpm db:migrate
```

Важные env (см. `.env.example`):

| Variable                                                | Purpose                                          |
| ------------------------------------------------------- | ------------------------------------------------ |
| `DATABASE_URL`                                          | Подключение Postgres                             |
| `ADMIN_API_TOKEN`                                       | Bearer для Admin API/UI (пусто = admin отключён) |
| `SANDBOX_ADMIN_STORE`                                   | `auto` (default) / `memory` / `postgres`         |
| `TINVEST_SANDBOX_TOKEN`                                 | Live sandbox SDK; пусто → fixture                |
| `TINVEST_BASE_URL`                                      | Только sandbox host для Admin                    |
| `TINVEST_READ_ONLY_TOKEN` / `TINVEST_FULL_ACCESS_TOKEN` | Позже; не в browser                              |

### Локальный запуск

#### Quality gate (как в CI)

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm --filter @moex/web test:e2e   # needs Playwright Chromium
```

Помощники по БД:

```bash
pnpm db:status
pnpm db:migrate
```

Сброс локального тома Postgres:

```bash
docker compose down -v
docker compose up -d
pnpm db:migrate
```

#### Dev-серверы

`apps/api` и workers загружают корневой `.env` через `applyLocalEnvFile()` до `loadEnv`. `pnpm dev` поднимает API + web + `worker-notifier` (Telegram). Live Mode **не** стартует с API — только кнопкой Start в UI. Остальные воркеры опциональны.

```bash
# API (port 3000) + web via turbo (no workers)
pnpm dev

# or separately:
pnpm --filter @moex/api dev
pnpm --filter @moex/web dev   # Vite on http://127.0.0.1:5173

# workers (optional; need DATABASE_URL from .env):
pnpm dev:worker-execution
pnpm dev:worker-market-data
pnpm dev:worker-strategy
pnpm dev:worker-fib-pivots
pnpm dev:worker-backtest
pnpm dev:workers              # all workers
```

Откройте `http://127.0.0.1:5173/admin/sandbox`, вставьте `ADMIN_API_TOKEN`, разблокируйте.

Без `TINVEST_SANDBOX_TOKEN` Admin использует in-process **fixture** sandbox provider (без сети). С sandbox token — реальный T‑Invest sandbox SDK (запись в API-процессе всё ещё отключена).

`SANDBOX_ADMIN_STORE=auto` использует Postgres при доступности для journal/audit/outbox; иначе memory (теряется при рестарте).

### Структура монорепозитория

#### Приложения

| App                       | Role                                                          |
| ------------------------- | ------------------------------------------------------------- |
| `apps/api`                | Fastify HTTP + Sandbox Admin + Live/market routes             |
| `apps/web`                | React/Vite UI including `/admin/sandbox`, market, backtesting |
| `apps/worker-execution`   | Единственный writer команд брокера/sandbox                    |
| `apps/worker-market-data` | Market data jobs / stream host path                           |
| `apps/worker-strategy`    | Strategy / Live-related worker path                           |
| `apps/worker-fib-pivots`  | Daily/weekly fib pivot compute + reconcile/backfill           |
| `apps/worker-backtest`    | Backtest jobs + internal HTTP                                 |
| `apps/worker-notifier`    | Telegram delivery (alerts/logs/errors)                        |

#### Пакеты (выборочно)

| Package                                                                                                   | Role                                                      |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `@moex/domain`                                                                                            | Zod-branded domain types                                  |
| `@moex/contracts`                                                                                         | Ports: providers/gateways, enqueue DTOs                   |
| `@moex/decimal`                                                                                           | Decimal arithmetic helpers                                |
| `@moex/config`                                                                                            | Env schema (`loadEnv`)                                    |
| `@moex/persistence`                                                                                       | SQL migrations, repos, outbox, audit                      |
| `@moex/sandbox-management`                                                                                | SandboxAccountService, sync, close preview, funding rules |
| `@moex/broker-tinvest`                                                                                    | T‑Invest SDK adapters + sandbox-only client               |
| `@moex/marketdata` / `@moex/marketdata-moex-iss`                                                          | Spec versioning + MOEX ISS/AlgoPack path                  |
| `@moex/live`                                                                                              | Out-of-process Live host + hub HTTP/SSE                   |
| `@moex/risk-engine` / `@moex/execution` / `@moex/strategy-engine` / `@moex/backtest` / `@moex/indicators` | Milestone packages (stubs → early scaffolding)            |

### Модель безопасности (кратко)

- Sandbox endpoint allowlist; production host отклоняется для Admin.
- API никогда сам не делает sandbox writes (`allowProviderWrites: false`).
- Idempotency-Key + request hash; конфликт → reject.
- Timeout → operation `unknown`; reconcile перед retry.
- Audit log append-only; секреты редиктятся до persist.
- Kill switch / live trading flags по умолчанию **safe** (`GLOBAL_KILL_SWITCH=true`, `LIVE_TRADING_ENABLED=false`).

### Текущий milestone

**M6 — Manual Sandbox (E7A)** — активный вертикаль Admin; параллельно закрыты крупные срезы realtime / Live / pivots / TSE / workers (см. `docs/STATUS.md`).  
Ранее: M0 foundation готов; M1 providers в основном готов. Paper и guarded live trading — дальше по roadmap.

### Справочник скриптов

```bash
pnpm lint          # Biome
pnpm typecheck
pnpm test          # Vitest across packages
pnpm build
pnpm dev           # API + web + worker-notifier (Live stays stopped until UI Start)
pnpm dev:workers   # all workers (optional)
pnpm dev:worker-execution
pnpm dev:worker-market-data
pnpm dev:worker-strategy
pnpm dev:worker-fib-pivots
pnpm dev:worker-backtest
pnpm precommit     # Biome --staged + typecheck (git hook)
pnpm db:migrate
pnpm --filter @moex/web test:e2e
```

---

## English

Local TypeScript monorepo for MOEX trading (T‑Invest / AlgoPack). The active vertical is **E7A Sandbox Admin**, plus market data / Live / pivots / TSE / backtest wiring. **Live trading is off by default.**

### Risk and responsibility

Trading financial markets involves risk of capital loss. Software is provided as-is, without warranties. Authors and contributors are not liable for losses from use. You make your own trading decisions and comply with applicable law. This is not investment advice.

### What exists now

| Area                     | State                                                                                              |
| ------------------------ | -------------------------------------------------------------------------------------------------- |
| Foundation (M0)          | CI, Postgres, Zod domain, contracts, stub workers, Vite/React                                      |
| Providers (M1)           | T‑Invest + MOEX ISS adapters, `HistoryImportService` (read-only)                                   |
| Sandbox Admin (E7A / M6) | Protected sandbox account CRUD via Admin API/UI                                                    |
| Futures history coverage | Futures history import + coverage API/UI                                                           |
| Realtime + Live Mode     | Shared candle stream, LiveRuntime, alerts + TSE confirm → Telegram                                 |
| Workers                  | `worker-market-data`, `worker-strategy`, `worker-fib-pivots`, `worker-backtest`, `worker-notifier` |
| Fibonacci pivots         | Persistent daily/weekly levels + reconcile/backfill                                                |
| `@moex/live`             | Out-of-process Live host + hub HTTP/SSE                                                            |
| UI market                | Market pages + visual regression (Playwright)                                                      |
| TSE Phase 7              | Confirm path + `worker-backtest` / `/api/v1/backtests` / `/app/backtesting`                        |
| ERRORS topic             | Worker / pipeline wiring for Telegram **errors**                                                   |

Authoritative DONE / TODO: [docs/STATUS.md](docs/STATUS.md).

### Not done / open

- M2 / M7 and other roadmap milestones outside the current vertical
- Postgres-backed backtest repositories (parts still memory / wire)
- Equity curve UI and full backtest UX
- Durable setup/alert store across restarts
- Autostart Live / full workers-host productization
- Live order execution (signal ≠ order, ADR-006)

### How Live Mode and signals work

**Live Mode ≠ chart realtime.** The chart holds ephemeral `CHART` leases via `/ws/market-data` and dies with the browser tab. Live is an independent backend `LiveRuntime` session with `STRATEGY` leases: it analyzes the futures universe from T-Invest favorites while the process is up and Live is `RUNNING` / `DEGRADED`. ADR: [docs/ADR/011-independent-live-runtime-shared-stream.md](docs/ADR/011-independent-live-runtime-shared-stream.md). The host can live in the API or in `@moex/live` (HTTP/SSE hub).

#### Algorithm

Two lanes: **live alerts on the unclosed candle** (Telegram) and **confirmed entry on bar close** (TSE → `live_signals`).

1. **Universe.** Live reads `GetFavorites` and keeps **futures only**. Favorites CRUD via API is `405`; edit in T-Invest app + `POST /api/v1/favorites/sync`.
2. **Start / stream.** `POST /api/v1/live/start` → `STRATEGY` leases per futures × `5m`. One ref-counted `MarketStreamHub` (shared with CHART). T-Invest limits: 300 subs/stream, 100 subscribe/min.
3. **Levels.** Cache from persistent Fibonacci pivots (`worker-fib-pivots`: daily/weekly + reconcile/backfill) + volume profile (POC/VAH/VAL). Without VP, alerts/setups use fib; TSE runs with `requireSecondaryFamily` relaxed.
4. **Lane A — live alerts (`UPDATING`).** On the current open bar: **APPROACH** (distance ≤ 0.15 ATR), **CROSS** (side flip or newly spanning range). Dedup `(instrument, level, kind)` ~5 min. If ≥ **3 CROSSes in 15 min** → one **`LEVEL_CONSOLIDATION`** alert, then suppress approach/cross for 15 min quiet. With `TELEGRAM_*` set — atomic `market_signals`+`notifications` (**alerts** topic); outbox `signal.telegram` audit-only.
5. **Lane B — entry confirm (closed bar).** On `CLOSE_EMITTED` / `FINALIZED_BY_SCHEDULE`: history → `buildAnalysisSnapshot` → confluence → `TREND_PULLBACK` / `BREAKOUT_RETEST` → `confirmSignal` → `live_signals` (`buy`/`sell`) + Telegram `entry_confirm` (alerts topic) when accepted. Signal ≠ order (ADR-006).
6. **Telegram delivery.** `worker-notifier` (Grammy) delivers the queue into a forum: **alerts** / **logs** / **errors**. Live start/stop → logs; hard failures → errors. Env: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_TOPIC_ALERTS|LOGS|ERRORS`.
7. **Ops.** Dashboard Live: Start / Stop / Sync / Refresh. `LIVE_CANDLE_STREAM_LOG=true` for lifecycle/candle logs.

| Wired now                                | Deferred                                               |
| ---------------------------------------- | ------------------------------------------------------ |
| Live alerts + TSE → notifications queue  | Durable setup/alert store across restarts              |
| Grammy forum topics (alerts/logs/errors) | Full MTF context opposition / workers host / autostart |
| Persisted fib pivots + best-effort VP    | Equity curve UI / Postgres backtest repos              |

#### Live API

| Method | Path                     | Notes                                                 |
| ------ | ------------------------ | ----------------------------------------------------- |
| GET    | `/api/v1/live`           | LiveRuntime snapshot                                  |
| POST   | `/api/v1/live/start`     | Start Live                                            |
| POST   | `/api/v1/live/stop`      | Stop Live                                             |
| GET    | `/api/v1/favorites`      | Futures-only GetFavorites view                        |
| POST   | `/api/v1/favorites/sync` | Re-pull favorites + resync STRATEGY leases if running |

### What works now (E7A Sandbox Admin)

You can run a protected **Sandbox Account Management** loop locally:

1. Unlock Admin UI with a server-side bearer token (`ADMIN_API_TOKEN`).
2. Create / sync / fund / close **sandbox** accounts via Admin API.
3. Commands are durable (operation journal + audit + outbox), not fire-and-forget UI calls.
4. Provider writes are **not** executed by the API process — API only enqueues; worker-execution is the write path (composition ready; drain still evolving).
5. Timeouts become `unknown` (no blind retry). Close requires preview + confirmation. Funding cannot withdraw.

#### Admin UI routes

- `/admin/sandbox` — overview, create account, sync all
- `/admin/sandbox/accounts` — list / filter
- `/admin/sandbox/accounts/:id` — detail, fund, close preview
- `/admin/sandbox/operations` — operation journal

#### Admin API (all require `Authorization: Bearer <ADMIN_API_TOKEN>`)

| Method | Path                                               | Notes                                    |
| ------ | -------------------------------------------------- | ---------------------------------------- |
| GET    | `/api/v1/health`                                   | Public liveness                          |
| GET    | `/api/v1/admin/sandbox/overview`                   | Host, counters, fund policy notes        |
| GET    | `/api/v1/admin/sandbox/accounts`                   | Optional `?status=`                      |
| GET    | `/api/v1/admin/sandbox/accounts/:id`               | Account + portfolio/positions/orders     |
| GET    | `/api/v1/admin/sandbox/operations`                 | Sanitized errors                         |
| GET    | `/api/v1/admin/sandbox/operations/:id`             | Polling target after POST                |
| GET    | `/api/v1/admin/sandbox/accounts/:id/audit`         | Append-only audit trail                  |
| POST   | `/api/v1/admin/sandbox/accounts`                   | Create (needs `Idempotency-Key`) → `202` |
| POST   | `/api/v1/admin/sandbox/sync`                       | Global sync → `202`                      |
| POST   | `/api/v1/admin/sandbox/accounts/:id/sync`          | Account sync → `202`                     |
| POST   | `/api/v1/admin/sandbox/accounts/:id/fund`          | RUB amount as decimal string → `202`     |
| POST   | `/api/v1/admin/sandbox/accounts/:id/close/preview` | Open orders/positions snapshot           |
| POST   | `/api/v1/admin/sandbox/accounts/:id/close`         | Preview + confirmation → `202`           |

Production T‑Invest base URL is refused for Sandbox Admin. Tokens never appear in API responses.

### Docs

- [Documentation language](docs/DOC_LANGUAGE.md) — README RU→EN; elsewhere EN-only
- [Technical backlog](docs/TECHNICAL_BACKLOG.md) (**v1.2**)
- [Roadmap](docs/ROADMAP.md)
- [Status](docs/STATUS.md) — source of truth for DONE / TODO
- [ADR-011 Independent Live Runtime](docs/ADR/011-independent-live-runtime-shared-stream.md)
- [Futures history coverage](docs/FUTURES_HISTORY_COVERAGE.md)
- [API contracts](docs/API_CONTRACTS.md)
- [Security](docs/SECURITY.md)
- [ADR index](docs/ADR/)

### Prerequisites

- Node.js 22+ (see `.node-version`)
- pnpm 10.20+ (`packageManager` in root `package.json`)
- Docker Desktop (local PostgreSQL)
- Optional: `psql` on PATH (migrations also work via `docker compose exec`)

### Setup

```bash
pnpm install
cp .env.example .env
# edit .env — at minimum set ADMIN_API_TOKEN for Sandbox Admin
docker compose up -d
pnpm db:migrate
```

Important env knobs (see `.env.example`):

| Variable                                                | Purpose                                                       |
| ------------------------------------------------------- | ------------------------------------------------------------- |
| `DATABASE_URL`                                          | Postgres connection                                           |
| `ADMIN_API_TOKEN`                                       | Bearer token for Admin API/UI (empty = admin routes disabled) |
| `SANDBOX_ADMIN_STORE`                                   | `auto` (default) / `memory` / `postgres`                      |
| `TINVEST_SANDBOX_TOKEN`                                 | Live sandbox SDK; empty → fixture provider                    |
| `TINVEST_BASE_URL`                                      | Must stay on sandbox host for Admin                           |
| `TINVEST_READ_ONLY_TOKEN` / `TINVEST_FULL_ACCESS_TOKEN` | Later milestones; never ship to browser                       |

### Run locally

#### Quality gate (same spirit as CI)

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm --filter @moex/web test:e2e   # needs Playwright Chromium
```

DB helpers:

```bash
pnpm db:status
pnpm db:migrate
```

Reset local Postgres volume:

```bash
docker compose down -v
docker compose up -d
pnpm db:migrate
```

#### Dev servers

`apps/api` and workers load root `.env` via `applyLocalEnvFile()` before `loadEnv`. `pnpm dev` starts API + web + `worker-notifier` (Telegram). Live Mode does **not** start with the API — only via the UI Start button. Other workers are optional.

```bash
# API (port 3000) + web via turbo (no workers)
pnpm dev

# or separately:
pnpm --filter @moex/api dev
pnpm --filter @moex/web dev   # Vite on http://127.0.0.1:5173

# workers (optional; need DATABASE_URL from .env):
pnpm dev:worker-execution
pnpm dev:worker-market-data
pnpm dev:worker-strategy
pnpm dev:worker-fib-pivots
pnpm dev:worker-backtest
pnpm dev:workers              # all workers
```

Then open `http://127.0.0.1:5173/admin/sandbox`, paste `ADMIN_API_TOKEN`, unlock.

Without `TINVEST_SANDBOX_TOKEN`, Admin uses an in-process **fixture** sandbox provider (no network). With a sandbox token, it uses the real T‑Invest sandbox SDK (still write-disabled in the API process).

`SANDBOX_ADMIN_STORE=auto` uses Postgres when reachable for journal/audit/outbox; otherwise memory (lost on restart).

### Monorepo layout

#### Apps

| App                       | Role                                                          |
| ------------------------- | ------------------------------------------------------------- |
| `apps/api`                | Fastify HTTP + Sandbox Admin + Live/market routes             |
| `apps/web`                | React/Vite UI including `/admin/sandbox`, market, backtesting |
| `apps/worker-execution`   | Intended sole writer for broker/sandbox commands              |
| `apps/worker-market-data` | Market data jobs / stream host path                           |
| `apps/worker-strategy`    | Strategy / Live-related worker path                           |
| `apps/worker-fib-pivots`  | Daily/weekly fib pivot compute + reconcile/backfill           |
| `apps/worker-backtest`    | Backtest jobs + internal HTTP                                 |
| `apps/worker-notifier`    | Telegram delivery (alerts/logs/errors)                        |

#### Packages (selected)

| Package                                                                                                   | Role                                                      |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `@moex/domain`                                                                                            | Zod-branded domain types                                  |
| `@moex/contracts`                                                                                         | Ports: providers/gateways, enqueue DTOs                   |
| `@moex/decimal`                                                                                           | Decimal arithmetic helpers                                |
| `@moex/config`                                                                                            | Env schema (`loadEnv`)                                    |
| `@moex/persistence`                                                                                       | SQL migrations, repos, outbox, audit                      |
| `@moex/sandbox-management`                                                                                | SandboxAccountService, sync, close preview, funding rules |
| `@moex/broker-tinvest`                                                                                    | T‑Invest SDK adapters + sandbox-only client               |
| `@moex/marketdata` / `@moex/marketdata-moex-iss`                                                          | Spec versioning + MOEX ISS/AlgoPack path                  |
| `@moex/live`                                                                                              | Out-of-process Live host + hub HTTP/SSE                   |
| `@moex/risk-engine` / `@moex/execution` / `@moex/strategy-engine` / `@moex/backtest` / `@moex/indicators` | Milestone packages (stubs → early scaffolding)            |

### Safety model (short)

- Sandbox endpoint allowlist; production host rejected for Admin.
- API never places sandbox writes itself (`allowProviderWrites: false`).
- Idempotency-Key + request hash; conflict → reject.
- Timeout → operation `unknown`; reconcile before retry.
- Audit log is append-only; secrets redacted before persist.
- Kill switch / live trading flags default **safe** (`GLOBAL_KILL_SWITCH=true`, `LIVE_TRADING_ENABLED=false`).

### Current milestone

**M6 — Manual Sandbox (E7A)** is the active Admin vertical; large realtime / Live / pivots / TSE / workers slices are also landed (see `docs/STATUS.md`).  
Earlier: M0 foundation done; M1 providers largely done. Paper and guarded live trading remain ahead on the roadmap.

### Scripts reference

```bash
pnpm lint          # Biome
pnpm typecheck
pnpm test          # Vitest across packages
pnpm build
pnpm dev           # API + web + worker-notifier (Live stays stopped until UI Start)
pnpm dev:workers   # all workers (optional)
pnpm dev:worker-execution
pnpm dev:worker-market-data
pnpm dev:worker-strategy
pnpm dev:worker-fib-pivots
pnpm dev:worker-backtest
pnpm precommit     # Biome --staged + typecheck (git hook)
pnpm db:migrate
pnpm --filter @moex/web test:e2e
```
