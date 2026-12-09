# Desktop Sidebar Collapse to Icon Rail

## 背景

桌面端左侧栏目前只能拖动调宽（200–420px）或双击恢复 240px；宽屏下无法收起，持续占用横向空间。窄屏（≤760px）已经是抽屉式侧栏。

## 目标

- 宽屏支持把侧栏收起为 **44px 图标栏（rail）**，并可随时展开。
- 收起后保留快捷入口：展开按钮、应用 Logo、可见的智能视图图标（含激活态与 tooltip）。
- 提供快捷键 `Ctrl/Cmd+B` 切换收起/展开。
- 状态本地持久化，重启恢复；默认展开。
- 窄屏抽屉行为保持不变。

## 非目标

- 移动端（`apps/mobile`）不做改动。
- 不在 rail 中实现列表分组、拖拽排序、搜索输入。
- 不改变同步模型：`sidebarCollapsed` 为本地设置，不引入新的远端合并语义。

## 验收标准

1. 宽屏下侧栏头部有「收起」按钮；点击后侧栏变为 44px rail，主内容区占满剩余宽度，带过渡动画。
2. rail 自上而下包含：展开按钮、应用 Logo、分隔线、当前可见的智能视图图标；图标有 tooltip、激活态；数量 badge 以圆点或小数字呈现。
3. 点击 rail 图标可切换视图，rail 保持收起。
4. 展开后恢复收起前的宽度，且不覆盖已保存的 `sidebarWidth`。
5. `Ctrl/Cmd+B` 可切换；焦点位于 `input` / `textarea` / `contenteditable` 时不拦截。
6. 收起状态写入 `settings.sidebarCollapsed`，重启后恢复；缺省为展开。
7. 窄屏（≤760px）仍为抽屉，不显示 rail 与收起按钮。
8. 收起时隐藏 resizer，无法拖动；展开后恢复拖动与双击复位。
9. 中英文 i18n 文案齐全；按钮具备 `aria-label` / `title` / `aria-expanded`。
10. `normalizeDb` 对非法 `sidebarCollapsed` 值回退为 `false`，并补充单测。

## 约束

- 仅本地设置，不触碰 `settings` 中需要同步的字段。
- 复用现有 `SMART_ITEMS` 图标与 `isSmartViewVisible` 显隐逻辑，避免复制导航数据。
- 遵循 `.trellis/spec/frontend/` 下的组件、状态、i18n 与测试规范。
