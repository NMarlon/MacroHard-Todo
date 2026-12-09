# Design: Issue #9 — Calendar View (Month & Week)

## 1. Core Domain (`packages/core/src/domain/calendar.ts`)

```ts
export interface CalendarDayCell {
  iso: string;
  year: number;
  month: number; // 0-11
  day: number;
  inMonth: boolean;
}
```

- `calendarMonthGrid(year, monthZeroBased, weekStartsOn)`:
  - Computes leading days from previous month: `offset = (firstOfMonth.getDay() - weekStartsOn + 7) % 7`.
  - Appends all days in month, then trailing days from next month to fill complete 7-day rows (35 or 42 cells — avoids an unnecessary 6th row on 5-week months, matching TickTick's compact layout).
- `calendarWeekDays(anchorISO, weekStartsOn)`:
  - Computes `offset = (anchor.getDay() - weekStartsOn + 7) % 7`, returns 7 consecutive `CalendarDayCell` items starting at `addDaysISO(anchorISO, -offset)`.
- `groupTasksByCalendarDate(db, { includeCompleted = true })`:
  - Uses same effective date logic as `plannedSections` (`task.dueDate ?? (task.reminderAt != null ? dateToISO(new Date(task.reminderAt)) : undefined)`).
  - Filters `!t.deletedAt` and (unless `includeCompleted`) `!t.completed`.
  - Sorts each day's list: incomplete first → `dueTime` ascending (timed before untimed) → `importance === "high"` first → `order` ascending.
- `getChineseDayBadge(iso)` in `cnHolidays.ts`:
  - Returns `"holiday"` if in `entry.holidays`, `"makeup"` if in `entry.makeupWorkdays`, else `null`.

## 2. Desktop Calendar UI (`apps/desktop/src/components/calendar/CalendarView.tsx`)

- Mounted inside `MainPane.tsx` when `view.type === "smart" && view.id === "calendar"`, replacing the flat `.task-scroll` body while keeping `MainPane`'s theme background, header actions, `TaskContextMenu`, `DateTimePicker`, and `QuickAdd` (with `defaultDueDate={selectedDate}`!).
- **State**:
  - `mode: "month" | "week"` (defaults to `"month"`)
  - `selectedDate: string` (defaults to `todayISO()`)
  - `cursorDate: string` (anchor date for displayed month/week, defaults to `todayISO()`)
  - `showCompleted: boolean` (defaults to `true`)
  - `inlineAddDate: string | null` + `inlineDraft: string` (for fast inline `+` creation inside any day cell or week column!)
- **Drag-to-Reschedule (`@dnd-kit/core`)**:
  - Wrap calendar grid in `<DndContext sensors={sensors} onDragStart={...} onDragEnd={...}>`.
  - Each task pill/card uses `useDraggable({ id: task.id, data: { task } })` with `PointerSensor({ activationConstraint: { distance: 6 } })` so normal clicks still select/open detail and checkboxes work cleanly!
  - Each day cell / week column uses `useDroppable({ id: `day:${cell.iso}`, data: { iso: cell.iso } })` with `.cal-cell.drop-over` accent outline while hovered.
  - `onDragEnd`: if `over.id` starts with `"day:"`, extract `targetISO`; if `targetISO !== effectiveDate(task)`, call `updateTask(task.id, { dueDate: targetISO })`!
  - `<DragOverlay>` renders a clean floating ghost pill matching the dragged task.

## 3. Mobile Calendar UI (`apps/mobile/src/components/CalendarPanel.tsx` + `app/list/[id].tsx`)

- In `app/list/[id].tsx`:
  - Add `"calendar"` to `SMART_TITLE_KEYS` and `SMART_DEFAULT_GRADIENTS` (crisp indigo/teal accent).
  - Track `calendarSelectedDate` (default `todayISO()`) when `view.id === "calendar"`.
  - Render `<CalendarPanel>` in the main body (showing Month grid or Week strip + selected day's `SwipeableTaskCard` list) and pass `defaultDueDate={isCalendar ? calendarSelectedDate : undefined}` to `QuickAddBar` so tapping "+ 添加任务" immediately creates a task on the selected calendar day!

## 4. Compatibility & Rollback

- `normalizeDb` merges `smartListVisibility` with `calendar: true` default so existing `todo-data.json` gets the Calendar view automatically (and users who turn it off keep `calendar: false`).
- Zero task schema changes; pure additive view + helpers.
