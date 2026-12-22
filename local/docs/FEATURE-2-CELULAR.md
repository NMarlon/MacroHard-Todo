# Feature 2 — Phone access over Tailscale HTTPS

This document describes how a phone running the official MacroHard Todo Android
app reaches the local WebDAV server on the PC. All hostnames below are
placeholders (`SEU-PC.SEUTAILNET.ts.net`); use your own tailnet DNS name. No
password is written in this repository.

## 1. What was added

| Path | What it does |
| --- | --- |
| `local/webdav_server.py` | Local WebDAV server, `127.0.0.1:8787` by default, HTTP Basic auth, strong ETag, `If-Match`/`If-None-Match`, attachments. |
| `local/windows/configurar-celular.ps1` | Finds `%LOCALAPPDATA%\Programs\MacroHard-Todo-Local\webdav.env` (or `-EnvFile`), ensures `tailscale serve --bg --https=8445 http://127.0.0.1:<port>`, reads the tailnet DNS name from `tailscale status --json` (or `-TailnetHost`), and prints the URL, user and env file path. It never prints the password. |
| Installer-generated `ACESSO-CELULAR.txt` | Local PT-BR step-by-step created in the install folder; it points to `webdav.env` for the password. It is not committed to the repository. |

Run the helper:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File local\windows\configurar-celular.ps1
# optional overrides:
#   -EnvFile "C:\path\webdav.env" -TailnetHost "my-pc.example.ts.net"
```

Expected output shape (no secret):

```text
URL WebDAV: https://SEU-PC.SEUTAILNET.ts.net:8445/mht
Usuario: marlon
Senha: veja MHT_WEBDAV_PASS no arquivo ...\webdav.env
Config: ...\webdav.env
```

The script is idempotent (re-running `tailscale serve --bg` keeps the same
mapping and only prints guidance).

## 2. Official Android APK

Use the official APK from the upstream `v0.4.2` GitHub release:

- Release page: <https://github.com/lei-ctyh/MacroHardTodo/releases/tag/v0.4.2>
- Asset: `MacroHard-Todo_0.4.2_android-arm64-v8a.apk`
- Direct URL:
  <https://github.com/lei-ctyh/MacroHardTodo/releases/download/v0.4.2/MacroHard-Todo_0.4.2_android-arm64-v8a.apk>

Why `arm64-v8a`: it is the 64-bit ARM build matching current 64-bit Android
phones. The release also publishes `armeabi-v7a`, `x86` and `x86_64` assets;
install only the one matching the phone CPU if it is not arm64. Enable
"install unknown apps" for the browser/file manager if Android asks.

## 3. Tailscale on PC and phone

1. Install Tailscale on the PC (already present on the DEV machine at
   `C:\Program Files\Tailscale\tailscale.exe`).
2. Install Tailscale from the Play Store on the phone and sign in with the same
   tailnet account.
3. Confirm both devices appear online in the tailnet (for example
   `tailscale status` on the PC).
4. On the PC publish the local WebDAV server through Tailscale Serve:

```powershell
tailscale serve --bg --https=8445 http://127.0.0.1:8787
```

Check the mapping with `tailscale serve status`. Tailscale terminates HTTPS
with a trusted certificate for `<pc-name>.<tailnet>.ts.net` and only accepts
connections from devices in the tailnet.

### Why HTTPS via Tailscale Serve instead of plain HTTP

- Tailscale Serve gives a trusted HTTPS certificate (no self-signed warnings,
  and mobile/desktop stacks are happier with HTTPS).
- Traffic stays inside the tailnet, encrypted by WireGuard; port 8787 itself
  remains bound to `127.0.0.1` and is never exposed on LAN or the public
  Internet.
- Do **not** port-forward 8787 or 8445 on the router. There is no reason to
  expose this server publicly; Basic auth over plain HTTP would also send the
  password in clear text.
- The app uses Basic auth; Tailscale adds device-level authorization and
  transport encryption.

## 4. Configure the app on both ends

Desktop (`macrohard-todo.exe`):

1. Open **Settings → WebDAV Sync**.
2. URL: `https://SEU-PC.SEUTAILNET.ts.net:8445/mht`
3. Username: `marlon` (or `MHT_WEBDAV_USER` from `webdav.env`).
4. Password: value of `MHT_WEBDAV_PASS` in
   `%LOCALAPPDATA%\Programs\MacroHard-Todo-Local\webdav.env` (never paste it
   into docs or chat).
