# Evangelion Telemetry Primitives Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adopt Evangelion Modern Stat Tile, Status Plate, and Progress as first-party `apps/web` primitives (no `@ui-sdk` / no new installs) and wire them into Live Mode and Backtesting.

**Architecture:** Reimplement the three EVA components as thin React + CSS modules under `apps/web/src/shared/ui`, mapping tones to existing Benefitiarium design tokens (`--brand-primary`, `--positive`, `--warning`, `--negative`, `--text-*`, `--border-*`). Drop EVA decorative extras (`labelJp`, bloom/SFX). Keep existing Badge for compact chips; StatusPlate is for prominent runtime state.

**Tech Stack:** React 19, Vite, Vitest, Biome, existing CSS tokens in `apps/web/src/shared/styles/tokens.css`.

## Global Constraints

- Never install packages (`@ui-sdk` forbidden).
- No TypeScript `any` and no type assertions.
- Docs under `docs/**` stay English only.
- Purposeful UI: status/progress only for real runtime values; no fake “SYSTEM READY”.
- Do not replace TanStack chart stack with EVA charts.
- Commit only when the user asks (or when finishing a named backlog stage with explicit stage-complete policy); this plan’s commit steps are optional checkpoints.

---

### Task 1: StatTile primitive

**Files:**

- Create: `apps/web/src/shared/ui/StatTile.tsx`
- Create: `apps/web/src/shared/ui/stat-tile.css`
- Create: `apps/web/src/shared/ui/stat-tile.test.ts`
- Modify: `apps/web/src/shared/ui/index.ts`
- Modify: `docs/ui/SHARED_PRIMITIVES.md`

**Interfaces:**

- Consumes: design tokens only
- Produces: `StatTile`, `StatTileTone`, `StatTileProps`

- [x] **Step 1: Write the failing helper test**

```ts
import { describe, expect, it } from 'vitest';
import { classNamesForStatTile } from './StatTile.js';

describe('StatTile classNames', () => {
  it('includes tone modifier', () => {
    expect(classNamesForStatTile('positive', undefined)).toBe(
      'ui-stat-tile ui-stat-tile--positive',
    );
  });
});
```

- [x] **Step 2: Implement StatTile**

```tsx
import type { ReactNode } from 'react';
import './stat-tile.css';

export type StatTileTone = 'default' | 'positive' | 'warning' | 'negative';

export type StatTileProps = {
  label?: ReactNode;
  value?: ReactNode;
  unit?: ReactNode;
  caption?: ReactNode;
  tone?: StatTileTone;
  className?: string;
};

export function classNamesForStatTile(tone: StatTileTone, className: string | undefined): string {
  const parts = ['ui-stat-tile', `ui-stat-tile--${tone}`];
  if (className !== undefined && className.length > 0) {
    parts.push(className);
  }
  return parts.join(' ');
}

export function StatTile(props: StatTileProps) {
  const tone = props.tone ?? 'default';
  return (
    <div className={classNamesForStatTile(tone, props.className)} data-tone={tone}>
      {props.label !== undefined && props.label !== null ? (
        <span className="ui-stat-tile__label">{props.label}</span>
      ) : null}
      {(props.value !== undefined && props.value !== null) || props.unit !== undefined ? (
        <span className="ui-stat-tile__value">
          {props.value !== undefined && props.value !== null ? (
            <strong>{props.value}</strong>
          ) : null}
          {props.unit !== undefined && props.unit !== null ? <small>{props.unit}</small> : null}
        </span>
      ) : null}
      {props.caption !== undefined && props.caption !== null ? (
        <span className="ui-stat-tile__caption">{props.caption}</span>
      ) : null}
    </div>
  );
}
```

CSS: uppercase muted label, large tabular value, token borders, square-ish padding matching cards; tone colours the value only.

- [x] **Step 3: Export + document in SHARED_PRIMITIVES.md**

- [x] **Step 4: Run** `pnpm --filter @moex/web test -- src/shared/ui/stat-tile.test.ts` — expect PASS

---

### Task 2: StatusPlate primitive

**Files:**

- Create: `apps/web/src/shared/ui/StatusPlate.tsx`
- Create: `apps/web/src/shared/ui/status-plate.css`
- Create: `apps/web/src/shared/ui/status-plate.test.ts`
- Modify: `apps/web/src/shared/ui/index.ts`
- Modify: `docs/ui/SHARED_PRIMITIVES.md`

