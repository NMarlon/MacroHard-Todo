# Feature 1 — Open and run: portable bundle, local installer and WebDAV service

Record of the work done for order `IF-20261222-003` and its port correction
`IF-20261222-004` on the DEV Windows 11 machine (Python 3.11.9, PowerShell
5.1, .NET Framework 4.x `csc.exe`; no Inno Setup, NSIS, 7-Zip or dotnet SDK).
Upstream application source was not edited.

## 1. Files added and their hashes

Source/script files committed under `local/`:

| Path | Role | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| `local/webdav_server.py` | Stdlib WebDAV server compatible with the app sync flow | 25,655 | `39288c744d79210da0fa4b18a1c41d4550ba9cf25b069f9a57fbd095bc2adfbe` |
| `local/tests/test_webdav_server.py` | 19 unittest cases (auth, methods, ETag, 412/304, traversal, UTF-8, binary, two-device sync) | 16,782 | `d0e685dcd4569c0a7474f1df40de7c82c0850cd57470f521147b44f2cf766781` |
| `local/tests/e2e_installed_service.py` | 28-check E2E against a live service via `webdav.env` | 10,457 | `7147c8099b51c66f44b0672a4ca0c7a2c59b03238ed23d0f4e9096ce840db5e7` |
| `local/windows/portable/build_portable.ps1` | Downloads/verifies official portable zip and builds portable bundle | 6,988 | `efcc33e003333551da030138f7e50dc1521b7dfcddbc02cb38eb90e4b4dacd50` |
| `local/windows/installer/MacroHardTodoSetup.cs` | C# 5 / .NET 4.x WinForms per-user installer (GUI + `/silent`) | 33,965 | `30231033dc90c854b6ef3f8e466b4923c920b7636d176162b3b6044a77ed03ee` |
| `local/windows/installer/build_installer.ps1` | Verifies zip, extracts `macrohard-todo.exe`, compiles setup exe with `csc.exe` | 5,526 | `75b7216388ea780d78b413ff74da6f21350f0f0243655fbe7d1bdf592d4a42ab` |

Build artifacts (`dist/` is ignored by the upstream `.gitignore`; hashes are
for the files produced in this run):

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `dist/portable/MacroHard-Todo-Portable-0.4.2/macrohard-todo.exe` (byte-identical to official zip entry) | 15,579,648 | `9542e74c52a6b9d22ad12cb693371b6d2b22cadf764ee22122e8a98645b2b09b` |
| `dist/portable/MacroHard-Todo-Portable-0.4.2.zip` | 5,252,365 | `f49093a9f3d0d66cc11b4b145e16710a6733d57470ebdc09e01030db5dbd3796` |
| `dist/installer/MacroHard-Todo-Setup.exe` | 15,629,312 | `10a3dd1d6ed47e6e2c1af1f24c3f4bfeb312e2ab39c2ba858efaec2b2f8d2dfc` |

Official release `v0.4.2` assets used as input:

