# Shared UI primitives (UI-004)

**Date:** 2026-11-11

**Branch:** `cursor/ui-004-shared-primitives`

Primitives live in `apps/web/src/shared/ui` and use design tokens only (`html[data-theme]`).
Visual language: Evangelion Modern — square panels, hairline borders, gold live accent (`tokens.css`).

## Components

| Component                                      | Purpose                                                     |
| ---------------------------------------------- | ----------------------------------------------------------- |
| `Button`                                       | Primary / secondary / ghost / danger; button or `href` link |
| `Badge` / `DemoDataBadge`                      | Status chips; explicit DEMO DATA marker                     |
| `StatusPlate`                                  | Prominent runtime state plate (Live Mode header)            |
| `StatTile`                                     | Labelled readout: key + large tabular value (+ caption)     |
| `Progress`                                     | Determinate / indeterminate task progress (no `@ui-sdk`)    |
| `Card` / `CardHeader` / `CardBody`             | Surface panels                                              |
| `EmptyState`                                   | Title + reason + primary CTA                                |
| `ErrorState`                                   | Alert + optional retry action                               |
| `LoadingState` / `LoadingSkeleton` / `Spinner` | Loading feedback; respects reduced motion                   |
| `Input` / `FormField`                          | Labeled controls with hint/error                            |
| `ConfirmDialog`                                | Accessible alertdialog (Esc, focus)                         |
| `Table` / `NumericCell`                        | Semantic table + mono numeric cells                         |
| `MarketStatusBadge`                            | REALTIME / DELAYED / STALE / OFFLINE / CONNECTING           |

## Rules

1. Do not hardcode colors outside tokens.
2. DEMO DATA only via `DemoDataBadge`; never mix with live data.
3. Empty/Error/Loading must be visually distinct.
4. No third-party UI kit runtime dependency (Evangelion Modern is token/CSS inspiration only).
5. Card titles use uppercase tracked labels; prices use mono + tabular nums.

## Acceptance

- [x] Buttons, inputs, cards, badges, table, dialog, empty/loading/error.
- [x] Home + Dashboard overview use the primitives.
- [x] Unit tests for market status helpers.
- [x] Unit tests for StatTile / StatusPlate / Progress helpers.
- [x] Lint + typecheck pass.
