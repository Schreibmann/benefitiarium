# Visual regression (UI-017) / Визуальная регрессия (UI-017)

**RU.** **Дата:** 2026-12-03  
**EN.** **Date:** 2026-12-03

**RU.** **Ветка:** `cursor/ui-017-visual-regression`  
**EN.** **Branch:** `cursor/ui-017-visual-regression`

**RU.** Source of truth: [`docs/benefitiarium_visual_concept.md`](../benefitiarium_visual_concept.md) §17 (UI-017) · §19–20.  
**EN.** Source of truth: [`docs/benefitiarium_visual_concept.md`](../benefitiarium_visual_concept.md) §17 (UI-017) · §19–20.

## Scope / Объём

| Surface / Поверхность | Path   | Themes / Темы | Viewport |
| --------------------- | ------ | ------------- | -------- |
| Landing               | `/`    | Dark + Light  | 1440×900 |
| Dashboard overview    | `/app` | Dark + Light  | 1440×900 |

**RU.** Скриншоты — viewport первого экрана (не full-page). Дата на Dashboard маскируется (меняется каждый день). Live/favorites API мокаются в стабильный STOPPED/empty.  
**EN.** Screenshots capture the first viewport (not full-page). Dashboard date is masked (changes daily). Live/favorites APIs are mocked to a stable STOPPED/empty state.

## How to run / Как запускать

**RU.**

```bash
pnpm --filter @moex/web test:e2e            # admin + visual (если есть baseline для ОС)
pnpm --filter @moex/web test:e2e:visual     # только UI-017
pnpm --filter @moex/web test:e2e:update-snapshots   # перезаписать PNG baseline
```

Нужен Playwright Chromium (`playwright install chromium` в CI; локально — уже установленный browser из `ms-playwright`).  
**EN.** Requires Playwright Chromium (`playwright install chromium` in CI; locally — existing `ms-playwright` browser).

## Baselines / Baseline-файлы

**RU.** PNG лежат в `apps/web/e2e/visual-regression.spec.ts-snapshots/`. Имена включают ОС (`-chromium-win32` / `-chromium-linux`), потому что рендер шрифтов отличается.  
**EN.** PNGs live in `apps/web/e2e/visual-regression.spec.ts-snapshots/`. Names include the OS (`-chromium-win32` / `-chromium-linux`) because font rendering differs.

**RU.** Если baseline для текущей ОС отсутствует, visual-тесты **skip** (не падают). Создайте их: `test:e2e:update-snapshots`, затем закоммитьте PNG.  
**EN.** If the baseline for the current OS is missing, visual tests **skip** (they do not fail). Create them with `test:e2e:update-snapshots`, then commit the PNGs.

## Stability notes / Стабильность

**RU.**

- Тема задаётся через `localStorage` (`benefitiarium.theme`) до навигации.
- Sidebar развёрнут; onboarding — дефолтный empty checklist.
- `prefers-reduced-motion: reduce`; Playwright `animations: 'disabled'`.
- `maxDiffPixelRatio: 0.02` в `playwright.config.ts`.

**EN.**

- Theme is set via `localStorage` (`benefitiarium.theme`) before navigation.
- Sidebar expanded; onboarding uses the default empty checklist.
- `prefers-reduced-motion: reduce`; Playwright `animations: 'disabled'`.
- `maxDiffPixelRatio: 0.02` in `playwright.config.ts`.

## Out of scope / Вне скоупа

**RU.** Instrument chart `/app/market/:ticker`; mobile/tablet viewports; Percy/Argos или второй e2e-стек.  
**EN.** Instrument chart `/app/market/:ticker`; mobile/tablet viewports; Percy/Argos or a second e2e stack.
