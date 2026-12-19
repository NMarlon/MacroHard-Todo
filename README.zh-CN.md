<div align="center">
  <img src="packages/assets/logo.png" alt="MacroHard Todo" width="84" height="84" />
  <h1>MacroHard Todo</h1>
  <p>Microsoft To Do 的开源替代品。离线也能管理清单，需要同步时可自行选择 WebDAV 服务。</p>
  <p><a href="README.md">English</a> · <strong>简体中文</strong></p>
  <p>
    <a href="https://lei-ctyh.github.io/MacroHardTodo/">官网</a> ·
    <a href="https://lei-ctyh.github.io/MacroHardTodo/demo/?lang=zh">在线体验</a> ·
    <a href="https://github.com/lei-ctyh/MacroHardTodo/releases/latest">立即下载</a> ·
    <a href="docs/README.zh-CN.md">使用文档</a>
  </p>
  <p>
    <a href="https://github.com/lei-ctyh/MacroHardTodo/releases"><img src="https://img.shields.io/github/v/release/lei-ctyh/MacroHardTodo?style=flat-square&color=2564cf" alt="Release" /></a>
    <a href="https://github.com/lei-ctyh/MacroHardTodo/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/lei-ctyh/MacroHardTodo/ci.yml?branch=master&style=flat-square&label=CI" alt="CI" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/Expo-SDK_58-000020?style=flat-square" alt="Expo SDK 58" />
    <img src="https://img.shields.io/badge/AI_Bridge-CLI_%26_MCP-7c3aed?style=flat-square" alt="AI Bridge CLI & MCP" />
    <a href="https://linux.do/"><img src="https://img.shields.io/badge/Community-LINUX_DO-1c1c1e?style=flat-square" alt="LINUX DO" /></a>
  </p>
</div>

