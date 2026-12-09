# Issue #11: Tomorrow Planning View & My Day Rollover

## Goal & User Value

Enable users to plan tomorrow's "My Day" list ahead of time and ensure unfinished "My Day" or overdue tasks do not silently disappear across day boundaries (including weekends/holidays), while keeping the default experience backward-compatible for users who prefer a fresh daily slate.

## Confirmed Facts (Repository Evidence)

- `Task.myDay` (`packages/core/src/domain/model.ts:70`) already stores an ISO date string (`YYYY-MM-DD`) or `null`, and `setMyDay(id, date)` (`packages/core/src/store/store.ts:778`) already accepts any `string | null`.
- `addTask` (`packages/core/src/store/store.ts:104-110, 568-592`) currently accepts `myDay?: boolean` and writes `myDay ? todayISO() : null`.
- `SMART_VIEWS` (`packages/core/src/domain/model.ts:8`) is `["myday", "important", "planned", "all", "completed"]`; `ToggleableSmartViewId` (`model.ts:10`) governs `settings.smartListVisibility` and `settings.autoHideEmptySmartLists`.
- `isTaskInMyDay(task, today, includeDueToday)` (`packages/core/src/domain/views.ts:95-101`) is the shared predicate consumed by `tasksForView`, `completedTasksForView`, `smartCounts`, `myDaySuggestions`, `myDaySuggestionGroups`, `computeAppBadgeCount` (`notifications.ts:100`), `buildWidgetSnapshot` (`widgetSnapshot.ts:43`), Desktop (`App.tsx:330`, `TaskDetail.tsx:250`), Mobile (`app/list/[id].tsx:228`, `app/search.tsx:50`, `SwipeableTaskCard.tsx:94`), and `apps/agent-bridge/src/mutations.ts:321`.
- `DB.settings` is local-only and never overwritten by WebDAV sync (`packages/core/src/sync/merge.ts:145`), while `Task.myDay` syncs entity-level via LWW.
- `settings.showDueTodayInMyDay` (default `true`) already exists in `Settings`, Desktop `SettingsPage.tsx:549`, and Mobile `app/settings/index.tsx:387`.

## Requirements

### R1. Tomorrow Planning View & Header Switcher
- **R1.1**: Add `"tomorrow"` to `SMART_VIEWS` and `ToggleableSmartViewId`, with `DEFAULT_SETTINGS.smartListVisibility.tomorrow = false` (hidden in sidebar by default; toggleable in Settings on both Desktop and Mobile).
- **R1.2**: In both Desktop (`MainPane.tsx`) and Mobile (`app/list/[id].tsx`), display a compact **Today / Tomorrow** segmented switcher in the header when viewing `smart:myday` or `smart:tomorrow`, allowing one-click switching between today and tomorrow even when `tomorrow` is hidden in the sidebar.
- **R1.3**: Tasks belonging to `smart:tomorrow` are active tasks where `task.myDay === tomorrowISO()` OR (`showDueTodayInMyDay` is enabled AND `task.dueDate === tomorrowISO()`). Completed tasks for `smart:tomorrow` follow the same predicate (matching `smart:myday` behavior).
- **R1.4**: Quick-adding a task while in `smart:tomorrow` creates the task with `myDay = tomorrowISO()` (extending `addTask` `myDay?: boolean | string` backward-compatibly).
- **R1.5**: Provide "Add to Tomorrow" / "Remove from Tomorrow" actions in:
  - Desktop task right-click context menu (`MainPane.tsx`) and task detail panel (`TaskDetail.tsx`).
  - Mobile task detail page (`app/task/[id].tsx`) and swipe/action menu where My Day actions exist.
