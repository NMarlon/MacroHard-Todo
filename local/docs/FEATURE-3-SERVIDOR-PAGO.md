# Feature 3 — WebDAV endpoint on a paid HostGator shared plan

**Status: IMPLEMENTED AND TESTED (IMPLEMENTADO E TESTADO)** in order
`IF-20261222-008` (2026-12-22), after the plan in `IF-20261222-003`. The
endpoint is live at `https://techfinder.dev.br/macrohard-dav/mht` (user
`marlon`; password only in the owner's local `webdav.env`/secrets file, never
in this repository). See section 8 for the execution record and measurements.
The original plan below is kept as history. The local Python server
(`127.0.0.1:8789` / Tailscale) remains the fallback.

## 1. Context and goal

Current state: the PC runs `local/webdav_server.py` on `127.0.0.1:8789` and the
official MacroHard Todo desktop/phone apps sync through Tailscale Serve HTTPS
(`https://<pc>.<tailnet>.ts.net:8445/mht`). The PC must stay on for sync.

Future goal: an HTTPS WebDAV endpoint hosted on the existing HostGator shared
plan (cPanel, Apache/LiteSpeed, PHP 8.x, MySQL/MariaDB, AutoSSL) speaking the
same subset of WebDAV used by the app, so the apps can sync when the PC is off.
The local server remains the fallback.

Proposed base URL: `https://<domain>/macrohard-dav/mht` (the app appends
`/MacroHardTodo/data.json`; keep URL characters simple: lowercase ASCII, `-`,
`/`, no spaces). Example with placeholder domain:
`https://SEUDOMINIO.com/macrohard-dav/mht`.

## 2. Proposed architecture

### Request flow

```text
App (desktop/phone)
  -> https://<domain>/macrohard-dav/mht/...   (AutoSSL HTTPS, HTTP Basic)
  -> .htaccess rewrite in /macrohard-dav/     (preserves Authorization)
  -> dav.php                                  (front controller, all methods)
       -> auth against mht_users (password_hash / hash_equals)
       -> metadata + ETag state in mht_files
       -> file bytes stored outside public_html under data/
       -> MySQL transaction guards If-Match / ETag updates
```

- **PHP front controller**: `dav.php` handles methods exactly as the app
  expects: `OPTIONS` (200/204 with `Allow: OPTIONS, PROPFIND, GET, HEAD, PUT,
  DELETE, MKCOL` and `DAV: 1`), `PROPFIND` (207 multistatus XML, `Depth: 0/1`,
  `getcontentlength`, `getetag`, `resourcetype`; 404 when missing), `MKCOL`
  (201, 405 existing, 409 file in path; creates parent folders), `GET`/`HEAD`
  (200 + `ETag: "<sha256hex>"`, `Cache-Control: no-cache`; 404 absent),
  `PUT` (201 new / 204 existing, strong `ETag`; `If-Match` checks with 412 on
  mismatch or missing target; 64 MB cap → 413), `DELETE` (204 file/empty
  folder, 404 missing, 409 non-empty). `If-None-Match` returns 304 with ETag.
  Query string ignored. UTF-8 names accepted.
- **Authentication**: HTTP Basic on every request; constant-time comparison
  (`hash_equals`) of the supplied password against a `password_hash()` stored
  in `mht_users`. Missing/wrong credentials: `401` +
  `WWW-Authenticate: Basic realm="MacroHard Todo"`. No password in logs.
- **Path safety**: URL-decode once, reject NUL, backslash, `..`, drive/ADS
  colon, and verify `realpath` stays inside the data directory (same rules as
  `local/webdav_server.py`).
- **Storage**: bytes in files outside the web root (e.g.
  `~/macrohard-dav-data/mht/...` or a directory denied by `.htaccess`) plus a
  MySQL mirror/record of metadata and ETag. Files are the source of truth for
  bytes; MySQL makes `If-Match` + metadata updates atomic and gives a
  recoverable index. A reconcile task can rebuild `mht_files` from disk if the
  DB and files diverge.
- **HTTPS**: mandatory; enabled through cPanel AutoSSL. No HTTP endpoint and
  no fallback to plain HTTP. HSTS can be added once verified.
- **Config outside web root**: `config.php` lives one level above
  `public_html` (or in a non-served config directory) with DB credentials,
  data path, upload limit, and a random admin token for `install.php`/
  `backup.php`/`status.php`. `config.php.example` in the release documents the
  keys; real credentials are never committed.

### Database schema (outline, to be created by `install.php`)

