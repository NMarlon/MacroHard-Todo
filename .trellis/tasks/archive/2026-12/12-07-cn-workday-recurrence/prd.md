# Issue #7: Chinese Statutory Workday Recurrence

## Goal & User Value

Allow users to schedule recurring tasks (daily check-ins, standups, reports, approvals) on **Chinese mainland statutory workdays** — automatically skipping official public holidays (Spring Festival, Labor Day, National Day, etc.) and including weekend makeup workdays (调休补班日) without manual rescheduling.

## Confirmed Facts (Repository Evidence & Official Schedules)

- `RecurrenceFreq` (`packages/core/src/domain/model.ts:48`) is `"daily" | "weekly" | "monthly" | "yearly"`.
- `nextOccurrence`, `nextOccurrenceOnOrAfter`, `buildNextTask`, `nextDateForTask`, and `describeRecurrence` all live in `packages/core/src/domain/recurrence.ts`.
- Desktop presets live in `apps/desktop/src/components/task/TaskDetail.tsx` (`repeat.workdays` = weekly Mon–Fri) and custom dialog in `apps/desktop/src/components/dialogs/RepeatDialog.tsx`.
- Mobile presets & custom wheel live in `apps/mobile/src/components/RepeatPickerSheet.tsx`.
- `apps/agent-bridge/src/mutations.ts` validates recurrence rules when creating/updating tasks (must inspect & keep consistent with new `cn_workday` freq).
- Official Chinese State Council notices verified from `gov.cn`:
  - **2025** (`国办发明电〔2024〕12号`): Holidays (Jan 1, Jan 28–Feb 4, Apr 4–6, May 1–5, May 31–Jun 2, Oct 1–8); Makeup workdays (Jan 26, Feb 8, Apr 27, Sep 28, Oct 11).
  - **2026** (`国办发明电〔2025〕7号`): Holidays (Jan 1–3, Feb 15–23, Apr 4–6, May 1–5, Jun 19–21, Sep 25–27, Oct 1–7); Makeup workdays (Jan 4, Feb 14, Feb 28, May 9, Sep 20, Oct 10).
  - **2027** (`国办发明电〔2026〕10号`): Holidays (Jan 1–3, Feb 5–13, Apr 3–5, May 1–5, Jun 9, Sep 15, Oct 1–7); Makeup workdays (Jan 31, Feb 14, May 8, Sep 26, Oct 9).

## Requirements

### R1. Chinese Statutory Workday Calendar Data (`packages/core/src/domain/cnHolidays.ts`)
- **R1.1**: Maintain a lightweight, offline-first annual calendar table (`CN_HOLIDAY_CALENDARS`) covering **2025, 2026, and 2027** with explicit `holidays` (off days) and `makeupWorkdays` (working weekend days).
- **R1.2**: Provide pure helpers:
  - `isChineseStatutoryWorkday(iso: string): boolean` — if `year` is in `CN_HOLIDAY_CALENDARS`: returns `false` if in `holidays`, `true` if in `makeupWorkdays`, otherwise Mon–Fri (`day >= 1 && day <= 5`). If `year` is NOT covered (e.g. 2028+), gracefully falls back to Mon–Fri (`day >= 1 && day <= 5`).
  - `getCoveredChineseHolidayYears(): number[]` — returns sorted covered years for documentation/tests/UI hints.
- **R1.3**: Keep data structure cleanly documented so adding a new year's State Council schedule is a single self-contained entry in `cnHolidays.ts`.

### R2. Recurrence Model & Calculation (`packages/core/src/domain/{model,recurrence}.ts`)
- **R2.1**: Extend `RecurrenceFreq` with `"cn_workday"`. Existing `daily` / `weekly` / `monthly` / `yearly` rules and existing Mon–Fri `workdays` presets remain 100% backward-compatible.
- **R2.2**: In `nextOccurrence(currentISO, rule)`: when `rule.freq === "cn_workday"`, advance day by day from `currentISO` and count matching `isChineseStatutoryWorkday(candISO)` days until `count === interval` (respecting `endDate` and `totalOccurrences`).
- **R2.3**: `nextOccurrenceOnOrAfter`, `buildNextTask`, and `nextDateForTask` work seamlessly with `cn_workday`.
- **R2.4**: `describeRecurrence(rule, locale)`:
  - `interval === 1`: `"法定工作日"` (`zh-CN`) / `"CN workdays"` (`en`)
  - `interval > 1`: `"每 {interval} 个法定工作日"` (`zh-CN`) / `"Every {interval} CN workdays"` (`en`)

### R3. Desktop, Mobile & Agent Bridge Support
- **R3.1 (Desktop)**:
  - Add「法定工作日（中国）」preset item in `TaskDetail.tsx` repeat dropdown (right after「工作日」).
  - Add「法定工作日（中国）」option in `RepeatDialog.tsx` frequency dropdown (supports custom interval & end date).
- **R3.2 (Mobile)**:
  - Add「法定工作日（中国）」preset item in `RepeatPickerSheet.tsx` (right after「工作日」).
  - Add「法定工作日（中国）」option in `RepeatPickerSheet.tsx` custom frequency wheel (supports custom interval).
- **R3.3 (Agent Bridge)**:
  - Ensure `apps/agent-bridge` accepts `"cn_workday"` in recurrence validation/schemas so CLI & MCP tools stay in sync with core.
- **R3.4 (i18n)**:
  - Add balanced `zh-CN` and `en` keys (`repeat.cnWorkdays`, `repeat.unit.cnWorkday`, etc.).

### R4. Tests & Verification
- **R4.1**: Add comprehensive Vitest unit tests in `packages/core/tests/cn-workday.test.ts` covering:
  - 2025, 2026, 2027 holiday skips (e.g. 2026 Spring Festival Feb 14 makeup Sat → skips Feb 15–23 → lands on Feb 24 Tue; Feb 27 Fri → lands on Feb 28 makeup Sat; 2026 National Day Sep 30 → skips Oct 1–7 → Oct 8 → Oct 9 → Oct 10 makeup Sat)
  - Multi-day interval (`interval: 2`) across holidays & makeup workdays
  - `endDate`, `totalOccurrences`, `nextOccurrenceOnOrAfter`
  - Uncovered year (e.g. 2030) graceful fallback to Mon–Fri
  - `describeRecurrence` in both `zh-CN` and `en`
  - Data integrity test verifying no date appears in both `holidays` and `makeupWorkdays` for any year, and all dates are valid `YYYY-MM-DD` matching their declared year.

## Acceptance Criteria

1. Selecting「法定工作日（中国）」on a task due on `2026-02-13` (Fri) and completing it generates the next instance on `2026-02-14` (Sat, makeup workday), and completing `2026-02-14` skips the entire 9-day Spring Festival (`2026-02-15`–`2026-02-23`) to land on `2026-02-24` (Tue).
2. Existing Mon–Fri `workdays` tasks (`freq: "weekly", byWeekday: [1,2,3,4,5]`) behave identically to before without migration.
3. For dates in uncovered years (e.g. `2030`), `cn_workday` seamlessly falls back to Monday–Friday without throwing or returning `null`.
4. Both Desktop and Mobile expose「法定工作日（中国）」in repeat presets and custom repeat editors, with clean `zh-CN` and `en` labels.
5. `npm run verify -- --coverage` passes cleanly across all workspaces.

## Out of Scope

- Online/remote fetching of holiday JSON feeds at runtime (kept offline-first; annual table updates ship via `cnHolidays.ts`).
- Non-mainland regional holiday calendars (HK/TW/US/JP) or user-editable custom holiday overrides (can be evaluated separately if requested).
