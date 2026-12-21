<div align="center">
  <img src="packages/assets/logo.png" alt="MacroHard Todo" width="84" height="84" />
  <h1>MacroHard Todo</h1>
  <p>An open-source Microsoft To Do alternative. Keep your lists locally, sync through your own WebDAV server, and use desktop widgets, a built-in calendar, and MCP for AI tools.</p>
  <p><strong>English</strong> · <a href="README.zh-CN.md">简体中文</a></p>
  <p>
    <a href="https://lei-ctyh.github.io/MacroHardTodo/">Website</a> ·
    <a href="https://lei-ctyh.github.io/MacroHardTodo/demo/?lang=en">Try in browser</a> ·
    <a href="https://github.com/lei-ctyh/MacroHardTodo/releases/latest">Download</a> ·
    <a href="docs/README.md">Documentation</a>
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

**Contents** · [Overview](#overview) · [Preview](#preview) · [Installation](#installation) · [Quick start](#quick-start) · [Guides](#guides) · [Development](#development) · [Community](#community) · [License](#license)

## Overview

MacroHard Todo brings My Day, Planned, and grouped lists to Windows, macOS, Linux, Android, and iOS. Start locally right away and connect other devices whenever you want.

- **Daily planning.** Plan Today and Tomorrow, roll over unfinished tasks, mix folders and lists in the sidebar, and write notes in Markdown.
- **Calendar & scheduling.** Open a weekly timeline beside any list and drag tasks into focus blocks. Supports events, Chinese lunar dates, and statutory workday recurrence.
- **Desktop & Android widgets.** Keep day, week, month, or list widgets on your desktop, or check off and quick-add tasks from Android home-screen widgets.
- **Local storage & WebDAV sync.** Saves data on your device with 21 days of automatic local backups, and syncs across devices over any WebDAV server (Nextcloud, Jianguoyun, NAS, etc.).
- **Import from Microsoft To Do.** Sign in with your Microsoft account in Settings to preview and bring over your existing lists.
- **AI tools via MCP & CLI.** Connect Claude, Cursor, or Codex with `npx -y macrohard-todo-mcp` to read and batch-update tasks, with confirmation before deleting tasks or creating lists.

## Preview

![MacroHard Todo Desktop Walkthrough](docs/screenshots/desktop-demo-en.gif)

### Calendar and weekly scheduling

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/calendar-week-en.png" alt="My Day with side-by-side weekly calendar" />
      <br /><sub>Drag tasks from My Day onto the weekly timeline</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/calendar-en.png" alt="Monthly calendar view" />
      <br /><sub>Monthly calendar with list colors, events, and holidays</sub>
    </td>
  </tr>
</table>

### Desktop widgets

<table>
  <tr>
    <td align="center" width="40%">
      <img src="docs/screenshots/widget-en.png" alt="Desktop list widget" height="300" />
      <br /><sub>List widget</sub>
    </td>
    <td align="center" width="60%">
      <img src="docs/screenshots/widget-month-en.png" alt="Desktop month widget" height="300" />
      <br /><sub>Month widget with daily agenda</sub>
    </td>
  </tr>
</table>

<details>
<summary>More desktop screenshots, AI setup, and migration</summary>

**My Day & Task Detail (Light Mode)**

![Desktop My Day and Task Detail](docs/screenshots/desktop-myday-light-en.png)

**14 Built-in Wallpapers & 14 Color Themes**

![Desktop Themes and Vector Wallpapers](docs/screenshots/desktop-themes-en.png)

> Try all 14 wallpapers live on the [**Wallpaper Preview**](https://lei-ctyh.github.io/MacroHardTodo/#wallpapers).

**Planned View (Dark Mode)**

![Desktop Planned Dark Mode](docs/screenshots/desktop-planned-dark-en.png)

**AI Agent Setup (MCP & CLI)**

![Desktop AI Agent Integration Guide](docs/screenshots/desktop-agent-bridge-en.png)

**Import from Microsoft To Do**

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
<summary>Wallpapers on desktop vs mobile</summary>

| Theme | Desktop (Landscape SVG) | Mobile (Portrait WebP) |
| :---: | :---: | :---: |
| **Alpine** | <img src="docs/screenshots/wallpapers/alpine-en-pc.webp" alt="Alpine Desktop" width="480" /> | <img src="docs/screenshots/wallpapers/alpine-en-mobile.webp" alt="Alpine Mobile" width="140" /> |
| **Aurora** | <img src="docs/screenshots/wallpapers/aurora-en-pc.webp" alt="Aurora Desktop" width="480" /> | <img src="docs/screenshots/wallpapers/aurora-en-mobile.webp" alt="Aurora Mobile" width="140" /> |
| **Sakura** | <img src="docs/screenshots/wallpapers/sakura-en-pc.webp" alt="Sakura Desktop" width="480" /> | <img src="docs/screenshots/wallpapers/sakura-en-mobile.webp" alt="Sakura Mobile" width="140" /> |
| **Canyon** | <img src="docs/screenshots/wallpapers/canyon-en-pc.webp" alt="Canyon Desktop" width="480" /> | <img src="docs/screenshots/wallpapers/canyon-en-mobile.webp" alt="Canyon Mobile" width="140" /> |

</details>

## Installation

Download the build for your device from the [latest release](https://github.com/lei-ctyh/MacroHardTodo/releases/latest). See [CHANGELOG.md](CHANGELOG.md) for recent changes.

| Platform | Recommended | Alternative / Notes |
| --- | --- | --- |
| **Windows (x64)** | `*_x64-setup.exe` (NSIS installer) | `*_windows_x64_portable.zip` (portable archive) |
| **macOS (Apple Silicon)** | `*_aarch64.dmg` | — |
| **macOS (Intel)** | `*_x64.dmg` | — |
| **Linux (x64)** | `*.AppImage` (with `.zsync` delta updates) | `*.deb` (Debian / Ubuntu) |
| **Android** | `*_android-arm64-v8a.apk` (most phones) | Also provides `armeabi-v7a`, `x86`, `x86_64` APKs |
| **iOS (16.4+)** | `*_ios_unsigned.ipa` | Sideload with a free Apple ID via Sideloadly or AltStore |

Windows and macOS may warn about unsigned builds. Compare your download’s SHA-256 digest with `SHA256SUMS.txt` on the release page (in-app updates verify it automatically).

For iPhone, see the [iOS sideload guide](docs/ios-sideload.md).

## Quick start

1. **Create a task.** Open My Day and type a task. Open its details to add steps, reminders, tags, or Markdown notes.
2. **Import from Microsoft To Do.** Go to **Settings → Sync & Data → Import from Microsoft To Do**, sign in with Microsoft in your browser, and pick the lists to import. See the [migration guide](docs/migration.md) for details.
3. **Sync across devices.** Enable [WebDAV sync](docs/webdav.md) in Settings and point each device to the same server and directory.
4. **Connect an AI client.** Once WebDAV sync is enabled, copy the config from **Settings → Sync & Data → AI Agent Integration**, or add this to your MCP config:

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

## Guides

See [all docs](docs/README.md), or jump straight to:

| Topic | Guide |
| --- | --- |
| Desktop shortcuts | [Keyboard shortcuts](docs/shortcuts.md) |
| Local files & backups | [Local storage](docs/storage.md) |
| Migration & sync | [Import from Microsoft To Do](docs/migration.md) · [WebDAV](docs/webdav.md) |
| AI clients | [AI quick start](docs/ai-setup.md) · [MCP & CLI reference](docs/mcp-setup.md) |

## Development

Desktop uses Tauri v2, React, and Rust. Mobile uses Expo / React Native. The AI bridge uses Node.js. All three share `packages/core`.

See [docs/development.md](docs/development.md) for setup, running locally, building, and testing. Please include a test when fixing a bug.

## Community

- [GitHub Issues](https://github.com/lei-ctyh/MacroHardTodo/issues) — include your app version, OS, and steps to reproduce when reporting bugs.
- [**LINUX DO**](https://linux.do/) — Where possible begins. A sincere, friendly, and vibrant developer community.

## License

MacroHard Todo is an independent project unaffiliated with Microsoft.

- Code: [MIT License](LICENSE)
- Icons: [Lucide](https://lucide.dev/) (ISC License)
- Logo and 14 built-in wallpapers: original SVG artwork created for MacroHard Todo
