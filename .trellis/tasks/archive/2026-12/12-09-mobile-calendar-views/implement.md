# 实施计划：Mobile Calendar Month Chips & Week Timeline

## Phase 1: 基础辅助与月视图

- [ ] **1.1** `CalendarPanel.tsx`：新增 `alpha`、`chipTime`、`isMultiDaySpan` 等本地辅助与常量（`HOUR_HEIGHT`、`GUTTER_WIDTH`）。
- [ ] **1.2** 抽出 `MonthCell`（`React.memo`）：日期头 + 节假/农历 + 任务卡（≤3）+ `+N`。
- [ ] **1.3** 任务卡状态样式：普通/逾期/完成/重复图标；点击打开、长按菜单。
- [ ] **1.4** 月视图保留 Agenda 列表并接入选中日。
- [ ] **Gate 1**：`npm run mobile:typecheck`。

## Phase 2: 周视图时间轴

- [ ] **2.1** `WeekHeader` + 全天区（`buildWeekSpanLanes` + 泳道条）。
- [ ] **2.2** `WeekTimeline`：24h `ScrollView`、44dp 时间刻度、7 列 `DayColumn`、`buildDayTimeBlocks` 任务块、当前时间线。
- [ ] **2.3** 初始滚动到 08:00、块点击/长按/勾选、重复图标与状态颜色。
- [ ] **2.4** 周视图移除底部 Agenda，月/周切换与导航保持。
- [ ] **Gate 2**：`npm run mobile:typecheck` + `npm run build`（桌面不回归）。

## Phase 3: 验证与收尾

- [ ] **3.1** 手动回归：375/430 宽度、浅色/深色、月视图溢出、周视图滚动与当前时间线。
- [ ] **3.2** `npm run verify`。
- [ ] **3.3** 如形成新的移动端日历契约，更新 `.trellis/spec/frontend/component-guidelines.md`。

## 验证命令

```bash
npm run mobile:typecheck
npx tsc --noEmit
npm run build
npm run verify
```

## 回滚点

- 月视图与周视图为独立渲染分支；恢复原圆点网格 + Agenda 即可回滚。
- 所有计算复用 core 既有函数，不改共享数据模型。