```sql
CREATE TABLE mht_users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(64) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  active        TINYINT(1) NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL,
  updated_at    DATETIME NOT NULL,
  UNIQUE KEY uq_mht_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE mht_files (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      INT UNSIGNED NOT NULL,
  rel_path     VARCHAR(1024) NOT NULL,
  is_dir       TINYINT(1) NOT NULL DEFAULT 0,
  size_bytes   BIGINT UNSIGNED NOT NULL DEFAULT 0,
  etag         CHAR(64) NOT NULL DEFAULT '',
  content_type VARCHAR(128) NOT NULL DEFAULT 'application/octet-stream',
  updated_at   DATETIME NOT NULL,
  UNIQUE KEY uq_mht_files_user_path (user_id, rel_path(512)),
  KEY idx_mht_files_parent (user_id, rel_path(255)),
  CONSTRAINT fk_mht_files_user FOREIGN KEY (user_id) REFERENCES mht_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

`etag` stores the SHA-256 hex digest; the HTTP header is the same value in
double quotes. Optional `mht_state (k VARCHAR(64) PRIMARY KEY, v TEXT)` can
hold schema version/install marker and last cleanup timestamps.

### Rewrite and Authorization passthrough

Place `.htaccess` inside `/public_html/macrohard-dav/`:

```apache
RewriteEngine On
# Keep the Authorization header available to PHP on Apache/LiteSpeed.
RewriteCond %{HTTP:Authorization} .
RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]
# Route every sub-path (including /mht/...) to the single front controller.
RewriteCond %{REQUEST_FILENAME} !-f
RewriteRule ^dav\.php$ - [L]
RewriteRule ^ dav.php [QSA,L]
# If PHP-FPM/CGI strips Authorization on this host, uncomment what the host
# supports (CGIPassAuth / SetEnvIf). Verify with a curl PROPFIND before use.
# CGIPassAuth On
```

`dav.php` should read `$_SERVER['HTTP_AUTHORIZATION']`, with fallbacks for
`REDIRECT_HTTP_AUTHORIZATION` and `apache_request_headers()`. Verify on the
real host that `PROPFIND`/`MKCOL`/`PUT`/`DELETE` reach `dav.php` and that
`Authorization` arrives; adjust the `.htaccess` block based on the measured
host behavior. Disable any LiteSpeed/page cache for `/macrohard-dav/`.

### Shared-hosting limits and mitigations

- **Upload size**: `upload_max_filesize`/`post_max_size` often default to 2–32
  MB. `php://input` with `PUT` bypasses `upload_max_filesize` only up to
  `post_max_size`/memory limits. Set/verify at least 64 MB or document the
  effective cap; `dav.php` still enforces 64 MB and returns 413. Read the body
  as a stream to a temp file outside the web root rather than buffering the
  whole file in memory.
- **`mod_security` / WAF**: shared hosts may block non-standard methods
  (`PROPFIND`, `MKCOL`, `PUT`, `DELETE`). Test each method; if blocked
  (`403`/`406`), ask HostGator support to whitelist `/macrohard-dav/` or
  disable ModSecurity rules for that path. The app protocol cannot be changed
  to GET/POST without changing upstream code, so this is a go/no-go gate.
- **PHP execution time / I/O**: attachments are small; set a sane max
  execution time and use locks/transactions. Avoid long backup operations
  inside web requests.
- **Shared MySQL**: keep connections minimal; use prepared statements; one
  transaction per write.
- **AutoSSL**: confirm certificate covers `<domain>` before testing clients;
  redirect HTTP to HTTPS at cPanel `.htaccess` level.
- **Backups**: `backup.php` must be CLI-only or admin-token protected, write
  archives outside `public_html`, and never print credentials.

## 3. Scripts that would be created (not created in this order)

