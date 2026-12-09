# 实施计划：Desktop Sidebar Collapse to Icon Rail

## Phase 1: Core 设置模型

- [ ] **1.1 设置字段**
  - `packages/core/src/domain/model.ts`：`Settings` 增加 `sidebarCollapsed?: boolean`；`DEFAULT_SETTINGS` 增加 `sidebarCollapsed: false`。
  - `packages/core/src/store/store.ts` → `normalizeDb` 增加 boolean 归一化。
- [ ] **1.2 单测**
  - `apps/desktop/tests/settings-preferences.test.ts` 增加 `sidebarCollapsed` 保留 / 回退用例。
  - Gate 1：`npx tsc --noEmit` + `npm test -- settings-preferences` 通过。

## Phase 2: 组件与布局

- [ ] **2.1 App 壳层**
  - `apps/desktop/src/App.tsx`：计算 `sidebarCollapsed`，添加 `sidebar-collapsed` class 与 `--sidebar-w`，向 `Sidebar` 传 `collapsed` / `onExpand`。
  - 收起时隐藏 `.sidebar-resizer`。
  - 新增 `Ctrl/Cmd+B` 快捷键 effect（忽略可编辑元素）。
- [ ] **2.2 Sidebar rail**
  - `apps/desktop/src/components/layout/Sidebar.tsx`：新增 `collapsed` / `onExpand` props 与 `SidebarRail` 私有组件。
  - 复用 `SMART_ITEMS`、`isSmartViewVisible`、`counts`、`setView`。
  - 展开态头部增加「收起」按钮。
- [ ] **2.3 图标**
  - 如缺少面板图标，在 `apps/desktop/src/components/ui/icons.tsx` 新增 `PanelLeftIcon` / `PanelLeftCloseIcon`（16px stroke 风格）。
- [ ] **2.4 样式**
  - `apps/desktop/src/styles.css`：`.sidebar-rail`、`.sidebar-rail-btn`、`.app-shell.sidebar-collapsed`、resizer 隐藏、宽度过渡。
- [ ] **2.5 i18n**
  - `packages/core/src/i18n/{zh-CN,en}.ts` 增加 `desktop.sidebarCollapse` / `desktop.sidebarExpand` / `desktop.sidebarToggleShortcut`。
- [ ] **Gate 2**：`npx tsc --noEmit` + `npm run build` 通过。

## Phase 3: 验证与收尾

- [ ] **3.1 手动验证**
  - 宽屏收起/展开、rail 导航、快捷键（输入框内不触发）、重启持久化、窄屏抽屉回归、resizer 隐藏。
- [ ] **3.2 全量门禁**
  - `npm run verify`。
- [ ] **3.3 规格同步**
  - 如引入新的侧栏收起契约，更新 `.trellis/spec/frontend/component-guidelines.md` 或 `state-management.md`。

## 验证命令

```bash
npm test -- settings-preferences
npx tsc --noEmit
npm run build
npm run verify
```

## 回滚点

- Phase 1 仅为可选字段，旧数据自动兼容。
- Phase 2 的 rail 为独立渲染分支，删除 `sidebar-collapsed` class 与 `SidebarRail` 即可回滚。
