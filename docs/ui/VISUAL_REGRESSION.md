# Visual regression (UI-017)

**Date:** 2026-12-15

**Branch:** `cursor/evangelion-modern-ui`

Source of truth: [`docs/benefitiarium_visual_concept.md`](../benefitiarium_visual_concept.md) §17 (UI-017) · §19–20.

## Scope

| Surface            | Path              | Themes       | Viewport | VA subject id                       |
| ------------------ | ----------------- | ------------ | -------- | ----------------------------------- |
| Landing            | `/`               | Dark + Light | 1440×900 | `landing/dark`, `landing/light`     |
| Dashboard overview | `/app`            | Dark + Light | 1440×900 | `dashboard/dark`, `dashboard/light` |
| Dashboard mobile   | `/app`            | Dark         | 375×812  | PNG only (`dashboard-dark-mobile`)  |
| Chart shell        | `/charts/:ticker` | Dark         | 1440×900 | PNG only (`chart-dark`)             |

Screenshots capture the first viewport (not full-page). Dashboard date is masked on the Playwright PNG path (changes daily). Live/favorites APIs are mocked to a stable STOPPED/empty state.

## Dual gate

This suite is **one Playwright stack** with two observations on the same prepared states — not a second e2e product (no Percy/Argos).

| Gate                                             | What it answers                                                                                 | Artifacts                                               |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Playwright `toHaveScreenshot`                    | Did pixels change beyond `maxDiffPixelRatio`?                                                   | PNGs under `e2e/visual-regression.spec.ts-snapshots/`   |
| Variance Authority `observe` + `assertUnchanged` | Which component / band / `file:line` moved? Is dark↔light a theme gap change or a shared shift? | `.webp` + `.json` under `apps/web/.variance/baselines/` |

VA instruments used here:

| Instrument             | Use                                                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Baseline comparison    | Verdict + regions attributed via React fibers and [`e2e/variance-source.ts`](../../apps/web/e2e/variance-source.ts)    |
| Variation (theme axis) | Subject ids share a surface prefix (`landing/*`, `dashboard/*`) so light/dark are related readings of one page         |
| `again` / `alone`      | Available in VA reports when a subject is `changed` — triage unstable vs order-dependent vs real edit before accepting |

Bands in a VA `changed` report: `a11y`, `geometry`, `token`, `content`, `texture` (rarest first). Prefer fixing or accepting from the named component and band, not from a raw pixel count alone.

## How to run

Requires Playwright Chromium (`playwright install chromium` in CI; locally — existing `ms-playwright` browser).

```bash
pnpm --filter @moex/web test:e2e:visual
```

Combined gate (PNG + VA) for the four subjects.

## Baselines

### Playwright PNGs

PNGs live in `apps/web/e2e/visual-regression.spec.ts-snapshots/`. Names include the OS (`-chromium-win32` / `-chromium-linux`) because font rendering differs.

If the PNG baseline for the current OS is missing, that test **skips** (it does not fail). Create them with:

```bash
pnpm --filter @moex/web test:e2e:update-snapshots
```

Then commit the PNGs.

### Variance Authority

Approved images live in `apps/web/.variance/baselines/{surface}/{theme}-chromium.webp` (plus sibling `.json`). Run cache under `.variance/` is gitignored; baselines are tracked.

If the VA baseline for a subject is missing and you are not accepting, the PNG assertion still runs and the VA step is annotated/skipped (same missing-baseline policy as PNGs).

Promote intentional VA changes (and create missing ones) with:

```bash
pnpm --filter @moex/web test:e2e:visual:accept
```

That runs the visual spec with `--update-snapshots=changed`. VA reads that flag from `TestInfo` and promotes candidates. Prefer `changed` over rewriting every PNG that already matches. Open the new `.webp` before committing.

Cross-OS note: VA stores renderer identity in the `.json` sidecar. A linux CI run against a baseline painted on Windows may report platform/font as the cause of a difference — commit linux baselines from CI or a linux host the same way you do for PNGs when you need a hard CI gate.

## Stability notes

- Theme is set via `localStorage` (`benefitiarium.theme`) before navigation.
- Sidebar expanded; onboarding uses the default empty checklist.
- `prefers-reduced-motion: reduce`; Playwright `animations: 'disabled'`.
- VA `driveBeforeTest` freezes `Date` for observe (dashboard date stays stable under VA without a mask).
- `maxDiffPixelRatio: 0.02` in `playwright.config.ts` (PNG gate only).

## Out of scope

Instrument chart `/app/market/:ticker`; mobile/tablet viewports; Percy/Argos or a second e2e stack; Vitest Sense test-selection (separate Phase B after Vitest 4.1+).
