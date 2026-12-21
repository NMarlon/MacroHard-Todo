<div align="center">
  <img src="packages/assets/logo.png" alt="MacroHard Todo" width="84" height="84" />
  <h1>MacroHard Todo</h1>
  <p>微软 To Do 的开源替代品。支持本地使用、WebDAV 多端同步、桌面和安卓小组件、日历排期，以及 AI 助手（MCP / CLI）接入。</p>
  <p><a href="README.md">English</a> · <strong>简体中文</strong></p>
  <p>
    <a href="https://lei-ctyh.github.io/MacroHardTodo/">官网</a> ·
    <a href="https://lei-ctyh.github.io/MacroHardTodo/demo/?lang=zh">在线体验</a> ·
    <a href="https://github.com/lei-ctyh/MacroHardTodo/releases/latest">下载安装包</a> ·
    <a href="docs/README.zh-CN.md">使用文档</a>
  </p>
  <p>
    <a href="https://github.com/lei-ctyh/MacroHardTodo/releases"><img src="https://img.shields.io/github/v/release/lei-ctyh/MacroHardTodo?style=flat-square&color=2564cf" alt="Release" /></a>
    <a href="https://www.npmjs.com/package/macrohard-todo-mcp"><img src="https://img.shields.io/npm/v/macrohard-todo-mcp?style=flat-square&label=npm%20MCP&color=7c3aed" alt="npm macrohard-todo-mcp" /></a>
    <a href="https://github.com/lei-ctyh/MacroHardTodo/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/lei-ctyh/MacroHardTodo/ci.yml?branch=master&style=flat-square&label=CI" alt="CI" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/Expo-SDK_58-000020?style=flat-square" alt="Expo SDK 58" />
    <a href="https://linux.do/"><img src="https://img.shields.io/badge/Community-LINUX_DO-1c1c1e?style=flat-square" alt="LINUX DO" /></a>
  </p>
</div>

