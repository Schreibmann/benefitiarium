# BENEFITIARIUM — Visual Concept & UI Design Specification

**Version:** 2.0 · **Type:** visual concept and UI/UX specification · **Product:** BENEFITIARIUM — Market Intelligence & Trading Platform · **Market:** MOEX · **Density:** Control-room / balanced · **Themes:** Dark and Light · **Style:** Evangelion UI Modern (inspired by https://www.ff.bio/ui/evangelion?theme=modern)

Source of truth for tokens: `apps/web/src/shared/styles/tokens.css`. Companion notes: [`docs/ui/FRONTEND_AUDIT.md`](ui/FRONTEND_AUDIT.md), [`.superdesign/design-system.md`](../.superdesign/design-system.md).

---

## Product idea and positioning

BENEFITIARIUM is a unified analytics and trading environment combining market data, technical analysis, trading signals, strategy research, backtesting, and order execution.

Descriptor: Market Intelligence & Trading Platform

---

## 3. Design tokens

### Style rules (Evangelion Modern)

- Square geometry (`--radius-card: 0`, controls ≤ 2px). Hairline borders. No soft navy shadows, no amber halation, no film-grain overlays on charts.
- Gold `#D5B465` marks live values and primary actions — not decorative alarms.
- Red `#E0361C` only for real faults / negative PnL. Pair status color with text or symbols.
- Typography: Geist + Inter (Cyrillic fallback) + Geist Mono / IBM Plex Mono with tabular numerals for prices.
- Overview hierarchy: Live Mode → T-Invest favorites → onboarding → market empty guidance. No static system-health theatre.
- Purposeful UI: every accent helps understand, choose, or act. Signal ≠ order. Live Mode ≠ chart realtime.

### 3.1. Dark theme

| Token              | Value                    | Role               |
| ------------------ | ------------------------ | ------------------ |
| `--bg-canvas`      | `#09090B`                | Page               |
| `--bg-sidebar`     | `#0E0E10`                | Nav rail           |
| `--bg-surface`     | `#18181B`                | Panels             |
| `--bg-elevated`    | `#1F1F23`                | Raised controls    |
| `--bg-hover`       | `#27272A`                | Hover              |
| `--border-subtle`  | `rgb(255 255 255 / 10%)` | Hairlines          |
| `--border-strong`  | `rgb(255 255 255 / 15%)` | Active frames      |
| `--text-primary`   | `#FAFAFA`                | Body / titles      |
| `--text-secondary` | `#9F9FA9`                | Secondary          |
| `--text-muted`     | `#71717A`                | Tertiary / labels  |
| `--brand-primary`  | `#D5B465`                | Live values / CTA  |
| `--brand-hover`    | `#E2C57A`                | CTA hover          |
| `--brand-soft`     | `#2A2418`                | Soft brand fill    |
| `--brand-ink`      | `#09090B`                | Text on brand fill |
| `--positive`       | `#2FC18B`                | Gains              |
| `--negative`       | `#E0361C`                | Losses / faults    |
| `--warning`        | `#D5B465`                | Caution            |
| `--info`           | `#5A69C4`                | Secondary series   |
| `--focus`          | `#D5B465`                | Focus ring         |

### 3.2. Light theme

| Token              | Value     | Role               |
| ------------------ | --------- | ------------------ |
| `--bg-canvas`      | `#F4F4F5` | Page               |
| `--bg-sidebar`     | `#FFFFFF` | Nav rail           |
| `--bg-surface`     | `#FFFFFF` | Panels             |
| `--bg-elevated`    | `#FFFFFF` | Raised controls    |
| `--bg-hover`       | `#ECECEE` | Hover              |
| `--border-subtle`  | `#D4D4D8` | Hairlines          |
| `--border-strong`  | `#A1A1AA` | Active frames      |
| `--text-primary`   | `#18181B` | Body / titles      |
| `--text-secondary` | `#52525B` | Secondary          |
| `--text-muted`     | `#71717A` | Tertiary           |
| `--brand-primary`  | `#A97825` | Brand on light     |
| `--brand-hover`    | `#91651D` | CTA hover          |
| `--brand-soft`     | `#F7EEDC` | Soft brand fill    |
| `--brand-ink`      | `#FFFFFF` | Text on brand fill |
| `--positive`       | `#0F766E` | Gains              |
| `--negative`       | `#C2410C` | Losses / faults    |
| `--warning`        | `#A97825` | Caution            |
| `--info`           | `#4338CA` | Secondary series   |
| `--focus`          | `#A97825` | Focus ring         |

| Measure               | Value                                    |
| --------------------- | ---------------------------------------- |
| Spacing base          | 4 px                                     |
| Control height        | 36 px                                    |
| Topbar                | 56 px                                    |
| Sidebar expanded      | 248 px                                   |
| Sidebar collapsed     | 72 px                                    |
| Content max (landing) | 1200 px                                  |
| Dashboard padding     | 24 px desktop, 16 px compact             |
| Breakpoints           | mobile ≤767, tablet ≤1279, desktop ≥1280 |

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
