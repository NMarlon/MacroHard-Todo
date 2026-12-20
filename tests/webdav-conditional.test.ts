import { afterEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { api } from "../apps/desktop/src/adapter/api";
import {
  mobileWebdavDownload,
  mobileWebdavMkcol,
  mobileWebdavUpload,
} from "../apps/mobile/src/adapter/mobileWebdav";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: vi.fn() }));

const url = "https://example.test/data.json";
const tag = '"v1"';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("conditional WebDAV transport", () => {
  it("passes the validator to the Tauri command", async () => {
    await api.webdavDownload(url, "user", "test", tag);
    expect(invoke).toHaveBeenCalledWith("webdav_download", {
      url, username: "user", password: "test", ifNoneMatch: tag,
    });
  });

  it("sends a conditional mobile GET without reading a 304 body", async () => {
    const response = new Response(null, { status: 304 });
    const text = vi.spyOn(response, "text");
    const fetch = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetch);
    await expect(mobileWebdavDownload(url, "user", "test", tag))
      .resolves.toEqual({ body: "", etag: tag, notModified: true });
    expect(fetch.mock.calls[0][1].headers["If-None-Match"]).toBe(tag);
    expect(fetch.mock.calls[0][1].headers["Accept-Encoding"]).toBe("identity");
    expect(text).not.toHaveBeenCalled();
  });

  it("preserves Retry-After on mobile GET, MKCOL and PUT", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(null, { status: 429, headers: { "Retry-After": "30" } }),
    ));
    const expected = "HTTP 429 Retry-After: 30";
    await expect(mobileWebdavDownload(url, "user", "test")).rejects.toThrow(expected);
    await expect(mobileWebdavMkcol(url, "user", "test")).rejects.toThrow(expected);
    await expect(mobileWebdavUpload(url, "user", "test", "{}", tag)).rejects.toThrow(expected);
  });
});
