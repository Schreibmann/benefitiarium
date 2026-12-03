# Visual regression (UI-017)

**Date:** 2026-12-03

**Branch:** `cursor/ui-017-visual-regression`

Source of truth: [`docs/benefitiarium_visual_concept.md`](../benefitiarium_visual_concept.md) §17 (UI-017) · §19–20.

## Scope

| Surface            | Path   | Themes       | Viewport |
| ------------------ | ------ | ------------ | -------- |
| Landing            | `/`    | Dark + Light | 1440×900 |
| Dashboard overview | `/app` | Dark + Light | 1440×900 |

Screenshots capture the first viewport (not full-page). Dashboard date is masked (changes daily). Live/favorites APIs are mocked to a stable STOPPED/empty state.

## How to run

Requires Playwright Chromium (`playwright install chromium` in CI; locally — existing `ms-playwright` browser).

## Baselines

PNGs live in `apps/web/e2e/visual-regression.spec.ts-snapshots/`. Names include the OS (`-chromium-win32` / `-chromium-linux`) because font rendering differs.

If the baseline for the current OS is missing, visual tests **skip** (they do not fail). Create them with `test:e2e:update-snapshots`, then commit the PNGs.

## Stability notes

- Theme is set via `localStorage` (`benefitiarium.theme`) before navigation.
- Sidebar expanded; onboarding uses the default empty checklist.
- `prefers-reduced-motion: reduce`; Playwright `animations: 'disabled'`.
- `maxDiffPixelRatio: 0.02` in `playwright.config.ts`.

## Out of scope

Instrument chart `/app/market/:ticker`; mobile/tablet viewports; Percy/Argos or a second e2e stack.