**目录** · [项目介绍](#项目介绍) · [界面预览](#界面预览) · [下载与安装](#下载与安装) · [快速开始](#快速开始) · [使用指南](#使用指南) · [开发与贡献](#开发与贡献) · [社区与支持](#社区与支持) · [许可证与致谢](#许可证与致谢)

## 项目介绍

MacroHard Todo 在 Windows、macOS、Linux、Android 和 iOS 上保留了熟悉的「我的一天」「计划内」和列表分组。无需注册账号就能在本机创建清单，之后随时可以接入其他设备。

- **安排今天的事**。把任务加入「我的一天」，设置截止日期和提醒，把复杂任务拆成多个步骤。
- **在桌面处理待办**。电脑上可以悬浮显示清单，Android 手机可直接在主屏幕勾选任务。
- **自己决定数据放在哪里**。任务和附件保存在本机，也可以通过坚果云、Nextcloud 等 WebDAV 服务同步。
- **为清单挑选背景**。可以选择内置壁纸，也可以用自己的照片。

## 界面预览

![MacroHard Todo 桌面端功能演示](docs/screenshots/desktop-demo-zh.gif)

<details>
<summary>桌面端截图、AI 接入与迁移演示</summary>

**「我的一天」原创矢量壁纸与任务详情面板（浅色模式）**

![桌面端我的一天与任务详情](docs/screenshots/desktop-myday-light.png)

**14 套原创矢量壁纸与 14 套渐变纯色主题**

![桌面端主题与原创矢量壁纸](docs/screenshots/desktop-themes-zh.png)

> 可前往官网 [**原创壁纸交互预览**](https://lei-ctyh.github.io/MacroHardTodo/#wallpapers)，实时切换查看全部 14 套壁纸在电脑与手机上的真实效果。

**「计划内」时间分组视图（深色模式）**

![桌面端计划内深色模式](docs/screenshots/desktop-planned-dark.png)

**软件内 AI Agent 接入引导（MCP & CLI）**

![桌面端 AI Agent 接入弹窗](docs/screenshots/desktop-agent-bridge.png)

**从 Microsoft To Do 迁移向导**

![从 Microsoft To Do 迁移流程演示](docs/screenshots/desktop-migration-zh.gif)

</details>

<details>
<summary>移动端截图与演示</summary>

<p align="center">
  <img src="docs/screenshots/mobile-demo-zh.gif" alt="移动端功能演示" width="198" />
  <img src="docs/screenshots/mobile-myday.png" alt="移动端我的一天" width="198" />
  <img src="docs/screenshots/mobile-detail.png" alt="移动端任务详情" width="198" />
  <img src="docs/screenshots/mobile-planned-dark.png" alt="移动端计划内深色模式" width="198" />
</p>

</details>

<details>
<summary>对比同一套壁纸在电脑与手机上的效果</summary>

| 主题 | 桌面端（横屏矢量 SVG） | 移动端（竖屏 WebP） |
| :---: | :---: | :---: |
| **雪山** | <img src="docs/screenshots/wallpapers/alpine-zh-pc.webp" alt="雪山壁纸桌面端" width="480" /> | <img src="docs/screenshots/wallpapers/alpine-zh-mobile.webp" alt="雪山壁纸移动端" width="140" /> |
| **极光** | <img src="docs/screenshots/wallpapers/aurora-zh-pc.webp" alt="极光壁纸桌面端" width="480" /> | <img src="docs/screenshots/wallpapers/aurora-zh-mobile.webp" alt="极光壁纸移动端" width="140" /> |
| **樱暮** | <img src="docs/screenshots/wallpapers/sakura-zh-pc.webp" alt="樱暮壁纸桌面端" width="480" /> | <img src="docs/screenshots/wallpapers/sakura-zh-mobile.webp" alt="樱暮壁纸移动端" width="140" /> |
| **峡谷** | <img src="docs/screenshots/wallpapers/canyon-zh-pc.webp" alt="峡谷壁纸桌面端" width="480" /> | <img src="docs/screenshots/wallpapers/canyon-zh-mobile.webp" alt="峡谷壁纸移动端" width="140" /> |

</details>

## 下载与安装

从 [最新正式版](https://github.com/lei-ctyh/MacroHardTodo/releases/latest) 下载适合自己设备的安装包。版本变化见[更新日志](CHANGELOG.md)。

| 平台 | 推荐安装包 | 备选产物 / 说明 |
| --- | --- | --- |
| **Windows (x64)** | `*_x64-setup.exe`（NSIS 中文安装向导，无需管理员权限） | `*_windows_x64_portable.zip`（免安装压缩包） |
| **macOS (Apple Silicon)** | `*_aarch64.dmg` | — |
| **macOS (Intel)** | `*_x64.dmg` | — |
| **Linux (x64)** | `*.AppImage`（通用，支持 `.zsync` 增量更新） | `*.deb`（Debian / Ubuntu） |
| **Android** | `*_android-arm64-v8a.apk`（绝大多数主流手机） | 另提供 `armeabi-v7a` / `x86` / `x86_64` 分架构包（允许安装未知来源应用） |
| **iOS（16.4+）** | `*_ios_unsigned.ipa`（未签名 IPA） | 使用 Sideloadly / AltStore 免费 Apple ID 7 天签名侧载 |

Windows 和 macOS 可能会提示安装包未签名。请先确认下载来源，并将文件的 SHA-256 校验值与发布页的 `SHA256SUMS.txt` 对照。

iPhone 用户请参阅 [iOS 侧载安装与续签指南](docs/ios-sideload.zh-CN.md)。

## 快速开始

1. **创建任务**。进入「我的一天」，输入一条待办，打开任务详情添加提醒或步骤。
2. **导入旧清单**。如果之前使用 Microsoft To Do，先[配置 Microsoft Entra 客户端 ID](docs/migration.zh-CN.md)，再预览并勾选要导入的清单。
3. **同步到其他设备**。在设置中开启 [WebDAV 多端同步](docs/webdav.zh-CN.md)，各设备使用同一服务和目录。
4. **接入 AI 助手**。确认同步正常后，按 [AI 快速接入指南](docs/ai-setup.zh-CN.md)配置。桥接工具读写 WebDAV 上的远端数据。

仅在本机使用时，完成第一步即可。

## 使用指南

可以浏览[全部文档](docs/README.zh-CN.md)，或按需要直接打开对应指南。

| 我想做什么 | 对应指南 |
| --- | --- |
| 加快桌面操作 | [快捷键速查](docs/shortcuts.zh-CN.md) |
| 找到本机数据文件 | [数据存储位置](docs/storage.zh-CN.md) |
| 导入清单或同步设备 | [从 Microsoft To Do 迁移](docs/migration.zh-CN.md) · [WebDAV 同步](docs/webdav.zh-CN.md) |
| 配置 AI 客户端 | [快速接入](docs/ai-setup.zh-CN.md) · [MCP 与 CLI 参考](docs/mcp-setup.zh-CN.md) |

## 开发与贡献

桌面端使用 Tauri v2、React 和 Rust，移动端使用 Expo / React Native，AI 桥接工具使用 Node.js。三者共用同一套 TypeScript 核心逻辑。

环境要求、本地启动、构建和测试步骤见[开发指南](docs/development.zh-CN.md)。提交问题修复时，请附上回归测试。

## 社区与支持

- 在 [GitHub Issues](https://github.com/lei-ctyh/MacroHardTodo/issues) 反馈问题或提出建议。报告问题时请附上应用版本、操作系统和复现步骤。
- [**LINUX DO**](https://linux.do/) — 真诚、友善、团结、专业，共建你我引以为荣之社区。

## 许可证与致谢

MacroHard Todo 是独立开源项目，与 Microsoft 无关联。

- 代码遵循 [MIT License](LICENSE) 开源。
- 界面图标：[Lucide](https://lucide.dev/)（ISC License）。
- 应用 Logo 与 14 套内置预设壁纸均为 MacroHard Todo 原创矢量 SVG 作品。
