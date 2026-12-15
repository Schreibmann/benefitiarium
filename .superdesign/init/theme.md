# Theme tokens

## Compact token summary

### Dark (current)

- bg-canvas: #0b0f15
- bg-sidebar: #101722
- bg-surface: #151e2a
- bg-elevated: #1b2635
- border-subtle: #263345
- text-primary: #f1f4f8
- brand-primary: #d7a64a
- positive: #2fc18b / negative: #f06b70
- radius-card: 12px / radius-control: 8px
- font-sans: Inter; font-mono: IBM Plex Mono
- breakpoints: mobile ≤767, tablet ≤1279, desktop ≥1280

### Target Evangelion Modern (dark)

- bg: #09090b
- card/surface: #18181b
- line: rgba(255,255,255,0.1)
- ink/foreground: #fafafa
- muted: #9f9fa9
- live data yellow: #d5b465
- alarm red: #e0361c
- second series blue: #5a69c4
- radius: 0px
- type: Geist / Geist Mono (Cyrillic-capable fallbacks required)

## Raw source

# Theme source dumps

## `apps/web/src/shared/styles/tokens.css`

```css
/*
  BENEFITIARIUM design tokens (UI-002).
  Source: docs/benefitiarium_visual_concept.md §3
  Themes switch via html[data-theme="dark"|"light"] — no per-component hardcoding.
*/

:root {
  color-scheme: dark;

  /* Spacing (4px base) */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-8: 32px;
  --space-10: 40px;
  --space-12: 48px;

  /* Radii */
  --radius-sm: 6px;
  --radius-control: 8px;
  --radius-card: 12px;

  /* Layout */
  --sidebar-width: 248px;
  --sidebar-collapsed: 72px;
  --topbar-height: 64px;
  --control-height: 40px;
  --content-max-landing: 1280px;
  --content-pad-desktop: 24px;
  --content-pad-compact: 16px;
  /* Breakpoints (UI-015 / visual concept §13): use in @media as px literals —
     mobile ≤767, tablet ≤1279, desktop ≥1280. QA widths: 375, 768, 1024, 1440. */

  /* Motion */
  --motion-fast: 140ms;
  --motion-panel: 180ms;

  /* Typography */
  --font-sans: Inter, "Segoe UI", "Helvetica Neue", Arial, sans-serif;
  --font-mono: "IBM Plex Mono", ui-monospace, "Cascadia Mono", "Segoe UI Mono", monospace;
  --font-size-xs: 12px;
  --font-size-sm: 13px;
  --font-size-md: 14px;
  --font-size-lg: 16px;
  --font-size-xl: 20px;
  --font-size-2xl: 24px;
  --font-size-3xl: 32px;
  --font-size-hero: clamp(1.875rem, 4vw, 3.5rem);
  --line-height-tight: 1.2;
  --line-height-body: 1.5;
  --font-weight-regular: 400;
  --font-weight-medium: 500;
  --font-weight-semibold: 600;
  --font-weight-bold: 700;

  /* Focus */
  --focus-ring-width: 2px;
  --focus-ring-offset: 2px;
}

html[data-theme="dark"] {
  color-scheme: dark;

  --bg-canvas: #0b0f15;
  --bg-sidebar: #101722;
  --bg-surface: #151e2a;
  --bg-elevated: #1b2635;
  --bg-hover: #202d3e;
  --border-subtle: #263345;
  --border-strong: #3a4a60;
  --text-primary: #f1f4f8;
  --text-secondary: #a2adbc;
  --text-muted: #748194;
  --brand-primary: #d7a64a;
  --brand-hover: #e6b95f;
  --brand-soft: #3b2d19;
  --positive: #2fc18b;
  --negative: #f06b70;
  --warning: #e7ad4d;
  --info: #68a9e8;
  --focus: #f0c46f;
  --shadow-soft: 0 0 0 transparent;
}

html[data-theme="light"] {
  color-scheme: light;

  --bg-canvas: #f3f5f8;
  --bg-sidebar: #ffffff;
  --bg-surface: #ffffff;
  --bg-elevated: #ffffff;
  --bg-hover: #f0f3f7;
  --border-subtle: #e3e8ef;
  --border-strong: #c8d1de;
  --text-primary: #172230;
  --text-secondary: #586779;
  --text-muted: #8491a1;
  --brand-primary: #a97825;
  --brand-hover: #91651d;
  --brand-soft: #f7eedc;
  --positive: #11845f;
  --negative: #cf4652;
  --warning: #a96a0b;
  --info: #286eae;
  --focus: #a97825;
  --shadow-soft: 0 1px 2px rgb(23 34 48 / 6%), 0 8px 24px rgb(23 34 48 / 6%);
}
```

