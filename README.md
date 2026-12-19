<div align="center">
  <img src="packages/assets/logo.png" alt="MacroHard Todo" width="84" height="84" />
  <h1>MacroHard Todo</h1>
  <p>An open-source alternative to Microsoft To Do. Keep your lists offline and sync them through a WebDAV server you choose.</p>
  <p><strong>English</strong> · <a href="README.zh-CN.md">简体中文</a></p>
  <p>
    <a href="https://lei-ctyh.github.io/MacroHardTodo/">Website</a> ·
    <a href="https://lei-ctyh.github.io/MacroHardTodo/demo/?lang=en">Try in browser</a> ·
    <a href="https://github.com/lei-ctyh/MacroHardTodo/releases/latest">Download</a> ·
    <a href="docs/README.md">Documentation</a>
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

**Contents** · [Overview](#overview) · [Preview](#preview) · [Installation](#installation) · [Quick start](#quick-start) · [Guides](#guides) · [Development](#development) · [Community](#community) · [License](#license)

## Overview

MacroHard Todo brings My Day, Planned and grouped lists to Windows, macOS, Linux, Android and iOS. Start with a local list without signing up. You can connect other devices later.

- **Plan your day.** Pick tasks for My Day, set due dates and reminders, and break larger tasks into steps.
- **Work from a widget.** Keep a list on your desktop or check off tasks from the Android home screen.
- **Choose where your data goes.** Keep attachments and tasks on your device, or sync through a WebDAV provider such as Nextcloud.
- **Personalize each list.** Pick a built-in wallpaper or use a photo of your own.

## Preview

![MacroHard Todo Desktop Walkthrough](docs/screenshots/desktop-demo-en.gif)

<details>
<summary>Desktop screenshots, AI setup and migration</summary>

**My Day with Original Vector Wallpaper & Task Detail (Light Mode)**

![Desktop My Day and Task Detail](docs/screenshots/desktop-myday-light-en.png)

**14 Original Vector Wallpapers & 14 Gradient Themes**

![Desktop Themes and Vector Wallpapers](docs/screenshots/desktop-themes-en.png)

> Try switching all 14 wallpapers live across desktop and mobile on the [**Interactive Wallpaper Preview**](https://lei-ctyh.github.io/MacroHardTodo/#wallpapers).

**Planned Grouped View (Dark Mode)**

![Desktop Planned Dark Mode](docs/screenshots/desktop-planned-dark-en.png)

**In-App AI Agent Integration Guide (MCP & CLI)**

![Desktop AI Agent Integration Guide](docs/screenshots/desktop-agent-bridge-en.png)

**Migration Wizard from Microsoft To Do**

![Microsoft To Do Migration Walkthrough](docs/screenshots/desktop-migration-en.gif)

</details>

<details>
<summary>Mobile screenshots and demo</summary>

<p align="center">
  <img src="docs/screenshots/mobile-demo-en.gif" alt="Mobile Walkthrough" width="198" />
  <img src="docs/screenshots/mobile-myday-en.png" alt="Mobile My Day" width="198" />
  <img src="docs/screenshots/mobile-detail-en.png" alt="Mobile Task Detail" width="198" />
  <img src="docs/screenshots/mobile-planned-dark-en.png" alt="Mobile Planned Dark Mode" width="198" />
</p>

</details>

<details>
<summary>Compare wallpapers on desktop and mobile</summary>

| Theme | Desktop (Landscape SVG) | Mobile (Portrait WebP) |
| :---: | :---: | :---: |
| **Alpine** | <img src="docs/screenshots/wallpapers/alpine-en-pc.webp" alt="Alpine Desktop" width="480" /> | <img src="docs/screenshots/wallpapers/alpine-en-mobile.webp" alt="Alpine Mobile" width="140" /> |
| **Aurora** | <img src="docs/screenshots/wallpapers/aurora-en-pc.webp" alt="Aurora Desktop" width="480" /> | <img src="docs/screenshots/wallpapers/aurora-en-mobile.webp" alt="Aurora Mobile" width="140" /> |
| **Sakura** | <img src="docs/screenshots/wallpapers/sakura-en-pc.webp" alt="Sakura Desktop" width="480" /> | <img src="docs/screenshots/wallpapers/sakura-en-mobile.webp" alt="Sakura Mobile" width="140" /> |
| **Canyon** | <img src="docs/screenshots/wallpapers/canyon-en-pc.webp" alt="Canyon Desktop" width="480" /> | <img src="docs/screenshots/wallpapers/canyon-en-mobile.webp" alt="Canyon Mobile" width="140" /> |

</details>

## Installation

Choose the file for your device from the [latest release](https://github.com/lei-ctyh/MacroHardTodo/releases/latest). See the [changelog](CHANGELOG.md) for recent changes.

| Platform | Recommended Installer | Alternative / Notes |
| --- | --- | --- |
| **Windows (x64)** | `*_x64-setup.exe` (NSIS installer, no admin required) | `*_windows_x64_portable.zip` (portable archive) |
| **macOS (Apple Silicon)** | `*_aarch64.dmg` | — |
| **macOS (Intel)** | `*_x64.dmg` | — |
| **Linux (x64)** | `*.AppImage` (universal, with `.zsync` delta updates) | `*.deb` (Debian / Ubuntu) |
| **Android** | `*_android-arm64-v8a.apk` (most modern phones) | Also provides `armeabi-v7a`, `x86`, `x86_64` split APKs (enable *Install unknown apps*) |
| **iOS (16.4+)** | `*_ios_unsigned.ipa` (unsigned IPA) | Sideload with free Apple ID via Sideloadly / AltStore (7-day re-sign)

Windows and macOS may warn about unsigned builds. Check the source and compare the download’s SHA-256 digest with `SHA256SUMS.txt` in the release before opening it.

On iPhone, follow the [iOS installation and renewal guide](docs/ios-sideload.md).

## Quick start

1. **Create a task.** Open My Day, enter a task and open its details to add a reminder or steps.
2. **Bring your lists over.** If you use Microsoft To Do, [set up a Microsoft Entra client ID](docs/migration.md), then preview and select the lists to import.
3. **Connect another device.** Enable [WebDAV sync](docs/webdav.md) in Settings. Use the same server and folder on each device.
4. **Connect an AI assistant.** Once sync is working, follow the [AI quick start](docs/ai-setup.md). The bridge reads and writes your remote WebDAV data.

Only the first step is needed for local use.

## Guides

Browse [all documentation](docs/README.md) or jump to a specific task.

| I want to… | Guide |
| --- | --- |
| Work faster on desktop | [Keyboard shortcuts](docs/shortcuts.md) |
| Find my files | [Local storage](docs/storage.md) |
| Move lists or sync devices | [Import from Microsoft To Do](docs/migration.md) · [WebDAV](docs/webdav.md) |
| Configure an AI client | [AI setup](docs/ai-setup.md) · [MCP and CLI reference](docs/mcp-setup.md) |

## Development

The desktop app uses Tauri v2, React and Rust. The Expo / React Native app and the Node.js agent bridge share the desktop app’s TypeScript core.

See the [development guide](docs/development.md) for prerequisites, local startup, builds and tests. Include a regression test with a bug fix.

## Community

- [Report a bug or suggest a feature](https://github.com/lei-ctyh/MacroHardTodo/issues). For bugs, include the app version, operating system and steps to reproduce.
- [**LINUX DO**](https://linux.do/) — Where possible begins. A sincere, friendly, and vibrant developer community.

## License

MacroHard Todo is an independent project unaffiliated with Microsoft.

- Source code is licensed under the [MIT License](LICENSE).
- UI icons by [Lucide](https://lucide.dev/) (ISC License).
- App logo and 14 built-in preset wallpapers are original vector SVG artwork created for MacroHard Todo.
