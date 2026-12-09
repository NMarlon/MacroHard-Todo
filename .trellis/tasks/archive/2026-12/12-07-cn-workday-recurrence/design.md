# Design: Issue #7 — Chinese Statutory Workday Recurrence

## 1. Architecture & Data Representation

- **New pure module `packages/core/src/domain/cnHolidays.ts`**:
  ```ts
  export interface ChineseHolidayYear {
    /** Official State Council notice reference */
    source: string;
    /** Statutory holiday off-days (YYYY-MM-DD, including weekend days within the holiday span) */
    holidays: readonly string[];
    /** Adjusted weekend makeup workdays (YYYY-MM-DD) */
    makeupWorkdays: readonly string[];
  }
  ```
  - Compiled at module load into `Map<number, { holidays: Set<string>; makeupWorkdays: Set<string> }>` for `O(1)` date lookup.
  - `isChineseStatutoryWorkday(iso: string): boolean`:
    1. Parse year from `iso.slice(0, 4)`.
    2. Look up year in compiled map:
       - If present and `holidays.has(iso)` → `false`
       - If present and `makeupWorkdays.has(iso)` → `true`
    3. Fallback (either normal day in covered year OR uncovered year): `day = isoToDate(iso).getDay()`, return `day >= 1 && day <= 5`.
- **Model extension (`packages/core/src/domain/model.ts`)**:
  - `export type RecurrenceFreq = "daily" | "weekly" | "monthly" | "yearly" | "cn_workday";`
  - No new fields needed on `RecurrenceRule`; `interval`, `endDate`, `totalOccurrences`, `occurrenceIndex` all apply uniformly.
- **Recurrence engine (`packages/core/src/domain/recurrence.ts`)**:
  - Add `case "cn_workday"` in `nextOccurrence`:
    ```ts
    case "cn_workday": {
      let remaining = interval;
      const limit = Math.min(interval * 14 + 366, 3660);
      for (let i = 1; i <= limit; i++) {
        const cand = new Date(start);
        cand.setDate(start.getDate() + i);
        if (isChineseStatutoryWorkday(dateToISO(cand))) {
          remaining -= 1;
          if (remaining === 0) {
            next = cand;
            break;
          }
        }
      }
      break;
    }
    ```
  - Update `describeRecurrence(rule, locale)` to format `"cn_workday"` for both `zh-CN` and `en`.

## 2. UI & Bridge Integration

- **Desktop (`TaskDetail.tsx` & `RepeatDialog.tsx`)**:
  - `TaskDetail.tsx`: Add preset button for `{ freq: "cn_workday", interval: 1 }` directly under the existing Mon–Fri `repeat.workdays` button (using `CalendarCheckIcon` or `Briefcase`/existing icon).
  - `RepeatDialog.tsx`: Add `{ value: "cn_workday", labelKey: "repeat.cnWorkdays" }` to `FREQ_OPTIONS`; when `freq === "cn_workday"`, hide weekday picker (same as `daily`/`monthly`/`yearly`) and keep interval + endDate controls.
- **Mobile (`RepeatPickerSheet.tsx`)**:
  - Add `{ key: "cn_workdays", labelKey: "repeat.cnWorkdays", rule: { freq: "cn_workday", interval: 1 } }` to `PRESETS` right after `workdays`.
  - Add `{ value: "cn_workday", label: t("repeat.unit.cnWorkday") }` to `freqOptions` in custom wheel mode.
- **Agent Bridge (`apps/agent-bridge`)**:
  - Inspect `mutations.ts` / `mcp-tools.ts` / `cli-args.ts` for `RecurrenceFreq` allow-lists and include `"cn_workday"` so AI agents can read & create statutory workday tasks without validation errors.

## 3. Annual Maintenance Pattern

Each November when the State Council publishes the next year's notice (`国办发明电`), maintainers append one entry to `CN_HOLIDAY_CALENDARS` in `packages/core/src/domain/cnHolidays.ts` and add 2–3 boundary assertions in `packages/core/tests/cn-workday.test.ts`. No schema change or UI change is needed.

## 4. Compatibility & Rollback

- Existing tasks & `todo-data.json` remain untouched; `normalizeDb` and `mergeDB` require zero migration.
- Older clients encountering `freq: "cn_workday"` won't crash on load (just wouldn't advance until upgraded); rollback is a clean revert.