5. Click **Test connection** (the app sends `PROPFIND Depth: 0` to the folder;
   this server answers `207`). Then click **Save & Sync**.

Phone:

1. Open the MacroHard Todo Android app → **Settings → WebDAV Sync**.
2. Enter the same URL, user and password.
3. **Test connection**, then **Save & Sync**.
4. Enable Tailscale on the phone whenever syncing; if Tailscale is off the
   phone cannot reach the tailnet URL.

The app resolves the folder URL to
`<url>/MacroHardTodo/data.json`; this server stores it under the root
directory, e.g. `sync-data\mht\MacroHardTodo\data.json`.

## 5. Example sync flow

1. Create a task on the desktop app, click **Save & Sync**. The server creates
   `MacroHardTodo\data.json` on the first sync (`GET` 404 → `MKCOL` base,
   `MacroHardTodo`, `attachments` → `PUT`).
2. On the phone with Tailscale active, click **Save & Sync**. The phone
   downloads the JSON (`GET` + strong ETag), merges, and uploads with
   `If-Match`.
3. Mark the task complete on the phone and sync again; sync the desktop and
   confirm the state changes.
4. Binary attachments are stored under `MacroHardTodo\attachments\...` with
   the same Basic auth and strong ETag semantics.

The protocol used from source (`packages/core/src/sync/syncClient.ts`,
`apps/desktop/src-tauri/src/sync.rs`, `apps/mobile/src/adapter/mobileWebdav.ts`):
Basic auth; `PROPFIND Depth: 0` (accepts 200 or 207); `MKCOL`; `GET`/`PUT` of
`MacroHardTodo/data.json`; `If-None-Match` → 304; `If-Match` strong ETag →
412 on conflict followed by re-GET and retry; binary attachment GET/PUT;
DELETE/MOVE are not used by the app (DELETE is implemented for cleanup).

## 6. Risks and limitations

- Phone must keep Tailscale active/VPN on while syncing; PC must be powered on
  and the server process running.
- The local server has one shared Basic-auth user; protect `webdav.env` and do
  not reuse that password elsewhere. Use tailnet ACLs to restrict which devices
  can reach port 8445.
- No public exposure: port-forwarding or binding `0.0.0.0` would expose Basic
  auth to the network. The server refuses wildcard bind by default.
- `tailscale serve` configuration is per machine; if the PC's tailnet name
  changes, update the URL in both apps.
- Antivirus/battery savers on Android may kill background Tailscale; sync is
  manual in the app, not push.
- Unsigned local installer/portable exe is the official upstream binary; verify
  hashes from the official release before distributing.

## 7. What was proven vs. what was not tested

Proven in the 2026-12-22 run:

- `local/tests/test_webdav_server.py -v`: 19/19 tests passed.
- `local/tests/e2e_installed_service.py` using the installed `webdav.env`
  credentials: 28/28 checks against a local test port and 28/28 through a
  temporary Tailscale Serve HTTPS mapping (isolated test port, removed after
  the test; original Tailscale Serve entries unchanged). The HTTPS run confirmed
  the complete protocol (401 without auth, MKCOL, PUT, ETag, 304, 412, If-Match
  retry, binary attachment, cleanup) over Tailscale's TLS endpoint.
- `configurar-celular.ps1` ran and printed the URL, user and env path without
  the password; `tailscale serve status` showed the existing
  `:8445 -> 127.0.0.1:8787` mapping.

Not tested / blocked:

- Physical Android device: APK download/install, UI screens, **Test connection**
  and **Save & Sync** taps were not exercised.
- On the DEV machine, `127.0.0.1:8787` is currently held by an unrelated
  process (`PainelHermes`), so the installed server could not bind 8787 and the
  final URL `https://SEU-PC.SEUTAILNET.ts.net:8445/mht` could not be validated
  against this server in this run. Resolve the port or choose another port and
  update `webdav.env` + Tailscale Serve first.
- Desktop app UI sync was not clicked (only server protocol and app startup
  were tested).