| File (planned, not in repo) | Function | Expected size | Dependencies |
| --- | --- | --- | --- |
| `macrohard-dav/dav.php` | WebDAV front controller: auth, path safety, methods, ETag/If-Match/If-None-Match, attachments, DB metadata | ~20–30 KB (~500–700 lines) | PHP 8.x, PDO MySQL, `hash`, `fileinfo`, `curl` optional |
| `macrohard-dav/install.php` | One-time installer: reads config/form, creates tables, creates initial WebDAV user with `password_hash`, runs self-test, refuses if already installed, instructs/permits deleting itself | ~10–15 KB (~250–350 lines) | PHP 8.x, PDO MySQL, `curl` for self-test |
| `macrohard-dav/config.php.example` | Template for DB host/name/user/pass, data dir, admin token placeholder, limits | ~1–2 KB | none |
| `macrohard-dav/.htaccess` | Rewrite all paths to `dav.php`, pass Authorization, cache/security headers | ~1 KB | Apache/LiteSpeed mod_rewrite |
| `macrohard-dav/backup.php` | CLI/token-protected backup: tar/zip data dir + MySQL dump to `~/macrohard-dav-backups/` with retention | ~5–7 KB (~120–180 lines) | PHP CLI, `zip`/`tar`, `mysqldump` or PDO dump |
| `macrohard-dav/status.php` | Optional read-only JSON health/version/limits check (no secrets) | ~2–4 KB (~60–90 lines) | PHP 8.x |
| `macrohard-dav/README.md` | Install, test commands, troubleshooting, go/no-go checklist | ~5–8 KB | none |
| `macrohard-dav/schema.sql` | SQL schema (same tables as above) used by `install.php`/manual import | ~1–2 KB | MySQL/MariaDB |

Expected total upload package: a small zip (< 100 KB) plus documentation.
No Composer package is required.

## 4. Minimum-click installation (future, after approval)

Prerequisites: active HostGator plan with cPanel access, a domain/subdomain
pointing to the account with AutoSSL active, PHP 8.x selected for the domain,
MySQL database/user capacity, and a backup of current app data.

