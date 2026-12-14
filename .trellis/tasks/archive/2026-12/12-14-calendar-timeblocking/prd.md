# Calendar Time Board & Timeblocking (v0.3.0)

## Goal
Elevate the `calendar` smart list from a simple event container into a true cross-list **Time Board** with:
1. **Board Identity**: Remove the count badge on the `calendar` sidebar entry (Desktop & Mobile).
2. **Multi-List Overlay**: Add per-list filter checkboxes in Calendar filter menus and map each list's theme color onto calendar event/timeblock accents.
3. **Timeblocking (Scheme A)**:
   - Add an optional `timeblock?: { date: string; startTime: string; endTime: string }` field on `Task` (todos only; strictly decoupled from `dueDate` deadline and `event` semantics; synced transparently via entity-level LWW).
   - **Desktop Week View**: Collapsible right-side Todo Backlog Drawer (`My Day` / `Important` / `Unscheduled` / `By List`), drag-to-schedule onto 15-min snapped slots (default 60 min), drag-to-move across days/hours, bottom-edge resize handle (15-min steps), inline completion & clear timeblock.
   - **Desktop & Mobile Detail**: Add a "Timeblock / 安排时段" row for todos (date + start/end time + clear), keeping regular list cards uncluttered.
   - **Mobile Calendar**: Display timeblocked todos on calendar day list & agenda with their time range and direct completion checkbox, plus multi-list filter and list accent bar colors.

## Acceptance Criteria
- `timeblock` is never applied to `kind === "event"` tasks and never overwrites `dueDate`.
- Dropping a todo onto Desktop Week View creates a 60-min timeblock; resizing adjusts `endTime` in 15-min steps; dragging moves `date` / `startTime` / `endTime` preserving duration; clearing returns it to the backlog without deleting the task.
- Calendar list filter & list color accents work on both Desktop and Mobile.
- `npm run verify -- --coverage` passes with unit tests covering `timeblock` helpers, calendar layout, store normalization, and LWW sync merge.
