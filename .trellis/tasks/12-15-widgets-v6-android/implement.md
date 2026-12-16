# Android 实施顺序

- [x] 依赖共享层契约。开工前确认 Expo 插件生成路径、原生桥、启动器支持及现有 Provider 注册情况。
- [x] 增加旧配置兼容、实例隔离、快照读取、操作去重和跨日刷新回归用例，再更新插件源、资源、配置页及动作回写。
- [x] 依据项目移动构建规范在隔离构建目录验证插件生成结果，运行 `npm run mobile:typecheck`、`npm test`，在已生成的 `apps/mobile/android` 中使用项目 `./gradlew.bat :app:testDebugUnitTest :app:assembleDebug`。

## 实现说明

- 共享快照：`apps/mobile/src/adapter/mobileAdapter.ts` 在保留旧 `widget-snapshot.json` 的同时写入 `widget-v6-snapshot.json`（覆盖前后数月、包含全部来源/已完成项，供实例独立筛选）。
- 原生插件源（`apps/mobile/plugins/android-widget/`）：新增 `TodoV6WidgetProvider`、`TodoV6WidgetConfigActivity`、`TodoV6ActionReceiver`、`WidgetV6Model.kt` 与 v6 布局/资源；`WidgetPrefs` 扩展按 appWidgetId 隔离的类型/日期/来源/显示项/主题/透明度配置并保留旧键；旧待办、快速新增、统计组件与旧快照读取路径不变。
- 操作回写：勾选操作去重后写入 `widget-pending-actions.json` 并拉起 `macrohardtodo://widget-action`，由新增 `app/widget-action.tsx` 调用应用 store 写入路径后清理队列；`+` 复用 `macrohardtodo://add?listId=...`。
- 回归测试：Kotlin `WidgetV6ModelTest`（日期/周月网格、筛选与空来源、月历 2/3 溢出、清单去重、快照解析与错误版本回退）；`widget_action` 与 JS 类型检查。
- 构建验证：`npm run mobile:typecheck` 通过；Gradle `:app:testDebugUnitTest` 6 tests 通过；`:app:assembleDebug -PreactNativeArchitectures=x86_64` 成功生成 `app-debug.apk`。
- 未完成：MuMu 主屏添加/调整/进程退出/跨日/移除/升级与旧组件实机截图验收（需人工在启动器操作）。
- [ ] 用 MuMu 或可用 Android 启动器验证添加、调整大小、取消设置、进程退出后操作、跨日、移除、升级、快速添加和统计组件。记录实测环境与截图。异常时回退兼容读取及旧接收器，保留原配置。
