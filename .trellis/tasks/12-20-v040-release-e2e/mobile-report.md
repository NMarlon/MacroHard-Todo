# v0.4.0 移动端候选验收

2026-12-20，Windows x64，Volta Node 22.23.2、JDK 21.0.9、ADB 37.0.3。移动端声明 Android versionCode 4、iOS buildNumber 4，包标识均为 com.macrohardtodo.app。v0.3.0 的 Android versionCode 为 3。

## 本地验证

- `npm run mobile:typecheck` 通过。移动端 package.json 未定义单独的 lint 脚本。
- `npm test -- tests/android-build-optimization.test.ts tests/crypto-golden.test.ts tests/mobile-custom-bg.test.ts tests/mobile-picker-rows.test.ts tests/mobile-text-input.test.ts tests/webdav-conditional.test.ts`，6 个文件 19 项通过。覆盖 Android 输入控件、选择行、壁纸、打包插件、加密互操作与条件请求。
- 本机原有忽略目录 apps/mobile/android 仍为 0.3.0，未直接用于构建或清理。已复制当前工作区受版本控制的移动端、共享内核和资源到 dist/m4，复用本地安装的依赖。离线 prebuild 使用 Expo 自带模板。为了隔离编译缓存，仅在临时副本中指定本地 CMake 中间目录。

## 2026-12-21 Android 候选构建

**首包 P0 失败，不可使用。** 首包哈希见下，已分别保留为 dist/m4/apps/mobile/old-crash.apk 和 old-crash.map。在 MuMu 启动时 RootLayout 发生 useCallback 错误。首包 source map 同时包含仓库根目录 React 18.3.1 与移动端 React 19.3.0，Zustand 来自根目录。隔离目录的依赖联接导致原先仅匹配副本根目录的排除规则失效。重建时同时排除真实仓库根依赖、指定移动端真实依赖目录并清理 Metro 缓存。

- 已确认隔离副本的 merge.ts 和 app.config.ts 与本轮修复后的工作区一致。Expo 58.1.22 离线预生成通过，生成 com.macrohardtodo.app、versionCode 4、versionName 0.4.0。
- 本机 tinyglobby 用 Windows 反斜线模式时从当前目录开始扫描。为缩短等待，临时副本预加载了仅处理 android 绝对路径的分隔符转换。Metro 配置单 worker，额外监听原始依赖目标目录。没有改写版本库中的打包逻辑。
- 隔离副本 release 采用 signingConfigs.debug，模板 keystore 字节与同机旧预生成目录一致。该比较不证明正式 v0.3.0 APK 的签名相同。应核验已发行包和待发包的签名摘要，并评估沿用模板调试签名的风险。
- 基于 1ecffb0 加本地 0.4.0 版本调整和 merge.ts 修复，用 Gradle 9.4.1、SDK 37、NDK 27.1.12297006、CMake 3.31.6 离线执行 `gradlew.bat :app:assembleRelease -PreactNativeArchitectures=x86_64 --offline --max-workers=1 --no-parallel --no-daemon -Pkotlin.compiler.execution.strategy=in-process "-Dorg.gradle.jvmargs=-Xmx1536m -XX:MaxMetaspaceSize=512m"`。耗时 27 分 49 秒，789 个任务，release 构建、R8 和 lintVitalRelease 通过。Android Metro 打包 3,577 个模块。部分依赖的 lintVitalAnalyzeRelease 跳过，存在 Gradle 10 弃用警告。
- 产物 `dist/m4/apps/mobile/android/app/build/outputs/apk/release/app-release.apk`，16,025,492 字节，SHA256 `1caaa79530362d9f402cce40a128a4ac7f6684f5eabebda2c8fdf4cc9979fe3c`。aapt 核对版本、包名及架构，最低 API 24，目标 API 36，仅 x86_64。apksigner 验证 v2 签名通过，证书 Android Debug，SHA256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`。该包供模拟器验证，其余架构及正式分发签名需要单独核验。

### 单 React 重建包

2026-12-21 06:07，隔离副本对真实仓库路径和联接路径同时实施依赖隔离，重设 Metro 缓存，增量执行 `:app:createBundleReleaseJsAndAssets --rerun :app:assembleRelease`。耗时 6 分 46 秒，25 个任务执行，764 个任务命中缓存。新包 3,575 个 JS 模块，source map 只含移动端 React 与 Zustand，仓库根 node_modules 引用 0 项。

实际待测文件 `dist/m4/apps/mobile/android/app/build/outputs/apk/release/app-release.apk` 已替换，16,022,916 字节，SHA256 `33a83d4bd0c35c90ee095fc6e46385145f2e7dcebfe8863d7f148ea96c3092bc`。aapt 复查 com.macrohardtodo.app 0.4.0、versionCode 4、x86_64，apksigner 验证通过，签名证书与首包一致。MuMu 复测由主会话记录。

### iOS 离线 JS 产物

使用单 React 配置执行 `expo export --platform ios --output-dir dist/ios-v040-single --max-workers 1 --source-maps` 通过。3,577 个模块，source map 验证仅移动端 React 和 Zustand，真实根 node_modules 引用 0 项。产物 `dist/m4/apps/mobile/dist/ios-v040-single/_expo/static/js/ios/index-56e452bcaadf3c45baed692a9c9c5e0c.hbc`，6,020,872 字节，SHA256 `60e7b85000cf03f03770ff0d94e28542571b9dc45659865451dc072c5284bf5d`。仅验证 Hermes 字节码及资源导出，尚无 IPA 或 iOS 运行证据。

## 实机验收缺口

首轮 ADB 设备列表为空。后续 MuMu 模拟器测试由主会话单独记录。本机为 Windows，未生成 Xcode 签名安装包。未操作真机、未触发外部 CI。P0-01 覆盖升级须用同签名 v0.3.0 和 v0.4.0 安装包比对，不能仅凭包标识和版本码判定。P0-02 至 04、07、08 的手机联动、P1-01、03、04 和 P2-01 的移动界面与系统行为仍待真机验证，暂不可据此放行。
