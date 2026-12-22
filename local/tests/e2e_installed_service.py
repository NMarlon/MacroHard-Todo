#!/usr/bin/env python3
"""End-to-end checks against a running MacroHard Todo WebDAV service.

Usage:
  python local/tests/e2e_installed_service.py --env <webdav.env> --url <base-url>

Never prints the password. Refuses to use the production /mht path.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import http.client
import json
import os
import re
import ssl
import sys
import urllib.parse


def parse_env_file(path):
    values = {}
    with open(path, "r", encoding="utf-8-sig") as handle:
        for raw in handle:
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
                value = value[1:-1]
            values[key] = value
    return values


class CheckFailure(Exception):
    pass


class Checks:
    def __init__(self):
        self.total = 0
        self.passed = 0

    def check(self, name, condition, detail=""):
        self.total += 1
        if condition:
            self.passed += 1
            print("ok %d - %s" % (self.total, name))
        else:
            text = "FAIL %d - %s" % (self.total, name)
            if detail:
                text += " (%s)" % detail
            print(text)
            raise CheckFailure(name)


class Client:
    def __init__(self, base_url, auth_header):
        parts = urllib.parse.urlsplit(base_url)
        if parts.scheme not in ("http", "https"):
            raise ValueError("URL must use http or https")
        if not parts.hostname:
            raise ValueError("URL has no hostname")
        self.scheme = parts.scheme
        self.host = parts.hostname
        self.port = parts.port or (443 if parts.scheme == "https" else 80)
        self.base_path = parts.path.rstrip("/")
        self.auth = auth_header
        self.ssl_context = ssl.create_default_context() if parts.scheme == "https" else None

    def _connection(self):
        if self.scheme == "https":
            return http.client.HTTPSConnection(self.host, self.port, timeout=20, context=self.ssl_context)
        return http.client.HTTPConnection(self.host, self.port, timeout=20)

    def request(self, method, rel_path, body=None, headers=None, use_auth=True):
        path = self.base_path + rel_path
        hdrs = dict(headers or {})
        if use_auth:
            hdrs["Authorization"] = self.auth
        if isinstance(body, str):
            body = body.encode("utf-8")
        conn = self._connection()
        try:
            conn.request(method, path, body=body, headers=hdrs)
            resp = conn.getresponse()
            data = resp.read()
            resp_headers = {}
            for key, value in resp.getheaders():
                resp_headers[key.lower()] = value
            return resp.status, resp_headers, data
        finally:
            conn.close()


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--env", required=True, help="Path to webdav.env")
    parser.add_argument("--url", required=True, help="Base URL, e.g. http://127.0.0.1:8789/mht-teste")
    args = parser.parse_args(argv)

    env_path = os.path.abspath(args.env)
    if not os.path.isfile(env_path):
        print("ERROR: env file not found: %s" % env_path)
        return 2
    values = parse_env_file(env_path)
    user = values.get("MHT_WEBDAV_USER", "")
    password = values.get("MHT_WEBDAV_PASS", "")
    if not user or not password:
        print("ERROR: MHT_WEBDAV_USER/MHT_WEBDAV_PASS missing in env file")
        return 2

    parts = urllib.parse.urlsplit(args.url.rstrip("/"))
    base_path = parts.path.rstrip("/")
    if base_path in ("", "/", "/mht") or base_path.startswith("/mht/"):
        print("ERROR: refusing to run tests against production path '%s'; use a test path like /mht-teste" % base_path)
        return 2

    token = base64.b64encode(("%s:%s" % (user, password)).encode("utf-8")).decode("ascii")
    auth_header = "Basic " + token
    client = Client(args.url.rstrip("/"), auth_header)
    checks = Checks()
    sample_v1 = json.dumps(
        {
            "lists": [{"id": "e2e-list", "name": "E2E test"}],
            "tasks": [{"id": "e2e-task", "title": "sample task"}],
        },
        ensure_ascii=False,
    )
    sample_v2 = json.dumps(
        {
            "lists": [{"id": "e2e-list", "name": "E2E test"}],
            "tasks": [
                {"id": "e2e-task", "title": "sample task"},
                {"id": "e2e-task-2", "title": "second task"},
            ],
        },
        ensure_ascii=False,
    )
    binary_blob = bytes([0, 1, 2, 255, 0, 65, 66, 67, 10, 13, 0]) + b"binary-e2e\x00payload"

    data_rel = "/MacroHardTodo/data.json"
    attach_rel = "/MacroHardTodo/attachments/e2e-test.bin"
    created = []

    try:
        # Unauthenticated requests must be rejected.
        status, headers, _ = client.request(
            "PROPFIND", "/", headers={"Depth": "0"}, use_auth=False
        )
        checks.check("PROPFIND without auth returns 401", status == 401, "got %s" % status)
        checks.check(
            "401 includes Basic realm",
            'Basic realm="MacroHard Todo"' in headers.get("www-authenticate", ""),
            headers.get("www-authenticate", ""),
        )

        # Create test tree.
        status, headers, _ = client.request("MKCOL", "")
        checks.check("MKCOL test base returns 201", status == 201, "got %s" % status)
        created.append("")
        status, _, _ = client.request("MKCOL", "/MacroHardTodo")
        checks.check("MKCOL MacroHardTodo returns 201", status == 201, "got %s" % status)
        created.append("/MacroHardTodo")
        status, _, _ = client.request("MKCOL", "/MacroHardTodo/attachments")
        checks.check("MKCOL attachments returns 201", status == 201, "got %s" % status)
        created.append("/MacroHardTodo/attachments")

        # PUT sample data.json.
        status, headers, _ = client.request("PUT", data_rel, body=sample_v1, headers={"Content-Type": "application/json"})
        checks.check("PUT data.json returns 201", status == 201, "got %s" % status)
        etag1 = headers.get("etag", "")
        if etag1:
            checks.check("PUT returns strong ETag", bool(re.match(r'^"[0-9a-f]{64}"$', etag1)), etag1)
        else:
            # Some reverse proxies drop ETag on 201; the GET validator is the
            # one the sync client actually uses for If-Match.
            _, get_headers, _ = client.request("GET", data_rel)
            etag1 = get_headers.get("etag", "")
            checks.check("GET exposes strong ETag (PUT ETag hidden by proxy)",
                         bool(re.match(r'^"[0-9a-f]{64}"$', etag1)), etag1)
        created.append(data_rel)

        # GET and ETag.
        status, headers, body = client.request("GET", data_rel, headers={"Accept-Encoding": "identity"})
        checks.check("GET data.json returns 200", status == 200, "got %s" % status)
        checks.check("GET body matches uploaded JSON", body.decode("utf-8") == sample_v1)
        checks.check("GET ETag matches PUT ETag", headers.get("etag", "") == etag1, headers.get("etag", ""))
        server_header = headers.get("server", "")
        if client.host in ("127.0.0.1", "localhost", "::1"):
            checks.check("Server header is local WebDAV",
                         server_header == "MacroHardTodoLocalWebDAV/1.0", server_header)
        else:
            checks.check("Server header present on remote endpoint", bool(server_header), server_header)

        # Conditional GET -> 304.
        status, headers, body = client.request("GET", data_rel, headers={"If-None-Match": etag1})
        checks.check("GET If-None-Match returns 304", status == 304, "got %s" % status)
        checks.check("304 has empty body and ETag", body == b"" and headers.get("etag", "") == etag1)

        # Wrong If-Match -> 412 and file unchanged.
        status, _, _ = client.request(
            "PUT", data_rel, body=sample_v2, headers={"If-Match": '"' + ("0" * 64) + '"'}
        )
        checks.check("PUT with wrong If-Match returns 412", status == 412, "got %s" % status)
        status, _, body = client.request("GET", data_rel)
        checks.check("data.json unchanged after 412", status == 200 and body.decode("utf-8") == sample_v1)

        # Correct If-Match -> success and new ETag.
        status, headers, _ = client.request("PUT", data_rel, body=sample_v2, headers={"If-Match": etag1})
        checks.check("PUT with correct If-Match succeeds", status == 204, "got %s" % status)
        etag2 = headers.get("etag", "")
        checks.check("ETag changes after update", bool(etag2) and etag2 != etag1, "%s -> %s" % (etag1, etag2))
        status, headers, body = client.request("GET", data_rel)
        checks.check("GET returns updated JSON and ETag",
                     status == 200 and body.decode("utf-8") == sample_v2 and headers.get("etag", "") == etag2)

        # Binary attachment round trip.
        status, headers, _ = client.request("PUT", attach_rel, body=binary_blob)
        checks.check("PUT binary attachment returns 201", status == 201, "got %s" % status)
        created.append(attach_rel)
        status, headers, body = client.request("GET", attach_rel)
        checks.check("GET binary attachment returns exact bytes", status == 200 and body == binary_blob,
                     "status %s len %d" % (status, len(body)))
        checks.check("attachment ETag matches sha256",
                     headers.get("etag", "") == '"' + hashlib.sha256(binary_blob).hexdigest() + '"')

        # Cleanup in reverse order.
        for rel in [attach_rel, data_rel, "/MacroHardTodo/attachments", "/MacroHardTodo", ""]:
            status, _, _ = client.request("DELETE", rel)
            checks.check("DELETE %s returns 204" % (rel or "<base>"), status == 204, "got %s" % status)
            if rel in created:
                created.remove(rel)

        # Verify nothing left.
        status, _, _ = client.request("GET", data_rel)
        checks.check("GET data.json after cleanup returns 404", status == 404, "got %s" % status)
        status, _, _ = client.request("PROPFIND", "", headers={"Depth": "0"})
        checks.check("PROPFIND base after cleanup returns 404", status == 404, "got %s" % status)
    except CheckFailure:
        pass
    except Exception as exc:
        checks.total += 1
        print("FAIL - unexpected %s: %s" % (type(exc).__name__, exc))
    finally:
        # Best-effort cleanup if the run failed midway.
        for rel in reversed(list(created)):
            try:
                client.request("DELETE", rel)
            except Exception:
                pass
    if checks.total > 0 and checks.passed == checks.total:
        print("PASS %d/%d" % (checks.passed, checks.total))
        return 0
    print("FAIL %d/%d" % (checks.passed, checks.total))
    return 1


if __name__ == "__main__":
    sys.exit(main())