- `MacroHard-Todo_0.4.2_windows_x64_portable.zip` — official SHA-256
  `5f1f57828c05b236233fde16c20e0580c762326958016c267d0106825337435d`
  (matches `SHA256SUMS.txt` and the pinned hash embedded in both build scripts;
  cache `%TEMP%\macrohard-todo\`).
- `MacroHard.Todo_0.4.2_x64-setup.exe` — official SHA-256
  `5b70df41dbc0a941a182d11d0797080b962e55d9297df42de540b3b2c71ec296`
  (pinned hash and `SHA256SUMS.txt` cross-check embedded in scripts; not used
  to build our per-user installer).
- Release URL base:
  `https://github.com/lei-ctyh/MacroHardTodo/releases/download/v0.4.2/`.

## 2. Portable bundle

Reproduce:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File local\windows\portable\build_portable.ps1
```

Measured output summary:

- SHA-256 verified against `SHA256SUMS.txt` and pinned hash:
  `5f1f57828c05b236233fde16c20e0580c762326958016c267d0106825337435d`.
- Folder `dist/portable/MacroHard-Todo-Portable-0.4.2/` contains:
  - `macrohard-todo.exe` (15,579,648 bytes, hash above);
  - `webdav_server.py` (copy of `local/webdav_server.py`);
  - `Iniciar MacroHard Todo.cmd` — starts `pythonw "%~dp0webdav_server.py"
    --env "%~dp0webdav.env" --auto-init` if `pythonw` is on `PATH`, then opens
    `macrohard-todo.exe`; without `pythonw` only opens the app;
  - `LEIA-ME.txt` (PT-BR quick instructions, points to
    `docs/FEATURE-2-CELULAR.md`).
- Zip `dist/portable/MacroHard-Todo-Portable-0.4.2.zip`: 5,252,365 bytes,
  SHA-256 `f49093a9f3d0d66cc11b4b145e16710a6733d57470ebdc09e01030db5dbd3796`.
- Script is idempotent (recreates folder/zip and reuses cached official zip).

Proof on this machine: the zip was extracted to a temporary folder
(`%TEMP%\mht-portable-proof\MacroHard-Todo-Portable-0.4.2\`), its exe was
started, `Get-Process` reported `MainWindowTitle = MacroHard Todo` and the
process path was the extracted portable exe; the window/process was then
closed.

## 3. Local installer

Reproduce:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File local\windows\installer\build_installer.ps1
dist\installer\MacroHard-Todo-Setup.exe /silent
```

Build details:

- Compiles `local/windows/installer/MacroHardTodoSetup.cs` with
  `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe`, `/target:winexe`,
  `/codepage:65001`, references `System.dll`, `System.Windows.Forms.dll`,
  `System.Drawing.dll`, `System.Security.dll`,
  `System.IO.Compression.FileSystem.dll`.
- Embedded resources: `macrohard-todo.exe` (`MHT_EXE`) extracted from the
  verified portable zip and `local/webdav_server.py` (`MHT_DAV`).
- Output: `dist/installer/MacroHard-Todo-Setup.exe` — 15,629,312 bytes,
  SHA-256 `10a3dd1d6ed47e6e2c1af1f24c3f4bfeb312e2ab39c2ba858efaec2b2f8d2dfc`.

Measured silent install (port 8789 correction, `IF-20261222-004`):

- `MacroHard-Todo-Setup.exe /silent` exited with code **0**.
- Install dir `%LOCALAPPDATA%\Programs\MacroHard-Todo-Local\` contained:
  `macrohard-todo.exe` (15,579,648 bytes), `webdav_server.py` (25,655 bytes),
  `webdav.env` (password line not printed; password length 28),
  `sync-data\mht\MacroHardTodo\attachments`, `install.log`,
  `ACESSO-CELULAR.txt`, `LEIA-ME.txt`, `Iniciar MacroHard Todo.cmd`,
  `Iniciar sincronizacao.cmd`.
- Shortcuts created:
  - Desktop `MacroHard Todo.lnk` (resolved via `SpecialFolder.DesktopDirectory`;
    on this machine OneDrive redirects Desktop to the OneDrive Desktop folder);
  - Start Menu `Programs\MacroHard Todo\MacroHard Todo.lnk`;
  - Start Menu `Programs\MacroHard Todo\Acesso pelo celular.txt`;
  - Startup `MacroHard Todo - Sincronizacao.lnk` pointing to `pythonw.exe`
    with `"<install>\webdav_server.py" --env "<install>\webdav.env"`.
- `install.log` recorded detected `pythonw` path, extraction, env creation
  (password not logged), folder creation, shortcuts and install completion.
- On reinstall, `webdav.env` keeps the existing `MHT_WEBDAV_USER`,
  `MHT_WEBDAV_PASS` and `MHT_WEBDAV_ROOT` and only rewrites
  `MHT_WEBDAV_PORT` to the default `8789`; the SHA-256 of the password value
  was identical before and after (password never printed). Fresh installs still
  generate a 28-character password from `RNGCryptoServiceProvider`.
- After starting the server with `pythonw`, the installer probes
  `http://127.0.0.1:<port>/mht/` for up to ~5 s waiting for HTTP `401`. On
  success it logs `server probe: 401`; otherwise it logs
  `AVISO: servidor nao respondeu 401 (porta ocupada?)` (and shows the warning
  in the GUI status) without failing the installation.
- `ACESSO-CELULAR.txt` used the detected Tailscale DNS name when available
  (real hostname is not reproduced in committed docs), otherwise `<url>`.

Proof on this machine: `%LOCALAPPDATA%\Programs\MacroHard-Todo-Local\macrohard-todo.exe`
was started; `Get-Process` reported `MainWindowTitle = MacroHard Todo` and the
installed exe path; window/process was then closed and the `pythonw` WebDAV
server stayed alive on `127.0.0.1:8789`.

## 4. WebDAV service and tests

Unit tests:

```powershell
python local\tests\test_webdav_server.py -v
```

Measured: `Ran 19 tests in 2.186s`, `OK`, final line `PASS 19/19`. Covers 401
(no auth/wrong password), Server header, OPTIONS, PROPFIND 207/404/Depth 0/1,
MKCOL 201/405/409, GET 404, PUT 201/204, strong SHA-256 ETag, 304 with
`If-None-Match`, wrong/right `If-Match` (412/204), new file with `If-Match`
412, binary attachment with NUL bytes, traversal rejection, DELETE
204/404/409, UTF-8 names, auth not logged, 64 MB body limit 413, two-device
sync flow (GET 404 -> MKCOL -> PUT -> GET/If-Match -> 412 retry -> 304) and
`--auto-init` env generation.

E2E against a live service (`local/tests/e2e_installed_service.py --env
<webdav.env> --url <base>`): 28 checks, refuses production `/mht` path,
never prints the password, removes everything it creates.

- On port `8789` against the installed service (`http://127.0.0.1:8789/mht-teste`):
  **PASS 28/28**.
- Through Tailscale Serve HTTPS (`https://<pc>.<tailnet>.ts.net:8445/mht-teste`,
  mapping `:8445 -> http://127.0.0.1:8789`): **PASS 28/28**.

### Port 8789 correction (`IF-20261222-004`) and bind-failure behavior

On the DEV machine the previous default port is held by another long-running
project (`PainelHermes`, PID 23088), which answers `PROPFIND` with `HTTP/1.0
501`; it was not touched. The default WebDAV port was changed to `8789`, which
was free. Measured resolution:

- `curl.exe -s -i -X PROPFIND -H "Depth: 0" http://127.0.0.1:8789/mht/` ->
  `HTTP/1.1 401 Unauthorized`, `WWW-Authenticate: Basic realm="MacroHard Todo"`,
  `Server: MacroHardTodoLocalWebDAV/1.0`.
- Same result through `https://<pc>.<tailnet>.ts.net:8445/mht/`; Tailscale
  Serve shows `:8445 -> http://127.0.0.1:8789` and the other mappings
  (10000/443/8443/8444) are unchanged.
- `e2e_installed_service.py` **PASS 28/28** on both URLs; `/mht-teste` was
  removed afterwards and production `/mht` still contains only the empty
  `MacroHardTodo\attachments` folders.
- On bind failure (`OSError`/`EADDRINUSE`) the server now logs a readable line
  (`bind failed: 127.0.0.1:<port> already in use (EADDRINUSE)`) to
  `MHT_WEBDAV_LOG` (or stderr if unset) and exits with code **3** instead of
  exiting 0 silently. Verified on an occupied test port: `EXIT=3`. Other
  startup errors keep their existing non-zero behavior (`--auto-init` still
  creates missing env/data files).

## 5. Decisions and limits

- Python stdlib only; default bind `127.0.0.1:8789`, wildcard bind refused;
  bind failure exits 3 with a readable log line; optional `MHT_WEBDAV_LOG` file
  and `pythonw.exe` compatibility.
- Installer preserves existing credentials on reinstall, rewrites only the
  default port (`8789`), and probes the started server for HTTP 401 for up to
  ~5 s (warning only, installation does not fail).
- Strong ETag = quoted SHA-256 of file content; 64 MB upload cap; traversal,
  backslash, NUL and colon segments rejected; UTF-8 paths supported.
- Installer is per-user (no admin), C# 5 syntax, no external installer tools,
  unsigned binary (Windows SmartScreen may warn).
- Portable keeps the official exe byte-for-byte and uses `pythonw` from PATH
  when present.
- `webdav.env` is the only credential store; no password/token is written to
  docs or logs. `SOUL.md` was written outside this repository and is not
  committed.
- App data remains in `%APPDATA%\com.macrohardtodo.app\todo-data.json`; sample
  data was used for tests, no real Microsoft To Do tasks were imported.
