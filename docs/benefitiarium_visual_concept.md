# BENEFITIARIUM — Visual Concept & UI Design Specification

**Version:** 1.0 · **Type:** visual concept and UI/UX specification for Landing Page and Dashboard · **Product:** BENEFITIARIUM — Market Intelligence & Trading Platform · **Market:** MOEX · **Density:** Balanced · **Themes:** Dark and Light

Russian-only prose was removed under the EN-only docs policy (no invented translation). Remaining content is the English fragments that already existed (tokens, tables, backlog IDs). Treat design tokens and UI backlog tables here as source of truth alongside [`docs/ui/FRONTEND_AUDIT.md`](ui/FRONTEND_AUDIT.md); a fuller English rewrite of the visual narrative is still a follow-up.

---

## Product idea and positioning

BENEFITIARIUM is a unified analytics and trading environment combining market data, technical analysis, trading signals, strategy research, backtesting, and order execution.

Descriptor: Market Intelligence & Trading Platform

---

## 3. Design tokens

### 3.1. Dark theme

| Token              |           |                          |
| ------------------ | --------- | ------------------------ |
| `--bg-canvas`      | `#0B0F15` |                          |
| `--bg-sidebar`     | `#101722` |                          |
| `--bg-surface`     | `#151E2A` |                          |
| `--bg-elevated`    | `#1B2635` | Popover, dropdown, modal |
| `--bg-hover`       | `#202D3E` |                          |
| `--border-subtle`  | `#263345` |                          |
| `--border-strong`  | `#3A4A60` |                          |
| `--text-primary`   | `#F1F4F8` |                          |
| `--text-secondary` | `#A2ADBC` |                          |
| `--text-muted`     | `#748194` |                          |
| `--brand-primary`  | `#D7A64A` |                          |
| `--brand-hover`    | `#E6B95F` | Hover CTA                |
| `--brand-soft`     | `#3B2D19` |                          |
| `--positive`       | `#2FC18B` |                          |
| `--negative`       | `#F06B70` |                          |
| `--warning`        | `#E7AD4D` |                          |
| `--info`           | `#68A9E8` |                          |
| `--focus`          | `#F0C46F` | Focus ring               |

### 3.2. Light theme

| Token              |           |                          |
| ------------------ | --------- | ------------------------ |
| `--bg-canvas`      | `#F3F5F8` |                          |
| `--bg-sidebar`     | `#FFFFFF` |                          |
| `--bg-surface`     | `#FFFFFF` |                          |
| `--bg-elevated`    | `#FFFFFF` | Popover, dropdown, modal |
| `--bg-hover`       | `#F0F3F7` |                          |
| `--border-subtle`  | `#E3E8EF` |                          |
| `--border-strong`  | `#C8D1DE` |                          |
| `--text-primary`   | `#172230` |                          |
| `--text-secondary` | `#586779` |                          |
| `--text-muted`     | `#8491A1` |                          |
| `--brand-primary`  | `#A97825` |                          |
| `--brand-hover`    | `#91651D` | Hover CTA                |
| `--brand-soft`     | `#F7EEDC` |                          |
| `--positive`       | `#11845F` |                          |
| `--negative`       | `#CF4652` |                          |
| `--warning`        | `#A96A0B` |                          |
| `--info`           | `#286EAE` |                          |
| `--focus`          | `#A97825` | Focus ring               |

- Landing Page: 48–64 px desktop, 36–42 px tablet, 30–34 px mobile.

|                           |                                    |
| ------------------------- | ---------------------------------- |
|                           | 4 px                               |
|                           | 20–24 px                           |
|                           | 16 px                              |
|                           | 12 px                              |
|                           | 8 px                               |
|                           | 6 px                               |
|                           | 40 px                              |
| input/select              | 40 px                              |
| topbar Dashboard          | 64 px                              |
| sidebar expanded          | 248 px                             |
| sidebar collapsed         | 72 px                              |
|                           | 1200–1280 px                       |
| Dashboard content padding | 24 px desktop, 16 px tablet/mobile |

---

- `/` — Landing Page.

---

### 5.2. Header

### 5.3. Hero section

CTA:

Footer:

### 5.9. Dark/Light Landing

---

Desktop:

- topbar 64 px;

### 6.2. — market snapshot

DELAYED / STALE / OFFLINE.

- OHLCV candlestick;
- timeframe selector;

Watchlist:

---

### 7.1. Welcome panel

### 7.3. Empty state pattern

---

- OHLCV;

---

|                    |                                |
| ------------------ | ------------------------------ |
|                    | `positive` + `+`               |
|                    | `negative` + `−`               |
|                    | `text-secondary`               |
| Realtime connected | `positive` + «LIVE»            |
|                    | `warning` + «DELAYED»          |
|                    | `warning`/`negative` + «STALE» |
|                    | `negative` + «OFFLINE»         |
| Sandbox            |                                |
| Paper              |                                |
| Live trading       |                                |

---

## 10. Sandbox UI

### 10.1. Sandbox Overview

- masked account ID;

Tabs:

---

---

### 12.1. Foundations

- Color tokens Dark/Light.
- Typography scale.
- Spacing scale.
- Border/radius.
- Shadows/elevation.
- Focus ring motion tokens.

### 12.2. Navigation

