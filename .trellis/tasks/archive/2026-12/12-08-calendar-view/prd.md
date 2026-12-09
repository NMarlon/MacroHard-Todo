# Issue #9: Calendar View (Month & Week)

## Goal & User Value

Provide a TickTick-inspired **Calendar** smart view (Month & Week modes) across Desktop and Mobile so users can visualize daily/weekly workload density, inspect Chinese statutory holiday/makeup badges, check off or create tasks directly on any date, and drag tasks across days to reschedule on Desktop.

## Confirmed Facts (Repository Evidence)

- `SMART_VIEWS` (`packages/core/src/domain/model.ts`) currently contains `["myday", "tomorrow", "important", "planned", "all", "completed"]`; `ToggleableSmartViewId` drives `settings.smartListVisibility` and `settings.autoHideEmptySmartLists`.
- `resolveWeekStartsOn(settings.weekStartsOn)` (`model.ts`) resolves the user's configured week start day (`0` Sun – `6` Sat, or `"system"`).
- Planned effective date (`packages/core/src/domain/views.ts:169-173`): `task.dueDate` takes priority, else local ISO date of `task.reminderAt`.
- `CN_HOLIDAY_CALENDARS` (`packages/core/src/domain/cnHolidays.ts`) already ships official 2025–2027 Chinese holiday & makeup-workday data.
- Desktop already uses `@dnd-kit/core` (`MainPane.tsx`, `Sidebar.tsx`, `TaskDetail.tsx`); Mobile already has `getLunarDayLabel` (`apps/mobile/src/utils/lunar.ts`) and `SwipeableTaskCard`.

## Requirements

### R1. Smart View Registration & Core Calendar Helpers (`packages/core`)
- **R1.1**: Add `"calendar"` to `SMART_VIEWS` and `ToggleableSmartViewId` with `DEFAULT_SETTINGS.smartListVisibility.calendar = true` (visible by default below Planned; toggleable in Settings on both Desktop and Mobile).
- **R1.2**: Add `packages/core/src/domain/calendar.ts` with pure, tested helpers:
  - `calendarMonthGrid(year: number, monthZeroBased: number, weekStartsOn: WeekStartDay): CalendarDayCell[]` (full 5- or 6-week grid)
  - `calendarWeekDays(anchorISO: string, weekStartsOn: WeekStartDay): CalendarDayCell[]` (7 days starting from the resolved week start day)
  - `groupTasksByCalendarDate(db: DB, options?: { includeCompleted?: boolean }): Map<string, Task[]>` reusing Planned effective date (`dueDate` or `reminderAt` local date), sorting incomplete before completed, then `dueTime`, `importance`, `order`.
- **R1.3**: Add `getChineseDayBadge(iso: string): "holiday" | "makeup" | null` in `packages/core/src/domain/cnHolidays.ts` (for `zh-CN` `休`/`班` calendar badges).
- **R1.4**: `smartCounts(db).calendar` counts incomplete scheduled tasks (matching `planned`), and `headerInfo` / `tasksForView` handle `"calendar"` cleanly.

### R2. Desktop TickTick-Inspired Calendar View (`apps/desktop`)
- **R2.1**: Add `calendar` entry to `Sidebar.tsx` and `SettingsPage.tsx` smart list settings (below `planned`).
- **R2.2**: Create `apps/desktop/src/components/calendar/CalendarView.tsx` rendered inside `MainPane.tsx` when `view.type === "smart" && view.id === "calendar"`:
  - **Header Toolbar**: `<` / `今天` / `>` navigation, active Month or Week range title, **月 | 周** segmented switch, and **显示已完成** toggle.
  - **Month Grid**: 7-column grid respecting `weekStartsOn`, showing date number (today accent pill), `休`/`班` badge in `zh-CN`, compact task pills with **inline completion checkboxes** (overdue red accent, important star, completed muted strikethrough), overflow `+N` indicator, hover `+` quick-create trigger on any day cell, click task to open `TaskDetail`, right-click for `TaskContextMenu`.
  - **Week Grid**: 7 vertical day columns respecting `weekStartsOn` with column day header (`周一 7`), full scrollable list of tasks with inline checkboxes, time/list tags, and inline `+ 添加任务` button per day.
  - **Drag-to-Reschedule (Phase 2)**: Using `@dnd-kit/core`, drag any task pill/card onto another day cell (in both Month and Week views) to update `task.dueDate` to the target day ISO immediately, with visual drop-target highlight.
  - **Selected-Day QuickAdd**: Bottom `QuickAdd` bar pre-fills `dueDate` with the currently selected calendar date (defaults to today).

