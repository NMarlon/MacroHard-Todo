import type {
  SyncTransport,
  WebdavDownloadResult,
  WebdavTestResult,
  WebdavUploadResult,
} from "@macrohard-todo/core";
import { BridgeError, ENCRYPTED_REMOTE_MESSAGE, redactUrl, toBridgeError } from "./errors";

/** Minimal shape of the global `fetch`, injectable for tests. */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

// MCP calls may construct separate transports for the same server.
const cooldown = new Map<string, number>();

function retryDelay(header: string | null, attempt: number) {
  if (header && /^\d+$/.test(header)) return Number(header) * 1000;
  const date = Date.parse(header ?? "");
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return Math.round((1 + Math.random()) * 500 * 2 ** attempt);
}

export interface WebdavTransportOptions {
  /** Defaults to the global `fetch`. Tests inject a fake. */
  fetchImpl?: FetchLike;
  /** Per-request timeout in milliseconds. */
  timeoutMs?: number;
}

function basicAuthHeader(username: string, password: string): string {
  return `Basic ${Buffer.from(`${username}:${password}`, "utf8").toString("base64")}`;
}

function authError(url: string): BridgeError {
  const displayUrl = redactUrl(url);
  return new BridgeError(
    "AUTH_FAILED",
    `WebDAV authentication failed for ${displayUrl}. Check TODO_WEBDAV_USER and TODO_WEBDAV_PASSWORD.`,
    { url: displayUrl },
  );
}

function httpError(method: string, url: string, status: number, statusText: string): BridgeError {
  const displayUrl = redactUrl(url);
  const suffix = statusText ? ` ${statusText}` : "";
  return new BridgeError(
    "NETWORK_ERROR",
    `WebDAV ${method} ${displayUrl} failed with HTTP ${status}${suffix}.`,
    { url: displayUrl },
  );
}

/**
 * Node implementation of the core `SyncTransport` contract backed by `fetch`.
 *
 * Only the methods used by `doSyncWith` are functional. Encryption and binary
 * transfer are intentionally unsupported: the agent bridge works against plain
 * JSON documents only.
 */
export class WebdavTransport implements SyncTransport {
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;

  constructor(options: WebdavTransportOptions = {}) {
    this.fetchImpl =
      options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
    this.timeoutMs = options.timeoutMs ?? 30_000;
  }

  private async request(
    method: string,
    url: string,
    username: string,
    password: string,
    init: { body?: string; headers?: Record<string, string> } = {},
  ): Promise<Response> {
    const key = JSON.stringify([new URL(url).origin, username]);
    for (let attempt = 0; ; attempt++) {
      const until = cooldown.get(key) ?? 0;
      const wait = until - Date.now();
      if (attempt > 2 || wait > 10_000) {
        throw new BridgeError("NETWORK_ERROR",
          `WebDAV HTTP 429. Retry after ${Math.max(1, Math.ceil(wait / 1000))} seconds.`);
      }
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
      if ((cooldown.get(key) ?? 0) > until) continue;
      cooldown.delete(key);
      const response = await this.send(method, url, username, password, init);
      if (response.status !== 429) return response;
      const delay = retryDelay(response.headers.get("retry-after"), attempt);
      cooldown.set(key, Math.max(Date.now() + delay, cooldown.get(key) ?? 0));
      await response.body?.cancel();
    }
  }

  private async send(
    method: string,
    url: string,
    username: string,
    password: string,
    init: { body?: string; headers?: Record<string, string> },
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      return await this.fetchImpl(url, {
        method,
        headers: {
          Authorization: basicAuthHeader(username, password),
          ...(init.headers ?? {}),
        },
        body: init.body,
        signal: controller.signal,
        redirect: "follow",
      });
    } catch (error) {
      const displayUrl = redactUrl(url);
      throw toBridgeError(
        error,
        "NETWORK_ERROR",
        `WebDAV ${method} ${displayUrl} failed` +
          (method === "PUT" ? ". Upload result unknown. Refresh tasks before retrying" : ""),
        displayUrl,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async webdavDownload(
    url: string,
    username: string,
    password: string,
  ): Promise<WebdavDownloadResult | null> {
    // Request the original representation so gzip proxies preserve strong ETags.
    const response = await this.request("GET", url, username, password, {
      headers: { "Accept-Encoding": "identity" },
    });
    if (response.status === 404) return null;
    if (response.status === 401 || response.status === 403) throw authError(url);
    if (!response.ok) {
      throw httpError("GET", url, response.status, response.statusText);
    }
    const body = await response.text();
    return { body, etag: response.headers.get("etag") };
  }

  async webdavUpload(
    url: string,
    username: string,
    password: string,
    body: string,
    ifMatch?: string | null,
  ): Promise<WebdavUploadResult> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (ifMatch) headers["If-Match"] = ifMatch;

    const response = await this.request("PUT", url, username, password, {
      body,
      headers,
    });
    if (response.status === 401 || response.status === 403) throw authError(url);
    if (response.status === 412) {
      return { status: 412, precondition: true, etag: response.headers.get("etag") };
    }
    if (!response.ok) {
      throw httpError("PUT", url, response.status, response.statusText);
    }
    return {
      status: response.status,
      precondition: false,
      etag: response.headers.get("etag"),
    };
  }

  async webdavMkcol(
    url: string,
    username: string,
    password: string,
  ): Promise<{ status: number }> {
    const response = await this.request("MKCOL", url, username, password);
    if (response.status === 401 || response.status === 403) throw authError(url);
    // 405 = already exists / method not allowed on files, 409 = parent missing.
    // `doSyncWith` tolerates MKCOL failures, so any other status is non-fatal.
    return { status: response.status };
  }

  async webdavTest(
    url: string,
    username: string,
    password: string,
  ): Promise<WebdavTestResult> {
    const response = await this.request("GET", url, username, password);
    if (response.status === 401 || response.status === 403) throw authError(url);
    return {
      status: response.status,
      server: response.headers.get("server") ?? undefined,
    };
  }

  async cryptoEncrypt(): Promise<string> {
    throw new BridgeError("ENCRYPTED_OR_INVALID_REMOTE", ENCRYPTED_REMOTE_MESSAGE);
  }

  async cryptoDecrypt(): Promise<string> {
    throw new BridgeError("ENCRYPTED_OR_INVALID_REMOTE", ENCRYPTED_REMOTE_MESSAGE);
  }

  async webdavUploadBinary(): Promise<{ status: number }> {
    throw new BridgeError(
      "INTERNAL",
      "Binary WebDAV uploads are not supported by the AI agent bridge.",
    );
  }

  async webdavDownloadBinary(): Promise<string | null> {
    throw new BridgeError(
      "INTERNAL",
      "Binary WebDAV downloads are not supported by the AI agent bridge.",
    );
  }
}

export function createWebdavTransport(options: WebdavTransportOptions = {}): WebdavTransport {
  return new WebdavTransport(options);
}
