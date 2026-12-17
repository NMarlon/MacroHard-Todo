# Windows 实施顺序

- [x] 依赖共享层契约，开工前核对旧智能清单、窗口参数、托盘与主窗口写入路径。
- [x] 先补迁移、重启幂等、跨窗口动作隔离、旧回调和窗口关闭的回归测试，再接入多实例窗口路由与持久化。
- [x] 完成添加预览、四类组件、单实例配置及详情，按总任务截图核对图标、色彩和紧凑布局。
- [x] 运行 `npm test -- packages/core/tests/desktop-widget.test.ts`、`npm test` 和 `cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml`。
- [ ] 用 Windows 实窗检查双实例、宽窄变换、锁定、穿透、托盘、重启与升级。出现启动或写入异常时回退窗口路由，保留用户数据与旧配置。
- [x] 月历详情增量验收：浏览器模拟数据检查日期选择、跨天、折叠、空态、溢出与待办操作，验证不同尺寸下的滚动和布局。`npm run verify` 和最终桌面构建通过。原生窗口联调仍按上一项单独验收。

## 实现说明

- 共享模型：`packages/core/src/domain/model.ts` 新增 `DesktopWidgetInstance` / `normalizeDesktopWidgetInstances` / `migrateLegacyDesktopWidget` 等；`store.ts` 在 `desktopWidgets` 缺失时把启用中的旧单窗口配置迁移为唯一实例，显式 `[]` 不会复活旧配置。
- 原生路由：`apps/desktop/src-tauri/src/lib.rs` 按 `widget-<instanceId>` 标签创建 / 关闭 / 更新窗口，事件携带 `instanceId`；`capabilities/default.json` 放行 `widget-*`。
- 协议与主写者：`widgetProtocol.ts` 归一化并校验动作实例；`App.tsx` 按实例广播状态、记录窗口位置尺寸、隔离关闭 / 移除与托盘行为。
- 界面：`DesktopWidget.tsx` 重建为日 / 周 / 月 / 清单组件（月历与选中日详情、周条+议程与宽屏时间轴+重叠提示）。`SettingsPage.tsx` 提供四类预览、添加与实例启停 / 移除，编辑设置即时生效。
- 回归测试：`packages/core/tests/desktop-widget.test.ts`、`apps/desktop/tests/widget-protocol.test.ts`、Rust `widget_tests`。
