# 实施计划：Todo Date-only vs Event Time-range

## Phase 1: Core 不变量

- [ ] **1.1** `model.ts` `createTask` 按 kind/startDate 推导并清理开始字段。
- [ ] **1.2** `schedule.ts` `normalizeTaskSchedule` 支持 `options.kind`；新增 `resolveTaskKind`。
- [ ] **1.3** `store.ts` `normalizeDb` 由 `startDate` 推导 kind；`addTask`/`updateTask` 按 kind 清洗。
- [ ] **1.4** 单测：schedule 清洗、normalizeDb 推导。
- [ ] **Gate 1**：core tsc + vitest。

## Phase 2: 桌面端

- [ ] **2.1** `TaskDetail` 删除模式切换；按 `isEvent` 显示 span/point 调度 UI。
- [ ] **2.2** 清理未使用导入（`switchScheduleMode`、`isSpanTask` 视情况）。
- [ ] **Gate 2**：root tsc + build。

## Phase 3: 移动端

- [ ] **3.1** `SchedulePickerSheet` 增加 `kind`，固定模式、隐藏 tabs 与日程重复。
- [ ] **3.2** `app/task/[id].tsx` 传 kind，并把 isSpan 判断改为 isEvent。
- [ ] **3.3** `QuickAddBar` 按 kind 构造调度字段。
- [ ] **Gate 3**：mobile:typecheck + build。

## Phase 4: Agent Bridge

- [ ] **4.1** `CreateTaskInput.kind` + 创建校验/补全；`TaskPatch` 移除 kind。
- [ ] **4.2** CLI `--kind` 仅 add；MCP create 保留、update 移除。
- [ ] **4.3** 更新 mutations 测试。
- [ ] **Gate 4**：agent:typecheck + agent:test。

## Phase 5: 验证与收尾

- [ ] **5.1** `npm run verify`。
- [ ] **5.2** MuMu 手动回归：待办详情只有截止日期；日程详情只有全天/开始/结束；日历空白格新建日程。
- [ ] **5.3** 更新 `.trellis/spec/frontend/{state-management,component-guidelines}.md`。

## 验证命令

```bash
npx tsc --noEmit
npm run mobile:typecheck
npm run agent:typecheck
npm run test
npm run build
npm run verify
```

## 回滚点

- `normalizeTaskSchedule` 的 `kind` 为可选；移除 UI 改动即回到模式切换。
- 数据不迁移，`normalizeDb` 以 `startDate` 推导。
