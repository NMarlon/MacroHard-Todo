# 实施计划：Todo vs Event Semantics

## Phase 1: Core 模型与语义

- [ ] **1.1** `TaskKind` + `Task.kind` + `createTask` 默认 + `normalizeDb` 归一化。
- [ ] **1.2** `isEventTask`；`isTaskOverdueOnDate` 对 event 返回 false。
- [ ] **1.3** `views.ts`：planned 不归逾期、completed 排除 event、suggestions 排除 event 逾期组。
- [ ] **1.4** `store.toggleComplete` 对 event 直接返回。
- [ ] **1.5** 单测：schedule / views / normalize。
- [ ] **Gate 1**：core tsc + vitest。

## Phase 2: 桌面端

- [ ] **2.1** `TaskRow`：event 隐藏勾选/星标，显示日历图标与时间范围。
- [ ] **2.2** `CalendarView`：event 隐藏勾选；过去 event 中性灰。
- [ ] **2.3** `TaskDetail`：类型切换、隐藏完成与重复。
- [ ] **Gate 2**：root tsc + build。

## Phase 3: 移动端

- [ ] **3.1** `SwipeableTaskCard`：event 隐藏完成圆点/滑动完成，显示日历图标。
- [ ] **3.2** `CalendarPanel`：event 隐藏勾选；过去 event 灰色。
- [ ] **3.3** `QuickAddBar`：待办/日程切换，日历默认 event。
- [ ] **3.4** `app/task/[id].tsx`：类型切换与完成/重复隐藏。
- [ ] **Gate 3**：mobile:typecheck + build。

## Phase 4: Agent Bridge 与验证

- [ ] **4.1** mutations/CLI/MCP 支持 `kind`，补测试。
- [ ] **4.2** i18n zh/en。
- [ ] **4.3** `npm run verify`。
- [ ] **4.4** MuMu 手动回归：清单混排、日历、过去日程、类型切换。
- [ ] **4.5** 更新 `.trellis/spec/frontend/state-management.md` / component guidelines。

## 验证命令

```bash
npx tsc --noEmit
npm run mobile:typecheck
npm run test
npm run build
npm run verify
```

## 回滚点

- `kind` 为可选字段；UI 入口可单独回滚。
- 不改变同步合并策略，旧数据自动 todo。
