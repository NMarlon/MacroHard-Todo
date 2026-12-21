# Technical Design — v0.3.1 Bugfix Polish (#35 / #31 / #32 / #30)

## 1. #35 — Windows 10 桌面小组件拖拽卡顿与无法缩放

### 根因
1. **Win10 DWM Acrylic 阻塞缺陷**：`apps/desktop/src-tauri/src/widget_frame.rs` 对所有 Windows 版本无条件调用 `SetWindowCompositionAttribute(ACCENT_ENABLE_ACRYLICBLURBEHIND)`（`state = 4`）。Windows 10（Build < 22000）的 DWM 在移动/缩放开启该属性的窗口时会每帧同步重算模糊，导致帧率暴跌甚至假死。
2. **缩放期高频 `SetWindowRgn` 重绘**：`apps/desktop/src-tauri/src/lib.rs` 在 `WindowEvent::Resized` 每帧调用 `apply_widget_window_region` → `SetWindowRgn(hwnd, region, 1)`，在 Win10 下同步触发 GDI 区域重建与重绘。
3. **Win10 原生缩放循环兼容问题**：`widget_frame.rs` 清除了 `SYSTEM_FRAME`（含 `WS_SYSMENU`），而 `WidgetWindowControls.tsx` 依赖 `getCurrentWindow().startResizeDragging(direction)`（Win32 `WM_NCLBUTTONDOWN` / `SC_SIZE`）。实测在 Win10 上即使切换为「置顶」模式（解除 `WorkerW` owner），原生 `startResizeDragging` 仍拉不动。

### 设计方案
1. **精确识别 Windows Build（`ntdll!RtlGetVersion`）**：
   - 在 `widget_frame.rs` 新增 `windows_build_number() -> Option<u32>` 与纯函数 `glass_mode_for_build(build: Option<u32>)`（便于 Rust 单元测试）。
   - `build >= 22000`（Win11）：沿用 `ACCENT_ENABLE_ACRYLICBLURBEHIND`（`state = 4`），零行为回归。
   - `build < 22000`（Win10）：不再启用 `ACCENT_ENABLE_ACRYLICBLURBEHIND`，改为使用轻量不卡顿的 `ACCENT_ENABLE_BLURBEHIND`（`state = 3`）或纯前端半透明回退（优先 `BlurBehind` 并确认拖动不卡；若需完全零 DWM 负担则直接返回 `false` 走前端已有的非玻璃半透明样式 `.w6-shell`——待实现前确认视觉与性能权衡：返回 `false` 走 CSS 半透明完全不需要 `SetWindowRgn` 裁剪四角毛玻璃，且在 Win10 100% 60fps！）。
   - 权衡结论：**Win10 上 `apply_glass` 直接返回 `false`（回退前端已完整实现的 CSS 半透明圆角卡片，同时跳过 `SetWindowRgn` 裁剪）** 是最稳、零 DWM 卡顿、且圆角抗锯齿比 GDI `CreateRoundRectRgn` 更平滑的方案；Win11 继续保留原样毛玻璃与 `SetWindowRgn`。
2. **降低 `Resized` 事件中的 GDI 裁剪频率**：
   - 在 `widget_frame.rs` 监听 `WM_ENTERSIZEMOVE` / `WM_EXITSIZEMOVE` 维护交互状态（或在 `lib.rs` 仅当 `WIDGET_GLASS_ACTIVE` 为 `true` 时才调用 `apply_widget_window_region`，且在非玻璃窗口直接跳过 `SetWindowRgn`）。
3. **彻底修复 Win10 拖拽缩放「拉不动」**：
   - 排查 `WidgetWindowControls.tsx` 的 `onMouseDown` → `startResizeDragging` 在 Win10 失效原因：
     - Rust 侧在 `widget_frame.rs` 中检查 `WM_NCHITTEST` 与 `WM_SYSCOMMAND`：在无边框窗口边缘/角落直接由原生 `WM_NCHITTEST` 返回 `HTLEFT/HTRIGHT/HTTOP/HTBOTTOM/HTTOPLEFT/...`（或者保留原生 `start_resize_dragging` 同时补齐一套可靠的手动指针缩放回退 / Rust `resize_widget_window` 命令，通过 `SetWindowPos` 直接更新窗口几何尺寸）。
     - **最优方案（双保险）**：
       1. 在 Rust 侧提供一个轻量、原生的几何缩放命令或在 `widget_frame.rs` 中直接处理 `WM_NCHITTEST`（当未锁定时对边框 6px / 角落 16px 返回对应 `HT*` 命中码），同时修正 `WM_STYLECHANGING` 保留 Win10 所需的样式位；
       2. 对前端 `WidgetResizeHandles` 的 8 个方向手柄：在检测到非 Win11 或直接统一采用 **Pointer Capture + `requestAnimationFrame` 调用原生 `set_widget_bounds`（单次 `SetWindowPos` 原子更新 x/y/width/height，避免左/上边缘缩放抖动）**——在 Win10 和 Win11 上完全绕过 `SC_SIZE` / `WS_SYSMENU` / `WorkerW` 差异，60fps 跟手，且自动遵守最小尺寸（240×120）与锁定状态！
       - 注意：为避免拖拽移动也受限于 Win10 模态循环，移除 Win10 Acrylic 后原生 `data-tauri-drag-region` 即可丝滑移动；同时确保 `WindowEvent::Moved` / `Resized` 期间不会反向触发 `setWidgetWindowOptions` 造成回拉抖动。