**目录** · [主要功能](#主要功能) · [界面截图](#界面截图) · [下载安装](#下载安装) · [快速上手](#快速上手) · [使用文档](#使用文档) · [本地开发](#本地开发) · [反馈与交流](#反馈与交流) · [开源协议](#开源协议)

## 主要功能

支持 Windows、macOS、Linux、Android 和 iOS，保留微软 To Do 的「我的一天」「计划内」和清单分组，打开即可本地使用。

- **日常规划**：支持「我的一天」「明天」与未完成顺延；侧栏文件夹和清单可自由混排；支持 Markdown 备注和中文拼音搜索。
- **日历与周历排期**：清单旁可展开周历，将待办直接拖进时间段；同时管理日程与待办，内置农历、中国法定节假日和调休工作日重复。
- **电脑与安卓小组件**：桌面端支持清单与日/周/月历小组件（可置顶或贴桌面，松手自动贴边）；安卓提供 4 套原生小组件，主屏直接打勾或快速添加。
- **本地存储与 WebDAV 同步**：数据存在本机并自动保留 21 天每日备份；多设备同步支持坚果云、Nextcloud、群晖 NAS 等 WebDAV 服务。
- **从微软 To Do 导入**：在设置中登录微软账号，预览并一键导入已有清单。
- **接 AI 管待办**：通过 `npx -y macrohard-todo-mcp` 接入 Claude、Cursor 或 Codex，支持批量增删改查；删除任务和新建列表前会先请求确认。

## 界面截图

![MacroHard Todo 桌面端演示](docs/screenshots/desktop-demo-zh.gif)

### 日历与周历排期

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/calendar-week-zh.png" alt="我的一天与周历排期" />
      <br /><sub>将「我的一天」里的任务直接拖进右边周历排时间</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/calendar-zh.png" alt="日历月视图" />
      <br /><sub>月视图，带清单配色、农历和法定休/班标记</sub>
    </td>
  </tr>
</table>

### 电脑桌面小组件

<table>
  <tr>
    <td align="center" width="40%">
      <img src="docs/screenshots/widget-zh.png" alt="桌面清单小组件" height="300" />
      <br /><sub>清单小组件</sub>
    </td>
    <td align="center" width="60%">
      <img src="docs/screenshots/widget-month-zh.png" alt="桌面月历小组件" height="300" />
      <br /><sub>月历小组件，选中日期在右侧显示当天安排</sub>
    </td>
  </tr>
</table>

<details>
<summary>更多电脑端截图、AI 接入和迁移演示</summary>

**我的一天与任务详情（浅色）**

![桌面端我的一天与任务详情](docs/screenshots/desktop-myday-light.png)

**14 套内置壁纸与 14 套纯色主题**

![桌面端主题与壁纸](docs/screenshots/desktop-themes-zh.png)

> 可前往官网 [**壁纸预览页**](https://lei-ctyh.github.io/MacroHardTodo/#wallpapers) 切换查看全部 14 套壁纸在电脑和手机上的效果。

**计划内视图（深色）**

![桌面端计划内深色模式](docs/screenshots/desktop-planned-dark.png)

**软件内 AI 接入引导（MCP & CLI）**

![桌面端 AI 接入弹窗](docs/screenshots/desktop-agent-bridge.png)

**从微软 To Do 导入演示**

![从微软 To Do 迁移演示](docs/screenshots/desktop-migration-zh.gif)

</details>

<details>
<summary>手机端截图与演示</summary>

<p align="center">
  <img src="docs/screenshots/mobile-demo-zh.gif" alt="移动端演示" width="198" />
  <img src="docs/screenshots/mobile-myday.png" alt="移动端我的一天" width="198" />
  <img src="docs/screenshots/mobile-detail.png" alt="移动端任务详情" width="198" />
  <img src="docs/screenshots/mobile-planned-dark.png" alt="移动端计划内深色" width="198" />
</p>

</details>

<details>
<summary>壁纸在电脑和手机上的效果对比</summary>

| 主题 | 电脑端（横屏 SVG） | 手机端（竖屏 WebP） |
| :---: | :---: | :---: |
| **雪山** | <img src="docs/screenshots/wallpapers/alpine-zh-pc.webp" alt="雪山壁纸桌面端" width="480" /> | <img src="docs/screenshots/wallpapers/alpine-zh-mobile.webp" alt="雪山壁纸移动端" width="140" /> |
| **极光** | <img src="docs/screenshots/wallpapers/aurora-zh-pc.webp" alt="极光壁纸桌面端" width="480" /> | <img src="docs/screenshots/wallpapers/aurora-zh-mobile.webp" alt="极光壁纸移动端" width="140" /> |
| **樱暮** | <img src="docs/screenshots/wallpapers/sakura-zh-pc.webp" alt="樱暮壁纸桌面端" width="480" /> | <img src="docs/screenshots/wallpapers/sakura-zh-mobile.webp" alt="樱暮壁纸移动端" width="140" /> |
| **峡谷** | <img src="docs/screenshots/wallpapers/canyon-zh-pc.webp" alt="峡谷壁纸桌面端" width="480" /> | <img src="docs/screenshots/wallpapers/canyon-zh-mobile.webp" alt="峡谷壁纸移动端" width="140" /> |

</details>

## 下载安装

前往 [最新正式版](https://github.com/lei-ctyh/MacroHardTodo/releases/latest) 下载对应系统的安装包，更新记录见 [CHANGELOG.md](CHANGELOG.md)。

| 平台 | 推荐下载 | 备选 / 说明 |
| --- | --- | --- |
| **Windows (x64)** | `*_x64-setup.exe`（NSIS 安装向导） | `*_windows_x64_portable.zip`（绿色免安装） |
| **macOS (Apple Silicon)** | `*_aarch64.dmg` | — |
| **macOS (Intel)** | `*_x64.dmg` | — |
| **Linux (x64)** | `*.AppImage`（支持 `.zsync` 增量更新） | `*.deb`（Debian / Ubuntu） |
| **Android** | `*_android-arm64-v8a.apk`（绝大多数安卓机） | 另提供 `armeabi-v7a` / `x86` / `x86_64` 分架构包 |
| **iOS（16.4+）** | `*_ios_unsigned.ipa`（未签名包） | 用 Sideloadly 或 AltStore 免费 Apple ID 侧载（7 天续签） |

Windows 和 macOS 首次打开未签名安装包时可能会提示拦截，可将文件 SHA-256 与发布页的 `SHA256SUMS.txt` 对照（软件内更新会自动校验）。

iPhone 安装步骤见 [iOS 侧载安装与续签指南](docs/ios-sideload.zh-CN.md)。

## 快速上手

1. **创建任务**：打开软件进入「我的一天」输入待办，点开详情可添加步骤、提醒、标签和 Markdown 备注。
2. **从微软 To Do 导入**：打开 **设置 → 同步与数据 → 从微软 To Do 迁移**，点击 **登录微软账号** 完成授权，预览并勾选要导入的清单即可。详见[迁移指南](docs/migration.zh-CN.md)。
3. **多设备同步**：在设置中配置 [WebDAV](docs/webdav.zh-CN.md) 地址与账号密码，各设备指向同一目录即可同步。
4. **接入 AI 助手**：开启 WebDAV 后，可在 **设置 → 同步与数据 → AI Agent 接入** 直接复制配置，或将下方配置加入你的 MCP 客户端：

```json
{
  "mcpServers": {
    "macrohard-todo": {
      "command": "npx",
      "args": ["-y", "macrohard-todo-mcp"],
      "env": {
        "TODO_WEBDAV_URL": "https://your-webdav.example/dav/macrohard-todo",
        "TODO_WEBDAV_USER": "your-username",
        "TODO_WEBDAV_PASS": "your-app-password"
      }
    }
  }
}
```

## 使用文档

浏览[文档目录](docs/README.zh-CN.md)，或直接查看：

| 主题 | 文档 |
| --- | --- |
| 桌面端快捷键 | [快捷键速查](docs/shortcuts.zh-CN.md) |
| 本地数据与备份 | [数据存储位置](docs/storage.zh-CN.md) |
| 导入与多端同步 | [从微软 To Do 迁移](docs/migration.zh-CN.md) · [WebDAV 同步](docs/webdav.zh-CN.md) |
| 接入 AI 客户端 | [快速接入](docs/ai-setup.zh-CN.md) · [MCP 与 CLI 说明](docs/mcp-setup.zh-CN.md) |

## 本地开发

桌面端使用 Tauri v2 + React + Rust，移动端使用 Expo / React Native，AI 桥接使用 Node.js，三端共享 `packages/core`。

环境要求、启动、构建和测试步骤见[开发指南](docs/development.zh-CN.md)。提交修复请附上回归测试。

## 反馈与交流

- [GitHub Issues](https://github.com/lei-ctyh/MacroHardTodo/issues) — 反馈 Bug 时请附上版本号、系统和复现步骤。
- [**LINUX DO**](https://linux.do/) — 真诚、友善、团结、专业，共建你我引以为荣之社区。

## 开源协议

MacroHard Todo 是独立开源项目，与 Microsoft 无关联。

- 代码：[MIT License](LICENSE)
- 图标：[Lucide](https://lucide.dev/)（ISC License）
- Logo 与 14 套内置壁纸均为本项目原创矢量图
