# Accessibility pass (UI-016)

**Date:** 2026-11-11

**Branch:** `cursor/ui-016-a11y-pass`

Source of truth: [`docs/benefitiarium_visual_concept.md`](../benefitiarium_visual_concept.md) §12.6.

## Checklist

| Criterion                 | Status | Notes                                                                              |
| ------------------------- | ------ | ---------------------------------------------------------------------------------- |
| Keyboard navigation       | DONE   | Skip links; Esc closes drawers/menus; Signals tabs ArrowLeft/Right                 |
| Visible focus             | DONE   | Global `:focus-visible` via tokens `--focus`; mouse focus not forced               |
| Icon-only aria-labels     | DONE   | Menu, collapse, theme switch, notifications, landing menu                          |
| Contrast / not color-only | DONE   | Modes/status use text labels + badges (SANDBOX/PAPER/LIVE, BUY/SELL)               |
| `prefers-reduced-motion`  | DONE   | Base, shell drawer, landing header, skip-link, spinners                            |
| Tables captions           | DONE   | `Table` supports visually-hidden caption (no dense data tables on these pages yet) |
| LIVE confirm readable     | DONE   | ConfirmDialog alertdialog + mobile full-width actions (UI-015)                     |
| Drawer a11y               | DONE   | `inert` when closed on ≤1279; `aria-expanded` / `aria-controls` on menu            |

## Surfaces

- [x] Landing — SkipLink → `#landing-main`; Esc closes mobile nav; `aria-controls`.
- [x] App shell — SkipLink → `#app-main`; Esc/toggle drawer; sidebar `inert` in drawer mode.
- [x] Signals — tablist/tab/tabpanel + roving tabindex + arrows.
- [x] Trading LIVE — ConfirmDialog (Esc, focus on Cancel).

## Out of scope

Full axe/CI gate; instrument chart a11y. UI-017 screenshot regression — see [`VISUAL_REGRESSION.md`](VISUAL_REGRESSION.md).