**Interfaces:**

- Consumes: design tokens
- Produces: `StatusPlate`, `StatusPlateTone`, `statusPlateToneFromLiveStatus`

- [x] **Step 1: Test tone mapping for Live statuses**

```ts
import { describe, expect, it } from 'vitest';
import { statusPlateToneFromLiveStatus } from './StatusPlate.js';

describe('statusPlateToneFromLiveStatus', () => {
  it('maps runtime statuses', () => {
    expect(statusPlateToneFromLiveStatus('RUNNING')).toBe('positive');
    expect(statusPlateToneFromLiveStatus('DEGRADED')).toBe('negative');
    expect(statusPlateToneFromLiveStatus('STARTING')).toBe('warning');
    expect(statusPlateToneFromLiveStatus('STOPPED')).toBe('neutral');
  });
});
```

- [x] **Step 2: Implement StatusPlate**

Outlined plate; `negative` fills background (alert). Optional `live` → `role="status"` + `aria-live="polite"`. Default labels only when `label` omitted: STANDBY / NOMINAL / WARNING / ALERT — but Live Mode will always pass the real status string (`RUNNING`, etc.).

- [x] **Step 3: Export + document**

- [x] **Step 4: Run status-plate test — expect PASS**

---

### Task 3: Progress primitive

**Files:**

- Create: `apps/web/src/shared/ui/Progress.tsx`
- Create: `apps/web/src/shared/ui/progress.css`
- Create: `apps/web/src/shared/ui/progress.test.ts`
- Modify: `apps/web/src/shared/ui/index.ts`
- Modify: `docs/ui/SHARED_PRIMITIVES.md`

**Interfaces:**

- Consumes: design tokens
- Produces: `Progress`, `ProgressTone`, `ProgressSize`, `clampProgressPercent`

Native `role="progressbar"` (no `@ui-sdk`). Support determinate + indeterminate, optional label/value row, optional boxed frame, sizes sm/md/lg.

- [x] **Step 1: Test clamp helper**

```ts
expect(clampProgressPercent(null, 0, 100)).toBeNull();
expect(clampProgressPercent(150, 0, 100)).toBe(100);
expect(clampProgressPercent(42, 0, 100)).toBe(42);
```

- [x] **Step 2: Implement Progress with CSS track/fill + sweep animation (respect `prefers-reduced-motion`)**

- [x] **Step 3: Export + document**

- [x] **Step 4: Run progress test — expect PASS**

---

### Task 4: Wire Live Mode

**Files:**

- Modify: `apps/web/src/features/live/LiveModePanel.tsx`
- Modify: `apps/web/src/features/live/live-mode-panel.css`

**Interfaces:**

- Consumes: `StatusPlate`, `statusPlateToneFromLiveStatus`, `StatTile`

- [x] **Step 1: Replace header `Badge` with `StatusPlate`** (`label={snapshot.status}`, `tone=…`, `live`)
- [x] **Step 2: Replace meta `<dl>` with three `StatTile`s** (Favorites, STRATEGY leases, Intervals)
- [x] **Step 3: Adjust CSS grid for `.live-mode-panel__meta` to host tiles (remove dt/dd rules if unused)
- [x] **Step 4: Typecheck / lint web package

---

### Task 5: Wire Backtesting detail

**Files:**

- Modify: `apps/web/src/features/backtesting/BacktestingPage.tsx`
- Modify: `apps/web/src/features/backtesting/backtesting-page.css`

**Interfaces:**

- Consumes: `Progress`, `StatTile`, existing `Badge` for status chips in list/detail header

- [x] **Step 1: Replace custom progress track with `<Progress boxed showValue …>`**
- [x] **Step 2: Replace metric articles with `StatTile`** (caption for empty: `Нет данных`)
- [x] **Step 3: Remove obsolete progress-track / metric CSS that Progress/StatTile replace
- [x] **Step 4: Run backtest unit tests + `pnpm lint` + `pnpm typecheck` at repo root (or filter `@moex/web`)

---

## Out of scope

- Toast, Toggle Group, Accordion, Meter, EVA charts, Emergency/Hex/Map
- Installing Evangelion registry via shadcn
- Restyling the whole app to zinc/gold Modern tokens (separate branch if needed)
