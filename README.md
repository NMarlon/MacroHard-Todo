<div align="center">
  <img src="packages/assets/logo.png" alt="MacroHard Todo" width="84" height="84" />
  <h1>MacroHard Todo</h1>
  <p>
    <strong>An open-source alternative to Microsoft To Do.</strong><br />
    Keeps the familiar workflow with one-click migration — plus local-first storage, WebDAV cross-device sync, and AI agent integration.
  </p>

  <p>
    <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a> · <a href="https://lei-ctyh.github.io/MacroHardTodo/">Website &amp; Live Demo</a>
  </p>

  <p>
    <a href="https://lei-ctyh.github.io/MacroHardTodo/"><img src="https://img.shields.io/badge/Website-Live_Demo-0f766e?style=flat-square" alt="Website & Live Demo" /></a>
    <a href="https://github.com/lei-ctyh/MacroHardTodo/releases"><img src="https://img.shields.io/github/v/release/lei-ctyh/MacroHardTodo?include_prereleases&style=flat-square&color=2564cf" alt="Release" /></a>
    <a href="https://github.com/lei-ctyh/MacroHardTodo/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/lei-ctyh/MacroHardTodo/ci.yml?branch=master&style=flat-square&label=CI" alt="CI" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/Expo-SDK_58-000020?style=flat-square" alt="Expo SDK 58" />
    <img src="https://img.shields.io/badge/AI_Bridge-CLI_%26_MCP-7c3aed?style=flat-square" alt="AI Bridge CLI & MCP" />
    <a href="https://linux.do/"><img src="https://img.shields.io/badge/Community-LINUX_DO-1c1c1e?style=flat-square" alt="LINUX DO" /></a>
  </p>
</div>