### R3. Mobile TickTick-Inspired Calendar View (`apps/mobile`)
- **R3.1**: Add `calendar` entry to `app/index.tsx` and `app/settings/index.tsx` (below `planned`).
- **R3.2**: Create `apps/mobile/src/components/CalendarPanel.tsx` rendered inside `app/list/[id].tsx` when `view.id === "calendar"`:
  - **Toolbar**: Month/Week navigation (`<`, `今天`, `>`), **月 | 周** segmented switch, and show-completed toggle.
  - **Month Mode**: Compact 7-column calendar grid respecting `weekStartsOn` with lunar day + `休`/`班` badges in `zh-CN` and per-day task indicator dots (overdue red / active accent / completed muted).
  - **Week Mode**: Single-row 7-day strip with task dots and `<` / `>` week stepping.
  - **Agenda Panel**: Below the Month grid or Week strip, displays the selected date's full header + tasks rendered with `SwipeableTaskCard` (complete, star, swipe, open detail), while `QuickAddBar` creates new tasks directly with `dueDate = selectedDate`.

### R4. Internationalization & Tests
- **R4.1**: Add balanced `zh-CN` and `en` i18n keys (`view.calendar`, `calendar.month`, `calendar.week`, `calendar.today`, `calendar.showCompleted`, `calendar.moreCount`, `calendar.noTasksOnDay`, `calendar.holidayBadge`, `calendar.makeupBadge`, etc.).
- **R4.2**: Add comprehensive Vitest unit tests in `packages/core/tests/calendar.test.ts` covering month grids (Sun/Mon/Sat week starts, leap years, 5 vs 6 week months), week day ranges, `groupTasksByCalendarDate` (dueDate vs reminderAt fallback, completed inclusion/exclusion, ordering), `getChineseDayBadge`, and `smartCounts`/`normalizeDb` defaults.

## Acceptance Criteria

1. Calendar appears in the sidebar below Planned by default on both Desktop and Mobile and can be toggled off/on in Settings.
2. Switching between Month and Week modes, navigating previous/next periods, and clicking Today work smoothly and respect `settings.weekStartsOn`.
3. Tasks with `dueDate` (or `reminderAt` when `dueDate` is absent) appear on the exact matching calendar day; toggling "Show completed" shows/hides completed tasks with distinct strikethrough/muted styling.
4. Clicking a day and adding a task via inline `+` or bottom QuickAdd creates the task due on that selected date; clicking an inline checkbox toggles completion immediately.
5. On Desktop, dragging a task pill/card onto a different day cell immediately updates its `dueDate` to the target day and moves it in the calendar.
6. In `zh-CN`, official 2025–2027 holiday/makeup days display subtle `休` / `班` badges (and lunar labels on Mobile).
7. `npm run verify -- --coverage` passes cleanly across all workspaces.

## Out of Scope

- Third-party calendar subscriptions / two-way sync (iCal / CalDAV / Google Calendar / Outlook).
- Hourly time-blocking timeline grid (tasks only have optional `dueTime`, not start/end duration ranges) and multi-day drag-span creation.
- Mobile drag-and-drop rescheduling across calendar cells (rescheduling on Mobile uses tap-date / long-press due-date actions).
