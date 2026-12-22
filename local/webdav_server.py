#!/usr/bin/env python3
"""Minimal WebDAV server compatible with MacroHard Todo sync.

Python 3.11 standard library only. Intended to run locally (default bind
127.0.0.1) and be exposed to a phone through `tailscale serve` HTTPS.
"""

from __future__ import annotations

import argparse
import base64
import errno
import hashlib
import hmac
import os
import secrets
import string
import sys
import tempfile
import threading
import time
import urllib.parse
import xml.sax.saxutils as saxutils
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SERVER_NAME = "MacroHardTodoLocalWebDAV/1.0"
MAX_BODY = 64 * 1024 * 1024  # 64 MB
ALLOW_HEADER = "OPTIONS, PROPFIND, GET, HEAD, PUT, DELETE, MKCOL"
DAV_REALM = 'Basic realm="MacroHard Todo"'


class RequestLogger:
    """One-line request logger. Never receives credentials or headers."""

    def __init__(self, log_path=None):
        self._path = log_path or os.environ.get("MHT_WEBDAV_LOG")
        self._stderr = sys.stderr if sys.stderr is not None else None
        self._lock = threading.Lock()
        self._file = None
        if self._path:
            try:
                parent = os.path.dirname(os.path.abspath(self._path))
                if parent:
                    os.makedirs(parent, exist_ok=True)
                self._file = open(self._path, "a", encoding="utf-8", errors="replace")
            except OSError:
                self._file = None

    def close(self):
        with self._lock:
            if self._file is not None:
                try:
                    self._file.close()
                except OSError:
                    pass
                self._file = None

    def log(self, line):
        stamp = time.strftime("%Y-%m-%d %H:%M:%S")
        text = "%s %s" % (stamp, line)
        with self._lock:
            if self._file is not None:
                try:
                    self._file.write(text + "\n")
                    self._file.flush()
                except OSError:
                    pass
            elif self._stderr is not None:
                try:
                    self._stderr.write(text + "\n")
                    self._stderr.flush()
                except Exception:
                    pass


def parse_env_file(path):
    values = {}
    with open(path, "r", encoding="utf-8-sig") as handle:
        for raw in handle:
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            if "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
                value = value[1:-1]
            values[key] = value
    return values


def _random_password(length=28):
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


def auto_init_env(env_path):
    """Create webdav.env, data folders and ACESSO-CELULAR.txt if env is missing."""
    env_path = os.path.abspath(env_path)
    env_dir = os.path.dirname(env_path)
    os.makedirs(env_dir, exist_ok=True)
    password = _random_password(28)
    root = os.path.join(env_dir, "sync-data")
    content = (
        "# MacroHard Todo local WebDAV settings\n"
        "MHT_WEBDAV_USER=marlon\n"
        "MHT_WEBDAV_PASS=%s\n"
        "MHT_WEBDAV_PORT=8789\n"
        "MHT_WEBDAV_ROOT=%s\n" % (password, root)
    )
    try:
        fd = os.open(env_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL)
    except FileExistsError:
        return False
    except OSError:
        return False
    with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(content)
    os.makedirs(os.path.join(root, "mht", "MacroHardTodo", "attachments"), exist_ok=True)
    access_path = os.path.join(env_dir, "ACESSO-CELULAR.txt")
    access_text = (
        "MacroHard Todo - Acesso pelo celular\r\n"
        "\r\n"
        "1. Este computador inicia o servidor WebDAV local na porta 8789,\r\n"
        "   escutando somente em 127.0.0.1.\r\n"
        "2. Instale o Tailscale no PC e no celular e entre na mesma tailnet.\r\n"
        "3. No PC, publique o servidor com:\r\n"
        "   tailscale serve --bg --https=8445 http://127.0.0.1:8789\r\n"
        "4. No celular, abra o MacroHard Todo > Configuracoes > WebDAV Sync.\r\n"
        "   URL: https://SEU-PC.SEUTAILNET.ts.net:8445/mht\r\n"
        "   Usuario: marlon\r\n"
        "   Senha: veja a linha MHT_WEBDAV_PASS no arquivo webdav.env ao lado deste arquivo.\r\n"
        "5. Toque em Test connection e depois em Save & Sync.\r\n"
        "\r\n"
        "Nao compartilhe o webdav.env: ele contem a senha.\r\n"
    )
    try:
        with open(access_path, "w", encoding="utf-8", newline="") as handle:
            handle.write(access_text)
    except OSError:
        pass
    return True


