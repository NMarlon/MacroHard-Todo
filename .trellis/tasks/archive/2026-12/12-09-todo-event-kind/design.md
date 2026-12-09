# 技术设计：Todo vs Event Semantics

## 1. 模型（packages/core）

- `domain/model.ts`
  - `export type TaskKind = "todo" | "event";`
  - `Task.kind?: TaskKind;`
  - `createTask`：`kind: input.kind === "event" ? "event" : "todo"`。
  - `normalizeDb` 的任务归一化：`kind: t.kind === "event" ? "event" : "todo"`（旧数据 → todo）。
- `domain/schedule.ts`
  - `export function isEventTask(task: Pick<Task, "kind">): boolean { return task.kind === "event"; }`
  - `isTaskOverdueOnDate` 开头：`if (isEventTask(task)) return false;`
  - `isRecurringOverdueOnDate` 复用上述（event 已完成判断自然 false）。

## 2. 视图与统计（packages/core/src/domain/views.ts）

- `plannedBucketKey`：event 按日期归入 today/tomorrow/later，永不返回 `"overdue"`。
- `sectionsForView` 的 planned 分组：过滤掉 `date < today` 的 event（历史日程只在日历/全部中展示）。
- `completedTasksForView`：`all.filter(t => !isEventTask(t) && ...)`。
- `smartCounts`：`completed` 排除 event；`myday` / `planned` / `all` 正常按日期包含 event。
- `myDaySuggestions` / `myDaySuggestionGroups`：event 不进入「已逾期」组。
- 纯函数新增单测：event 不逾期、planned 不归逾期、completed 排除。

## 3. Store（packages/core/src/store/store.ts）

- `addTask` 入参沿用 `Partial<Task>`，`createTask` 负责默认值。
- `toggleComplete(id)`：找到任务后 `if (isEventTask(task)) return;`（同时 UI 隐藏入口）。
- 不新增合并逻辑；`mergeDB` 按实体 LWW 已包含 `kind`。

## 4. 桌面端

- `TaskRow`：event 不渲染勾选圈，改为 16px 日历/时钟图标；隐藏重要星标；元信息保留时间范围（`formatTaskScheduleLabel`）。
- `CalendarView`：
  - `CalendarTaskPill` / `CalendarSpanBar` / `CalendarTimeBlockCard`：event 隐藏 `.cal-pill-check`；过去 event 使用 `--text-muted`/灰色底（新增 `.cal-pill.event-past` 等），不使用逾期红。
  - `isTaskOverdueOnDate` 已对 event 返回 false。
- `TaskDetail`：顶部类型切换（待办 / 日程）；event 隐藏完成按钮、隐藏重复选择器；切换 event→todo 保留时间字段。
- `RepeatDialog` / 详情重复入口：event 不可用。

## 5. 移动端

- `SwipeableTaskCard`：event 隐藏完成圆点，改为日历图标；隐藏「完成」滑动动作；时间范围展示不变。
- `CalendarPanel`：event 隐藏时间块勾选圆点；过去 event 用 `palette.textMuted` 文字 + 灰色底。
- `QuickAddBar`：
  - 工具行新增「待办 / 日程」切换（`kind` state，默认 todo）。
  - 日历页 `defaultKind="event"`；提交时 `addTask({ kind, ... })`。
  - event 不展示提醒/重复？MVP 保留提醒，隐藏重复。
- `app/task/[id].tsx`：类型切换 + 隐藏完成/重复。

## 6. Agent Bridge

- `apps/agent-bridge/src/mutations.ts`：create/update 接受 `kind`（仅 `todo|event`）。
- `cli-args.ts` / `cli.ts` / `mcp-tools.ts`：新增 `--kind` 参数与 MCP 字段。
- 测试：创建 event 后 `kind` 保留、LWW 合并、非法值回退 todo。

## 7. i18n

新增：`task.kind`（类型）、`task.kind.todo`（待办）、`task.kind.event`（日程）、`task.eventHint`（日程不参与完成与逾期）。

## 8. 测试与验证

- core：`schedule.test.ts`、`views.test.ts`、`store` 归一化测试。
- agent-bridge：mutations 测试。
- `npm run verify`；MuMu 手动回归：清单混排、日历时间块、无勾选、过去日程灰色、类型切换。

## 9. 风险与回滚

- 风险：旧任务被归一为 todo 后行为不变；event 的重复入口若遗漏会回到完成驱动，需全局搜索 `recurrence` 渲染点。
- 回滚：`kind` 可选，移除 UI 入口即可恢复；数据字段向后兼容。
