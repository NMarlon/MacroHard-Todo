# macrohard-dav

WebDAV endpoint for MacroHard Todo on shared PHP hosting (built for the
HostGator plan, works on any Apache/LiteSpeed + PHP 8 + MySQL host). It speaks
the same subset as `local/webdav_server.py`: `OPTIONS`, `PROPFIND` (Depth 0/1),
`MKCOL`, `GET`/`HEAD`, `PUT`, `DELETE`, HTTP Basic auth, strong SHA-256 ETags,
`If-Match`/`If-None-Match`, 64 MB PUT cap.

The local Python server (default `127.0.0.1:8789`, optionally through
Tailscale Serve) remains the fallback.

## Files

| File | Purpose |
| --- | --- |
| `dav.php` | Front controller: auth, path safety, WebDAV methods, ETag/If-Match, file storage, MySQL metadata. |
| `install.php` | One-time token-protected installer (HTTP): creates `mht_*` tables, the WebDAV user with `password_hash()`, the data directory, and runs an HTTP self-test. Delete it after `INSTALL OK`. |
| `config.php.example` | Template for `config/config.php` (never commit the real file). |
| `schema.sql` | `mht_users`, `mht_files`, `mht_state` (InnoDB, utf8mb4). |
| `.htaccess` | Rewrites all non-file paths to `dav.php`, passes `Authorization`, denies `config/`, `data/`, `*.sql`, `*.md`, `*.env`, disables cache/compression. |
| `status.php` | Read-only JSON health check (booleans/versions only, no secrets). |

## Install (no SSH required)

1. Upload this directory to `public_html/macrohard-dav/` (FTP/SFTP or cPanel
   File Manager). Create `macrohard-dav/config/` and upload a `config.php`
   based on `config.php.example` with the MySQL host/name/user/password, the
   data directory and a random `install_token`.
2. Put `data/` **outside** `public_html` when the host allows PHP to write
   there (recommended). Otherwise create `public_html/macrohard-dav/data/`
   with a `.htaccess` containing `Require all denied`.
3. `config/` and `data/` must be protected by `.htaccess`:
   ```apache
   <IfModule mod_authz_core.c>
       Require all denied
   </IfModule>
   <IfModule !mod_authz_core.c>
       Order deny,allow
       Deny from all
   </IfModule>
   ```
4. Open `https://<domain>/macrohard-dav/install.php` (or POST with curl) with
   fields `token`, `user`, `password` (password >= 16 chars). Read the
   self-test output; when it prints `INSTALL OK`, **delete `install.php`**.
5. Check `https://<domain>/macrohard-dav/status.php` (JSON; no secrets).

Example (never put the real password in shell history on a shared machine):

```bash
curl -sS -X POST https://<domain>/macrohard-dav/install.php \
  --data-urlencode "token=$INSTALL_TOKEN" \
  --data-urlencode "user=marlon" \
  --data-urlencode "password=$WEBDAV_PASSWORD"
```

## Test

```bash
# 401 + WWW-Authenticate
curl -i -X PROPFIND -H "Depth: 0" https://<domain>/macrohard-dav/mht/

# authenticated listing
curl -i -u marlon:****** -X PROPFIND -H "Depth: 0" https://<domain>/macrohard-dav/mht/

# full cycle against a test path (never production /mht)
python local/tests/e2e_installed_service.py --env <webdav.env> \
  --url https://<domain>/macrohard-dav/mht-teste
```

In the app: **Settings -> WebDAV Sync** -> URL
`https://<domain>/macrohard-dav/mht`, user and password -> **Test connection**
-> **Save & Sync**.

## Troubleshooting

- `401` even with credentials: the host strips `Authorization`. Keep the
  rewrite `E=HTTP_AUTHORIZATION` rule, try `CGIPassAuth On`, or
  `SetEnvIf Authorization "(.*)" HTTP_AUTHORIZATION=$1`.
- `403`/`406`/`405` on `PROPFIND`/`PUT`/`MKCOL`/`DELETE`: `mod_security` or a
  WAF is blocking the method. Ask the host to whitelist the endpoint path.
- `413`: effective PHP/host limit below 64 MB. The endpoint still enforces
  64 MB itself.
- `500` after install: check `error_log`; `config/config.php` must exist and
  the MySQL user must be able to create tables in that database.

## Notes

- No secret is stored in this directory in git; `config/config.php` is
  generated on the server and denied by `.htaccess`.
- File bytes are the source of truth; MySQL stores metadata/ETags and a lock
  row used to serialize writes for atomic `If-Match`.
- The endpoint never logs passwords or `Authorization` headers.
