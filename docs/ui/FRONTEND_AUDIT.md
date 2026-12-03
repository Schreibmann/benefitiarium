# Frontend audit (UI-001)

**Date:** 2026-11-10

**Branch:** `cursor/ui-001-frontend-audit`

**UI/UX source of truth:** [`docs/benefitiarium_visual_concept.md`](../benefitiarium_visual_concept.md)

---

## Stack

| Area            | Current                                                       | Decision                                                                                      |
| --------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| App package     | `apps/web` (`@moex/web`)                                      | Keep                                                                                          |
| Bundler         | Vite 7                                                        | Keep                                                                                          |
| UI framework    | React 19                                                      | Keep                                                                                          |
| Router          | Manual `window.location.pathname` checks in `App.tsx`         | Keep until shell needs multi-route layout; no new router library                              |
| State           | Local React state; session token store for Admin              | Prefer local state / small modules; do not add a global state library for tokens/shell        |
| Charts          | Not on `main` yet (lives on realtime branch)                  | Reuse TanStack Charts when chart route merges; do not add a second chart lib                  |
| CSS             | Plain CSS per feature (`sandbox-admin.css`); no design tokens | Introduce shared tokens (UI-002); no CSS-in-JS / CSS Modules framework                        |
| UI kit          | None                                                          | Build shared primitives in `apps/web/src/shared/ui` (UI-004); do not add Material/Chakra/etc. |
| Tests           | Vitest unit + Playwright e2e (Admin)                          | Keep                                                                                          |
| Package manager | pnpm workspace + turbo                                        | Keep                                                                                          |

No duplicate UI library is required: the current stack is enough for design tokens, App Shell, and Landing/Dashboard.

---

## Routing map (main)

| Path                        | Surface          | Notes                                                                 |
| --------------------------- | ---------------- | --------------------------------------------------------------------- |
| `/`                         | Placeholder home | Will become Landing (UI-005)                                          |
| `/admin/sandbox` (+ nested) | Sandbox Admin UI | Feature-local CSS; keep behind ADMIN token / Feature-CSS; ADMIN token |
| `/charts/:ticker`           | Not on `main`    | Present on realtime branch; later Instrument page (UI-008)            |

End-user dashboard auth is not present yet; Sandbox Admin uses a separate server-side ADMIN token.

---

## Conventions to preserve

1. Browser talks only to app backend (`/api`, `/ws` via Vite proxy) — never to T-Invest directly.
2. No optimistic success for broker write commands (Admin UI pattern).
3. No fake market quotes, portfolio values, or signal counts — Empty States instead.
4. TypeScript without `any` and without type assertions (project agent rules).
5. Biome lint + `pnpm typecheck` before commit.

---

## Target folder shape (incremental)

The visual concept proposes a Feature-Sliced layout. On `main` only `features/admin/sandbox` exists. Add new UI layers incrementally; do not rewrite Admin from scratch.

```text
apps/web/src/
  app/            # providers, layouts (UI-002+)
  pages/          # landing, dashboard, … (UI-005+)
  widgets/        # sidebar, topbar, overview cards (UI-003+)
  features/       # theme-switch, admin/sandbox, … (existing + new)
  shared/         # ui primitives, styles/tokens, lib (UI-002 / UI-004)
```

---

## Gaps vs visual concept

| Gap                                  | Tracked as                               |
| ------------------------------------ | ---------------------------------------- |
| No design tokens / Dark·Light theme  | UI-002                                   |
| No App Shell (sidebar/topbar)        | UI-003                                   |
| No shared UI primitives              | UI-004                                   |
| No Landing Page                      | UI-005                                   |
| No Dashboard overview + empty states | UI-006 / UI-007                          |
| Chart/instrument not on `main`       | UI-008 / UI-009 (after merge or re-port) |
| Visual concept body mostly RU-only   | Follow-up bilingual pass                 |

---

## Acceptance (UI-001)

- [x] Stack, routing, CSS approach, and testing are recorded.
- [x] Decision: do not add a third-party UI kit or a second chart library.
- [x] UI specification is in `docs/benefitiarium_visual_concept.md`.
- [x] Next stage — UI-002 Design tokens.
