<div align="center">
  <img src="packages/assets/logo.png" alt="MacroHard Todo" width="84" height="84" />
  <h1>MacroHard Todo</h1>
  <p>
    <strong>Microsoft To Do 的开源替代品</strong><br />
    保留熟悉的经典体验并支持一键迁移，更带来本地优先、WebDAV 多端同步与 AI 接入等新特性。
  </p>

  <p>
    <a href="README.md">English</a> · <strong>简体中文</strong> · <a href="https://lei-ctyh.github.io/MacroHardTodo/">官网与在线体验</a>
  </p>

  <p>
    <a href="https://lei-ctyh.github.io/MacroHardTodo/"><img src="https://img.shields.io/badge/Website-在线体验-0f766e?style=flat-square" alt="官网与在线体验" /></a>
    <a href="https://github.com/lei-ctyh/MacroHardTodo/releases"><img src="https://img.shields.io/github/v/release/lei-ctyh/MacroHardTodo?include_prereleases&style=flat-square&color=2564cf" alt="Release" /></a>
    <a href="https://github.com/lei-ctyh/MacroHardTodo/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/lei-ctyh/MacroHardTodo/ci.yml?branch=master&style=flat-square&label=CI" alt="CI" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/Expo-SDK_58-000020?style=flat-square" alt="Expo SDK 58" />
    <img src="https://img.shields.io/badge/AI_Bridge-CLI_%26_MCP-7c3aed?style=flat-square" alt="AI Bridge CLI & MCP" />
    <a href="https://linux.do/"><img src="https://img.shields.io/badge/Community-LINUX_DO-1c1c1e?style=flat-square" alt="LINUX DO" /></a>
  </p>
</div>

