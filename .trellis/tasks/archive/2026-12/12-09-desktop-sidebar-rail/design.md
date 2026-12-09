# 技术设计：Desktop Sidebar Collapse to Icon Rail

## 1. 数据模型

- `packages/core/src/domain/model.ts`
  - `Settings` 增加 `sidebarCollapsed?: boolean`（与 `sidebarWidth` 同级，仅本地保存）。
  - `DEFAULT_SETTINGS` 增加 `sidebarCollapsed: false`。
- `packages/core/src/store/store.ts` → `normalizeDb`
  - 显式归一化：仅接受 `boolean`，否则回退 `DEFAULT_SETTINGS.sidebarCollapsed`。
  - 该字段不参与同步合并逻辑，与 `sidebarWidth` 一致。

## 2. 布局与组件

### App.tsx

- 计算：`const sidebarCollapsed = !narrow && (db.settings.sidebarCollapsed ?? false);`
- `app-shell` 增加 `sidebar-collapsed` class。
- `--sidebar-w`：收起时 `44px`，展开时 `sidebarWidth`。
- 渲染 `<Sidebar collapsed={sidebarCollapsed} onExpand={() => updateSettings({ sidebarCollapsed: false })} />`。
- 收起时隐藏 `.sidebar-resizer`（条件渲染或 CSS）。
- 快捷键 `useEffect`：
  - `(e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b"`
  - 焦点在 `input` / `textarea` / `[contenteditable]` 时直接返回
  - `preventDefault()` 后 `updateSettings({ sidebarCollapsed: !sidebarCollapsed })`
  - 依赖 `sidebarCollapsed` / `narrow`。

### Sidebar.tsx

- Props：`{ collapsed: boolean; onExpand: () => void }`。
- `collapsed` 时 early return `<SidebarRail ... />`（同文件内私有组件）。
- `SidebarRail`：
  - 展开按钮（`ChevronRightIcon` 或新增 `PanelLeftIcon`，`aria-label=t("desktop.sidebarExpand")`）。
  - 应用 Logo（点击同样展开）。
  - 分隔线。
  - 复用 `SMART_ITEMS.filter(({ id }) => isSmartViewVisible(db, id, counts, view))` 渲染图标按钮，`title` 为视图名，激活态 class 与计数圆点。
  - 底部可保留「新建列表」图标入口（可选，MVP 可不做）。
- 展开态头部：在 brand 区域右侧增加「收起」按钮（`aria-expanded={!collapsed}`，`title=t("desktop.sidebarCollapse")`）。

### 图标

- 优先复用 `apps/desktop/src/components/ui/icons.tsx` 现有图标；若缺少面板类图标，新增 `PanelLeftIcon`（与现有 16px stroke 风格一致）。

## 3. 样式（apps/desktop/src/styles.css）

- `.sidebar-rail`：`width: 44px; flex: 0 0 44px; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 8px 0; background: var(--bg-sidebar); border-right: 1px solid var(--border);`
- `.sidebar-rail-btn`：32×32、圆角 6px、hover `var(--hover)`、active `var(--nav-selected)`。
- `.app-shell.sidebar-collapsed .sidebar-resizer { display: none; }`
- `.app-shell` 宽度过渡：`transition: width .18s ease`（与窄屏抽屉时长一致）。
- `@media (max-width: 760px)`：rail 样式不生效（`sidebarCollapsed` 已由 `!narrow` 保证）。

## 4. i18n

`packages/core/src/i18n/{zh-CN,en}.ts` 新增：

- `desktop.sidebarCollapse`：收起侧栏 / Collapse sidebar
- `desktop.sidebarExpand`：展开侧栏 / Expand sidebar
- `desktop.sidebarToggleShortcut`：切换侧栏 (Ctrl+B) / Toggle sidebar (Ctrl+B)

## 5. 测试

- `apps/desktop/tests/settings-preferences.test.ts`：
  - `sidebarCollapsed: true` 原样保留。
  - 非 boolean（如 `"yes"`、`1`）回退 `false`。
- 手动验证矩阵：
  1. 宽屏收起 → 44px rail，主区域占满
  2. rail 图标切换视图且保持收起
  3. Ctrl+B 切换；输入框内不触发
  4. 重启恢复收起状态
  5. 窄屏抽屉回归
  6. 收起时 resizer 不可用，展开后可拖动/双击复位

## 6. 风险与回滚

- 风险：窄屏断点附近布局抖动 → 用 `!narrow` 约束，并在 760px 上下各验证一次。
- 回滚：移除 `sidebar-collapsed` class 与 rail 渲染即可恢复；新增设置为可选字段，旧数据自动缺省 `false`。
