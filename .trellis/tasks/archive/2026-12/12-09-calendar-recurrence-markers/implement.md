# 实施计划：Calendar Recurrence Markers

## Phase 1: Core 判定

- [ ] **1.1** `packages/core/src/domain/schedule.ts` 新增 `isRecurringOverdueOnDate(task, today?, nowTime?)`。
- [ ] **1.2** `packages/core/tests/schedule.test.ts` 覆盖：无 recurrence、未逾期、逾期、已完成、全天当天。
- [ ] **Gate 1**：`npx tsc --noEmit -p packages/core/tsconfig.json` + `npx vitest run packages/core/tests/schedule.test.ts`。

## Phase 2: 日历标记

- [ ] **2.1** `CalendarView.tsx` 引入 `RepeatIcon` 与 `isRecurringOverdueOnDate`。
- [ ] **2.2** `CalendarTaskPill`：`recurring-overdue` class + `.cal-pill-repeat` 图标。
- [ ] **2.3** `CalendarSpanBar`：同上（月视图与周视图全天条共用）。
- [ ] **2.4** `CalendarTimeBlockCard`：`recurring-overdue` class + `.cal-time-block-repeat` 图标。
- [ ] **2.5** `styles.css` 增加图标与金色条样式（含 time block 的双重 box-shadow）。
- [ ] **Gate 2**：`npx tsc --noEmit` + `npm run build`。

## Phase 3: 验证与收尾

- [ ] **3.1** 手动回归：月视图胶囊/跨天条、周视图全天条/时间块；浅色/深色；标题截断。
- [ ] **3.2** `npm run verify`。
- [ ] **3.3** 如形成新的日历标记契约，更新 `.trellis/spec/frontend/component-guidelines.md`。

## 验证命令

```bash
npx vitest run packages/core/tests/schedule.test.ts
npx tsc --noEmit
npm run build
npm run verify
```

## 回滚点

- 仅新增图标节点与 `recurring-overdue` 样式；移除即可回滚。
- 核心函数为纯新增，旧数据无兼容风险。
