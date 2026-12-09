# v0.3.0 Milestone

## Goal

Deliver the `v0.3.0` milestone (6 GitHub issues: `#11`, `#7`, `#8`, `#9`, `#10`, `#4`) as independently verifiable child tasks, keeping shared domain logic in `packages/core` and maintaining parity across Desktop (`apps/desktop`) and Mobile (`apps/mobile`).

## Child Task Map (Planned Order)

| Order | Issue | Child Task | Status | Scope |
| :---: | :---: | --- | --- | --- |
| 1 | `#11` | `12-07-tomorrow-myday-rollover` | done (`ba872b6`) | Tomorrow planning view, My Day unfinished rollover (`off`/`prompt`/`auto`), overdue auto-include toggle |
| 2 | `#7` | `12-07-cn-workday-recurrence` | done (`ba8c9bd`) | Chinese statutory workday recurrence (holidays & makeup workdays) |
| 3 | `#8` | `12-07-markdown-notes` | done (`bda92fa`) | Task notes Markdown rendering & editing (plain-text storage + XSS safe) |
| 4 | `#9` | `12-08-calendar-view` | done (`0faba49`) | Calendar view (month / week) reusing Planned bucketing & `weekStartsOn` |
| 5 | `#10` | `12-08-desktop-widget` | done (`ad9964a`) | Desktop floating Widget window (Tauri multi-window + live state sync + Win+D pin + mini-calendar) |
| 6 | `#4` | `12-08-inapp-updater` | done (`47c9fde`) | In-app update check & SHA-256 verified desktop download + Linux AppImage update info & `.zsync` |

## Cross-Child Acceptance Criteria

- Every child task preserves backward compatibility with existing `todo-data.json` via `normalizeDb` and entity-level LWW sync (`mergeDB`).
- New settings remain local-only under `DB.settings` (never clobbering remote sync state or breaking `apps/agent-bridge`).
- Every child task includes Vitest unit/regression tests and passes `npm run verify` before commit.
- Final integration review verifies all 6 features together across Desktop and Mobile before bumping and tagging `v0.3.0`.