### 兼容性与回滚
- 仅影响 Windows 桌面小组件窗口层，不修改 `Settings` / `DB` 结构。
- Win11 路径通过 `build >= 22000` 严格隔离，可按需快速回退。

---

## 2. #31 — 安卓（小米等机型）全应用输入框文本向上漂移 / 裁切

### 根因
- React Native Android（尤其小米 MiSans / HyperOS 字体度量 + Fabric 布局）中，`<TextInput>` 默认 `includeFontPadding: true`，且项目里大量输入框写了 `padding: 0` 但缺少显式 `lineHeight` 和 `textAlignVertical`：
  - **单行输入框**：未显式设置 `paddingVertical: 0` + `textAlignVertical: "center"` + `includeFontPadding: false` 时，Android `EditText` 内部基线偏移导致文本向上漂移甚至顶边裁切。
  - **多行输入框**：未设 `lineHeight`、`minWidth: 0`、`textAlignVertical: "top"`、`scrollEnabled={false}`（内嵌于 `ScrollView` 时）会导致行高计算不足、第二行被腰斩。

### 设计方案
1. **新增统一基础组件 `apps/mobile/src/components/AppTextInput.tsx`**（转发 `ref` 完整兼容 `TextInputProps`）：
   - 自动根据 `multiline` 注入 Android 安全默认属性：
     - `includeFontPadding: false`
     - 单行默认 `textAlignVertical: "center"`、`paddingVertical: 0`
     - 多行默认 `textAlignVertical: "top"`（并支持调用方显式覆写 `scrollEnabled`）
     - 若 `style` 中给出了 `fontSize` 但未给 `lineHeight`，自动按 `Math.round(fontSize * 1.38)` 补齐安全行高（支持 `StyleSheet.flatten` 解析），避免任何页面漏写 `lineHeight` 再次上漂。
2. **全量替换移动端 16 处 `<TextInput>`**：
   - `apps/mobile/app/task/[id].tsx`（标题、添加步骤、标签输入、标签搜索）
   - `apps/mobile/src/components/DraggableStepList.tsx`（步骤编辑，同时为内嵌多行步骤加 `scrollEnabled={false}` + `minWidth: 0`）
   - `apps/mobile/src/components/QuickAddBar.tsx`
   - `apps/mobile/src/components/NameCard.tsx`
   - `apps/mobile/src/components/NotesSheetModal.tsx`
   - `apps/mobile/app/add.tsx`、`search.tsx`、`sync.tsx`、`settings/profile.tsx`
3. **同步增加静态回归测试**（在 `tests/` 中新增检测，确保 `apps/mobile` 业务代码不再直接绕过 `AppTextInput` 引入裸 `<TextInput>`）。

---

## 3. #32 — 自定义背景图片设置 16:9 宽图失败

### 根因
1. **移动端将原图整包读为 Base64 Data URI**：`apps/mobile/app/list/[id].tsx:436` 调用 `resolveThemeBackgroundWith` 读取 Base64 再拼 `data:<mime>;base64,...` 喂给 `ImageBackground`。16:9 高清大图（数 MB，甚至 4K 横图）生成数百万字符的 Data URI，Android Fresco / Hermes 解码极易失败或 OOM，且 `resolveThemeBackgroundWith` 内 `catch` 静默返回 `undefined`。
2. **选图扩展名与 MIME 边界**：Android `expo-image-picker` 返回的 `content://` URI 或无扩展名临时路径在 `attachmentAdd` 时可能推导出空扩展名或 `application/octet-stream`，导致 `data:application/octet-stream;base64,...` 无法被 `ImageBackground` 识别为图片。
3. **视图菜单与缓存同步**：`ViewMenuSheet.tsx` 选中自定义图片后，若 `ImageBackground` 发生 `onError` 无降级日志，问题难以定位。

### 设计方案
1. **移动端改用本地 `file://` URI 直接渲染**：
   - 在 `apps/mobile/app/list/[id].tsx` 中，针对 `theme?.image`：先调用 `await ensureAttachment(theme.image.relPath)`（确保本地存在，缺失时自动从 WebDAV 拉取），成功后直接使用 `resolveAttachmentUri(theme.image.relPath)` 传给 `ImageBackground`，彻底绕过 Base64 内存拷贝与 Data URI 长度限制。
   - 若文件尚未就绪或解码失败，使用 `createLogger("mobile.theme").warn(...)` 记录错误并回退主题渐变背景。