def _etag_bytes(data):
    return '"' + hashlib.sha256(data).hexdigest() + '"'


def _dir_etag(path):
    digest = hashlib.sha256()
    try:
        entries = sorted(os.listdir(path))
    except OSError:
        entries = []
    for name in entries:
        child = os.path.join(path, name)
        try:
            stat = os.stat(child)
            kind = "d" if os.path.isdir(child) else "f"
            digest.update(("%s\0%s\0%s\0%s\n" % (name, kind, stat.st_size, stat.st_mtime_ns)).encode("utf-8", "replace"))
        except OSError:
            continue
    return '"' + digest.hexdigest() + '"'


def _etag_for_path(path):
    if os.path.isdir(path):
        return _dir_etag(path)
    with open(path, "rb") as handle:
        return _etag_bytes(handle.read())


def _etag_matches(header_value, current_etag):
    if header_value is None:
        return False
    value = header_value.strip()
    if not value:
        return False
    current = current_etag
    if current.startswith("W/") or current.startswith("w/"):
        current = current[2:].strip()
    for token in [part.strip() for part in value.split(",")]:
        if token == "*":
            return True
        if token.startswith("W/") or token.startswith("w/"):
            token = token[2:].strip()
        if token == current:
            return True
    return False


def _if_match_ok(header_value, exists, current_etag):
    if header_value is None:
        return True
    value = header_value.strip()
    if value == "":
        return True
    for token in [part.strip() for part in value.split(",")]:
        if token == "*":
            if exists:
                return True
            continue
        # Weak tags never satisfy strong comparison for If-Match.
        if token.startswith("W/") or token.startswith("w/"):
            continue
        if exists and token == current_etag:
            return True
    return False


class WebDAVServer(ThreadingHTTPServer):
    allow_reuse_address = False
    daemon_threads = True

    def __init__(self, server_address, handler_class, root, username, password, logger):
        self.root = os.path.abspath(root)
        self.username = username
        self.password = password
        self.logger = logger
        self.path_lock = threading.RLock()
        super().__init__(server_address, handler_class)


class WebDAVHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = SERVER_NAME
    sys_version = ""

    def version_string(self):
        return SERVER_NAME

    def log_request(self, code="-", size="-"):
        try:
            code_value = int(getattr(code, "value", code))
        except Exception:
            code_value = 0
        path = self.path.split("?", 1)[0].split("#", 1)[0]
        self.logger.log("%s %s %s" % (self.command or "-", path, code_value))

    def log_error(self, fmt, *args):
        # Do not include request headers; they may carry Authorization.
        self.logger.log("ERROR %s %s" % (self.command or "-", self.path.split("?", 1)[0]))

    def log_message(self, fmt, *args):
        self.logger.log("MSG %s %s" % (self.command or "-", fmt % args))

    @property
    def logger(self):
        return self.server.logger

    def _send(self, status, body=b"", headers=None, content_type=None, close=False):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(status)
        if content_type:
            self.send_header("Content-Type", content_type)
        if headers:
            for key, value in headers.items():
                self.send_header(key, value)
        if status not in (204, 304):
            self.send_header("Content-Length", str(len(body)))
        if close:
            self.send_header("Connection", "close")
            self.close_connection = True
        self.end_headers()
        if self.command != "HEAD" and status not in (204, 304) and body:
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError, OSError):
                pass

    def _plain_error(self, status, message, close=False, headers=None):
        self._send(
            status,
            (message + "\n").encode("utf-8"),
            headers=headers,
            content_type="text/plain; charset=utf-8",
            close=close,
        )

    def _read_request_body(self):
        te = (self.headers.get("Transfer-Encoding") or "").lower()
        if "chunked" in te:
            return None, 411
        raw_len = self.headers.get("Content-Length")
        if raw_len is None:
            length = 0
        else:
            try:
                length = int(raw_len.strip())
            except (TypeError, ValueError):
                return None, 400
            if length < 0:
                return None, 400
            if length > MAX_BODY:
                return None, 413
        if not length:
            return b"", None
        data = self.rfile.read(length)
        if data is None or len(data) != length:
            return None, 400
        return data, None

    def _discard_small_body(self):
        raw_len = self.headers.get("Content-Length")
        if not raw_len:
            return True
        try:
            length = int(raw_len.strip())
        except (TypeError, ValueError):
            return False
        if length < 0 or length > MAX_BODY:
            return False
        remaining = length
        while remaining > 0:
            chunk = self.rfile.read(min(65536, remaining))
            if not chunk:
                break
            remaining -= len(chunk)
        return remaining == 0

    def _authorized(self):
        header = self.headers.get("Authorization") or ""
        if len(header) < 6 or header[:6].lower() != "basic ":
            return False
        try:
            decoded = base64.b64decode(header[6:].strip(), validate=True).decode("utf-8")
        except Exception:
            return False
        if ":" not in decoded:
            return False
        user, password = decoded.split(":", 1)
        user_ok = hmac.compare_digest(
            user.encode("utf-8"), self.server.username.encode("utf-8")
        )
        pass_ok = hmac.compare_digest(
            password.encode("utf-8"), self.server.password.encode("utf-8")
        )
        return user_ok and pass_ok

    def _handle(self, action):
        try:
            if not self._authorized():
                drained = self._discard_small_body()
                self._send(
                    401,
                    b"Authentication required\n",
                    headers={"WWW-Authenticate": DAV_REALM},
                    content_type="text/plain; charset=utf-8",
                    close=not drained,
                )
                return
            action()
        except Exception as exc:
            self.logger.log("ERROR %s %s" % (self.command or "-", type(exc).__name__))
            try:
                self._plain_error(500, "Internal server error", close=True)
            except Exception:
                pass

    def _resolve(self):
        raw_path = self.path.split("?", 1)[0].split("#", 1)[0]
        if not raw_path.startswith("/"):
            self._plain_error(400, "Bad request")
            return None
        try:
            decoded = urllib.parse.unquote(raw_path, encoding="utf-8", errors="strict")
        except (UnicodeDecodeError, ValueError):
            self._plain_error(400, "Bad request")
            return None
        if "\x00" in decoded or "\\" in decoded:
            self._plain_error(403, "Forbidden")
            return None
        segments = []
        for segment in decoded.split("/"):
            if segment == "" or segment == ".":
                continue
            if segment == "..":
                self._plain_error(403, "Forbidden")
                return None
            if ":" in segment:
                self._plain_error(400, "Bad request")
                return None
            segments.append(segment)
        root = self.server.root
        target = os.path.abspath(os.path.join(root, *segments)) if segments else root
        try:
            base_norm = os.path.normcase(root)
            target_norm = os.path.normcase(target)
            if os.path.commonpath([base_norm, target_norm]) != base_norm:
                self._plain_error(403, "Forbidden")
                return None
        except ValueError:
            self._plain_error(403, "Forbidden")
            return None
        rel_url = "/" + "/".join(segments)
        return target, segments, rel_url

    def _href(self, rel_url, is_dir):
        quoted = urllib.parse.quote(rel_url, safe="/")
        if is_dir and not quoted.endswith("/"):
            quoted += "/"
        return quoted

    def do_OPTIONS(self):
        def action():
            self._discard_small_body()
            self._send(
                204,
                b"",
                headers={"Allow": ALLOW_HEADER, "DAV": "1"},
            )
        self._handle(action)

    def do_GET(self):
        self._handle(self._get)

    def do_HEAD(self):
        self._handle(self._get)

    def _get(self):
        resolved = self._resolve()
        if resolved is None:
            return
        target, _segments, _rel_url = resolved
        if not os.path.exists(target):
            self._plain_error(404, "Not found")
            return
        if os.path.isdir(target):
            self._plain_error(405, "Method not allowed", headers={"Allow": ALLOW_HEADER})
            return
        try:
            with open(target, "rb") as handle:
                data = handle.read()
        except FileNotFoundError:
            self._plain_error(404, "Not found")
            return
        except OSError:
            self._plain_error(500, "Internal server error")
            return
        etag = _etag_bytes(data)
        headers = {"ETag": etag, "Cache-Control": "no-cache"}
        if_none = self.headers.get("If-None-Match")
        if if_none is not None and _etag_matches(if_none, etag):
            self._send(304, b"", headers={"ETag": etag, "Cache-Control": "no-cache"})
            return
        content_type = (
            "application/json; charset=utf-8"
            if target.lower().endswith(".json")
            else "application/octet-stream"
        )
        self._send(200, data, headers=headers, content_type=content_type)

    def do_PUT(self):
        self._handle(self._put)

    def _put(self):
        resolved = self._resolve()
        if resolved is None:
            return
        target, _segments, _rel_url = resolved
        data, error = self._read_request_body()
        if error is not None:
            self._plain_error(error, "Invalid request body", close=True)
            return
        with self.server.path_lock:
            exists = os.path.exists(target)
            if exists and os.path.isdir(target):
                self._plain_error(409, "Target is a directory")
                return
            current_etag = None
            exists_file = exists and os.path.isfile(target)
            if exists_file:
                try:
                    current_etag = _etag_for_path(target)
                except OSError:
                    self._plain_error(500, "Internal server error")
                    return
            if not _if_match_ok(self.headers.get("If-Match"), exists_file, current_etag):
                self._plain_error(412, "Precondition Failed")
                return
            parent = os.path.dirname(target)
            if parent:
                try:
                    os.makedirs(parent, exist_ok=True)
                except OSError:
                    self._plain_error(409, "Conflict in parent path")
                    return
            temp_path = None
            try:
                fd, temp_path = tempfile.mkstemp(prefix=".mht-", dir=parent or self.server.root)
                with os.fdopen(fd, "wb") as handle:
                    handle.write(data)
                    handle.flush()
                    os.fsync(handle.fileno())
                os.replace(temp_path, target)
                temp_path = None
            except OSError:
                self._plain_error(409, "Could not write file")
                return
            finally:
                if temp_path is not None:
                    try:
                        os.unlink(temp_path)
                    except OSError:
                        pass
            new_etag = _etag_bytes(data)
            self._send(
                204 if exists_file else 201,
                b"",
                headers={"ETag": new_etag},
            )

    def do_MKCOL(self):
        self._handle(self._mkcol)

    def _mkcol(self):
        resolved = self._resolve()
        if resolved is None:
            return
        target, _segments, _rel_url = resolved
        self._discard_small_body()
        with self.server.path_lock:
            if os.path.exists(target):
                self._plain_error(405, "Method not allowed", headers={"Allow": ALLOW_HEADER})
                return
            try:
                os.makedirs(target, exist_ok=True)
            except OSError:
                self._plain_error(409, "Conflict in path")
                return
            self._send(201, b"")

    def do_DELETE(self):
        self._handle(self._delete)

    def _delete(self):
        resolved = self._resolve()
        if resolved is None:
            return
        target, _segments, _rel_url = resolved
        self._discard_small_body()
        if os.path.normcase(os.path.abspath(target)) == os.path.normcase(self.server.root):
            self._plain_error(403, "Forbidden")
            return
        with self.server.path_lock:
            if not os.path.lexists(target):
                self._plain_error(404, "Not found")
                return
            try:
                if os.path.isdir(target) and not os.path.islink(target):
                    if os.listdir(target):
                        self._plain_error(409, "Directory not empty")
                        return
                    os.rmdir(target)
                else:
                    os.remove(target)
            except OSError:
                self._plain_error(409, "Could not delete target")
                return
            self._send(204, b"")

    def do_PROPFIND(self):
        self._handle(self._propfind)

    def _propfind(self):
        resolved = self._resolve()
        if resolved is None:
            return
        target, _segments, rel_url = resolved
        _body, error = self._read_request_body()
        if error is not None:
            self._plain_error(error, "Invalid request body", close=True)
            return
        if not os.path.exists(target):
            self._plain_error(404, "Not found")
            return
        depth = (self.headers.get("Depth") or "1").strip().lower()
        include_children = depth != "0" and os.path.isdir(target)
        entries = []
        entries.append((self._href(rel_url, os.path.isdir(target)), target))
        if include_children:
            try:
                names = sorted(os.listdir(target))
            except OSError:
                names = []
            base = rel_url.rstrip("/")
            for name in names:
                child_path = os.path.join(target, name)
                child_rel = base + "/" + name
                entries.append((self._href(child_rel, os.path.isdir(child_path)), child_path))
        parts = [
            '<?xml version="1.0" encoding="utf-8"?>',
            '<D:multistatus xmlns:D="DAV:">',
        ]
        for href, path in entries:
            is_dir = os.path.isdir(path)
            if is_dir:
                resourcetype = "<D:collection/>"
                try:
                    length = 0
                    etag = _dir_etag(path)
                except OSError:
                    continue
            else:
                resourcetype = ""
                try:
                    with open(path, "rb") as handle:
                        file_bytes = handle.read()
                except OSError:
                    continue
                length = len(file_bytes)
                etag = _etag_bytes(file_bytes)
            parts.append(
                "<D:response>"
                "<D:href>%s</D:href>"
                "<D:propstat><D:prop>"
                "<D:resourcetype>%s</D:resourcetype>"
                "<D:getcontentlength>%d</D:getcontentlength>"
                "<D:getetag>%s</D:getetag>"
                "</D:prop><D:status>HTTP/1.1 200 OK</D:status>"
                "</D:propstat></D:response>"
                % (
                    saxutils.escape(href),
                    resourcetype,
                    length,
                    saxutils.escape(etag),
                )
            )
        parts.append("</D:multistatus>")
        xml_body = "".join(parts).encode("utf-8")
        self._send(
            207,
            xml_body,
            headers={"DAV": "1"},
            content_type="application/xml; charset=utf-8",
        )