1. **cPanel → File Manager**: create `public_html/macrohard-dav/` and upload
   the prepared `macrohard-dav.zip`; extract it there. Create
   `macrohard-dav-data/` and `macrohard-dav-config/` outside `public_html`
   (or use paths shown by cPanel's home directory).
2. **cPanel → MySQL Database Wizard**: create database `mht_dav`, user
   `mht_dav`, strong password, grant all privileges; copy host/name/user/pass.
3. Copy `config.php.example` to `macrohard-dav-config/config.php` (or let
   `install.php` create it if the path is writable) and fill in DB credentials,
   data path, and a random admin token.
4. **Browser → `https://<domain>/macrohard-dav/install.php`**: paste DB
   credentials, desired WebDAV username and password; submit. The installer
   creates tables (`schema.sql`), inserts the user, runs a self-test
   (`PROPFIND`, `MKCOL`, `PUT`, `GET`, `If-Match`/412, `DELETE`), and shows
   results. It locks itself after success and warns to delete
   `install.php`/`config.php.example` or remove access.
5. Delete `install.php` (or rename it) as instructed.
6. **App desktop**: Settings → WebDAV Sync → URL
   `https://<domain>/macrohard-dav/mht`, user/password → **Test connection** →
   **Save & Sync**.
7. **App phone**: same URL/user/password → **Test connection** → **Save & Sync**
   (phone needs Internet; no Tailscale required for this endpoint, but keep
   the local Tailscale URL as backup).

Estimated time: **15–25 minutes** after the domain, AutoSSL and MySQL are
ready, plus maintenance overhead. If `mod_security` blocks WebDAV methods,
add **HostGator support response time** (often hours to 1–2 business days) as
a risk buffer.

## 5. Future migration plan (requires new approval — not executed)

Only after approval and after the install self-test passes on the real host:

1. Keep the local server/Tailscale endpoint running as fallback; do not
   delete local data or `webdav.env`.
2. Back up: export a JSON copy of the desktop data (app storage/migration
   guide) and run a HostGator `backup.php` snapshot.
3. Point the desktop app to `https://<domain>/macrohard-dav/mht`, test
   connection, **Save & Sync**; verify task count, lists, completed states and
   attachments.
4. Point the phone to the HostGator URL, test and sync; verify a change made
   on one device appears on the other.
5. Verify rollback at any point: change URL on desktop and phone back to
   `https://<pc>.<tailnet>.ts.net:8445/mht`, start the local
   `webdav_server.py` if needed, run **Test connection** and **Save & Sync**;
   merge is entity-level last-writer-wins, so record timestamps before
   switching and avoid editing on both sides during cutover.

Nothing in this migration section was run in order `IF-20261222-003`.

## 6. Costs

- Uses the HostGator shared plan already contracted by the owner; **no new
  cost** is planned.
- AutoSSL is included; no paid certificate, no extra server, no database add-on
  is required for the outlined design. Any HostGator plan change or support
  upsell would be a separate owner decision.

## 7. Go/no-go checklist

- [x] Owner explicitly approves execution and a domain/subdomain.
- [x] `PROPFIND`, `MKCOL`, `GET`, `HEAD`, `PUT`, `DELETE` all reach `dav.php`
      over HTTPS (no ModSecurity block) and Authorization reaches PHP.
- [ ] 64 MB PUT limit behaves (413 at cap), UTF-8 names and binary attachment
      round-trip pass. (Binary round-trip passed; the 64 MB cap was not
      exercised.)
- [x] ETag/304 and If-Match/412 conflict flow pass over HTTP. (The real app
      sync client was not clicked on desktop or phone yet.)
- [x] Real credentials are only in the server `config.php` (denied by
      `.htaccess`) and the owner's local `webdav.env`; no secret in
      git/logs/docs.
- [x] `install.php` removed/locked. (Backup and rollback were not tested.)

## 8. Execution record (IF-20261222-008, 2026-12-22)

**Deployed package:** `local/macrohard-dav/` in this repository: `dav.php`
(front controller), `install.php` (one-time installer), `config.php.example`,
`schema.sql`, `.htaccess`, `status.php` and `README.md`. No `backup.php` was
deployed in this order.

**Final endpoint:** `https://techfinder.dev.br/macrohard-dav/mht` (HTTP Basic
user `marlon`; password only in the owner's local `webdav.env`/secrets file,
never in this repository). It speaks the same subset as
`local/webdav_server.py`.

### What was installed on HostGator

- Endpoint directory: `public_html/macrohard-dav/` only. Nothing else in
  `public_html` was created, edited or deleted (FTP listing diff: only the new
  `macrohard-dav` entry; 23 entries before, 24 after).
- File bytes: `/home4/marlo470/macrohard-dav-data/` (outside the web root,
  writable by PHP; `/macrohard-dav-data/` over HTTP returns 404).
- Configuration: `public_html/macrohard-dav/config/config.php`, denied by
  `.htaccess` (`Require all denied`) because the FTP account is jailed to
  `public_html`. `GET /macrohard-dav/config/config.php` returns 403.
- MySQL: `mht_users`, `mht_files`, `mht_state` (InnoDB, utf8mb4) in the
  existing Tech Finder database through `TF_DB_*`; no Tech Finder table was
  altered. `TF_FF_DB_*` was not needed.

### Measured results (2026-12-22, America/Fortaleza)

- `install.php` HTTP self-test: **13/13 PASS** (401 without credentials, 401
  realm, MKCOL 201, PUT 201, GET 200 with body match, GET ETag = body SHA-256,
  If-None-Match 304, wrong If-Match 412, correct If-Match 204, DELETE 204).
  `install.php` was deleted afterwards; `status.php` reports `installed: true`,
  `db_connected: true`, `tables_present: true`, `data_dir_writable: true`.
- `python local/tests/e2e_installed_service.py --env <webdav.env> --url
  https://techfinder.dev.br/macrohard-dav/mht-teste`: **PASS 28/28**.
- Manual cycle on `/macrohard-dav/mht-teste/`: anonymous PROPFIND/GET/PUT
  `401`; authenticated PROPFIND `207`; MKCOL `201`; PUT `201`; GET `200` with
  ETag equal to the body SHA-256; If-None-Match `304`; wrong If-Match `412`;
  correct If-Match `204`; binary attachment round-trip byte-identical;
  DELETE `204`; final PROPFIND `404`. `OPTIONS` returned `204` with `Allow`
  and `DAV: 1`; `HEAD` returned `200` with the right `Content-Length` and no
  body.
- Main site intact: `GET https://techfinder.dev.br/` `200`; PROPFIND on `/`,
  `/index.html` and `/api/` `405` (outside the endpoint).

### PC-off proof

The endpoint runs on the HostGator server, not on the PC. Every test above was
an HTTPS request to HostGator; none involves `webdav_server.py`,
`127.0.0.1:8789` or Tailscale. The local server stays configured as fallback.

### Known limitations

- Cloudflare (the domain's proxy) strips the `ETag` response header on
  `201 Created` (PUT of a new file); the Apache/HostGator origin sends it
  (measured directly against the origin IP). `GET` (200), `304` and `204`
  keep it, and `PROPFIND` carries `getetag` in the XML. The sync client falls
  back to the GET validator, so sync still works; the first upload of a new
  file goes without `If-Match`.
- PHP/host limits on shared hosting can cap large PUTs below 64 MB; `dav.php`
  still enforces 64 MB and returns 413 above it.
- The app UI (desktop and phone) was not clicked in this order; only the HTTP
  protocol was tested end to end.
