# 实施计划：Immersive Mobile Calendar Header

## Phase 1: 快速添加能力

- [ ] **1.1** `QuickAddBar.tsx` 增加 `defaultDueTime` / `hideClosedBar` props；重置 effect 初始化时间；收起态按需不渲染。
- [ ] **1.2** 提交路径确认：`dueDate` + `dueTime` 正确写入（复用现有 `updateTask`）。
- [ ] **Gate 1**：`npm run mobile:typecheck`。

## Phase 2: 日历面板沉浸式改造

- [ ] **2.1** `CalendarPanel.tsx` 增加 `immersive` / `topInset` / `onBack` / `onAdd` / `onCreateAt` props。
- [ ] **2.2** 单行头部：返回、‹ 周期 ›、月/周、加号；移除独立「今天」；安全区 padding。
- [ ] **2.3** 月视图删除当日列表/「显示已完成」；点日期切周视图并选中。
- [ ] **2.4** 周视图小时格可点击新建（预填日期+时间）；初始滚动按今天/其他天。
- [ ] **2.5** 月选择器增加「今天」按钮。
- [ ] **Gate 2**：`npm run mobile:typecheck` + `npm run build`（桌面不回归）。

## Phase 3: 屏幕层接入

- [ ] **3.1** `app/list/[id].tsx`：`isCalendar` 时隐藏标准头部/标题区；`CalendarPanel` 传入 `immersive` 等 props。
- [ ] **3.2** `QuickAddBar` 传入 `hideClosedBar` / `defaultDueDate` / `defaultDueTime`；新增 `calendarAddTime` 状态与清空逻辑。
- [ ] **3.3** 顶部加号与空白格新建分别预填日期/时间。
- [ ] **Gate 3**：`npm run mobile:typecheck`。

## Phase 4: 验证与收尾

- [ ] **4.1** MuMu 手动回归：月→周下钻、空白格新建、顶部 + 新建、返回、今天、浅色/深色、375/430。
- [ ] **4.2** `npm run verify`。
- [ ] **4.3** 更新 `.trellis/spec/frontend/component-guidelines.md` 的移动端日历契约。

## 验证命令

```bash
npm run mobile:typecheck
npx tsc --noEmit
npm run build
npm run verify
```

## 回滚点

- `immersive` 可选；移除后恢复标准头部与底部快捷栏。
- 月视图当日列表删除为独立渲染分支，可恢复。
