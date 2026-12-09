# 技术设计：Calendar Recurrence Markers

## 1. 核心判定

`packages/core/src/domain/schedule.ts` 新增：

```ts
/** 重复任务是否在指定日期处于逾期状态（已完成不判逾期） */
export function isRecurringOverdueOnDate(
  task: Pick<Task, "recurrence" | "completed" | "dueDate" | "dueTime" | "isAllDay" | "startTime">,
  today = todayISO(),
  nowTime = nowHHmm(),
): boolean {
  if (!task.recurrence || task.completed) return false;
  return isTaskOverdueOnDate(task, today, nowTime);
}
```

- `packages/core/src/index.ts` 已 `export * from "./domain/schedule"`，无需额外导出。
- 单测放在 `packages/core/tests/schedule.test.ts`（已有 schedule 测试文件）：
  - 普通逾期 + 无 recurrence → false
  - 重复 + 未逾期 → false
  - 重复 + 逾期 → true
  - 重复 + 已完成 → false
  - 全天任务当天 → false（沿用 `isTaskOverdueOnDate` 语义）

## 2. 组件改动（`apps/desktop/src/components/calendar/CalendarView.tsx`）

三个渲染组件都增加：

```tsx
const recurringOverdue = isRecurringOverdueOnDate(task, today);
```

- `CalendarTaskPill`：在 `.cal-pill-star` 之前渲染
  ```tsx
  {task.recurrence ? (
    <span className="cal-pill-repeat" title={t("task.repeating")} aria-label={t("task.repeating")}>
      <RepeatIcon size={10} strokeWidth={1.8} />
    </span>
  ) : null}
  ```
  容器 class 增加 `${recurringOverdue ? "recurring-overdue" : ""}`。
- `CalendarSpanBar`：在标题与星标之间渲染 `.cal-pill-repeat`（10px），class 同样追加 `recurring-overdue`。
- `CalendarTimeBlockCard`：在 `.cal-time-block-head` 标题后渲染 `.cal-time-block-repeat`（10px），class 追加 `recurring-overdue`。
- 图标从 `../ui/icons` 引入 `RepeatIcon`（已存在）。

## 3. 样式（`apps/desktop/src/styles.css`）

```css
.cal-pill-repeat,
.cal-time-block-repeat {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  color: var(--text-tertiary);
}

.cal-pill.recurring-overdue,
.cal-span-bar.recurring-overdue {
  box-shadow: inset 0 -2px 0 0 var(--recurring-overdue-bar);
}

.cal-time-block.recurring-overdue {
  box-shadow:
    inset 0 -2px 0 0 var(--recurring-overdue-bar),
    0 1px 2px rgba(0, 0, 0, 0.08);
}
```

- 金色条只加在底部，不改变现有逾期红色底/边框。
- 已完成状态（`.done`）透明度仍生效；`isRecurringOverdueOnDate` 已排除完成。
- 深色模式沿用变量，无需额外覆盖。

## 4. i18n

复用 `task.repeating`（zh-CN「重复任务」/ en「Repeating task」），不新增 key。

## 5. 测试与验证

- 单测：`packages/core/tests/schedule.test.ts` 新增 `isRecurringOverdueOnDate` 用例。
- `npx tsc --noEmit`、`npx vitest run packages/core/tests/schedule.test.ts`、`npm run build`、`npm run verify`。
- 手动：月视图胶囊/跨天条、周视图全天条/时间块分别确认图标与金色条；浅色/深色；标题截断不回归。

## 6. 风险与回滚

- 风险：图标占用宽度导致窄单元格标题截断更多 → 图标固定 10px、`flex-shrink: 0`，标题仍 `ellipsis`。
- 回滚：移除图标节点与 `recurring-overdue` class 即可；核心判定函数为纯新增，无兼容风险。