2. **加固 `mobileAdapter.attachmentAdd` 的图片扩展名与 MIME 推导**：
   - 当文件名无扩展名时，根据 `meta.mime`（如 `image/jpeg` → `.jpg`、`image/png` → `.png`、`image/webp` → `.webp`、`image/heic` → `.heic`）自动补全扩展名，避免 Android Fresco / WebDAV 识别失败。
3. **检查桌面端 16:9 自定义图片**：
   - 确认桌面端 `MainPane.tsx` `backgroundSize: "cover"`、`backgroundPosition: "center"` 与 `resolveThemeBackground` 对常见图片格式（含大小写扩展名 / 16:9 宽图）均能正常加载；补充核心单测验证 MIME/扩展名与大宽图路径解析。

---

## 4. #30 — 移动端进入任务较多的列表（如「全部」35 条）响应延迟约 0.5s

### 根因
1. **`DraggableTaskList` 绕过 `FlatList` 虚拟化（主因）**：
   - `apps/mobile/app/list/[id].tsx:779-790` 与 `845-854` 中，只要一个分组任务数 `<= DRAG_REORDER_LIMIT (24)`，就会被整块包进 `{ kind: "draggable-group", tasks }` 作为 `FlatList` 的**单个 Row** 渲染。
   - 在「全部」视图下，4 个清单各 8~10 条（共 35 条）会变成 4 个 `draggable-group`，`FlatList` 认为只有 8 行（4 标题 + 4 组），在点击进入页面的同一帧**同步挂载全部 35 套 `DraggableTaskRow` + `SwipeableTaskCard` + `ReanimatedSwipeable` + ~10 个 SVG 图标**，直接卡住导航过渡 400~500ms。
2. **首屏进入同步挂载非首屏重组件**：
   - `list/[id].tsx` 每次路由推入时立即同步构建全量 `listRows` 并在首帧渲染所有卡片与底部弹窗包装。
3. **`SwipeableTaskCard` 单卡挂载开销偏重**：
   - 每张卡都包含多层 `useMemo`、`ReanimatedSwipeable`（2 个 RNGH 3 手势 + 多个 SharedValue + 左右操作区）。

### 设计方案
1. **消除「进页瞬间同步全量挂载」— 按需/逐行虚拟化**：
   - **默认浏览态全走 `FlatList` 逐行虚拟化（每条任务一个独立 `FlatList` row）**，彻底移除默认态下的 `draggable-group` 整块打包！
   - 保留拖动排序能力的方式：
     - 方案 A（推荐，最轻且零副作用）：对可排序视图，当**任务总数**较少（例如整页 `<= 12` 条）且是单列表视图时可保留直接长按拖拽，或者通过视图菜单「调整顺序 / 排序模式」进入排序态，或在长按触发菜单里提供上移/下移/进入排序模式——**让浏览态 100% 走 `FlatList` 逐行虚拟化**！
     - Wait：更无感的方式是——在「全部」视图（多分组）默认逐行虚拟化（用户本来在「全部」视图极少跨子列表拖拽），在单列表视图把 `DRAG_REORDER_LIMIT` 降到 `15` 且**首帧先仅挂载前 `initialNumToRender=10` 条，下一帧再挂载剩余项（progressive first-frame hydration）**！
     - 对比后决定：
       1. **`smart:all`（全部视图）**：始终逐行渲染到 `FlatList`（不再打成多个 `draggable-group` 绕过虚拟化），长按任务弹出完整 `TaskActionSheet`。
       2. **单列表 / 我的一天 / 重要**：仅当 `flatTodos.length <= 16` 时使用 `DraggableTaskList`；超过 16 条走 `FlatList` 逐行虚拟化。
       3. **导航首帧渐进渲染（Deferred Full List）**：进入 `TaskListScreen` 首帧仅向 `FlatList` 提供前 12 行（保证视觉瞬间铺满一屏且导航动画 0 阻塞），在下一动画帧（`requestAnimationFrame`）切换为完整 `listRows`。这样即使单清单有 40~200 条任务，点击进入的响应时间都会稳定压到 **< 50ms**！
2. **延迟挂载非首屏弹窗组件**：
   - `MoveToListSheet`、`TaskActionSheet`、`DatePickerSheet`、`SuggestionSheet`、`ViewMenuSheet` 在未打开过之前不挂载，减少进页挂载节点数。
3. **轻量化 `SwipeableTaskCard`**：
   - `renderLeftActions` / `renderRightActions` 保持纯按需回调，避免卡片初始化时额外分配数组/对象；传入稳定的 `palette` 与 `locale`/`t` 引用（已在 `f741284` 优化 `useI18n`）。

---

## 跨层与回归检查清单

- 不新增任何持久化字段变更（零迁移风险）。
- Rust 侧 `widget_frame.rs` 增加 `glass_mode_for_build` 单元测试；Core / Mobile 侧增加 `AppTextInput` 静态约束测试与附件扩展名推导测试。
- 全部改动完成后跑齐：`tsc --noEmit`（core + desktop）、`npm run mobile:typecheck`、`npm run test:coverage`、`cargo test --lib`、`npm run build`。
