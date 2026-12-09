# Implementation Plan: Issue #7 — Chinese Statutory Workday Recurrence

## Ordered Checklist

### Step 1: Core Calendar Data, Model, Recurrence & i18n (`packages/core`)
- [ ] Create `packages/core/src/domain/cnHolidays.ts` with official 2025, 2026, 2027 State Council holiday & makeup-workday tables, `isChineseStatutoryWorkday`, and `getCoveredChineseHolidayYears`.
- [ ] Update `packages/core/src/domain/model.ts`: add `"cn_workday"` to `RecurrenceFreq`.
- [ ] Update `packages/core/src/domain/recurrence.ts`: implement `case "cn_workday"` in `nextOccurrence` and formatting in `describeRecurrence`.
- [ ] Export `cnHolidays` from `packages/core/src/index.ts`.
- [ ] Add `zh-CN` and `en` i18n keys (`repeat.cnWorkdays`, `repeat.unit.cnWorkday`) in `packages/core/src/i18n/{zh-CN,en}.ts`.

### Step 2: Unit Tests (`packages/core/tests`)
- [ ] Create `packages/core/tests/cn-workday.test.ts` testing 2025/2026/2027 holidays, makeup workdays, multi-step intervals, `endDate`/`totalOccurrences`, `nextOccurrenceOnOrAfter`, uncovered-year Mon–Fri fallback, `describeRecurrence` (`zh-CN` & `en`), and calendar table self-consistency.

### Step 3: Desktop, Mobile & Agent Bridge UI/Validation
- [ ] Desktop `apps/desktop/src/components/task/TaskDetail.tsx`: add「法定工作日（中国）」preset in repeat menu.
- [ ] Desktop `apps/desktop/src/components/dialogs/RepeatDialog.tsx`: add `cn_workday` option to `FREQ_OPTIONS`.
- [ ] Mobile `apps/mobile/src/components/RepeatPickerSheet.tsx`: add `cn_workdays` preset and `cn_workday` wheel frequency option.
- [ ] Agent Bridge: inspect `apps/agent-bridge/src/` for `RecurrenceFreq` validation/schemas and add `"cn_workday"` + test case if applicable.

### Step 4: Verification
- [ ] Run `npm run verify -- --coverage` and verify all TS checks, Vitest suites, coverage thresholds, builds, and Rust tests pass.
