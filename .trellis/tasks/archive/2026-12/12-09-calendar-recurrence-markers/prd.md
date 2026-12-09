# Calendar Recurrence Markers

## 背景

重复任务在桌面任务列表里已有明确标记（循环图标 + 重复逾期底部金色条），但日历视图（月视图胶囊、月/周视图跨天条、周视图时间块）完全没有重复标记，重复任务与普通任务看起来一模一样。用户无法在日历上判断某天是否落在重复序列中，也无法区分「普通逾期」和「重复逾期」。

## 目标

- 桌面日历的所有任务元素显示重复图标，与列表语义一致。
- 重复且逾期时显示 2px 金色底部条（复用 `--recurring-overdue-bar`），与列表的重复逾期提示一致。
- 提供可单测的核心判定函数，避免在组件里散落条件。

## 非目标

- 移动端日历（`CalendarPanel` 的当日列表复用 `SwipeableTaskCard`，已有重复图标）。
- 在 tooltip 中展示完整重复规则（只显示「重复任务」）。
- 预生成/预览未来重复实例。

## 验收标准

1. 月视图单日胶囊（`CalendarTaskPill`）、月视图跨天条（`CalendarSpanBar`）、周视图全天条（`CalendarSpanBar`）、周视图时间块（`CalendarTimeBlockCard`）在 `task.recurrence` 存在时显示 10px 循环图标。
2. 图标带 `title` / `aria-label`，文案复用 `task.repeating`（重复任务 / Repeating task），不新增硬编码文案。
3. 重复且逾期（未完成 + `isTaskOverdueOnDate`）时，元素底部显示 2px 金色条 `--recurring-overdue-bar`（浅色 `#B8960C` / 深色 `#D4B12A`）；已完成实例不显示。
4. 图标与重要星标、时间文本、标题省略号共存，不改变现有宽度对齐与截断行为。
5. 浅色与深色模式均正确。
6. 新增核心判定 `isRecurringOverdueOnDate` 并补充单测。
7. `npm run verify` 通过。

## 约束

- 只改桌面端日历与共享 core 判定，不影响移动端。
- 复用现有 `--recurring-overdue-bar` 与 `task.repeating`。
- 遵循 `.trellis/spec/frontend/` 组件、样式与测试规范。
