# Design: Issue #11 — Tomorrow Planning View & My Day Rollover

## 1. Architecture & Layer Boundaries

All domain rules live in `packages/core` so Desktop, Mobile, Widget snapshot, Notifications, and Agent Bridge share one source of truth:

- **`packages/core/src/domain/model.ts`**
  - `SMART_VIEWS = ["myday", "tomorrow", "important", "planned", "all", "completed"] as const`
  - `ToggleableSmartViewId = "tomorrow" | "important" | "planned" | "all" | "completed"`
  - `MyDayRolloverMode = "off" | "prompt" | "auto"` + `isValidMyDayRolloverMode(value)`
  - `Settings` additions (all local-only):
    - `smartListVisibility.tomorrow: boolean` (default `false`)
    - `showOverdueInMyDay: boolean` (default `false`)
    - `myDayRollover: MyDayRolloverMode` (default `"off"`)
    - `myDayRolloverWatermark?: string` (`YYYY-MM-DD`, local watermark for cross-weekend rollover)
- **`packages/core/src/domain/views.ts`**
  - Extend `isTaskInMyDay`:
    ```ts
    export interface MyDayOptions {
      includeDueToday?: boolean;
      includeOverdue?: boolean;
    }
    export function isTaskInMyDay(
      task: Task,
      today = todayISO(),
      options: boolean | MyDayOptions = true,
    ): boolean
    ```
    - Backward-compatible: `boolean` maps to `{ includeDueToday: options, includeOverdue: false }`.
    - Overdue rule: `includeOverdue && !task.completed && Boolean(task.dueDate && task.dueDate < today)`.
    - Helper `myDayOptionsFromSettings(settings: Settings): MyDayOptions` avoids repeating `?? true` / `?? false` across call sites.
  - Add `isTaskInTomorrow(task: Task, tomorrow = addDaysISO(todayISO(), 1), includeDueTomorrow = true): boolean`:
    - `task.myDay === tomorrow || (includeDueTomorrow && task.dueDate === tomorrow)`
  - Add pure helper `eligibleMyDayRolloverTasks(db: DB, today = todayISO()): Task[]`:
    - Returns `[]` if `db.settings.myDayRollover === "off"`.
    - Watermark `w = db.settings.myDayRolloverWatermark`:
      - If `w` is present and `w >= today`: returns `[]` (already handled today).
      - Eligible task predicate: `!t.deletedAt && !t.completed && Boolean(t.myDay) && t.myDay! < today && (!w || t.myDay! >= w)` AND `!isTaskInMyDay(t, today, myDayOptionsFromSettings(db.settings))` (skip tasks already visible in Today via dueDate=today or overdue).
  - Update `tasksForView`, `completedTasksForView`, `smartCounts`, `defaultCollapsedSections`, `headerInfo` for `"tomorrow"` and `includeOverdue`.
- **`packages/core/src/theme/themes.ts`**
  - For `smartTheme(db, "tomorrow")`: fall back to `myday` theme when `theme:tomorrow` is unset so switching Today ↔ Tomorrow feels visually cohesive and continuous!
