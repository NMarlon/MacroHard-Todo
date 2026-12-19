# Development and builds

[Documentation](README.md) · [简体中文](development.zh-CN.md)

## Prerequisites

Use the latest Node.js 20 patch matching the CI major version, npm and stable Rust. On Windows use Volta, Visual Studio C++ desktop tools, Windows SDK and WebView2. On macOS use Xcode Command Line Tools. On Ubuntu/Debian prepare development packages for WebKitGTK 4.1, AppIndicator, librsvg and libsecret, plus patchelf.

## Run from the repository root

The root workspace and mobile app use separate lockfiles. Install both sets of dependencies first.

```bash
npm ci
npm --prefix apps/mobile ci
npm run tauri dev
```

Check that the desktop window opens. Run `npm run mobile:start` in another terminal for the mobile development server.

## Tests and builds

Run individual commands from the repository root as needed.

| Goal | Command |
| --- | --- |
| Vitest | `npm test` |
| Frontend build | `npm run build` |
| Desktop installer | `npm run tauri build` |
| CLI / MCP | `npm run agent:build` |
| Full verification with coverage | `npm run verify -- --coverage` |

Look for exit code 0. For missing mobile modules, check the separate mobile installation. For desktop compiler errors, verify native dependencies for your OS.

## Repository map

- [packages/core](../packages/core) — shared data model, state and sync
- [apps/desktop](../apps/desktop) — React / Tauri
- [apps/mobile](../apps/mobile) — Expo / React Native
- [apps/agent-bridge](../apps/agent-bridge) — CLI / MCP
- [website](../website) — website and live demo
- [scripts](../scripts) — version and build checks
