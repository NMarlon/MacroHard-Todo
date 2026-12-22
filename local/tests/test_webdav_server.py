#!/usr/bin/env python3
"""Unit tests for local/webdav_server.py (Python 3.11 stdlib unittest)."""

from __future__ import annotations

import base64
import hashlib
import http.client
import os
import re
import shutil
import sys
import tempfile
import threading
import unittest
import urllib.parse

LOCAL_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if LOCAL_DIR not in sys.path:
    sys.path.insert(0, LOCAL_DIR)

import webdav_server as wd  # noqa: E402

TEST_USER = "tester"
TEST_PASS = "s3cret-pw"
AUTH = "Basic " + base64.b64encode(("%s:%s" % (TEST_USER, TEST_PASS)).encode("utf-8")).decode("ascii")


class WebDAVServerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = os.path.join(self.tmp.name, "root")
        os.makedirs(self.root)
        self.log_path = os.path.join(self.tmp.name, "server.log")
        self.logger = wd.RequestLogger(log_path=self.log_path)
        self.server = wd.create_server("127.0.0.1", 0, self.root, TEST_USER, TEST_PASS, self.logger)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(
            target=self.server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True
        )
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)
        self.logger.close()
        self.tmp.cleanup()

    def req(self, method, path, body=None, headers=None, auth=AUTH):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        hdrs = dict(headers or {})
        if auth is not None:
            hdrs["Authorization"] = auth
        if isinstance(body, str):
            body = body.encode("utf-8")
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

    def put(self, path, body, headers=None):
        return self.req("PUT", path, body=body, headers=headers)

    def mkcol(self, path):
        return self.req("MKCOL", path)

    def test_401_without_auth(self):
        status, headers, _ = self.req("PROPFIND", "/", headers={"Depth": "0"}, auth=None)
        self.assertEqual(status, 401)
        self.assertEqual(headers.get("www-authenticate"), 'Basic realm="MacroHard Todo"')
        self.assertEqual(headers.get("server"), "MacroHardTodoLocalWebDAV/1.0")

    def test_401_wrong_password(self):
        bad = "Basic " + base64.b64encode(("%s:%s" % (TEST_USER, "wrong")).encode()).decode()
        status, headers, _ = self.req("PROPFIND", "/", headers={"Depth": "0"}, auth=bad)
        self.assertEqual(status, 401)
        self.assertIn("Basic realm=", headers.get("www-authenticate", ""))
        status2, _, _ = self.req("GET", "/x", auth=None)
        self.assertEqual(status2, 401)

    def test_options_and_server_header(self):
        status, headers, _ = self.req("OPTIONS", "/")
        self.assertIn(status, (200, 204))
        allow = headers.get("allow", "")
        for method in ("OPTIONS", "PROPFIND", "GET", "HEAD", "PUT", "DELETE", "MKCOL"):
            self.assertIn(method, allow)
        self.assertEqual(headers.get("dav"), "1")
        self.assertEqual(headers.get("server"), "MacroHardTodoLocalWebDAV/1.0")

    def test_propfind_207_missing_404_and_depth(self):
        self.assertEqual(self.mkcol("/mht")[0], 201)
        self.assertEqual(self.put("/mht/a.txt", b"hello")[0], 201)
        status, headers, body = self.req("PROPFIND", "/mht/", headers={"Depth": "0"})
        self.assertEqual(status, 207)
        self.assertEqual(headers.get("server"), "MacroHardTodoLocalWebDAV/1.0")
        text = body.decode("utf-8")
        self.assertIn('<D:multistatus xmlns:D="DAV:">', text)
        self.assertIn("<D:resourcetype><D:collection/></D:resourcetype>", text)
        self.assertIn("<D:getcontentlength>", text)
        self.assertIn("<D:getetag>", text)
        self.assertNotIn("/mht/a.txt", text)
        status1, _, body1 = self.req("PROPFIND", "/mht/", headers={"Depth": "1"})
        self.assertEqual(status1, 207)
        self.assertIn("/mht/a.txt", body1.decode("utf-8"))
        status_missing, _, _ = self.req("PROPFIND", "/nope", headers={"Depth": "0"})
        self.assertEqual(status_missing, 404)

    def test_mkcol_201_405_and_409(self):
        self.assertEqual(self.mkcol("/a/b/c")[0], 201)
        self.assertEqual(self.mkcol("/a/b/c")[0], 405)
        self.assertTrue(os.path.isdir(os.path.join(self.root, "a", "b", "c")))
        self.assertEqual(self.put("/plain.txt", b"x")[0], 201)
        self.assertEqual(self.mkcol("/plain.txt")[0], 405)
        self.assertEqual(self.mkcol("/plain.txt/sub")[0], 409)

    def test_get_404(self):
        status, headers, _ = self.req("GET", "/missing.json")
        self.assertEqual(status, 404)
        self.assertEqual(headers.get("server"), "MacroHardTodoLocalWebDAV/1.0")

    def test_put_without_if_match_201_then_204_and_etag(self):
        status, headers, _ = self.put("/data.json", b'{"lists":[],"tasks":[]}')
        self.assertEqual(status, 201)
        etag1 = headers.get("etag", "")
        self.assertRegex(etag1, r'^"[0-9a-f]{64}"$')
        status2, headers2, _ = self.put("/data.json", b'{"lists":[],"tasks":[1]}')
        self.assertEqual(status2, 204)
        etag2 = headers2.get("etag", "")
        self.assertRegex(etag2, r'^"[0-9a-f]{64}"$')
        self.assertNotEqual(etag1, etag2)

    def test_get_body_etag_304_head_and_accept_encoding(self):
        payload = b'{"lists":[],"tasks":[],"note":"a\xc3\xa7\xc3\xa3o"}'
        put_status, put_headers, _ = self.put("/mht/MacroHardTodo/data.json", payload)
        self.assertEqual(put_status, 201)
        etag = put_headers["etag"]
        expected_etag = '"' + hashlib.sha256(payload).hexdigest() + '"'
        self.assertEqual(etag, expected_etag)
        status, headers, body = self.req(
            "GET", "/mht/MacroHardTodo/data.json", headers={"Accept-Encoding": "identity", "Cache-Control": "no-cache"}
        )
        self.assertEqual(status, 200)
        self.assertEqual(body, payload)
        self.assertEqual(headers.get("etag"), expected_etag)
        self.assertEqual(headers.get("server"), "MacroHardTodoLocalWebDAV/1.0")
        status304, headers304, body304 = self.req(
            "GET", "/mht/MacroHardTodo/data.json", headers={"If-None-Match": etag}
        )
        self.assertEqual(status304, 304)
        self.assertEqual(headers304.get("etag"), etag)
        self.assertEqual(body304, b"")
        head_status, head_headers, head_body = self.req("HEAD", "/mht/MacroHardTodo/data.json")
        self.assertEqual(head_status, 200)
        self.assertEqual(head_body, b"")
        self.assertEqual(int(head_headers.get("content-length", "0")), len(payload))
        self.assertEqual(head_headers.get("etag"), etag)

    def test_put_if_match_wrong_412(self):
        self.assertEqual(self.put("/data.json", b"v1")[0], 201)
        status, _, _ = self.put("/data.json", b"v2", headers={"If-Match": '"' + ("0" * 64) + '"'})
        self.assertEqual(status, 412)
        get_status, _, body = self.req("GET", "/data.json")
        self.assertEqual(get_status, 200)
        self.assertEqual(body, b"v1")

    def test_put_if_match_right_and_etag_changes(self):
        _, headers1, _ = self.put("/data.json", b"v1")
        etag1 = headers1["etag"]
        status, headers2, _ = self.put("/data.json", b"v2", headers={"If-Match": etag1})
        self.assertEqual(status, 204)
        etag2 = headers2["etag"]
        self.assertNotEqual(etag1, etag2)
        _, _, body = self.req("GET", "/data.json")
        self.assertEqual(body, b"v2")

    def test_put_new_with_if_match_412(self):
        status, _, _ = self.put("/new.json", b"data", headers={"If-Match": '"' + ("a" * 64) + '"'})
        self.assertEqual(status, 412)
        self.assertEqual(self.req("GET", "/new.json")[0], 404)
        status_star, _, _ = self.put("/new2.json", b"data", headers={"If-Match": "*"})
        self.assertEqual(status_star, 412)
        self.assertEqual(self.req("GET", "/new2.json")[0], 404)

    def test_binary_attachment_roundtrip_with_nul(self):
        blob = bytes([0, 1, 2, 255, 0, 128, 10, 13, 0]) + b"PNG\x00binary"
        path = "/mht/MacroHardTodo/attachments/folder/foto\x00no.bin".replace("\x00", "_")
        status, headers, _ = self.put(path, blob)
        self.assertEqual(status, 201)
        self.assertEqual(headers["etag"], '"' + hashlib.sha256(blob).hexdigest() + '"')
        status2, headers2, body = self.req("GET", path)
        self.assertEqual(status2, 200)
        self.assertEqual(body, blob)
        self.assertEqual(headers2["etag"], headers["etag"])

    def test_path_traversal_rejected(self):
        outside = os.path.join(self.tmp.name, "outside.txt")
        with open(outside, "wb") as handle:
            handle.write(b"secret-outside")
        attempts = [
            ("GET", "/../outside.txt"),
            ("GET", "/..%2foutside.txt"),
            ("GET", "/%2e%2e/outside.txt"),
            ("GET", "/%2e%2e%2foutside.txt"),
            ("GET", "/a/..%2f..%2foutside.txt"),
            ("GET", "/..%5coutside.txt"),
            ("DELETE", "/../outside.txt"),
        ]
        for method, path in attempts:
            status, _, _ = self.req(method, path)
            self.assertIn(status, (400, 403, 404), msg="%s %s -> %s" % (method, path, status))
        status, _, _ = self.put("/..%2fescaped.txt", b"escape")
        self.assertIn(status, (400, 403, 404))
        self.assertFalse(os.path.exists(os.path.join(self.tmp.name, "escaped.txt")))
        with open(outside, "rb") as handle:
            self.assertEqual(handle.read(), b"secret-outside")
        status_nul, _, _ = self.req("GET", "/bad%00name.txt")
        self.assertIn(status_nul, (400, 403))

    def test_delete_204_404_409(self):
        self.assertEqual(self.put("/del.txt", b"x")[0], 201)
        self.assertEqual(self.req("DELETE", "/del.txt")[0], 204)
        self.assertEqual(self.req("DELETE", "/del.txt")[0], 404)
        self.assertEqual(self.mkcol("/dir")[0], 201)
        self.assertEqual(self.put("/dir/child.txt", b"x")[0], 201)
        self.assertEqual(self.req("DELETE", "/dir")[0], 409)
        self.assertEqual(self.req("DELETE", "/dir/child.txt")[0], 204)
        self.assertEqual(self.req("DELETE", "/dir")[0], 204)
        self.assertEqual(self.req("DELETE", "/dir")[0], 404)

    def test_utf8_names(self):
        name = "relatório-ação-日本語.txt"
        quoted = "/mht/" + urllib.parse.quote(name, safe="")
        self.assertEqual(self.put(quoted, b"utf8")[0], 201)
        status, _, body = self.req("GET", quoted)
        self.assertEqual(status, 200)
        self.assertEqual(body, b"utf8")
        status_list, _, listing = self.req("PROPFIND", "/mht/", headers={"Depth": "1"})
        self.assertEqual(status_list, 207)
        self.assertIn(urllib.parse.quote(name, safe=""), listing.decode("utf-8"))

    def test_auth_not_logged(self):
        bad = "Basic " + base64.b64encode(("%s:%s" % (TEST_USER, "wrong-secret")).encode()).decode()
        self.req("GET", "/x", auth=bad)
        self.req("OPTIONS", "/")
        with open(self.log_path, "r", encoding="utf-8") as handle:
            text = handle.read()
        self.assertNotIn(TEST_PASS, text)
        self.assertNotIn("wrong-secret", text)
        self.assertNotIn("Authorization", text)
        self.assertNotIn("Basic ", text)

    def test_body_limit_413(self):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        try:
            conn.putrequest("PUT", "/big.bin")
            conn.putheader("Authorization", AUTH)
            conn.putheader("Content-Length", str(wd.MAX_BODY + 1))
            conn.endheaders()
            resp = conn.getresponse()
            self.assertEqual(resp.status, 413)
            resp.read()
        finally:
            conn.close()

    def test_two_ends_sync_flow(self):
        # Step 1: A does GET data.json -> 404, then creates folders.
        self.assertEqual(self.req("GET", "/mht/MacroHardTodo/data.json")[0], 404)
        for folder in ("/mht", "/mht/MacroHardTodo", "/mht/MacroHardTodo/attachments"):
            status = self.mkcol(folder)[0]
            self.assertIn(status, (201, 405))
        # Step 2: A uploads initial DB without If-Match.
        db_a = '{"lists":[{"id":"l1"}],"tasks":[{"id":"t1","title":"A"}]}'
        status, headers, _ = self.put("/mht/MacroHardTodo/data.json", db_a.encode("utf-8"))
        self.assertEqual(status, 201)
        etag_a = headers["etag"]
        self.assertRegex(etag_a, r'^"[0-9a-f]{64}"$')
        # Step 3: B downloads, modifies, uploads with If-Match.
        status, headers, body = self.req("GET", "/mht/MacroHardTodo/data.json")
        self.assertEqual(status, 200)
        self.assertEqual(body.decode("utf-8"), db_a)
        self.assertEqual(headers["etag"], etag_a)
        db_b = '{"lists":[{"id":"l1"}],"tasks":[{"id":"t1","title":"A"},{"id":"t2","title":"B"}]}'
        status, headers_b, _ = self.put(
            "/mht/MacroHardTodo/data.json", db_b.encode("utf-8"), headers={"If-Match": headers["etag"]}
        )
        self.assertEqual(status, 204)
        etag_b = headers_b["etag"]
        self.assertNotEqual(etag_b, etag_a)
        # Step 4: A re-GETs and sees B's change.
        status, headers, body = self.req("GET", "/mht/MacroHardTodo/data.json")
        self.assertEqual(status, 200)
        self.assertEqual(body.decode("utf-8"), db_b)
        self.assertEqual(headers["etag"], etag_b)
        # Step 5: A has a stale etag: PUT -> 412, re-GET, retry with new If-Match -> success.
        stale = '{"lists":[{"id":"l1"}],"tasks":[{"id":"t1","title":"A2"}]}'
        status412, _, _ = self.put(
            "/mht/MacroHardTodo/data.json", stale.encode("utf-8"), headers={"If-Match": etag_a}
        )
        self.assertEqual(status412, 412)
        _, headers, _ = self.req("GET", "/mht/MacroHardTodo/data.json")
        merged = '{"lists":[{"id":"l1"}],"tasks":[{"id":"t1","title":"A2"},{"id":"t2","title":"B"}]}'
        status_retry, headers_retry, _ = self.put(
            "/mht/MacroHardTodo/data.json", merged.encode("utf-8"), headers={"If-Match": headers["etag"]}
        )
        self.assertIn(status_retry, (200, 201, 204))
        new_etag = headers_retry["etag"]
        # Step 6: B GETs merged result; conditional GET returns 304.
        status, headers, body = self.req("GET", "/mht/MacroHardTodo/data.json")
        self.assertEqual(status, 200)
        self.assertEqual(body.decode("utf-8"), merged)
        self.assertEqual(headers["etag"], new_etag)
        self.assertEqual(
            self.req("GET", "/mht/MacroHardTodo/data.json", headers={"If-None-Match": new_etag})[0], 304
        )

    def test_auto_init_env(self):
        env_dir = os.path.join(self.tmp.name, "auto")
        env_path = os.path.join(env_dir, "webdav.env")
        self.assertTrue(wd.auto_init_env(env_path))
        values = wd.parse_env_file(env_path)
        self.assertEqual(values.get("MHT_WEBDAV_USER"), "marlon")
        password = values.get("MHT_WEBDAV_PASS", "")
        self.assertEqual(len(password), 28)
        self.assertRegex(password, r"^[A-Za-z0-9]{28}$")
        self.assertEqual(values.get("MHT_WEBDAV_PORT"), "8789")
        root = values.get("MHT_WEBDAV_ROOT")
        self.assertTrue(root.endswith("sync-data"))
        self.assertTrue(os.path.isdir(os.path.join(root, "mht", "MacroHardTodo", "attachments")))
        access = os.path.join(env_dir, "ACESSO-CELULAR.txt")
        self.assertTrue(os.path.isfile(access))
        with open(access, "r", encoding="utf-8") as handle:
            access_text = handle.read()
        self.assertNotIn(password, access_text)
        self.assertIn("webdav.env", access_text)
        # Second call preserves the existing env.
        self.assertFalse(wd.auto_init_env(env_path))
        self.assertEqual(wd.parse_env_file(env_path).get("MHT_WEBDAV_PASS"), password)


if __name__ == "__main__":
    verbosity = 2 if "-v" in sys.argv else 1
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(WebDAVServerTests)
    result = unittest.TextTestRunner(verbosity=verbosity).run(suite)
    total = result.testsRun
    passed = total - len(result.failures) - len(result.errors)
    if result.wasSuccessful() and passed == total:
        print("PASS %d/%d" % (passed, total))
        sys.exit(0)
    print("FAIL %d/%d" % (passed, total))
    sys.exit(1)