- **`packages/core/src/store/store.ts`**
  - `normalizeDb`: validate `myDayRollover` via `isValidMyDayRolloverMode`, coerce `showOverdueInMyDay` boolean, validate `myDayRolloverWatermark` ISO date regex `/^\d{4}-\d{2}-\d{2}$/`, merge `smartListVisibility` with `tomorrow: false` default.
  - `addTask`: widen `myDay?: boolean | string` → `typeof myDay === "string" ? myDay : myDay ? todayISO() : null`.
  - Store state & actions for rollover:
    - `pendingRolloverTaskIds: string[]` (transient UI state, not persisted)
    - `checkMyDayRollover(today?: string): void` — called at end of `init()`, after `syncNow()` if date changed, and when app resumes / crosses midnight:
      - If `mode === "auto"`: find eligible tasks; if >0, batch-update their `myDay = today` (touching `updatedAt`/`updatedBy`), set `myDayRolloverWatermark = today`, persist immediately. If 0 and watermark < today (Wait: do NOT advance watermark when 0 tasks? NO — think carefully! Suppose Friday has 1 unfinished task `myDay = Fri`, `watermark = Fri`. User doesn't open Saturday/Sunday. Opens Monday → eligible finds Friday task (`Fri >= Fri && Fri < Mon`), rolls it over to `Mon`, sets `watermark = Mon`! What if Friday had 0 unfinished tasks and user opens Monday? Eligible is 0; advancing `watermark = Mon` is harmless and keeps watermark fresh!).
      - Wait: check edge case! What if on Monday morning user opens app, `mode === "auto"`, rolls Friday task to Monday (`watermark = Mon`), then later on Monday user finishes/adds task `X` with `myDay = Mon`. Next day Tuesday (`today = Tue`): `X.myDay = Mon >= watermark (Mon)` and `< Tue` → **ELIGIBLE**! That's why `>=` (inclusive) is the exact right invariant!
      - Now check `prompt` dismiss edge case! Suppose on Monday user has Friday task `F` (`myDay = Fri`), opens Monday, clicks **Dismiss** (`dismissMyDayRollover`). We set `myDayRolloverWatermark = Mon` (`today`). Later on Monday, user adds task `M` (`myDay = Mon`) and doesn't finish it. On Tuesday (`today = Tue`):
        - `F.myDay = Fri < watermark (Mon)` → NOT prompted again!
        - `M.myDay = Mon >= watermark (Mon)` and `< Tue` → PROMPTED on Tuesday!
      - **THAT INVARIANT (`t.myDay >= watermark && t.myDay < today` + setting `watermark = today` on accept/dismiss/auto-rollover) IS MATHEMATICALLY AIRTIGHT!** Let's verify one more case:
        - User is on `off`, has old task from 3 months ago (`2026-09-01`) and task from yesterday (`2026-12-06`). Today (`2026-12-07`) user switches `myDayRollover` from `off` → `prompt` (or `auto`).
        - `updateSettings` sees transition from `off` → `prompt`/`auto` and sets `myDayRolloverWatermark = yesterdayISO()` (`2026-12-06`) if `myDayRolloverWatermark` is unset or `< yesterdayISO()`.
        - Immediately calls `checkMyDayRollover()`: `2026-09-01 < 2026-12-06` is ignored; `2026-12-06 >= 2026-12-06 && < 2026-12-07` IS eligible!
        - Switching back to `off` clears `pendingRolloverTaskIds: []`.
    - `acceptMyDayRollover(today?: string): void`: moves `pendingRolloverTaskIds` (still active & incomplete) to `myDay = today`, advances `myDayRolloverWatermark = today`, clears `pendingRolloverTaskIds`.
    - `dismissMyDayRollover(today?: string): void`: advances `myDayRolloverWatermark = today`, clears `pendingRolloverTaskIds`.
- **`packages/core/src/domain/notifications.ts` & `packages/core/src/store/widgetSnapshot.ts` & `apps/agent-bridge/src/mutations.ts`**
  - Pass `myDayOptionsFromSettings(db.settings)` to `isTaskInMyDay(...)` so app badge, widget snapshot, and agent-bridge My Day filtering stay 100% consistent with `showOverdueInMyDay`.

## 2. UI Design (Desktop & Mobile)

### Desktop (`apps/desktop`)
- **Sidebar (`Sidebar.tsx`)**: Add `tomorrow` to `SMART_ITEMS` (right below `myday`, icon `Sunrise` / `SunHorizon` from lucide or existing icon set, `toggleable: "tomorrow"`). Hidden by default because `smartListVisibility.tomorrow = false`.
- **MainPane (`MainPane.tsx`)**:
  - When `view.type === "smart" && (view.id === "myday" || view.id === "tomorrow")`:
    - Render a subtle glassmorphic segmented pill in the header (`今天` | `明天`) that calls `setView({ type: "smart", id: "myday" | "tomorrow" })`.
    - Show Suggestions lightbulb button on `myday` (keep focused on today).
    - When `isMyDay && pendingRolloverTaskIds.length > 0`, render a sleek inline rollover prompt card right under the header (matching list theme contrast) with message + **全部加入今天** + **暂不加入**.
  - QuickAdd (`QuickAdd.tsx`): when `view.id === "tomorrow"`, pass `myDay: tomorrowISO()` to `addTask`.
  - Task context menu (`MainPane.tsx`): alongside "添加到我的一天 / 从我的一天移除", add "添加到明天的我的一天 / 从明天的我的一天移除".
- **TaskDetail (`TaskDetail.tsx`)**:
  - Below/beside the "添加到我的一天" row: show state cleanly — if `task.myDay === tomorrow`, show active "已添加到明天的「我的一天」" with clear `×`; if not in tomorrow, offer a compact secondary action "加入明天" (or show both Today & Tomorrow cleanly without bloating detail layout).
- **SettingsPage (`SettingsPage.tsx`)**:
  - Add `tomorrow` row to `SMART_LIST_SETTINGS`.
  - Below `showDueTodayInMyDay`, add:
    - `SettingToggleItem` for `showOverdueInMyDay`
    - `<select>` for `myDayRollover` (`off` / `prompt` / `auto`) with brief helper description.
- **Midnight / Foreground Check (`App.tsx`)**:
  - Call `checkMyDayRollover()` on `visibilitychange` (when window becomes visible) and periodic date-change check so leaving Desktop open overnight triggers rollover/prompt the next morning.

### Mobile (`apps/mobile`)
- **ListsHomeScreen (`app/index.tsx`)**: Add `tomorrow` to `SMART_ITEMS` (`toggleable: "tomorrow"`, `Sunrise` icon from `lucide-react-native`). Hidden by default.
- **ListScreen (`app/list/[id].tsx`)**:
  - Support route `smart:tomorrow` alongside `smart:myday`.
  - When viewing `smart:myday` or `smart:tomorrow`, render a clean **今天 / 明天** segmented pill switcher in the header (`router.replace("/list/smart:tomorrow")` / `router.replace("/list/smart:myday")`).
  - When viewing `smart:myday` and `pendingRolloverTaskIds.length > 0`, show an inline translucent banner right above the task list with **加入今天** & **暂不** buttons.
  - QuickAdd in `smart:tomorrow` passes `myDay: tomorrowISO()`.
  - `SwipeableTaskCard` & `list/[id].tsx` pass `myDayOptionsFromSettings(db.settings)` to `isTaskInMyDay`.
- **TaskDetail (`app/task/[id].tsx`)**:
  - Support toggling Today's My Day AND Tomorrow's My Day cleanly in the detail action rows.
- **Settings (`app/settings/index.tsx`)**:
  - Add `tomorrow` to `SMART_LIST_ITEMS`.
  - Add `showOverdueInMyDay` `SwitchRow`.
  - Add `myDayRollover` picker row (opens `ActionSheet` with `off` / `prompt` / `auto` options + descriptions).
- **Foreground Check (`app/_layout.tsx`)**:
  - On `AppState` transition to `"active"`, call `checkMyDayRollover()` if ready.

## 3. Compatibility & Rollback Considerations

- **Backward compatibility**: Old `todo-data.json` files lacking `smartListVisibility.tomorrow`, `showOverdueInMyDay`, `myDayRollover`, or `myDayRolloverWatermark` are normalized cleanly with safe defaults (`false`, `false`, `"off"`, `undefined`) — zero behavioral change for existing users until they opt in.
- **WebDAV Sync safety**: `DB.settings` is never overwritten by `mergeDB`. Rolled-over tasks update `Task.myDay` + `updatedAt`/`updatedBy`, merging naturally via entity-level LWW.
- **Rollback**: Feature is additive across `packages/core`, `apps/desktop`, `apps/mobile`, `apps/agent-bridge`; reverting the commit cleanly restores previous state with no schema migration to undo.