def create_server(host, port, root, username, password, logger=None):
    if logger is None:
        logger = RequestLogger()
    return WebDAVServer((host, port), WebDAVHandler, root, username, password, logger)


def _parse_args(argv):
    parser = argparse.ArgumentParser(description="MacroHard Todo local WebDAV server")
    parser.add_argument("--env", help="KEY=VALUE settings file (webdav.env)")
    parser.add_argument("--auto-init", action="store_true", help="Create env/data files if env is missing")
    parser.add_argument("--root", help="Data root directory override")
    parser.add_argument("--port", type=int, help="Port override")
    parser.add_argument("--user", help="Basic auth user override")
    parser.add_argument("--pass", dest="password", help="Basic auth password override")
    parser.add_argument("--host", help="Bind address override (default 127.0.0.1)")
    return parser.parse_args(argv)


def main(argv=None):
    args = _parse_args(argv)
    logger = RequestLogger()
    env_path = os.path.abspath(args.env) if args.env else None
    if env_path and not os.path.exists(env_path):
        if args.auto_init:
            try:
                auto_init_env(env_path)
            except Exception as exc:
                logger.log("auto-init failed: %s" % type(exc).__name__)
                return 1
        else:
            logger.log("env file not found")
            return 1
    env_values = {}
    if env_path:
        try:
            env_values = parse_env_file(env_path)
        except OSError:
            logger.log("failed to read env file")
            return 1
    username = args.user if args.user is not None else env_values.get("MHT_WEBDAV_USER", "")
    password = args.password if args.password is not None else env_values.get("MHT_WEBDAV_PASS", "")
    if not username or not password:
        logger.log("missing credentials")
        return 1
    port_raw = args.port if args.port is not None else env_values.get("MHT_WEBDAV_PORT", "8789")
    try:
        port = int(str(port_raw).strip())
    except (TypeError, ValueError):
        logger.log("invalid port")
        return 1
    if port < 1 or port > 65535:
        logger.log("invalid port")
        return 1
    if args.root is not None:
        root = args.root
    elif env_values.get("MHT_WEBDAV_ROOT"):
        root = env_values["MHT_WEBDAV_ROOT"]
    elif env_path:
        root = os.path.join(os.path.dirname(env_path), "sync-data")
    else:
        root = os.path.join(os.getcwd(), "sync-data")
    root = os.path.abspath(root)
    try:
        os.makedirs(root, exist_ok=True)
    except OSError:
        logger.log("failed to create data root")
        return 1
    host = args.host if args.host is not None else "127.0.0.1"
    if host in ("", "0.0.0.0", "::", "[::]"):
        logger.log("refusing wildcard bind address")
        return 1
    try:
        server = create_server(host, port, root, username, password, logger)
    except OSError as exc:
        in_use = getattr(exc, "errno", None) in (errno.EADDRINUSE, 10048) or getattr(exc, "winerror", None) == 10048
        if in_use:
            logger.log("bind failed: %s:%d already in use (EADDRINUSE)" % (host, port))
        else:
            logger.log("bind failed on %s:%d: %s" % (host, port, type(exc).__name__))
        return 3
    logger.log("listening on %s:%d" % (host, port))
    try:
        server.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
