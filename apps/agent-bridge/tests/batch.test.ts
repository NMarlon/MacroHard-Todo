import { describe, expect, it, vi } from "vitest";
import { runCli } from "../src/cli";
import { invokeTool, parseToolResult } from "../src/mcp-tools";
import { WebdavTransport } from "../src/transport";
import { createFakeTransport, expectPreserved, seedDb } from "./helpers";

const env = { TODO_WEBDAV_URL: "https://test.invalid", TODO_WEBDAV_USER: "u", TODO_WEBDAV_PASSWORD: "p" };
const create = { op: "create", title: "Work" };
const jianguoyun = "https://dav.jianguoyun.com/dav/Test";
function fixture(etag = '"1"', url = env.TODO_WEBDAV_URL) {
  const db = seedDb();
  const download = { body: JSON.stringify(db), etag };
  const transport = createFakeTransport({ download });
  const get = vi.spyOn(transport, "webdavDownload");
  const put = vi.spyOn(transport, "webdavUpload");
  const mkcol = vi.spyOn(transport, "webdavMkcol");
  const call = async (operations: unknown[], confirm = false) =>
    parseToolResult(await invokeTool("todo_batch", { operations, confirm }, {
      transport, env: { ...env, TODO_WEBDAV_URL: url },
    }));
  return { db, download, transport, get, put, mkcol, call };
}
describe("WebDAV batch", () => {
  it("uses the exact Jianguoyun token on the first PUT and after a 412", async () => {
    const { call, get, put, download } = fixture("first_A-1", jianguoyun);
    get.mockResolvedValueOnce(download).mockResolvedValueOnce({ ...download, etag: "second.B" });
    put.mockResolvedValueOnce({ status: 412, precondition: true });
    expect(await call([create])).toMatchObject({ ok: true, uploaded: true });
    expect(put.mock.calls.map(args => args[4])).toEqual(["first_A-1", "second.B"]);
  });

  it.each([
    [jianguoyun, 'W/"weak"'], [jianguoyun, "*"], [jianguoyun, "a,b"],
    [jianguoyun, ""], ["https://dav.jianguoyun.com.example.org", "bare"],
    ["http://dav.jianguoyun.com", "bare"], [env.TODO_WEBDAV_URL, "bare"],
  ])("refuses unsafe validators on %s with %s", async (url, tag) => {
    const { call, put } = fixture(tag, url);
    expect(await call([create])).toMatchObject({ error: { code: "CONFLICT" } });
    expect(put).not.toHaveBeenCalled();
  });

  it("keeps a Jianguoyun CLI batch of 50 to one GET and one conditional PUT", async () => {
    const { transport, get, put } = fixture("raw_token-1");
    const args = ["batch", JSON.stringify(Array(50).fill(create)), "--json"];
    expect(await runCli(args, {
      env: { ...env, TODO_WEBDAV_URL: jianguoyun }, transport, stdout: vi.fn(),
    })).toBe(0);
    expect(get).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledTimes(1);
    expect(put.mock.calls[0][4]).toBe("raw_token-1");
    expect(JSON.parse(put.mock.calls[0][3]).tasks).toHaveLength(50);
  });

  it("submits 50 changes in two requests", async () => {
    const { db, call, get, put, mkcol } = fixture();
    expect(await call(Array(50).fill(create))).toMatchObject({ ok: true, uploaded: true });
    expect(get).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledTimes(1);
    expect(mkcol).not.toHaveBeenCalled();
    expect(put.mock.calls[0][4]).toBe('"1"');
    const saved = JSON.parse(put.mock.calls[0][3]);
    expectPreserved(db, saved);
    expect(saved.tasks).toHaveLength(50);
  });
  it("aborts invalid operations, unconfirmed deletes, encrypted input and weak ETags", async () => {
    const { call, put, download } = fixture('W/"1"');
    expect(await call([create, { op: "complete", id: "missing" }])).toMatchObject({ error: { code: "NOT_FOUND" } });
    expect(await call([create, { op: "delete", id: "x" }])).toMatchObject({ error: { code: "INVALID_INPUT" } });
    expect(await call([create])).toMatchObject({ error: { code: "CONFLICT" } });
    download.body = "MHT1:encrypted";
    expect(await call([create])).toMatchObject({ error: { code: "ENCRYPTED_OR_INVALID_REMOTE" } });
    expect(put).not.toHaveBeenCalled();
  });
  it("preserves IDs on rebase and refuses a simultaneous edit", async () => {
    const { call, put, get, download } = fixture();
    put.mockResolvedValueOnce({ status: 412, precondition: true });
    expect(await call([create])).toMatchObject({ ok: true });
    expect(put.mock.calls[0][3]).toBe(put.mock.calls[1][3]);
    download.body = put.mock.calls[1][3];
    const db = JSON.parse(download.body);
    db.tasks[0].title = "Concurrent edit";
    get.mockResolvedValueOnce(download).mockResolvedValueOnce({ body: JSON.stringify(db), etag: '"2"' });
    put.mockResolvedValueOnce({ status: 412, precondition: true });
    expect(await call([{ op: "complete", id: db.tasks[0].id }])).toMatchObject({ error: { code: "CONFLICT" } });
    expect(put).toHaveBeenCalledTimes(3);
  });
  it("supports ordered CLI updates, completion and explicit deletion", async () => {
    const { transport, put, download, call } = fixture();
    await call([create]);
    download.body = put.mock.calls[0][3];
    const id = JSON.parse(download.body).tasks[0].id;
    const ops = [{ op: "update", id, title: "New" }, { op: "complete", id }, { op: "delete", id }];
    const args = ["batch", JSON.stringify(ops), "--yes", "--json"];
    const deps = { env, transport, stdout: vi.fn() };
    expect(await runCli([...args, "--dry-run"], deps)).toBe(0);
    expect(put).toHaveBeenCalledTimes(1);
    expect(await runCli(args, deps)).toBe(0);
    expect(JSON.parse(put.mock.calls[1][3]).tasks[0]).toMatchObject({
      title: "New", completed: true, deletedAt: expect.any(Number),
    });
  });
  it("limits retries and shares long HTTP-date cooldowns across transports", async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = vi.fn().mockImplementation(async () => new Response(null, {
        status: 429, headers: { "Retry-After": "0" },
      }));
      const get = () => new WebdavTransport({ fetchImpl }).webdavDownload("https://cooldown.invalid/data", "u", "p");
      await expect(get()).rejects.toThrow(/429/);
      expect(fetchImpl).toHaveBeenCalledTimes(3);
      fetchImpl.mockResolvedValueOnce(new Response(null, {
        status: 429, headers: { "Retry-After": new Date(Date.now() + 60_000).toUTCString() },
      }));
      await expect(get()).rejects.toThrow(/429/);
      await expect(get()).rejects.toThrow(/429/);
      expect(fetchImpl).toHaveBeenCalledTimes(4);
    } finally {
      vi.useRealTimers();
    }
  });
  it("waits for Retry-After and never retries ambiguous writes", async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = vi.fn().mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "2" } }))
        .mockRejectedValue(new Error("timeout"));
      const transport = new WebdavTransport({ fetchImpl });
      const done = expect(transport.webdavUpload("https://dav.invalid/data", "u", "p", "{}")).rejects.toThrow(/unknown/);
      await vi.advanceTimersByTimeAsync(1999);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await done;
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
