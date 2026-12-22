# MacroHard Todo — local setup extras

This directory adds a small, self-contained local setup layer on top of the
upstream MacroHard Todo desktop/mobile apps (upstream project:
<https://github.com/lei-ctyh/MacroHardTodo>, MIT license). **No upstream
application source file was edited.** Everything here is new material under
`local/` plus the P-16 notebook `docs/GESTOR.md`.

## What is included

| Path | Purpose |
| --- | --- |
| `local/webdav_server.py` | Minimal WebDAV server in Python 3.11 stdlib only; compatible with the app sync protocol (`PROPFIND`, `MKCOL`, `GET`, `HEAD`, `PUT`, `DELETE`, Basic auth, strong ETag, `If-Match`, `If-None-Match`). |
| `local/macrohard-dav/` | PHP 8 + MySQL WebDAV endpoint for the HostGator shared plan (`dav.php`, `install.php`, `config.php.example`, `schema.sql`, `.htaccess`, `status.php`, `README.md`); file bytes outside the web root, metadata in `mht_*` tables. |
| `local/tests/test_webdav_server.py` | `unittest` suite (19 tests) covering auth, methods, ETag/412/304, traversal, UTF-8, binary attachments and a two-device sync simulation. |
| `local/tests/e2e_installed_service.py` | Stdlib E2E check against a live WebDAV service using a `webdav.env` file; 28 checks, cleans up its test directory. |
| `local/windows/portable/build_portable.ps1` | Builds a portable bundle from the official `v0.4.2` Windows portable zip after verifying its SHA-256 against `SHA256SUMS.txt` and pinned hashes. |
| `local/windows/installer/MacroHardTodoSetup.cs` | C# 5 / .NET Framework 4.x WinForms per-user installer (GUI + `/silent`) that embeds the app exe and `webdav_server.py`. |
| `local/windows/installer/build_installer.ps1` | Downloads/verifies the official portable zip and compiles the installer with `csc.exe` (no Inno Setup/NSIS/dotnet SDK needed). |
| `local/windows/configurar-celular.ps1` | Ensures `tailscale serve` HTTPS on port 8445 and prints the WebDAV URL, user and `webdav.env` path (never the password). |
| `local/docs/FEATURE-1-ABRIR-E-RODAR.md` | Exact record of Feature 1 files, hashes, build/install steps and measured results. |
| `local/docs/FEATURE-2-CELULAR.md` | Phone access guide using the official Android APK and Tailscale HTTPS. |
| `local/docs/FEATURE-3-SERVIDOR-PAGO.md` | HostGator shared-hosting WebDAV endpoint: design plan plus the 2026-12-22 execution record (deployed and tested). |
| `local/docs/GUIA-RAPIDO-PT-BR.md` | One-page PT-BR quick guide for the machine owner. |
| `docs/GESTOR.md` | P-16 manager notebook in PT-BR. |

## Quick start

### Portable build

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File local\windows\portable\build_portable.ps1
```

Output: `dist/portable/MacroHard-Todo-Portable-0.4.2/` and
`dist/portable/MacroHard-Todo-Portable-0.4.2.zip`. Unzip anywhere and run
`Iniciar MacroHard Todo.cmd`; it starts `webdav_server.py` hidden with `pythonw`
when Python is available (first run creates `webdav.env` and `sync-data/`) and
opens `macrohard-todo.exe`.

The official `macrohard-todo.exe` is extracted byte-for-byte from the verified
official zip (15,579,648 bytes, SHA-256
`9542e74c52a6b9d22ad12cb693371b6d2b22cadf764ee22122e8a98645b2b09b`).

### Local installer build and silent install

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File local\windows\installer\build_installer.ps1
dist\installer\MacroHard-Todo-Setup.exe /silent
```

Installs per user into `%LOCALAPPDATA%\Programs\MacroHard-Todo-Local`, creates
Desktop and Start Menu shortcuts, a Startup sync shortcut, `webdav.env`,
`sync-data\mht\MacroHardTodo\attachments`, helper `.cmd` files, and
`install.log`. The env file stores the generated 28-character password; it is
never logged or printed.

## WebDAV server

```powershell
python local\webdav_server.py --env webdav.env --auto-init
```

- Binds `127.0.0.1:8789` by default (never `0.0.0.0`).
- Reads `MHT_WEBDAV_USER`, `MHT_WEBDAV_PASS`, `MHT_WEBDAV_PORT`,
  `MHT_WEBDAV_ROOT` from the env file; CLI overrides: `--root`, `--port`,
  `--user`, `--pass`, `--host`.
- `--auto-init` creates `webdav.env` (user `marlon`, random 28-char password),
  `<root>\mht\MacroHardTodo\attachments` and a short `ACESSO-CELULAR.txt`
  without the password.
- Strong ETag is `"<sha256 hex>"`; PUT body cap is 64 MB; paths are UTF-8 and
  traversal attempts are rejected.
- HTTP Basic is required on every request; logs contain method/path/status only.
- `Server: MacroHardTodoLocalWebDAV/1.0`. Works without a console under
  `pythonw.exe`; if `MHT_WEBDAV_LOG` is set, logs go to that file.

## Phone access (summary)

Use the official Android release APK (asset
`MacroHard-Todo_0.4.2_android-arm64-v8a.apk` from the `v0.4.2` GitHub release),
install Tailscale on PC and phone, publish the local server only inside the
tailnet with:

```powershell
tailscale serve --bg --https=8445 http://127.0.0.1:8789
```

Then configure **Settings → WebDAV Sync** on desktop and phone with URL
`https://SEU-PC.SEUTAILNET.ts.net:8445/mht`, the user from `webdav.env` and the
password from `MHT_WEBDAV_PASS`, press **Test connection**, then **Save & Sync**.
Full steps and limits are in `local/docs/FEATURE-2-CELULAR.md`.

## Paid server endpoint (deployed and tested)

`local/macrohard-dav/` is a PHP 8 + MySQL WebDAV endpoint deployed on the
existing HostGator shared plan in order `IF-20261222-008`:
**`https://techfinder.dev.br/macrohard-dav/mht`** (HTTP Basic user `marlon`;
the password is only in the owner's local `webdav.env`/secrets file). File
bytes live outside the web root, metadata in `mht_*` tables. The local Python
server remains the fallback; migrating real task data requires a new explicit
approval. Full record: `local/docs/FEATURE-3-SERVIDOR-PAGO.md` section 8.

## Proven in the 2026-12-22 run vs. not tested

Proven on this machine:

- `python local/tests/test_webdav_server.py -v`: **19/19 tests passed**.
- `e2e_installed_service.py` against the live installed service on the default
  port: **28/28 checks passed** at `http://127.0.0.1:8789/mht-teste` and
  **28/28** through the Tailscale Serve HTTPS mapping
  `:8445 -> http://127.0.0.1:8789`, using the installed env credentials.
- `PROPFIND` without credentials returns `401` with
  `WWW-Authenticate: Basic realm="MacroHard Todo"` and
  `Server: MacroHardTodoLocalWebDAV/1.0` on both URLs.
- Official v0.4.2 zip SHA-256 verified against `SHA256SUMS.txt` and the pinned
  hash; portable zip and installer built (hashes in Feature 1 doc).
- Silent install exited 0; reinstall preserved the password (hash unchanged)
  and rewrote the port to `8789`; `install.log` recorded `server probe: 401`.
  Installed exe opened with main window title `MacroHard Todo` and closed
  cleanly while the `pythonw` server stayed alive on `127.0.0.1:8789`.
- An occupied port now logs `bind failed: ... already in use (EADDRINUSE)` and
  exits with code 3 (verified `EXIT=3`).
- HostGator endpoint (`https://techfinder.dev.br/macrohard-dav/mht`):
  installer self-test **13/13**, project e2e **28/28** on `/mht-teste`,
  anonymous requests `401`, authenticated `PROPFIND` `207`, If-Match
  `412`/`204`, `304`, binary attachment round-trip, and the main site still
  `200` with `PROPFIND` outside the endpoint `405`.

Not tested / blocked:

- Physical Android phone UI, APK installation through the app screens, and
  clicking sync in the app UI were not tested.
- The app UI was not clicked against the HostGator endpoint (desktop or
  phone); only the HTTP protocol was tested. Microsoft To Do tasks were not
  migrated. The host strips `ETag` on `201 Created` (GET/304/204 keep it).
- The earlier conflict on the old default port was resolved by moving the
  default to `8789`; the unrelated process that holds the old port was not
  touched. See `docs/GESTOR.md` (PT-BR).

## License and upstream submission

Upstream MacroHard Todo is MIT-licensed; these additions are provided for the
same project under its MIT terms. Suggested submission to upstream: copy
`local/` (optionally omit `docs/GESTOR.md`) into a branch of
`lei-ctyh/MacroHardTodo` and open a PR or send the files to the maintainers.
No release, npm package or upstream push was made in this order.
