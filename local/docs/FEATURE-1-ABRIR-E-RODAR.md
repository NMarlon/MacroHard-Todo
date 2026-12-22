# Feature 1 — Open and run: portable bundle, local installer and WebDAV service

Record of the work done for order `IF-20261222-003` on the DEV Windows 11
machine (Python 3.11.9, PowerShell 5.1, .NET Framework 4.x `csc.exe`; no Inno
Setup, NSIS, 7-Zip or dotnet SDK). Upstream application source was not edited.

## 1. Files added and their hashes

Source/script files committed under `local/`:

| Path | Role | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| `local/webdav_server.py` | Stdlib WebDAV server compatible with the app sync flow | 25,547 | `40729ae4a17e9ee463404f8cdcf2503cab442e1c50acf66e98f4d1c1145603b4` |
| `local/tests/test_webdav_server.py` | 19 unittest cases (auth, methods, ETag, 412/304, traversal, UTF-8, binary, two-device sync) | 16,782 | `87af66be19a16d14a0e9afa6bf7f54e02f4a2786dc9a3b4166923622bed55f77` |
| `local/tests/e2e_installed_service.py` | 28-check E2E against a live service via `webdav.env` | 10,457 | `55c1de9f7033fd70aa92198480bda409a2bc8c1366cc529b8c68adcc0a5c6db3` |
| `local/windows/portable/build_portable.ps1` | Downloads/verifies official portable zip and builds portable bundle | 6,988 | `529a36201a1fd52deb4157476daf84150c6cf2479a2a1884c2c7a055a99b269f` |
| `local/windows/installer/MacroHardTodoSetup.cs` | C# 5 / .NET 4.x WinForms per-user installer (GUI + `/silent`) | 29,619 | `20a8221ac04697bacccc044c7a38393043845b7f4bcc48e0aefaed30dce6a0bb` |
| `local/windows/installer/build_installer.ps1` | Verifies zip, extracts `macrohard-todo.exe`, compiles setup exe with `csc.exe` | 5,526 | `75b7216388ea780d78b413ff74da6f21350f0f0243655fbe7d1bdf592d4a42ab` |

Build artifacts (`dist/` is ignored by the upstream `.gitignore`; hashes are
for the files produced in this run):

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `dist/portable/MacroHard-Todo-Portable-0.4.2/macrohard-todo.exe` (byte-identical to official zip entry) | 15,579,648 | `9542e74c52a6b9d22ad12cb693371b6d2b22cadf764ee22122e8a98645b2b09b` |
| `dist/portable/MacroHard-Todo-Portable-0.4.2.zip` | 5,252,335 | `ab9a9cb8bd7a4983ce8e32d1fee9a91b69e3c3fbd6501a706deeec07be600ffa` |
| `dist/installer/MacroHard-Todo-Setup.exe` | 15,627,264 | `3c83e016a8157818224b6fe4386ba727e5eea9c734fd9dfaca1d22618a0ccc90` |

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
- Zip `dist/portable/MacroHard-Todo-Portable-0.4.2.zip`: 5,252,335 bytes,
  SHA-256 `ab9a9cb8bd7a4983ce8e32d1fee9a91b69e3c3fbd6501a706deeec07be600ffa`.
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
- Output: `dist/installer/MacroHard-Todo-Setup.exe` — 15,627,264 bytes,
  SHA-256 `3c83e016a8157818224b6fe4386ba727e5eea9c734fd9dfaca1d22618a0ccc90`.

Measured silent install:

- `MacroHard-Todo-Setup.exe /silent` exited with code **0**.
- Install dir `%LOCALAPPDATA%\Programs\MacroHard-Todo-Local\` contained:
  `macrohard-todo.exe` (15,579,648 bytes), `webdav_server.py` (25,547 bytes),
  `webdav.env` (219 bytes; password line not printed; password length 28),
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
- `webdav.env` is preserved on reinstall; generated password uses 28
  letters/digits from `RNGCryptoServiceProvider`.
- `ACESSO-CELULAR.txt` used the detected Tailscale DNS name when available
  (real hostname is not reproduced in committed docs), otherwise `<url>`.

Proof on this machine: `%LOCALAPPDATA%\Programs\MacroHard-Todo-Local\macrohard-todo.exe`
was started; `Get-Process` reported `MainWindowTitle = MacroHard Todo` and the
installed exe path; window/process was then closed.

## 4. WebDAV service and tests

Unit tests:

```powershell
python local\tests\test_webdav_server.py -v
```

Measured: `Ran 19 tests in 2.181s`, `OK`, final line `PASS 19/19`. Covers 401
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

- Against a temporary server started with the **installed** `webdav.env` on an
  isolated local port (`http://127.0.0.1:8799/mht-teste`): **PASS 28/28**.
- Through a temporary Tailscale Serve HTTPS mapping (isolated test port, mapping
  created for this validation and removed afterwards; `tailscale serve status`
  returned to its original 5 entries): **PASS 28/28**.

### Measured environment limitation (port 8787)

On this DEV machine `127.0.0.1:8787` was already bound before installation by
another long-running project (`PainelHermes`, PID 23088;
`C:\MarlonScripts\5-Painel-Hermes\scripts\painel.py`). It answers `PROPFIND`
with `HTTP/1.0 501`. Because that process is outside this order, it was not
stopped; our server exits 0 silently when its port is taken, so the installed
service did not take over 8787. Consequently the required live checks against
`http://127.0.0.1:8787/mht-teste` and the existing Tailscale mapping
`8445 -> 127.0.0.1:8787` could not be run against this server in this run.
The existing Tailscale mapping was left untouched. This needs a decision (free
port 8787 or choose another port and update `webdav.env` plus `tailscale
serve`) before phone sync on this machine is operational.

## 5. Decisions and limits

- Python stdlib only; default bind `127.0.0.1`, wildcard bind refused; optional
  `MHT_WEBDAV_LOG` file and `pythonw.exe` compatibility.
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