- **R1.6**: Support header info (`headerInfo` returning localized title + tomorrow's date subtitle), list theme fallback (`smartTheme` sharing `myday` theme or own `theme:tomorrow` defaulting to `myday` theme), and `defaultCollapsedSections("smart:tomorrow") = ["completed"]`.

### R2. My Day Unfinished Rollover (`settings.myDayRollover`)
- **R2.1**: Add `MyDayRolloverMode = "off" | "prompt" | "auto"` to `Settings` (default `"off"`), validated in `normalizeDb` via `isValidMyDayRolloverMode`.
- **R2.2**: Track a local-only watermark `settings.myDayRolloverWatermark?: string` (`YYYY-MM-DD`) to enable **cross-weekend / cross-holiday rollover** safely without excavating months-old tasks:
  - Eligible tasks are active, incomplete tasks with `task.myDay` set, `task.myDay < today`, `task.myDay >= watermark` (when watermark is set), and not already in today's My Day.
  - When a user switches `myDayRollover` from `"off"` to `"prompt"` or `"auto"`, initialize `myDayRolloverWatermark = yesterdayISO()` so only the most recent day (yesterday) is initially eligible — never flooding Today with ancient tasks.
  - When `myDayRollover === "auto"`: on app `init` and when the calendar day rolls over while running, automatically update eligible tasks' `myDay` to `today` (with `updatedAt`/`updatedBy` so WebDAV sync propagates cleanly) and advance `myDayRolloverWatermark = today`.
  - When `myDayRollover === "prompt"`: on app `init` and when the calendar day rolls over, if eligible tasks exist and `myDayRolloverWatermark < today`, expose `pendingRolloverTaskIds` in store state and render a non-blocking banner/prompt inside My Day (Desktop & Mobile): *"将上次未完成的 N 个任务加入今天？"* with **全部加入今天** (`acceptMyDayRollover`) and **暂不加入** (`dismissMyDayRollover`). Both actions advance `myDayRolloverWatermark = today` so dismissed tasks are never re-prompted.
  - If the user skips opening the app over a weekend (e.g., Friday `watermark = Fri`, opens Monday): Friday's unfinished tasks (`myDay = Fri >= Fri` and `< Mon`) remain eligible and roll over / prompt on Monday.
- **R2.3**: Expose `myDayRollover` selector in Desktop Settings (`SettingsPage.tsx`) and Mobile Settings (`app/settings/index.tsx`) under Smart Lists / My Day settings.

### R3. Overdue Tasks Auto-Include in My Day (`settings.showOverdueInMyDay`)
- **R3.1**: Add `settings.showOverdueInMyDay: boolean` (default `false`) to `Settings` and `DEFAULT_SETTINGS`.
- **R3.2**: Extend `isTaskInMyDay(task, today, optionsOrIncludeDueToday)` backward-compatibly: when `includeOverdue` is true, incomplete tasks with `Boolean(task.dueDate && task.dueDate < today)` are included in My Day. (Completed overdue tasks are NOT pulled into My Day's completed section solely because of an old due date, unless `task.myDay === today` or `includeDueToday && task.dueDate === today`.)
- **R3.3**: All consumers (`tasksForView`, `smartCounts`, `myDaySuggestions`, `myDaySuggestionGroups`, `computeAppBadgeCount`, `buildWidgetSnapshot`, Desktop `App`/`TaskDetail`, Mobile `list/[id]`/`search`/`SwipeableTaskCard`, `apps/agent-bridge`) respect `showOverdueInMyDay`.
- **R3.4**: Expose `showOverdueInMyDay` toggle in Desktop Settings and Mobile Settings right below `showDueTodayInMyDay`.

### R4. Internationalization & Tests
- **R4.1**: Add complete `zh-CN` and `en` i18n keys for Tomorrow view, Today/Tomorrow switcher, rollover settings/prompt banner, and overdue toggle.
- **R4.2**: Add comprehensive Vitest unit tests in `packages/core/tests/` covering Tomorrow view filtering/creation, `isTaskInMyDay` overdue rules, `normalizeDb` defaults/validation, rollover eligibility across weekdays/weekends, `off`/`prompt`/`auto` transitions, and watermark behavior.

## Acceptance Criteria

1. **Tomorrow View & Switcher**:
   - Fresh install or upgraded `todo-data.json` keeps Tomorrow hidden in the sidebar by default; enabling "Tomorrow" in Settings immediately shows it in the sidebar with accurate badge count.
   - Clicking Today / Tomorrow in the My Day header switches seamlessly between today and tomorrow on both Desktop and Mobile.
   - Adding a task in Tomorrow sets `myDay === tomorrowISO()`; toggling "Add to Tomorrow" from task context menu or detail panel moves/sets `myDay = tomorrowISO()` and updates counts immediately.
2. **Rollover (`off` / `prompt` / `auto`)**:
   - With `myDayRollover = "off"`, past unfinished My Day tasks do not roll over or prompt.
   - Switching `off → prompt` or `off → auto` initializes watermark to yesterday (does not pull in tasks from 30 days ago).
   - With `myDayRollover = "auto"` and watermark on Friday, opening on Monday rolls Friday's unfinished My Day tasks to Monday (`myDay = Mon`) and advances watermark to Monday.
   - With `myDayRollover = "prompt"`, opening on Monday shows the banner with accurate count `N`; clicking Accept moves all `N` tasks to today and dismisses the banner; clicking Dismiss keeps tasks untouched and does not prompt again for those tasks.
3. **Overdue Auto-Include**:
   - With `showOverdueInMyDay = false` (default), overdue tasks (`dueDate < today`) appear only in My Day Suggestions / Planned, not in My Day.
   - With `showOverdueInMyDay = true`, incomplete overdue tasks appear in My Day, increment My Day count & `myday` app badge, and are excluded from My Day Suggestions (no duplicates); completed overdue tasks do not pollute My Day's completed section unless explicitly in My Day today.
4. **Quality Gates**:
   - `npm run verify` passes cleanly (all TS checks, Vitest suites, coverage thresholds, desktop/agent-bridge builds, Rust checks).

## Out of Scope

- "Next 7 Days (My Week)" smart view (handled by existing Planned view and upcoming `#9` Calendar Week view).
- Syncing rollover/visibility settings across devices via WebDAV (consistent with existing architecture where `DB.settings` is strictly local-only).
- Changing `Task.myDay` schema or `schemaVersion` (existing `string | null` suffices).
