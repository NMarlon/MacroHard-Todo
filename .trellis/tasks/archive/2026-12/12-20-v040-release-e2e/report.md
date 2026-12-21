# v0.4.0 候选验收记录

2026-12-21，暂缓正式发布。源码为本地 master 的 1ecffb0 加本次变更。v0.3.0 正式基线为 80b7698。未触发正式发布工作流。分项证据见 [桥接](bridge-report.md)、[同步](sync-report.md)、[三端联调](cross-sync-report.md) 和 [移动端](mobile-report.md)。

## 自动化与基线

`npm run verify -- --coverage` 最终退出 0。四端类型检查、桌面与桥接构建、cargo check 及 27 项 Rust 单测通过。工具链没有 rustfmt，脚本跳过格式检查。

Windows x64 使用已通过门禁的桌面 dist 构建 NSIS。本地候选文件位于 `.test-artifacts/release/0.4.0/`，SHA256SUMS.txt 与文件逐一比对。安装器及两个主程序的产品版本和文件版本均为 0.4.0，安装器解包检查通过，便携 ZIP 仅含根目录下的 macrohard-todo.exe，内容与打包源文件相同。Tauri 提示 macOS 上现有标识以 .app 结尾，暂保留旧标识以确保数据路径一致。

| 产物 | SHA256 |
| --- | --- |
| MacroHard.Todo_0.4.0_x64-setup.exe | f4a5d63627b942bd10f20322b3eec8924d996156329e1335b6e79e7ca1bffa36 |
| MacroHard-Todo_0.4.0_windows_x64_portable.zip | bdc1d81150b5316872cb4292092449834c05be4a92877e6c78ed78ae2a8ebf79 |
| macrohard-todo-mcp-0.4.0.tgz | f62a07406fc376a9d3d0a06efce8cc670ef5aa976300529a2b045cc96826d0c7 |
| MacroHard-Todo_0.4.0_android-x86_64.apk | 33a83d4bd0c35c90ee095fc6e46385145f2e7dcebfe8863d7f148ea96c3092bc |

- 版本门禁 npm run check:release -- --tag v0.4.0 通过。Android versionCode 从 3 升至 4，iOS buildNumber 为 4。
- 第一轮多构建并发时 3 项图片检查超时。重跑将 Vitest 的线程和进程各限制在 1 至 2 个，未更改超时或门槛。补充 React 检查后，最终 65 个文件 579 项均通过，行覆盖率 91.8%，分支覆盖率 86.5%。
- v0.3.0 官方 Windows 安装包、便携 ZIP、Android x86_64 APK 与发布校验清单一致。Windows 应用的安装包与便携包内嵌标识不同，不要求两份 exe 逐字节一致。
- MuMu Android 15 x86_64 独立实例 1 全新安装正式旧包，冷启动 1455 ms。在“我的一天”中通过 UI 创建 MHT-Upgrade-030 并标星，创建 MHT-Done-030 并完成。ADB 读回星标和已完成计数 1。未操作原有实例中的应用数据。

## 复跑桌面前端迁移

在仓库根目录将 v0.3.0 标签的 apps/desktop/src、package.json、vite.config.ts、index.html 及 packages/core/src、packages/assets 导出到 .test-artifacts/v040/old 下，保留目录结构。在旧桌面目录使用仓库 Vite 构建。根目录运行 npm run build 后启动 node scripts/release-ui-preview.mjs，使用独立标签页先访问打印地址的 /old/，再在同一标签页访问根路径。仅使用模拟 IPC 和 sessionStorage，关闭标签页后数据失效。实际系统凭据、磁盘迁移、提醒和小组件另行验证。

### 2026-12-21 桌面 UI 结果

Chrome 隔离上下文下，从 v0.3.0 前端创建中文清单、分组、默认清单普通任务及自定义清单已完成的星标任务。切到 v0.4.0 构建后，两条任务的 ID、标题、归属、完成和星标状态以及清单、分组 ID 与名称逐项相同。通过 UI 恢复已完成项并新增一条，刷新后 3 条都存在。分组从清单下方拖到上方，刷新后顺序保留。日历正确打开，暗色主题和 English 选项生效，About 页面显示 Version v0.4.0。新版控制台未见错误。

## MuMu Android 15 实测

- 初版隔离构建混入两套 React，RootLayout 在启动时发生 useCallback 空引用，已隔离失败包。修正临时构建路径后，执行 `node scripts/check-mobile-react.mjs dist/m4/apps/mobile/android/app/build/generated/sourcemaps/react/release/index.android.bundle.map`，仅检出移动端 React。每次重新构建都应复查对应 map 并启动 APK。修复包安装后首次样本保留。此问题发生于本地隔离副本，未推断正式 CI 一定受影响。
- 为排除失败包干扰，单独在实例 1 重新安装官方 0.3.0，创建 Direct-030 星标及 Done-030 已完成样本，直接 adb install -r 最终 0.4.0。首次安装时间仍为 06:08:23，更新于 06:08:45。冷启动 985 ms。展开后逐项比对两条记录，标题、状态和星标一致。
- 独立全新安装 0.4.0，冷启动 757 ms。创建 Fresh-040，完成并恢复，强制停止后重启仍存在。按 Fresh 搜索命中。日历跨年切换至 2027 年 1 月通过。修正后测试时段 crash 日志中未见该应用新崩溃。已关闭测试实例，保留最终样本。未改动实例 0 的安装和数据。
- 正式旧版和候选 APK 证书摘要一致，均为 Android Debug 签名。仅验证 x86_64，不能外推到 ARM 或 iOS。正式分发前应评估签名管理风险，直接换证会影响覆盖升级。

## 验收矩阵摘要

| 用例 | 结论 | 剩余工作 |
| --- | --- | --- |
| P0-01、02 | Android 样本和桌面前端部分通过 | Windows 原生全新与覆盖安装、复杂数据、重复任务、删除恢复 |
| P0-03、04、06、07 | 本地隔离 HTTPS WebDAV 三端实测通过（桌面 dist + MuMu Android 15 + 候选 CLI） | 公网自建及坚果云真机实测、物理断网重连 |
| P0-08 | 自动化 30 分钟假时钟模拟通过 | 真实网络与真机 30 分钟连续观察 |
| P0-05 | 本地服务通过 | 分发包若重建需复测 |
| P1-01、03、04、P2-01 | 部分通过 | 跨端排序、长列表与壁纸、系统提醒、更新和多尺寸检查 |
| P1-02 | 待验收 | Win10 小组件交互 |

## 风险与放行

P0 必须全部通过。未具备隔离 Windows 用户或虚拟机时，禁止将个人环境覆盖安装当作测试。模拟 WebDAV 结果不替代自建及坚果云真实跨端验收，假时钟不替代 30 分钟实测。macOS、Linux、iOS 尚无本轮候选包运行证据。
