# Trading Signal Engine — Repository map

**Document:** Phase 0 reconnaissance for [`BENEFITIARIUM_TRADING_SIGNAL_ENGINE_SPEC.md`](../BENEFITIARIUM_TRADING_SIGNAL_ENGINE_SPEC.md) §28.

**Date:** 2026-11-15 · **Implementation package:** `@moex/strategy-engine`

---

## Section 28 answers

### 1. Fibonacci Pivot formula

Canonical: `FIBONACCI_PIVOT_POINTS` v1.0.0 in `packages/indicators/src/fibonacci-pivots/calculate.ts` (`calculateFibonacciPivotPoints`). Coefficients `0.382` / `0.618` / `1.000`. TF map: `1m`/`5m` → `1d`, `1h` → `1w`.

### 2. Pivot timing

Only OHLC of the **immediately preceding closed** daily/weekly bar; anti-look-ahead in `generateHistoricalPivots`. Current session: `valid:open` via `getFibonacciPivots` / `tradingPeriodsFromReference`.

### 3. Volume Profile source

Production: trade-level bins (`HORIZONTAL_VOLUME_TRADES` v1.2.0) via `calculateHorizontalVolumeFromTrades` + `getHorizontalVolume`. OHLCV uniform approximation is research/fallback only, not the API path.

### 4. Profile scopes

Spec scope enums (`CURRENT_SESSION`, …) are **not implemented**. Only arbitrary `[from, to)` windows and chart visible-range VP exist. For the engine: explicit window or `VOLUME_PROFILE_UNAVAILABLE`.

### 5. Session calendar

`APP_TIMEZONE` defaults to `Europe/Moscow`; `trading_sessions` table exists; no TS loader → typed `UNAVAILABLE` / config stub.

### 6. Instrument metadata

Domain `InstrumentSpec`: `minPriceIncrement` (tick), `lotSize`, futures `minPriceIncrementAmount`. Commission is not on the instrument → engine config.

### 7. Event semantics

Live: `CanonicalStreamCandle` with `eventHash`, `revision`, `barState`; idempotency by hash; no global sequence.

### 8. Supported timeframes

Domain `CandleInterval` is wide; chart/API currently `1m` | `5m` | `1h`.

### 9. Storage / infra

PostgreSQL + outbox in `@moex/persistence`; no Redis/message bus; candles/signals tables without repositories yet.

### 10. Signal delivery

UI `/app/signals` is a shell without API; no signal REST yet.

---

## Adapter plan

| Module            | Approach                                                                      |
| ----------------- | ----------------------------------------------------------------------------- |
| Fibonacci pivots  | Wrap `@moex/indicators` — no formula fork                                     |
| Volume profile    | Wrap trades calculator; OHLCV → `APPROXIMATE` / trades; OHLCV → `APPROXIMATE` |
| Instrument spec   | Map domain → engine; missing pointValue → `INSTRUMENT_SPEC_UNAVAILABLE`       |
| Session calendar  | Stub `UNAVAILABLE` until loader exists                                        |
| Candle normalizer | Map stream/domain → engine candle + revision gates                            |

---

## Identified gaps
