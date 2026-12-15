# Android 实施顺序

- [ ] 依赖共享层契约。开工前确认 Expo 插件生成路径、原生桥、启动器支持及现有 Provider 注册情况。
- [ ] 增加旧配置兼容、实例隔离、快照读取、操作去重和跨日刷新回归用例，再更新插件源、资源、配置页及动作回写。
- [ ] 依据项目移动构建规范在隔离构建目录验证插件生成结果，运行 `npm run mobile:typecheck`、`npm test`，在已生成的 `apps/mobile/android` 中使用项目 `./gradlew.bat :app:testDebugUnitTest :app:assembleDebug`。
- [ ] 用 MuMu 或可用 Android 启动器验证添加、调整大小、取消设置、进程退出后操作、跨日、移除、升级、快速添加和统计组件。记录实测环境与截图。异常时回退兼容读取及旧接收器，保留原配置。