## `apps/web/src/shared/styles/base.css`

```css
@import "./tokens.css";

*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  min-height: 100%;
  scrollbar-gutter: stable;
  overflow-x: clip;
}

body {
  background-color: var(--bg-canvas);
  color: var(--text-primary);
  font-family: var(--font-sans);
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-regular);
  line-height: var(--line-height-body);
  transition:
    background-color var(--motion-fast) ease,
    color var(--motion-fast) ease;
}

@media (prefers-reduced-motion: reduce) {
  body {
    transition: none;
  }

  html {
    scroll-behavior: auto;
  }
}

@media (prefers-reduced-motion: no-preference) {
  html {
    scroll-behavior: smooth;
  }
}

:focus-visible {
  outline: var(--focus-ring-width) solid var(--focus);
  outline-offset: var(--focus-ring-offset);
}

button:focus:not(:focus-visible),
a:focus:not(:focus-visible),
[role="tab"]:focus:not(:focus-visible),
[role="button"]:focus:not(:focus-visible) {
  outline: none;
}

#app-main:focus,
#landing-main:focus,
#app-main:focus-visible,
#landing-main:focus-visible {
  outline: none;
}

h1,
h2,
h3,
h4,
h5,
h6 {
  margin: 0;
  color: var(--text-primary);
  font-weight: var(--font-weight-semibold);
  line-height: var(--line-height-tight);
  text-wrap: balance;
}

p {
  margin: 0;
  color: var(--text-secondary);
}

a {
  color: var(--brand-primary);
}

a:hover {
  color: var(--brand-hover);
}

img {
  max-width: 100%;
  height: auto;
}

button,
input,
select,
textarea {
  font: inherit;
}

.numeric {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

.route-fallback {
  min-height: 100vh;
  margin: 0;
  padding: var(--space-6);
  color: var(--text-secondary);
  background: var(--bg-canvas);
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
```

## `apps/web/src/shared/styles/breakpoints.ts`

```ts
/**
 * BENEFITIARIUM layout breakpoints (visual concept §13).
 * CSS `@media` queries must use the same pixel values.
 */
export const BREAKPOINT_MOBILE_MAX_PX = 767;
export const BREAKPOINT_TABLET_MAX_PX = 1279;
export const BREAKPOINT_DESKTOP_MIN_PX = 1280;

/** QA widths required by UI-015. */
export const RESPONSIVE_QA_WIDTHS_PX: readonly number[] = [375, 768, 1024, 1440];

export function layoutBandForWidth(widthPx: number): 'mobile' | 'tablet' | 'desktop' {
  if (widthPx <= BREAKPOINT_MOBILE_MAX_PX) {
    return 'mobile';
  }
  if (widthPx <= BREAKPOINT_TABLET_MAX_PX) {
    return 'tablet';
  }
  return 'desktop';
}

export function expectsDrawerNavigation(widthPx: number): boolean {
  return widthPx <= BREAKPOINT_TABLET_MAX_PX;
}

export function expectsSingleColumnFeatureLayout(widthPx: number): boolean {
  return widthPx <= BREAKPOINT_TABLET_MAX_PX;
}
```
