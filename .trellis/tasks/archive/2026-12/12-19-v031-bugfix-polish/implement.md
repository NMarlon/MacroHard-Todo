# Implementation Plan — v0.3.1 Bugfix Polish

## 执行顺序（按风险与依赖排序）

### Step 1: 修复 #35 — Windows 10 桌面小组件拖拽卡顿与无法缩放
- [x] `apps/desktop/src-tauri/src/widget_frame.rs`：
  - 新增 `windows_build_number()`（`ntdll!RtlGetVersion`）与 `should_apply_acrylic(build: Option<u32>) -> bool`（仅 `build >= 22000` 启用 Acrylic；Win10 返回 `false` 回退前端半透明卡片）。
  - 新增 Rust 单测覆盖 Win10 (`19045`) / Win11 (`22000`, `26100`) / `None` 分支。
- [x] `apps/desktop/src-tauri/src/lib.rs`：
  - `apply_widget_window_region` 仅在 `WIDGET_GLASS_ACTIVE` 为 `true`（即 Win11 原生毛玻璃开启）时设置 `SetWindowRgn`，Win10 跳过 GDI 裁剪避免每帧强制重绘；
  - 新增 `set_widget_window_bounds` Tauri command（通过 `SetWindowPos` / `set_position` + `set_size` 原子更新窗口几何位置与尺寸，遵守最小尺寸 `240x120` 并跳过不必要的重入事件）。
- [x] `apps/desktop/src/adapter/api.ts` & `apps/desktop/src/components/widget/WidgetWindowControls.tsx`：
  - 封装可靠的指针捕获缩放逻辑（`onPointerDown` + `setPointerCapture` + `rAF` 节流调用 `setWidgetWindowBounds`），同时兼容 8 个方向（四边 + 四角）和「贴靠桌面 / 置顶」两种状态，彻底绕过 Win10 原生 `startResizeDragging` 失效问题。
  - 更新/补充 `apps/desktop/tests/widget-window-controls.test.ts` 单测。

### Step 2: 修复 #31 — 安卓（小米等机型）全应用输入框上漂与裁切
- [x] 新增 `apps/mobile/src/components/AppTextInput.tsx`：
  - 统一处理 Android `includeFontPadding: false`、单行 `textAlignVertical="center"` + `paddingVertical: 0`、多行 `textAlignVertical="top"`、以及缺失 `lineHeight` 时的自动推导。
- [x] 将 `apps/mobile/` 全部 16 处 `<TextInput>` 迁移为 `<AppTextInput>`，逐一核对多行输入框（`task/[id].tsx` 标题、`DraggableStepList.tsx` 步骤、`NotesSheetModal.tsx` 备注）的 `scrollEnabled`、`minWidth: 0` 与行高。
- [x] 在 `tests/` 新增静态防回归测试，校验 `apps/mobile` 业务代码统一使用 `AppTextInput`。

### Step 3: 修复 #32 — 自定义背景图片 16:9 宽图设置失败
- [x] `apps/mobile/src/adapter/mobileAdapter.ts`：
  - 在 `attachmentAdd` 中，当原始文件名缺少扩展名时根据 MIME 自动补全（`.jpg`/`.png`/`.webp`/`.heic` 等），并导出纯辅助函数便于单测。
- [x] `apps/mobile/app/list/[id].tsx`：
  - 移动端自定义主题背景改为 `await ensureAttachment(relPath)` 后直接使用 `resolveAttachmentUri(relPath)`（本地 `file://` URI），不再把大图读成巨型 Base64 Data URI。
  - 为 `ImageBackground` 添加 `onError` 结构化警告日志，避免静默失败。
- [x] 检查 `apps/mobile/src/components/ViewMenuSheet.tsx` 与 `apps/desktop/src/components/layout/ViewMenu.tsx` 选图逻辑与错误提示，补充单测。

### Step 4: 修复 #30 — 移动端进入任务较多列表（35~40+ 条）响应延迟
- [x] `apps/mobile/app/list/[id].tsx`：
  - 「全部」视图始终逐行虚拟化（移除 `canReorderSection` 整块 `draggable-group` 打包）；单列表视图将 `DRAG_REORDER_LIMIT` 调整为 `16`。
  - 实现首帧渐进渲染（进入页面首帧先渲染前 12 行，下一 `requestAnimationFrame` 展开全量 `listRows`），确保点击进入页面瞬间响应。
  - 将未打开的底部弹窗（`MoveToListSheet`、`TaskActionSheet`、`DatePickerSheet`、`SuggestionSheet`、`ViewMenuSheet`）改为按需条件挂载，减少进页节点数。

### Step 5: 全量验证与质量门禁
- [x] Core & Desktop 类型检查：`npx tsc --noEmit -p packages/core/tsconfig.json && npx tsc --noEmit`
- [x] Mobile 类型检查：`npm run mobile:typecheck`
- [x] 全量单测与覆盖率门禁：`npm run test:coverage`
- [x] 桌面端构建：`npm run build`
- [x] Rust 编译与单元测试：`cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml && cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml --lib`
- [ ] 回滚点：每个 Bug 对应独立清晰的文件边界，可按 Step 独立 `git checkout` 回退且互不耦合。
