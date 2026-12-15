# BENEFITIARIUM Design System — Evangelion Modern

## Product context

BENEFITIARIUM is a market intelligence and trading platform for MOEX futures.
Primary users: traders and operators monitoring Live Mode, market data, signals, strategies, backtests, and sandbox accounts.
Russian-first UI. Moscow timestamps. No invented financial data. Empty/loading/error/stale states must be honest.

## Visual direction (Evangelion UI Modern)

Inspired by https://www.ff.bio/ui/evangelion?theme=modern — control-room density with square panels, tracked uppercase labels, and restrained telemetry chrome.
NOT Original amber/halation. NOT Mono greyscale alarms.

### Dark theme (primary)

| Token             | Value                              | Role                       |
| ----------------- | ---------------------------------- | -------------------------- |
| bg-canvas         | `#09090B`                          | page                       |
| bg-sidebar        | `#0E0E10`                          | nav rail                   |
| bg-surface / card | `#18181B`                          | panels                     |
| bg-elevated       | `#1F1F23`                          | raised controls            |
| bg-hover          | `#27272A`                          | hover                      |
| border-subtle     | `rgba(255,255,255,0.10)`           | hairlines                  |
| border-strong     | `rgba(255,255,255,0.15)`           | active frames              |
| text-primary      | `#FAFAFA`                          | body / titles              |
| text-secondary    | `#9F9FA9`                          | muted labels               |
| text-muted        | `#71717A`                          | tertiary                   |
| brand / live data | `#D5B465`                          | key values, primary accent |
| brand-soft        | `#2A2418`                          | soft brand fill            |
| positive          | `#2FC18B`                          | gains (with +/- text)      |
| negative / alarm  | `#E0361C`                          | losses / real faults       |
| warning           | `#D5B465`                          | caution (not decorative)   |
| info              | `#5A69C4`                          | secondary series           |
| focus             | `#D5B465`                          | focus ring                 |
| radius            | `0px` (controls may use 2–4px max) | square Modern geometry     |

### Light theme (required)

High-contrast inverse of Modern: near-white canvas `#F4F4F5`, white surfaces, zinc borders, dark ink `#18181B`, same gold accent `#A97825` for readable brand on light, same semantic red/green with adequate contrast.

## Typography

- UI sans: `Inter, "Segoe UI", system-ui, sans-serif` — Cyrillic via Inter/Segoe (no remote font fetch).
- Mono / readouts: `"IBM Plex Mono", ui-monospace, monospace` with `font-variant-numeric: tabular-nums`.
- Labels: uppercase, tracked (~0.06–0.12em), 11–12px, weight 600 — for section eyebrows only when they name a real panel.
- Titles: 16–20px medium/semibold, sentence case for Russian headings.
- Body: 14px / 1.5.
- Prices & amounts: mono, right-aligned, tabular nums.

## Layout

- App shell: collapsible sidebar + topbar + main.
- Dense 12-column grids; prefer spacing/alignment over nested cards.
- Panels use 1px hairline borders, no soft navy shadows, no purple gradients, no film-grain overlays on charts.
- Breakpoints: mobile ≤767, tablet ≤1279, desktop ≥1280.

## Motion

- Fast ease-out only (`cubic-bezier(0.23, 1, 0.32, 1)`), 120–180ms.
- No decorative blink. Status changes may use a single brief transition.
- Honor `prefers-reduced-motion`.

## Component rules (Purposeful UI)

1. Every accent must help the user understand, choose, or act.
2. No permanent fake readiness badges (`SYSTEM READY`, static `OFFLINE` rows that never update).
3. No decorative emoji/icons before headings.
4. Disabled controls stay disabled with honest titles (search/notifications later).
5. Empty states explain what is missing and the next real action.
6. Live Mode ≠ chart realtime. Signal ≠ order.
7. Distinguish price direction, trading mode (Sandbox/Paper/Live), and errors with text + shape, not color alone.
8. Do not invent demo quotes, PnL, or signals.

## Overview page hierarchy (approved direction)

1. Live Mode status + start/stop (primary operational control).
2. T-Invest futures favorites / daily changes (or empty: where to add + link to Market).
3. Compact onboarding checklist (secondary).
4. Market snapshot / chart placeholders only when they carry real empty guidance — remove redundant empty stacks and static system-health theatre.

## Surfaces to restyle

Landing, AppShell, Overview, Market, Instrument, Signals, Strategies, Backtesting, Trading, Portfolio, Analytics/Settings placeholders, `/charts`, Sandbox Admin.

## Anti-patterns from Evangelion Original

- Amber halation glows, vermilion emergency walls, Japanese decorative telops as chrome.
- Pattern-blue / berserk decorative status strips.
- WebGPU bloom/film grain over trading charts.