> MacroHard Todo is an independent open-source project not affiliated with Microsoft and contains no Microsoft icons, images, or trademarks. The app logo and 14 built-in theme wallpapers are original vector SVG artwork; UI icons come from [Lucide](https://lucide.dev/) (ISC license).

---

## Screenshots & Demo

> [!TIP]
> **Try it in your browser — no download required:** visit the [**Website & Interactive Preview**](https://lei-ctyh.github.io/MacroHardTodo/) or launch the [**Full-Screen Live App Demo**](https://lei-ctyh.github.io/MacroHardTodo/demo/?lang=en) directly.

### Quick Walkthrough (Desktop)

![MacroHard Todo Desktop Walkthrough](docs/screenshots/desktop-demo-en.gif)

### Desktop (Windows · macOS · Linux)

**My Day with Original Vector Wallpaper & Task Detail (Light Mode)**

![Desktop My Day and Task Detail](docs/screenshots/desktop-myday-light-en.png)

**14 Original Vector Wallpapers & 14 Gradient Themes**

![Desktop Themes and Vector Wallpapers](docs/screenshots/desktop-themes-en.png)

> Try switching all 14 wallpapers live across desktop and mobile on the [**Interactive Wallpaper Preview**](https://lei-ctyh.github.io/MacroHardTodo/#wallpapers).

<details>
<summary>Preview selected wallpapers on Desktop &amp; Mobile (real app screenshots)</summary>

| Theme | Desktop (Landscape SVG) | Mobile (Portrait WebP) |
| :---: | :---: | :---: |
| **Alpine** | <img src="docs/screenshots/wallpapers/alpine-en-pc.webp" alt="Alpine Desktop" width="480" /> | <img src="docs/screenshots/wallpapers/alpine-en-mobile.webp" alt="Alpine Mobile" width="140" /> |
| **Aurora** | <img src="docs/screenshots/wallpapers/aurora-en-pc.webp" alt="Aurora Desktop" width="480" /> | <img src="docs/screenshots/wallpapers/aurora-en-mobile.webp" alt="Aurora Mobile" width="140" /> |
| **Sakura** | <img src="docs/screenshots/wallpapers/sakura-en-pc.webp" alt="Sakura Desktop" width="480" /> | <img src="docs/screenshots/wallpapers/sakura-en-mobile.webp" alt="Sakura Mobile" width="140" /> |
| **Canyon** | <img src="docs/screenshots/wallpapers/canyon-en-pc.webp" alt="Canyon Desktop" width="480" /> | <img src="docs/screenshots/wallpapers/canyon-en-mobile.webp" alt="Canyon Mobile" width="140" /> |

</details>

**Planned Grouped View (Dark Mode)**

![Desktop Planned Dark Mode](docs/screenshots/desktop-planned-dark-en.png)

**In-App AI Agent Integration Guide (MCP & CLI)**

![Desktop AI Agent Integration Guide](docs/screenshots/desktop-agent-bridge-en.png)

**One-Click Migration Wizard from Microsoft To Do**

![Microsoft To Do Migration Walkthrough](docs/screenshots/desktop-migration-en.gif)

> Read-only local connection directly to Microsoft Graph with selective list preview and automatic deduplication — [see what gets imported and setup steps ↓](#migrating-from-microsoft-to-do).

### Mobile (Android · iOS)

<p align="center">
  <img src="docs/screenshots/mobile-demo-en.gif" alt="Mobile Walkthrough" width="198" />
  <img src="docs/screenshots/mobile-myday-en.png" alt="Mobile My Day" width="198" />
  <img src="docs/screenshots/mobile-detail-en.png" alt="Mobile Task Detail" width="198" />
  <img src="docs/screenshots/mobile-planned-dark-en.png" alt="Mobile Planned Dark Mode" width="198" />
</p>

---

## Why MacroHard Todo

Microsoft To Do has been my daily driver for years — its calm *"My Day / Planned / List Groups / Right Detail Pane"* workflow genuinely gets things done.

Over time, though, updates slowed to a crawl, long-requested features stalled, and small paper cuts — like not being able to hide *"Flagged email"* when you don't use a Microsoft mailbox — stayed unfixed. With its future uncertain, waiting wasn't an option — **so I built my own**.

Built as a TypeScript monorepo with **Tauri v2 + React + Rust** (Desktop), **Expo / React Native** (Mobile), and a **Node CLI + MCP server** (AI Agents), MacroHard Todo puts you back in full control:

- **Local-First Forever**: All tasks, attachments, avatars, and custom wallpapers live directly on your device — instant offline startup, zero account lock-in, immune to cloud shutdowns.
- **Desktop + Mobile + AI Agents**: Share one domain core (`@macrohard-todo/core`) across Windows, macOS, Linux, Android, iOS, and external AI agents (Claude Code, Cursor, Hermes/OpenClaw).
- **Bring Your Own Sync**: Sync across devices over any WebDAV server (Jianguoyun, Nextcloud, Synology NAS, etc.) with per-entity timestamp merge, tombstone deletes, and background sync on mobile.
- **One-Click Migration**: Built-in Microsoft Graph device-code wizard imports your existing Microsoft To Do lists, tasks, steps, due dates, reminders, importance, recurrence, and notes.

---

## Download & Install

Grab the latest Desktop & Mobile builds from [**GitHub Releases**](https://github.com/lei-ctyh/MacroHardTodo/releases):

| Platform | Recommended Installer | Alternative / Notes |
| --- | --- | --- |
| **Windows (x64)** | `*_x64-setup.exe` (NSIS installer, no admin required) | `*_windows_x64_portable.zip` (portable archive) |
| **macOS (Apple Silicon)** | `*_aarch64.dmg` | — |
| **macOS (Intel)** | `*_x64.dmg` | — |
| **Linux (x64)** | `*.AppImage` (universal, with `.zsync` delta updates) | `*.deb` (Debian / Ubuntu) |
| **Android** | `*_android-arm64-v8a.apk` (most modern phones) | Also provides `armeabi-v7a`, `x86`, `x86_64` split APKs (enable *Install unknown apps*) |
| **iOS (16.4+)** | `*_ios_unsigned.ipa` (unsigned IPA) | Sideload with free Apple ID via Sideloadly / AltStore (7-day re-sign) |

> **OS Gatekeeper / SmartScreen / Signing Notice**: As an independent open-source project without paid code-signing certificates:
> - **Windows**: If SmartScreen shows *"Windows protected your PC"*, click **More info → Run anyway**.
> - **macOS**: If macOS blocks the unverified developer, open **System Settings → Privacy & Security** and click **Open Anyway**.
> - **iOS Sideloading**: See [**docs/ios-sideload.md**](docs/ios-sideload.md) for step-by-step Sideloadly / AltStore installation with a free Apple ID, 7-day renewal, and background sync tips.
> - Every release asset is built transparently by GitHub Actions from public source and includes `SHA256SUMS.txt` for verification.

---

## Key Features

### Tasks, Events, Calendar & Widgets
- **Todos vs Events**: Date-only todos for action items alongside timed and multi-day calendar events; fixed default "Tasks" list, unlimited custom lists, collapsible list groups with **drag-and-drop group & list reordering** on both desktop and mobile, and automatic leading-emoji icons.
- **Smart Views & Calendar**: My Day (with **Today / Tomorrow** switching, unfinished task rollover, overdue auto-include, and Suggestions), Important, Planned, **Month, Week & Agenda Calendar** (with Chinese lunar dates, holiday/makeup badges, and desktop drag-to-reschedule), All, and Completed; collapsible 44px icon sidebar rail on desktop.
- **Rich Attributes & Markdown Notes**: Subtasks/steps (progress indicator, drag reordering, "Promote to task"), due dates & event ranges, multiple custom reminders, app icon badges, importance stars, recurrence rules (daily / weekdays / **Chinese statutory workdays with holiday & makeup tables** / weekly / monthly / yearly / custom interval & end date, plus one-click jump to current occurrence), searchable tags, local attachments, and **safe Markdown notes rendering & editing**.
- **Desktop & Android Widgets**: Multi-instance floating PC desktop widgets (always-on-top / pin-to-desktop, frosted-glass detail sheet, compact inline quick-add with todo/event switching, live sync, and system tray toggle) plus **4 scrollable Android home-screen widgets** (Day, Week, split Month calendar + agenda, and List) with in-place checkbox completion and a native floating quick-add sheet.
- **Global Grouped & Pinyin Search**: Instant search across todos, events, steps, notes, and tags with Chinese full-pinyin and initial-letter matching, multi-token highlighting, dynamic filter chips with counts, recent searches, and quick-create actions on empty results.
- **Polished UX & Updates**: Fluent 2 visual design and 4-tier mobile sheets, cross-platform Fluent 2 completion chimes (Web Audio / `expo-audio`), tiered mobile haptic feedback, custom SVG empty-state illustrations, and **in-app update checking with SHA-256 verified downloads**.

### Themes, Vector Artwork & Bilingual i18n
- **Light / Dark / System**: Deep dark-mode polish across both desktop and mobile.
- **14 Original Vector Wallpapers + 14 Color Themes**: Every list and smart view can independently pick from 14 original dual-source vector SVG illustrations (landscape SVG on desktop, portrait 1800×3200 WebP on mobile), 14 color themes, or any custom image synced via WebDAV.
- **Bilingual (English & 简体中文)**: Auto-detects native OS locale on Windows, macOS, Linux, Android, and iOS, with live language switching in Settings (including desktop system tray and Rust error messages).

### Sync, Migration & AI Agent Bridge
- **Auto-Save & Local Backups**: Automatic daily snapshots kept for 21 days on desktop, plus JSON and CSV import/export.
- **WebDAV Sync**: Presets for Jianguoyun, Nextcloud, and custom WebDAV servers; per-entity LWW merge (`updatedAt` + device ID tie-breaker), tombstone deletes, `If-Match` conflict retry, on-demand attachment sync, and mobile background sync (`expo-background-task`).
- **Microsoft To Do Migration**: Built-in Microsoft Graph device-code wizard with selective list preview and `sourceId` deduplication.
- **AI Agent Bridge (CLI & MCP)**: Standalone `macrohard-todo-mcp` package (`apps/agent-bridge`) exposing `macrohard-todo-mcp` / `todo-mcp` (stdio & HTTP) and `todo` CLI over WebDAV — launch directly via `npx -y macrohard-todo-mcp`. Open **Settings → AI Agent Integration** on desktop or mobile to check WebDAV readiness and copy/share redacted MCP or environment variable configs. Guides: [**AI Quickstart**](docs/ai-setup.md) · [**MCP Reference**](docs/mcp-setup.md).

---

## Keyboard Shortcuts (Desktop)

| Shortcut | Scope | Action |
| --- | --- | --- |
| `Ctrl + Alt + T` | Global (even when minimized to tray) | Show window and focus Quick Add |
| `Ctrl + F` / `Ctrl + K` | Anywhere in window | Focus global search (supports Chinese pinyin & initials) |
| `Ctrl + B` | Anywhere in window | Collapse / expand the sidebar icon rail |
| `Ctrl + T` | Selected task | Add to / remove from My Day |
| `Ctrl + D` | Selected task | Toggle completed |
| `Delete` | Selected task / context menu | Delete task (respects confirmation setting) |
| `Enter` | Inline editors | Submit creation or rename |
| `Esc` | Modals / detail / editors | Close dialog, close detail pane, or cancel edit |

---

## Data Storage Locations (Desktop)

All data is stored locally (upgrading or reinstalling preserves your data):

| Platform | Default Data Directory |
| --- | --- |
| **Windows** | `%APPDATA%\com.macrohardtodo.app\` |
| **macOS** | `~/Library/Application Support/com.macrohardtodo.app/` |
| **Linux** | `~/.local/share/com.macrohardtodo.app/` |

Directory layout:
- `todo-data.json`: primary database file
- `backups/todo-YYYY-MM-DD.json`: last 21 days of automatic daily snapshots
- `attachments/`: local attachments, custom avatars, and uploaded wallpapers
- `logs/app.log`: redacted rotating diagnostic logs (plus `startup.log` on fatal startup errors)

---

## WebDAV Sync Setup (Example: Jianguoyun)

1. Create a folder in your WebDAV drive (e.g., `MyTasks`).
2. Generate an **App Password** in your provider's security settings.
3. Open **Settings → WebDAV Multi-Device Sync**, pick a preset, and enter:
   - **URL**: `https://dav.jianguoyun.com/dav/MyTasks`
   - **Username**: your login email
   - **Password**: your app password
4. Click **Test Connection**, then **Save & Sync** (creates `MacroHardTodo/data.json` automatically).

---

## Migrating from Microsoft To Do

MacroHard Todo desktop includes a built-in **4-step Migration Wizard** (**Settings → Migrate from Microsoft To Do**) that brings your existing Microsoft To Do data straight onto your device — no manual re-entry required.

### What It Does & What Gets Imported

- **Complete Task Fidelity**: Imports all selected lists and tasks (both active and completed, preserving original created/updated/completed timestamps), subtasks/steps (with checked state), due dates & times, reminders, importance stars, recurrence rules (daily / weekly & weekdays / monthly / yearly / interval / end date), and notes (HTML notes are cleanly converted to plain text).
- **Preview & Selective Import**: Fetches your lists first so you can inspect task/step counts and pick exactly which lists to import.
- **Idempotent & Safe to Re-Run**: Reuses matching lists and deduplicates tasks via Microsoft's `sourceId`, skipping already-imported tasks so local edits are never overwritten.
- **Read-Only & Direct**: Connects directly from your computer to Microsoft Graph using read-only `Tasks.Read` scope — no third-party relay server, and nothing in your Microsoft account is modified or deleted.
- **Sync to Mobile Automatically**: Once imported on desktop, enable WebDAV sync to carry all migrated lists and tasks straight to Android and iOS.

> **Microsoft Graph API Limitations**: Historical *My Day* assignments, *Flagged Emails*, list folder groups, and task file attachments are not exposed by the Microsoft Graph To Do API and cannot be imported.

### Setup Steps (One-Time Microsoft Entra Client ID)

1. Open [Azure Portal](https://portal.azure.com) → **Microsoft Entra ID → App registrations → New registration**.
2. Choose any name, select **Personal Microsoft accounts only** (or **Accounts in any organizational directory and personal Microsoft accounts**), leave Redirect URI empty, and click **Register**.
3. Copy the **Application (client) ID**.
4. Open **Authentication** → enable **Allow public client flows** → **Save**.
5. Open **API permissions** → **Add a permission → Microsoft Graph → Delegated permissions** → add `Tasks.Read`.
6. In MacroHard Todo desktop, open **Settings → Migrate from Microsoft To Do**, paste the Client ID, sign in via the browser device-code flow, select your lists, and click **Import**.

---

## AI Agent Quickstart (MCP & CLI)

Connect Claude Code, Cursor, or cloud agents to your tasks over WebDAV with zero local repo checkout (enable **Settings → WebDAV Multi-Device Sync** in the app first, or copy a pre-filled redacted config from **Settings → AI Agent Integration**):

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
<summary>Standalone <code>todo</code> CLI quick commands</summary>

```bash
npm install -g macrohard-todo-mcp

export TODO_WEBDAV_URL='https://dav.jianguoyun.com/dav/Todo'
export TODO_WEBDAV_USER='you@example.com'
export TODO_WEBDAV_PASSWORD='<YOUR_WEBDAV_APP_PASSWORD>'

todo tasks --myday --json
todo add "Review Q4 roadmap" --due tomorrow --importance high --myday
todo add "Call Mom" --remind-in 30m
```

</details>

> Deleting tasks or creating lists/groups requires explicit confirmation to prevent accidental agent edits. See [**AI Quickstart**](docs/ai-setup.md) for step-by-step onboarding, or [**MCP Setup & Full Reference**](docs/mcp-setup.md) for HTTP MCP mode, reminder scheduling, and all 15 tools.

---

## Development & Building

### Prerequisites

- **Node.js** 20+
- **Rust** stable toolchain (for desktop Tauri build)
- **Windows**: Visual Studio Build Tools (Desktop development with C++ + Windows SDK) and WebView2
- **macOS**: Xcode Command Line Tools
- **Linux (Ubuntu/Debian)**: `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libsecret-1-dev`

### Common Commands

```bash
# Install root workspace dependencies (core, desktop, agent-bridge)
npm install

# Run desktop app in development (Vite HMR + Tauri window)
npm run tauri dev

# Run all unit tests across core, desktop, assets, and agent-bridge (Vitest projects)
npm test

# Typecheck core isolation, desktop, agent-bridge, and mobile
npx tsc --noEmit -p packages/core/tsconfig.json
npx tsc --noEmit
npm run agent:typecheck
npm run mobile:typecheck

# Build desktop installer / agent-bridge binaries
npm run tauri build
npm run agent:build

# Install & run mobile Expo dev server (standalone node_modules)
npm --prefix apps/mobile install
npm run mobile:start

# Run the full local verification gate matching CI (release check, typechecks, coverage tests, builds, Rust checks)
npm run verify -- --coverage

# Bump version across all packages, Tauri, Cargo, and Expo config
npm run bump 0.3.0
```

### Project Layout

```text
MacroHardTodo/
├── tsconfig.base.json           Shared strict TypeScript baseline
├── vitest.config.ts             Vitest projects orchestrating core, desktop, assets & agent-bridge
├── packages/
│   ├── core/                    @macrohard-todo/core — pure TS domain kernel
│   │   ├── src/{domain,store,sync,theme,i18n}/
│   │   └── tests/               Core unit tests
│   └── assets/                  Master logo.svg, logo.png, backgrounds/{desktop,mobile,exports}
├── apps/
│   ├── desktop/                 @macrohard-todo/desktop — Tauri v2 + React 18 + Vite
│   │   ├── src/{adapter,hooks,store,sync,theme,utils,components/{layout,task,dialogs,settings,ui}}/
│   │   ├── tests/               Desktop store unit tests
│   │   └── src-tauri/           Rust backend (storage, OS keyring, WebDAV, Graph, tray, badge)
│   ├── mobile/                  @macrohard-todo/mobile — Expo SDK 58 + React 19 (Android & iOS)
│   │   ├── app/                 Expo Router screens
│   │   └── src/{adapter,components,hooks,notifications,store,sync,theme,utils}/
│   └── agent-bridge/            macrohard-todo-mcp — CLI (todo) & MCP server (macrohard-todo-mcp / todo-mcp)
│       ├── src/                 WebDAV transport, mutations, reminders, CLI & MCP server
│       └── tests/               Agent bridge unit tests
├── tests/                       Cross-package background asset pipeline tests
├── website/                     Bilingual landing page & browser live demo (GitHub Pages)
├── docs/                        User guides (ai-setup, mcp-setup, ios-sideload) & screenshots
└── scripts/                     Version bump, mobile icon & background generation scripts
```

---

## Community & Links

- [**LINUX DO**](https://linux.do/) — Where possible begins. A sincere, friendly, and vibrant developer community.

---

## License & Credits

- Source code is licensed under the [MIT License](LICENSE).
- UI icons by [Lucide](https://lucide.dev/) (ISC License).
- App logo and 14 built-in preset wallpapers are original vector SVG artwork created for MacroHard Todo.
