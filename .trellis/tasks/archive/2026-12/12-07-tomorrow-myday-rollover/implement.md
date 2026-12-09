# Implementation Plan: Issue #11 — Tomorrow Planning View & My Day Rollover

## Ordered Checklist

### Step 1: Core Domain, Store, & i18n (`packages/core`)
- [ ] Update `packages/core/src/domain/model.ts`: add `"tomorrow"` to `SMART_VIEWS` & `ToggleableSmartViewId`, add `MyDayRolloverMode` + `isValidMyDayRolloverMode`, extend `Settings` and `DEFAULT_SETTINGS`.
- [ ] Update `packages/core/src/domain/views.ts`: add `MyDayOptions`, `myDayOptionsFromSettings`, extend `isTaskInMyDay`, add `isTaskInTomorrow`, `eligibleMyDayRolloverTasks`, update `tasksForView`, `completedTasksForView`, `smartCounts`, `defaultCollapsedSections`, `headerInfo`, `myDaySuggestions`, `myDaySuggestionGroups`.
- [ ] Update `packages/core/src/theme/themes.ts`: `smartTheme` for `"tomorrow"` falls back to `"myday"` theme when unset.
- [ ] Update `packages/core/src/domain/notifications.ts` & `packages/core/src/store/widgetSnapshot.ts`: pass `myDayOptionsFromSettings(db.settings)` to `isTaskInMyDay`.
- [ ] Update `packages/core/src/store/store.ts`:
  - `normalizeDb` validation/defaults for new settings.
  - `addTask` support `myDay?: boolean | string`.
  - Add `pendingRolloverTaskIds`, `checkMyDayRollover`, `acceptMyDayRollover`, `dismissMyDayRollover`, watermark initialization on `updateSettings` (`off → prompt/auto`), and `init()` auto/prompt check.
- [ ] Export new types/helpers from `packages/core/src/index.ts`.
- [ ] Add `zh-CN` and `en` i18n messages in `packages/core/src/i18n/{zh-CN,en,types}.ts`.
- [ ] Update `apps/agent-bridge/src/mutations.ts` to respect `showOverdueInMyDay`.

### Step 2: Core Unit & Regression Tests (`packages/core/tests`)
- [ ] Add `packages/core/tests/tomorrow-rollover.test.ts` covering:
  - `isTaskInMyDay` with `showDueTodayInMyDay` & `showOverdueInMyDay` (active & completed overdue edge case)
  - `isTaskInTomorrow`, `tasksForView("tomorrow")`, `completedTasksForView("tomorrow")`, `smartCounts`
  - `normalizeDb` backward compatibility with legacy DB JSON
  - `addTask` with `myDay: tomorrowISO()`
  - `eligibleMyDayRolloverTasks` & store `checkMyDayRollover` / `acceptMyDayRollover` / `dismissMyDayRollover`:
    - `off` mode does nothing
    - `off → prompt/auto` sets watermark to yesterday (ignores 30-day-old tasks)
    - Cross-weekend (`Fri → Mon`) auto rollover & prompt accept/dismiss
    - Dismissed tasks never re-prompt; new Monday unfinished task prompts Tuesday
    - Overdue/due-today tasks already in My Day are not spuriously prompted
  - `computeAppBadgeCount` & `myDaySuggestionGroups` with `showOverdueInMyDay: true`

### Step 3: Desktop UI (`apps/desktop`)
- [ ] Add `SunriseIcon` (or appropriate icon) in `apps/desktop/src/components/icons/Icons.tsx`.
- [ ] Update `apps/desktop/src/components/layout/Sidebar.tsx` (`SMART_ITEMS` with `tomorrow`).
- [ ] Update `apps/desktop/src/components/layout/MainPane.tsx`:
  - `SMART_TITLE_ICONS` with `tomorrow`
  - Today / Tomorrow segmented switcher in My Day & Tomorrow header
  - Inline rollover prompt banner when `isMyDay && pendingRolloverTaskIds.length > 0`
  - Task context menu: add "添加到明天的我的一天 / 从明天的我的一天移除"
- [ ] Update `apps/desktop/src/components/task/QuickAdd.tsx`: support `smart:tomorrow` creating task with `myDay: tomorrowISO()`.
- [ ] Update `apps/desktop/src/components/task/TaskDetail.tsx`: show Tomorrow My Day status/toggle and respect `showOverdueInMyDay`.
- [ ] Update `apps/desktop/src/components/settings/SettingsPage.tsx`: add `tomorrow` smart list toggle, `showOverdueInMyDay` toggle, `myDayRollover` selector.
- [ ] Update `apps/desktop/src/App.tsx`: pass `showOverdueInMyDay` to badge effect, invoke `checkMyDayRollover()` on visibility/date change.
- [ ] Add styles in `apps/desktop/src/styles.css` for the Today/Tomorrow switcher & rollover prompt banner (light/dark/custom wallpaper contrast).

### Step 4: Mobile UI (`apps/mobile`)
- [ ] Update `apps/mobile/app/index.tsx`: add `tomorrow` to `SMART_ITEMS` & `SmartIcon`.
- [ ] Update `apps/mobile/app/list/[id].tsx`:
  - Support `smart:tomorrow` view, Today/Tomorrow segmented header toggle, QuickAdd `myDay: tomorrowISO()`
  - Inline rollover prompt banner on `smart:myday`
  - Pass `myDayOptionsFromSettings(db.settings)` to `isTaskInMyDay`
- [ ] Update `apps/mobile/app/task/[id].tsx`: add Tomorrow My Day toggle row & respect `showOverdueInMyDay`.
- [ ] Update `apps/mobile/app/search.tsx` & `apps/mobile/src/components/SwipeableTaskCard.tsx`: pass `myDayOptionsFromSettings(db.settings)`.
- [ ] Update `apps/mobile/app/settings/index.tsx`: add `tomorrow` smart list toggle, `showOverdueInMyDay` switch, `myDayRollover` selector (`ActionSheet`).
- [ ] Update `apps/mobile/app/_layout.tsx`: call `checkMyDayRollover()` when `AppState` returns to `"active"`.

### Step 5: Validation & Verification
- [ ] Run `npm run test:coverage` (verify all tests pass and coverage meets thresholds).
- [ ] Run `npm run verify` (typecheck core/desktop/mobile/agent-bridge, builds, Rust tests).
- [ ] Manual / automated UI smoke check on Desktop & Mobile if desired before committing.

## Risky Files & Rollback Points

- `packages/core/src/domain/views.ts` (`isTaskInMyDay` signature change): keep 3rd parameter accepting `boolean | MyDayOptions` so no existing caller or test breaks.
- `packages/core/src/store/store.ts` (`init` + `updateSettings`): ensure `checkMyDayRollover` never enters an infinite save loop and only mutates tasks when eligible IDs exist.
- `packages/core/src/domain/model.ts` (`SMART_VIEWS` / `ToggleableSmartViewId`): audit every `Record<SmartViewId, ...>` and `switch (view.id)` across all workspaces so TypeScript enforces exhaustive handling.