> 本项目为独立开源实现，与 Microsoft 无任何关联，不包含任何微软图标、图片或商标。应用 Logo 与 14 套内置壁纸均为原创矢量 SVG 作品，界面线性图标采用开源图标库 [Lucide](https://lucide.dev/)（ISC 许可）。

---

## 演示与截图

> [!TIP]
> **无需下载，直接在浏览器体验真实应用：** 访问 [**项目官网与交互预览**](https://lei-ctyh.github.io/MacroHardTodo/)，或直接打开 [**全屏在线 Demo**](https://lei-ctyh.github.io/MacroHardTodo/demo/?lang=zh)。

### 桌面端核心体验速览

![MacroHard Todo 桌面端功能演示](docs/screenshots/desktop-demo-zh.gif)

### 桌面端（Windows · macOS · Linux）

**「我的一天」原创矢量壁纸与任务详情面板（浅色模式）**

![桌面端我的一天与任务详情](docs/screenshots/desktop-myday-light.png)

**14 套原创矢量壁纸与 14 套渐变纯色主题**

![桌面端主题与原创矢量壁纸](docs/screenshots/desktop-themes-zh.png)

> 可前往官网 [**原创壁纸交互预览**](https://lei-ctyh.github.io/MacroHardTodo/#wallpapers)，实时切换查看全部 14 套壁纸在电脑与手机上的真实效果。

<details>
<summary>展开预览部分壁纸的桌面端与移动端实机截图</summary>

| 主题 | 桌面端（横屏矢量 SVG） | 移动端（竖屏 WebP） |
| :---: | :---: | :---: |
| **雪山** | <img src="docs/screenshots/wallpapers/alpine-zh-pc.webp" alt="雪山壁纸桌面端" width="480" /> | <img src="docs/screenshots/wallpapers/alpine-zh-mobile.webp" alt="雪山壁纸移动端" width="140" /> |
| **极光** | <img src="docs/screenshots/wallpapers/aurora-zh-pc.webp" alt="极光壁纸桌面端" width="480" /> | <img src="docs/screenshots/wallpapers/aurora-zh-mobile.webp" alt="极光壁纸移动端" width="140" /> |
| **樱暮** | <img src="docs/screenshots/wallpapers/sakura-zh-pc.webp" alt="樱暮壁纸桌面端" width="480" /> | <img src="docs/screenshots/wallpapers/sakura-zh-mobile.webp" alt="樱暮壁纸移动端" width="140" /> |
| **峡谷** | <img src="docs/screenshots/wallpapers/canyon-zh-pc.webp" alt="峡谷壁纸桌面端" width="480" /> | <img src="docs/screenshots/wallpapers/canyon-zh-mobile.webp" alt="峡谷壁纸移动端" width="140" /> |

</details>

**「计划内」时间分组视图（深色模式）**

![桌面端计划内深色模式](docs/screenshots/desktop-planned-dark.png)

**软件内 AI Agent 接入引导（MCP & CLI）**

![桌面端 AI Agent 接入弹窗](docs/screenshots/desktop-agent-bridge.png)

**从 Microsoft To Do 一键迁移向导**

![从 Microsoft To Do 迁移流程演示](docs/screenshots/desktop-migration-zh.gif)

> 本机只读直连 Microsoft Graph，支持勾选预览与重复导入自动去重 — [查看完整迁移说明与配置步骤 ↓](#从-microsoft-to-do-迁移)。

### 移动端（Android · iOS）

<p align="center">
  <img src="docs/screenshots/mobile-demo-zh.gif" alt="移动端功能演示" width="198" />
  <img src="docs/screenshots/mobile-myday.png" alt="移动端我的一天" width="198" />
  <img src="docs/screenshots/mobile-detail.png" alt="移动端任务详情" width="198" />
  <img src="docs/screenshots/mobile-planned-dark.png" alt="移动端计划内深色模式" width="198" />
</p>

---

## 为什么做 MacroHard Todo

Microsoft To Do 是一款非常顺手的待办软件，我用了很多年，早已习惯了它清爽的「我的一天 / 计划内 / 列表分组 / 右侧详情」交互。

但用得越久，更新越缓慢，呼声很高的能力迟迟不见踪影，甚至连非微软邮箱下完全用不上的「标记的电子邮件」都关不掉；再加上服务变动的不确定性，与其被动等待，不如**自己手搓一个真正可控的版本**。

**MacroHard Todo** 采用 Monorepo 架构，基于 **Tauri v2 + React + Rust**（桌面端）、**Expo / React Native**（移动端）与 **Node CLI + MCP Server**（AI Agent 桥接）构建：

- **本地优先**：任务、附件、头像与自定义壁纸全部存在本地，断网秒开、无账号门槛，不受任何云服务停服影响。
- **桌面 + 手机 + AI 协同**：全端共享同一套纯 TypeScript 领域内核（`@macrohard-todo/core`），覆盖 Windows、macOS、Linux、Android、iOS，以及 Claude Code、Cursor、云端 Agent 等外部 AI 助手。
- **自主可控同步**：支持任意 WebDAV 网盘（坚果云 / Nextcloud / 群晖等）实体级 LWW 合并同步与移动端后台定时同步。
- **零门槛迁移**：内置 Microsoft Graph 设备码迁移向导，一键把原有微软 To Do 清单与任务迁到本地。

---

## 下载与安装

前往 [**GitHub Releases**](https://github.com/lei-ctyh/MacroHardTodo/releases) 直接下载桌面端与移动端安装包：

| 平台 | 推荐安装包 | 备选产物 / 说明 |
| --- | --- | --- |
| **Windows (x64)** | `*_x64-setup.exe`（NSIS 中文安装向导，无需管理员权限） | `*_windows_x64_portable.zip`（免安装压缩包） |
| **macOS (Apple Silicon)** | `*_aarch64.dmg` | — |
| **macOS (Intel)** | `*_x64.dmg` | — |
| **Linux (x64)** | `*.AppImage`（通用，支持 `.zsync` 增量更新） | `*.deb`（Debian / Ubuntu） |
| **Android** | `*_android-arm64-v8a.apk`（绝大多数主流手机） | 另提供 `armeabi-v7a` / `x86` / `x86_64` 分架构包（允许安装未知来源应用） |
| **iOS（16.4+）** | `*_ios_unsigned.ipa`（未签名 IPA） | 使用 Sideloadly / AltStore 免费 Apple ID 7 天签名侧载 |

> **系统安全拦截与签名提示**：开源项目暂未购买商业代码签名证书。
> - **Windows**：首次运行若弹出 SmartScreen「Windows 已保护你的电脑」，点击 **「更多信息」→「仍要运行」** 即可。
> - **macOS**：若提示「无法验证开发者」，请前往 **「系统设置 → 隐私与安全性」** 点击 **「仍要打开」**。
> - **iOS 侧载安装**：使用免费 Apple ID 通过 Sideloadly / AltStore 安装、7 天无损续签与后台同步说明见 [**iOS 侧载安装指南**](docs/ios-sideload.zh-CN.md)。
> - 所有正式版产物均由 GitHub Actions 公开源码自动构建，可在 Release 附件中查看 `SHA256SUMS.txt` 校验文件完整性。

---

## 核心功能

### 任务、日程、日历与小组件
- **待办与日程分家**：待办专注日期管理与勾选完成，日程专注起止时间段与跨天安排；支持固定默认「任务」清单、无限自定义列表、可折叠列表分组（**桌面端与移动端均支持分组及列表拖拽排序**）与开头 emoji 自动图标。
- **智能视图与日历**：我的一天（内置「今天 / 明天」切换、未完成顺延、逾期自动纳入与建议面板）、重要、计划内、**日历（月视图 / 周时间轴 / 连续日程列表，内置中国农历、法定节假日与调休角标，桌面端支持拖拽改期）**、全部与已完成；桌面端支持将左侧边栏折叠为 44px 图标栏。
- **完整属性与 Markdown 备注**：子步骤（勾选进度、拖拽调序、「提升为任务」）、截止日期与日程时间段、多自定义提醒通知、应用图标角标、重要星标、重复规则（每天 / 工作日 / **中国法定工作日含调休补班** / 每周 / 每月 / 每年 / 自定义间隔与截止日，逾期支持一键跳转当前周期）、标签（含搜索与快速新建）、本地附件与**安全 Markdown 备注渲染/编辑**。
- **桌面小组件（Desktop & Android）**：PC 桌面端支持多实例独立悬浮小组件（置顶 / 贴桌面、毛玻璃详情浮层、支持待办/日程切换的紧凑快速添加、实时同步与托盘一键显隐）；Android 提供 **日 / 周 / 月（左侧月历网格 + 右侧当日日程） / 清单** 4 种可滚动桌面小组件，支持原地勾选完成与原生悬浮快速添加面板。
- **全局分组与拼音搜索**：跨任务、日程、子步骤、备注与标签即时搜索，支持中文全拼与首字母匹配、多词高亮、按类型/状态动态显示计数筛选标签、最近搜索记录与无结果快捷新建。
- **交互细节与反馈**：桌面与移动端统一 Fluent 2 视觉与交互规范、Fluent 2 双端完成提示音（Web Audio / `expo-audio`）、移动端分级触觉震动与自定义 SVG 空态插画；支持**应用内版本检测与 SHA-256 校验更新下载**。

### 主题、原创矢量壁纸与双语国际化
- **浅色 / 深色 / 跟随系统**：桌面端与移动端均深度适配暗色模式。
- **14 套原创矢量壁纸 + 14 套纯色主题**：每个列表与智能视图均支持独立配置 14 套双源原创矢量壁纸（桌面横屏矢量 SVG + 移动端竖屏 1800×3200 WebP）、14 套渐变纯色主题，或任意本地自定义图片（随 WebDAV 同步）。
- **简体中文 / English 双语**：跨桌面端（含系统托盘与 Rust 提示）与移动端自动识别操作系统语言，支持在设置页实时无缝切换。

### 数据主权、多端同步与 AI Agent 桥接
- **自动保存与本地备份**：桌面端自动保留最近 21 天每日快照，支持 JSON / CSV 导入导出。
- **WebDAV 多端同步**：原生支持坚果云、Nextcloud 与自定义 WebDAV，采用实体级时间戳合并（`updatedAt` + 设备 ID 决胜）、删除墓碑、`If-Match` 冲突重试、附件按需同步及移动端后台定时同步（`expo-background-task`）。
- **Microsoft To Do 一键迁移**：基于 Microsoft Graph 设备码登录，支持多清单勾选预览与 `sourceId` 去重重复运行。
- **AI Agent 桥接（CLI / MCP）**：通过独立 npm 包 `macrohard-todo-mcp`（`apps/agent-bridge`，支持 `npx -y macrohard-todo-mcp` 免安装启动 MCP 或全局安装 `todo` CLI）经 WebDAV 接入 Claude Code、Cursor 或云端 Agent；可在桌面端或移动端 **设置 → AI Agent 接入** 一键检查 WebDAV 就绪状态并复制/分享脱敏配置，教程见 [**AI 接入入门**](docs/ai-setup.zh-CN.md) 与 [**MCP 完整配置**](docs/mcp-setup.zh-CN.md)。

---

## 快捷键速查（桌面端）

| 快捷键 | 作用域 | 功能 |
| --- | --- | --- |
| `Ctrl + Alt + T` | 全局（最小化到托盘也生效） | 唤起窗口并聚焦底部快速添加栏 |
| `Ctrl + F` / `Ctrl + K` | 窗口内任意位置 | 聚焦全局搜索框（支持中文拼音与首字母） |
| `Ctrl + B` | 窗口内任意位置 | 展开 / 收起左侧边栏图标栏 |
| `Ctrl + T` | 选中任务时 | 添加到 / 移出「我的一天」 |
| `Ctrl + D` | 选中任务时 | 标记已完成 / 未完成 |
| `Delete` | 选中任务或右键菜单中 | 删除任务（按设置触发确认） |
| `Enter` | 各类行内输入 | 提交新建或重命名 |
| `Esc` | 弹窗 / 详情 / 编辑态 | 依次关闭弹窗、详情面板或取消编辑 |

---

## 数据存储位置（桌面端）

应用完全使用本地文件存储（卸载或覆盖升级不会删除你的数据）：

| 平台 | 默认数据目录 |
| --- | --- |
| **Windows** | `%APPDATA%\com.macrohardtodo.app\` |
| **macOS** | `~/Library/Application Support/com.macrohardtodo.app/` |
| **Linux** | `~/.local/share/com.macrohardtodo.app/` |

目录内容：
- `todo-data.json`：主数据文件
- `backups/todo-YYYY-MM-DD.json`：最近 21 天的每日自动备份
- `attachments/`：本地附件、自定义头像与背景图
- `logs/app.log`：脱敏轮转运行日志（以及异常启动时的 `startup.log`）

---

## WebDAV 同步配置（以坚果云为例）

1. 在坚果云中新建同步目录（例如 `MyTasks`）。
2. 登录坚果云网页版 → **账户信息 → 安全选项 → 添加应用密码**。
3. 在应用内打开 **设置 → WebDAV 多端同步**，选择「坚果云」预设：
   - **地址**：`https://dav.jianguoyun.com/dav/MyTasks`
   - **用户名**：坚果云登录邮箱
   - **密码**：上一步生成的应用密码
4. 点击 **「测试连接」** 通过后点击 **「保存并同步」**（同步时会自动创建 `MacroHardTodo/data.json`）。

---

## 从 Microsoft To Do 迁移

桌面端内置 **4 步可视化迁移向导**（**设置 → 从微软 To Do 迁移**），无需手动重新录入，即可把原有 Microsoft To Do 中的清单与任务完整迁到本地。

### 功能亮点与迁移范围

- **核心数据完整保留**：支持导入所选清单及全部任务（包含未完成与已完成状态，并保留原始创建 / 修改 / 完成时间）、子步骤及勾选状态、截止日期与时间、提醒时间、重要星标、重复规则（每天 / 每周与指定星期 / 每月 / 每年 / 自定义间隔与截止日）以及备注（HTML 富文本自动转为干净纯文本）。
- **先预览再勾选导入**：授权后先拉取所有清单并统计任务与子步骤数量，可自由勾选需要迁移的清单，并在完成后展示「新建列表 / 新建任务 / 跳过重复」统计结果。
- **幂等去重，可放心重复运行**：清单按 `sourceId` 或名称复用，任务按 `sourceId` 自动去重跳过，绝不会覆盖你已在本地修改过的内容。
- **只读权限、本机直连**：仅申请微软 Graph 只读权限（`Tasks.Read`），数据由本机直接向微软拉取，不经过任何第三方服务器，也不会修改或删除你微软账号中的原有数据。
- **一次迁移，全端同步**：在桌面端完成迁移后开启 WebDAV 同步，即可自动同步至 Android、iOS 及其他电脑。

> **Microsoft Graph API 限制说明**：受限于微软官方接口未开放对应字段，「我的一天」历史安排、「已标记的电子邮件」、清单分组结构及任务附件暂不支持导入。

### 配置与迁移步骤（一次性获取 Microsoft Entra 客户端 ID）

1. 登录 [Azure Portal](https://portal.azure.com) → **Microsoft Entra ID → 应用注册 → 新注册**。
2. 名称随意；受支持的账户类型选 **「仅个人 Microsoft 账户」** 或 **「任何组织目录 + 个人账户」**，重定向 URI 留空，点击 **注册**。
3. 复制生成的 **应用程序（客户端）ID**。
4. 进入左侧 **身份验证** → 开启 **允许公共客户端流** → 保存。
5. 进入左侧 **API 权限** → 添加权限 → **Microsoft Graph → 委托的权限** → 勾选 `Tasks.Read` → 添加。
6. 回到桌面端 **设置 → 从微软 To Do 迁移**，粘贴客户端 ID，按引导完成浏览器设备码授权、勾选要导入的清单并确认导入即可。

---

## AI Agent 快速接入（MCP & CLI）

无需拉取源码，通过 `npx` 一行命令即可让 Claude Code、Cursor 或云端 Agent 经 WebDAV 协同维护你的待办（请先在应用内开启 **设置 → WebDAV 多端同步**，也可在 **设置 → AI Agent 接入** 中直接复制脱敏配置）：

```json
{
  "mcpServers": {
    "macrohard-todo": {
      "command": "npx",
      "args": ["-y", "macrohard-todo-mcp"],
      "env": {
        "TODO_WEBDAV_URL": "https://dav.jianguoyun.com/dav/Todo",
        "TODO_WEBDAV_USER": "you@example.com",
        "TODO_WEBDAV_PASSWORD": "<YOUR_WEBDAV_APP_PASSWORD>",
        "TODO_AGENT_ID": "agent:claude-code"
      }
    }
  }
}
```

<details>
<summary>独立 <code>todo</code> CLI 命令行快速上手</summary>

```bash
npm install -g macrohard-todo-mcp

export TODO_WEBDAV_URL='https://dav.jianguoyun.com/dav/Todo'
export TODO_WEBDAV_USER='you@example.com'
export TODO_WEBDAV_PASSWORD='<YOUR_WEBDAV_APP_PASSWORD>'

todo tasks --myday --json
todo add "评审 Q4 路线图" --due tomorrow --importance high --myday
todo add "给家里打电话" --remind-in 30m
```

</details>

> 删除任务、新建列表或分组均内置确认机制以防 AI 误操作。零门槛图文教程见 [**AI 接入入门指南**](docs/ai-setup.zh-CN.md)，HTTP MCP 模式、提醒调度与全部 15 个工具参考见 [**MCP 完整配置与参考**](docs/mcp-setup.zh-CN.md)。

---

## 本地开发与构建

### 环境要求

- **Node.js** 20+
- **Rust** stable 工具链（桌面端 Tauri 构建需要）
- **Windows**：Visual Studio Build Tools（C++ 桌面开发工作负载 + Windows SDK）与 WebView2（Windows 11 已自带）
- **macOS**：Xcode Command Line Tools
- **Linux (Ubuntu/Debian)**：`libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libsecret-1-dev`

### 常用命令

```bash
# 安装根工作区依赖（core / desktop / agent-bridge）
npm install

# 启动桌面端本地开发（Vite HMR + Tauri 窗口）
npm run tauri dev

# 一次性运行全仓单测（Vitest projects：core / desktop / assets / agent-bridge）
npm test

# 全端类型检查（core 隔离 / 桌面端 / agent-bridge / 移动端）
npx tsc --noEmit -p packages/core/tsconfig.json
npx tsc --noEmit
npm run agent:typecheck
npm run mobile:typecheck

# 构建桌面安装包 / AI Agent 桥接产物
npm run tauri build
npm run agent:build

# 安装并启动移动端开发服务（独立 node_modules）
npm --prefix apps/mobile install
npm run mobile:start

# 一键执行与 CI 对齐的全量质量门禁（版本校验 + 全端类型检查 + 覆盖率单测 + 构建 + Rust 检查）
npm run verify -- --coverage

# 统一升级版本号（同步所有 package.json / tauri.conf.json / Cargo.toml / app.config.ts）
npm run bump 0.3.0
```

### 目录结构

```text
MacroHardTodo/
├── tsconfig.base.json           跨包共享 TypeScript 严格基线配置
├── vitest.config.ts             Vitest projects 统一编排 core / desktop / assets / agent-bridge
├── packages/
│   ├── core/                    @macrohard-todo/core — 跨端纯 TS 领域内核
│   │   ├── src/{domain,store,sync,theme,i18n}/
│   │   └── tests/               核心单元测试
│   └── assets/                  矢量主 Logo（logo.svg/logo.png）与双源壁纸 backgrounds/{desktop,mobile,exports}
├── apps/
│   ├── desktop/                 @macrohard-todo/desktop — Tauri v2 + React 18 + Vite
│   │   ├── src/{adapter,hooks,store,sync,theme,utils,components/{layout,task,dialogs,settings,ui}}/
│   │   ├── tests/               桌面端 Store 单元测试
│   │   └── src-tauri/           Rust 后端（本地存储、系统钥匙串、WebDAV、Graph、托盘、角标）
│   ├── mobile/                  @macrohard-todo/mobile — Expo SDK 58 + React 19（Android & iOS）
│   │   ├── app/                 Expo Router 文件路由页面
│   │   └── src/{adapter,components,hooks,notifications,store,sync,theme,utils}/
│   └── agent-bridge/            macrohard-todo-mcp — CLI（todo）与 MCP 服务器（macrohard-todo-mcp / todo-mcp）
│       ├── src/                 WebDAV 传输、任务变更、提醒调度、CLI 与 MCP 实现
│       └── tests/               Agent Bridge 单元测试
├── tests/                       跨包背景资产管道测试
├── website/                     双语官网与浏览器在线交互 Demo（GitHub Pages 自动部署）
├── docs/                        用户教程（ai-setup、mcp-setup、ios-sideload）与演示截图
└── scripts/                     版本同步、移动图标与壁纸生成脚本
```

---

## 友链

- [**LINUX DO**](https://linux.do/) — 真诚、友善、团结、专业，共建你我引以为荣之社区。

---

## 许可证与致谢

- 代码遵循 [MIT License](LICENSE) 开源。
- 界面图标：[Lucide](https://lucide.dev/)（ISC License）。
- 应用 Logo 与 14 套内置预设壁纸均为 MacroHard Todo 原创矢量 SVG 作品。
