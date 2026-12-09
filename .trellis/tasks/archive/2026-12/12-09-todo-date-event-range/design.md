# 技术设计：Todo Date-only vs Event Time-range

## 1. 不变量

```
todo  ⇔  没有 startDate
event ⇔  有 startDate（同一天可为 startDate === dueDate）
```

`kind` 是语义缓存，但由 `startDate` 决定。写路径必须维护该不变量。

## 2. Core

### model.ts
- `createTask`：
  ```ts
  const kind: TaskKind =
    input.kind === "todo" ? "todo"
    : input.kind === "event" ? "event"
    : input.startDate ? "event" : "todo";
  const startDate = kind === "event" ? input.startDate : undefined;
  const startTime = kind === "event" ? input.startTime : undefined;
  ```
  显式 `todo` + `startDate` 时丢弃开始字段。

### schedule.ts
- `normalizeTaskSchedule` 增加 `options.kind?: TaskKind`：
  - `kind === "todo"`：`startDate = undefined; startTime = undefined;`，`isAllDay = !dueTime`，`recurrence = undefined`（时间点任务可保留重复？待办可以有重复，保留）。
  - `kind === "event"`：`startDate ||= dueDate ?? todayISO()`；强制清空 `recurrence`（本期日程不重复）。
  - 不传 `kind` 时保持旧行为（供内部/测试）。
- 新增 `resolveTaskKind(input: { kind?: TaskKind; startDate?: string }): TaskKind`：
  ```ts
  return input.kind === "event" || Boolean(input.startDate) ? "event" : "todo";
  ```
  （显式 todo 仍按 todo；写路径负责校验。）

### store.ts
- `normalizeDb`：任务归一化为
  ```ts
  const startDate = isValidISODate(t.startDate) ? t.startDate : undefined;
  kind: startDate ? "event" : "todo",
  startDate,
  startTime: startDate ? t.startTime : undefined,
  ```
  忽略存储的旧 `kind`。
- `addTask`：先 `const kind = resolveTaskKind({ kind, startDate })`，再用
  `normalizeTaskSchedule({...}, undefined, { kind })` 清洗后 `createTask`。
- `updateTask`：若 patch 触及调度字段，或任务为日程，合并后用 `task.kind` 再归一化一次，防止待办写入 `startDate`。
- `toggleComplete`：保持 event 短路。
- `switchScheduleMode`：保留导出（内部/测试），UI 不再使用。

## 3. 桌面端

`TaskDetail`：
- 删除 `.detail-mode-switch`（日期/时间段 tabs）与 `switchScheduleMode` 调用。
- `const isEvent = isEventTask(task)` 替代 `isSpan` 选择调度 UI：
  - 日程：全天开关 + 开始行 + 结束行（现有 span 分支）。
  - 待办：截止日期行（现有 point 分支，`DateTimePicker withTime` 提供可选时间）。
- “我的一天/明天”行仅对待办显示（现有 `!isSpan` → `!isEvent`）。
- 重复入口仅待办显示（已实现）。
- 删除 `switchScheduleMode`、`isSpanTask`（如不再使用）导入。

## 4. 移动端

`SchedulePickerSheet`：
- 新增 `kind: TaskKind` prop。
- 删除日期/时间段 tabs；`mode = kind === "event" ? "span" : "date"` 固定。
- 日程：全天开关 + 开始/结束行 + 时间胶囊；不显示重复行。
- 待办：单日期 + 可选时间胶囊 + 全天开关（= 仅日期）。
- `onConfirm` 使用 `normalizeTaskSchedule(draft, undefined, { kind })`。

`app/task/[id].tsx`：
- 传入 `kind={isEvent ? "event" : "todo"}`。
- 待办/日程的判断从 `isSpanTask(task)` 改为 `isEventTask(task)`。

`QuickAddBar`：
- `handleQuickAdd` 按 `quickKind` 构造调度：
  - 待办：仅 `dueDate`、可选 `dueTime`。
  - 日程：`startDate = 所选日期 ?? today`，`startTime = 所选时间`，`dueDate` 同日，`dueTime` 由 `normalizeTaskSchedule` 补 1 小时。
- `addTask` 传入 `kind` 与调度字段。
- 日程隐藏重复/重要（已实现隐藏重复；重要也隐藏，避免无意义）。

`CalendarPanel`：空白格新建仍默认 event，`onCreateAt` 传日期+小时，由 QuickAddBar 生成时间段。

## 5. Agent Bridge

- `CreateTaskInput.kind?: TaskKind`。
- `createTask`：
  - `kind = input.kind ?? (input.startDate ? "event" : "todo")`。
  - `todo` 且 `startDate/startTime` 非空 → `INVALID_INPUT("Todos cannot have a start date; use kind: \"event\".")`。
  - `event` 且无 `startDate/dueDate` → `INVALID_INPUT("Events require startDate or dueDate.")`。
  - `event` 且无 `startDate`：`startDate = dueDate`。
  - 用 `normalizeTaskSchedule({...}, undefined, { kind })`。
  - 日程忽略 `recurrence`。
- `TaskPatch` / `MUTABLE_TASK_FIELDS`：移除 `kind`（创建后不可改）。
- CLI：`--kind` 仅 `add` 支持；`update` 帮助去掉 `--kind`。
- MCP：`todo_create_task` 保留 `kind`；`todo_update_task` 移除。

## 6. i18n

复用：`schedule.modeDate/modeSpan` 不再用于 UI（可保留 key），`schedule.start/end/allDay/time`。补充：
- `schedule.eventNoRepeat` 不需要。

## 7. 测试

- `schedule.test.ts`：
  - `normalizeTaskSchedule(..., { kind: "todo" })` 清空 startDate/startTime。
  - `normalizeTaskSchedule(..., { kind: "event" })` 补 startDate、清 recurrence。
- `grouping` / `default list`：`normalizeDb` 由 startDate 推导 kind。
- agent-bridge `mutations.test.ts`：
  - event 创建补 startDate；todo + startDate 报错；update 不接受 kind。
- 现有 `switchScheduleMode` 测试保留。

## 8. 风险与回滚

- 风险：旧 `kind` 值与 `startDate` 不一致 → `normalizeDb` 统一以 `startDate` 为准。
- 风险：桌面/移动遗漏调度字段 → 全局搜索 `startDate` 写入点。
- 回滚：UI 恢复模式切换，`normalizeTaskSchedule` 不传 `kind` 即回旧行为。
