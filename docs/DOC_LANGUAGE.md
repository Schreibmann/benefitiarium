# Documentation language

## Policy

- **`README.md` (repository root):** bilingual in one file. Structure is **all Russian first**, then **all English** (two complete documents under `## Русский` and `## English`). Do not interleave `**RU.**` / `**EN.**` pairs in the README.
- **All other project docs** (`docs/**`, root `ROADMAP.md` / `BACKLOG.md`, `infra/**/*.md`): **English only**. Do not keep Russian prose, bilingual headings (`Title / Заголовок`), or bilingual table cells.
- Do not create separate `*.ru.md` / `*.en.md` twins.
- Code identifiers, paths, env vars, and API routes are **not** translated.

## Agent reading

- Prefer **English**: the `## English` section of the root README, and the full text of EN-only docs.
- Do not load Russian README content into the working context unless the task is explicitly about Russian copy.

## Scope

- Root: `README.md` (RU then EN), `ROADMAP.md`, `BACKLOG.md` (EN only)
- `docs/**` (EN only)
- `infra/**/*.md` (EN only)
- Cursor rule: `.cursor/rules/docs-bilingual.mdc` (policy mirror; name kept for glob stability)
