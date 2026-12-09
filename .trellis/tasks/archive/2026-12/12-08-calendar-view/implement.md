# Implementation Plan: Issue #9 — Calendar View (Month & Week)

## Ordered Checklist

### Step 1: Core Calendar Domain, Model, Views & i18n (`packages/core`)
- [ ] Add `getChineseDayBadge(iso)` to `packages/core/src/domain/cnHolidays.ts`.
- [ ] Create `packages/core/src/domain/calendar.ts` (`CalendarDayCell`, `calendarMonthGrid`, `calendarWeekDays`, `groupTasksByCalendarDate`, `taskCalendarDate`).
- [ ] Update `packages/core/src/domain/model.ts`: add `"calendar"` to `SMART_VIEWS`, `ToggleableSmartViewId`, and `DEFAULT_SETTINGS.smartListVisibility` (`calendar: true`).
- [ ] Update `packages/core/src/domain/views.ts`: handle `"calendar"` in `tasksForView`, `completedTasksForView`, `smartCounts`, `headerInfo`.
- [ ] Export `./domain/calendar` from `packages/core/src/index.ts`.
- [ ] Add `zh-CN` and `en` i18n keys in `packages/core/src/i18n/{zh-CN,en}.ts`.

### Step 2: Core Unit Tests (`packages/core/tests`)
- [ ] Create `packages/core/tests/calendar.test.ts` covering `calendarMonthGrid`, `calendarWeekDays`, `groupTasksByCalendarDate`, `getChineseDayBadge`, `smartCounts.calendar`, and `normalizeDb` compatibility.
- [ ] Update `apps/desktop/tests/settings-preferences.test.ts` fixtures to include `calendar: true` / `calendar: 0`.

### Step 3: Desktop Calendar View (`apps/desktop`)
- [ ] Update `apps/desktop/src/components/layout/Sidebar.tsx` and `SettingsPage.tsx` to include `calendar` (below `planned`).
- [ ] Create `apps/desktop/src/components/calendar/CalendarView.tsx` (Month + Week views, `<` / `Today` / `>` nav, `showCompleted` toggle, `休`/`班` badges, inline checkboxes, inline `+` task creation, `@dnd-kit` drag-to-reschedule).
- [ ] Update `apps/desktop/src/components/task/QuickAdd.tsx` to accept optional `defaultDueDate?: string` and wire `CalendarView` into `apps/desktop/src/components/layout/MainPane.tsx`.
- [ ] Add Calendar CSS styles to `apps/desktop/src/styles.css` (light, dark, and themed banner contrast).

### Step 4: Mobile Calendar View (`apps/mobile`)
- [ ] Update `apps/mobile/app/index.tsx` and `apps/mobile/app/settings/index.tsx` to include `calendar` (below `planned`).
- [ ] Create `apps/mobile/src/components/CalendarPanel.tsx` (Month grid + Week strip, lunar + `休`/`班` badges in `zh-CN`, task dots, selected-day task list with `SwipeableTaskCard`).
- [ ] Update `apps/mobile/src/components/QuickAddBar.tsx` (`defaultDueDate?: string`) and wire `CalendarPanel` into `apps/mobile/app/list/[id].tsx`.

### Step 5: Verification
- [ ] Run `npm run verify -- --coverage` across all workspaces.