- `AppSidebar` — expanded/collapsed.
- `AppTopbar`.
- `Breadcrumbs`.
- `MobileNavigation`.
- `ThemeSwitcher`.
- `GlobalInstrumentSearch`.

### 12.3. Data display

- `MetricCard`.
- `PriceChange`.
- `MarketStatusBadge`.
- `RealtimeStatus`.
- `Sparkline`.
- `InstrumentTable`.
- `WatchlistTable`.
- `SignalList`.
- `StrategyStatusCard`.
- `PortfolioSummary`.
- `SystemHealthPanel`.

### 12.4. Charting

- `MarketChart`.
- `CandleSeries`.
- `VolumeSeries`.
- `IndicatorOverlay`.
- `ChartToolbar`.
- `TimeframeSelector`.
- `ChartLegend`.
- `ChartTooltip`.
- `RealtimeToggle`.

### 12.5. Feedback forms

- `EmptyState`.
- `ErrorState`.
- `LoadingSkeleton`.
- `Toast`.
- `ConfirmDialog`.
- `FormField`.
- `StatusTimeline`.
- `OperationHistory`.

### 12.6. Accessibility

- aria-label icon-only buttons;

---

## 13. Responsive behavior

### 13.1. Desktop ≥ 1280 px

### 13.2. Tablet 768–1279 px

- snapshot cards — 2–3

### 13.3. Mobile < 768 px

Landing Page:

---

---

## 15. Frontend architecture guidance

```text
apps/
  web/
    src/
      app/
        providers/
        router/
        layouts/
      pages/
        landing/
        dashboard/
        market/
        instrument/
        analytics/
        signals/
        strategies/
        backtesting/
        trading/
        portfolio/
        sandbox/
        settings/
      widgets/
        app-sidebar/
        app-topbar/
        market-overview/
        watchlist/
        active-signals/
        strategies-overview/
        portfolio-summary/
        system-health/
        instrument-chart/
      features/
        theme-switch/
        instrument-search/
        realtime-subscription/
        watchlist-management/
        sandbox-account-management/
        order-confirmation/
      entities/
        instrument/
        candle/
        signal/
        strategy/
        broker-account/
      shared/
        ui/
        styles/
        lib/
        api/
        config/
```

---

1. Initial/loading.
2. Success/normal.
3. Empty/not configured.
4. Partial data.
5. Stale data.
6. Disconnected/offline.
7. Error/retry.
8. Permission denied.

- pending;
- succeeded;
- failed;
- unknown outcome / reconciliation pending.

---

## 17. Implementation backlog

| ID     |     |                            |                                                                             |
| ------ | --- | -------------------------- | --------------------------------------------------------------------------- |
| UI-001 | P0  |                            |                                                                             |
| UI-002 | P0  | Design tokens Dark/Light   |                                                                             |
| UI-003 | P0  | App shell                  | Sidebar, topbar, responsive layout desktop/tablet/mobile                    |
| UI-004 | P0  | Shared UI primitives       | Buttons, inputs, cards, badges, tables, dialogs, empty/loading/error states |
| UI-005 | P1  | Landing Page               |                                                                             |
| UI-006 | P0  | Dashboard Overview         |                                                                             |
| UI-007 | P0  | Empty/onboarding Dashboard |                                                                             |
| UI-008 | P0  | Market/instrument page     | timeframe, history/realtime controls                                        |
| UI-009 | P0  | Realtime UI integration    | Start/Stop CONNECTING/LIVE/STALE/ERROR                                      |
| UI-010 | P1  | Signals UI                 |                                                                             |
| UI-011 | P1  | Strategies UI              |                                                                             |
| UI-012 | P1  | Backtesting UI             |                                                                             |
| UI-013 | P1  | Trading/Portfolio UI       |                                                                             |
| UI-014 | P1  | Sandbox Admin UI           | Accounts, funding, close, history, sync/recovery audit                      |
| UI-015 | P1  | Responsive pass            |                                                                             |
| UI-016 | P1  | Accessibility pass         | focus, labels, reduced motion                                               |
| UI-017 | P1  | Visual regression          | Landing/Dashboard Dark/Light                                                |
| UI-018 | P2  | Dashboard customization    |                                                                             |

- UI-001 → UI-002 → UI-003 → UI-004.
- UI-003 UI-004 → UI-005 UI-006.
- UI-006 → UI-007.
- UI-004 + backend market data contracts → UI-008 UI-009.
- UI-006 → UI-010, UI-011, UI-012, UI-013.
- UI-003 + Sandbox backend API → UI-014.
- UI-006 → UI-018.

---

## 18. Definition of Done UI

---

## 19. Visual QA checklist

### Landing

### Dashboard

- [ ] Market data status last update timestamp

### Instrument page

---

2. Dashboard Dark theme.
3. Dashboard Light theme.

---

7. Signals, Strategies, Backtesting, Trading Portfolio.
8. responsive, accessibility visual regression pass.

---

## AI Agent

```text
frontend BENEFITIARIUM — Market Intelligence & Trading Platform.

UI library, CSS approach, testing setup coding conventions.

- signal, order, execution portfolio position.
- ANALYSIS, SANDBOX, PAPER LIVE.
- Loading, Empty, Stale, Offline, Error Permission Denied.
- keyboard navigation, focus state reduced motion.

5. typecheck, lint, tests build.

```

---

Institutional Trading.
