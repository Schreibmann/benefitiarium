# Responsive pass (UI-015)

**Date:** 2026-11-11

**Branch:** `cursor/ui-015-responsive-pass`

Source of truth: [`docs/benefitiarium_visual_concept.md`](../benefitiarium_visual_concept.md) §13.

## Breakpoints

| Band    | Width       | Behavior                                                          |
| ------- | ----------- | ----------------------------------------------------------------- |
| Mobile  | ≤ 767 px    | Single column; compact topbar; drawer nav; full-width LIVE dialog |
| Tablet  | 768–1279 px | Drawer nav; feature layouts stack; 2-up cards/filters             |
| Desktop | ≥ 1280 px   | Persistent sidebar; 12-col dashboard; side-by-side panels         |

Constants live in `apps/web/src/shared/styles/breakpoints.ts` and are mirrored in CSS `@media`.

## QA widths

| Width | Band    | Landing | Shell drawer | Dashboard 12-col | Feature 1-col stack |
| ----- | ------- | ------- | ------------ | ---------------- | ------------------- |
| 375   | mobile  | yes     | yes          | no               | yes                 |
| 768   | tablet  | yes     | yes          | no               | yes                 |
| 1024  | tablet  | yes     | yes          | no               | yes                 |
| 1440  | desktop | multi   | no           | yes              | no                  |

## Surfaces checked

- [x] Landing (`/`) — hero/cards/steps single column ≤1279; compact padding.
- [x] App shell — drawer ≤1279; menu button; compact topbar ≤767; `overflow-x: clip`.
- [x] Dashboard overview — 12-col only ≥1280; snapshot 3-up on tablet, 1-col on mobile.
- [x] Signals / Strategies / Backtesting / Trading / Portfolio — list+detail stack ≤1279; filters 2-up on tablet, 1-col on mobile.
- [x] ConfirmDialog (LIVE) — bottom sheet-like on mobile, full-width actions.
- [x] No page-level horizontal scroll (box-sizing + overflow-x clip + minmax(0,1fr) grids).

## Out of scope

Instrument chart layout polish. UI-016 a11y — [`A11Y_PASS.md`](A11Y_PASS.md). UI-017 visual — [`VISUAL_REGRESSION.md`](VISUAL_REGRESSION.md).
