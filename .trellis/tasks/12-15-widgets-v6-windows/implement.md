# Windows 实施顺序

- [ ] 依赖共享层契约，开工前核对旧智能清单、窗口参数、托盘与主窗口写入路径。
- [ ] 先补迁移、重启幂等、跨窗口动作隔离、旧回调和窗口关闭的回归测试，再接入多实例窗口路由与持久化。
- [ ] 完成添加预览、四类组件、单实例配置及详情，按总任务截图核对图标、色彩和紧凑布局。
- [ ] 运行 `npm test -- packages/core/tests/desktop-widget.test.ts`、`npm test` 和 `cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml`。
- [ ] 用 Windows 实窗检查双实例、宽窄变换、锁定、穿透、托盘、重启与升级。出现启动或写入异常时回退窗口路由，保留用户数据与旧配置。
