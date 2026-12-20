import {
  t,
  type WebdavDownloadResult,
  type WebdavTestResult,
  type WebdavUploadResult,
} from "@macrohard-todo/core";
import { base64ToBytes, bytesToBase64, utf8ToBytes } from "./mobileCrypto";

const REQUEST_TIMEOUT_MS = 30_000;

function basicAuthHeader(username: string, password: string): string {
  return `Basic ${bytesToBase64(utf8ToBytes(`${username}:${password}`))}`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(t("sync.errTimeout"));
    }
    throw new Error(
      t("sync.errNetwork", {
        msg: err instanceof Error ? err.message : String(err),
      }),
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function mobileWebdavTest(
  url: string,
  username: string,
  password: string,
): Promise<WebdavTestResult> {
  const body =
    '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>';
  const res = await fetchWithTimeout(url, {
    method: "PROPFIND",
    headers: {
      Authorization: basicAuthHeader(username, password),
      Depth: "0",
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "no-cache",
    },
    body,
  });
  return {
    status: res.status,
    server: res.headers.get("server") ?? "",
  };
}

function checkRateLimit(res: Response): void {
  if (res.status === 429) {
    throw new Error(`HTTP 429 Retry-After: ${res.headers.get("retry-after") ?? ""}`);
  }
}

export async function mobileWebdavDownload(
  url: string,
  username: string,
  password: string,
  ifNoneMatch?: string,
): Promise<WebdavDownloadResult | null> {
  const res = await fetchWithTimeout(url, {
    method: "GET",
    headers: {
      Authorization: basicAuthHeader(username, password),
      // 避免反向代理压缩响应后将强 ETag 降为弱标签。
      "Accept-Encoding": "identity",
      ...(ifNoneMatch ? { "If-None-Match": ifNoneMatch } : {}),
      // 禁用 iOS NSURLSession HTTP 缓存，防止拉取到旧版 data.json
      "Cache-Control": "no-cache, no-store",
      Pragma: "no-cache",
    },
  });
  checkRateLimit(res);
  if (res.status === 304 && ifNoneMatch) {
    return { body: "", etag: ifNoneMatch, notModified: true };
  }
  if (res.status === 404) return null;
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error(`${t("sync.errUploadAuth")} (HTTP 401)`);
    }
    if (res.status === 403) {
      throw new Error(`${t("sync.testForbidden")}`);
    }
    throw new Error(t("sync.errDownload", { status: res.status }));
  }
  const body = await res.text();
  return {
    body,
    etag: res.headers.get("etag"),
  };
}

export async function mobileWebdavUpload(
  url: string,
  username: string,
  password: string,
  body: string,
  ifMatch?: string | null,
): Promise<WebdavUploadResult> {
  const headers: Record<string, string> = {
    Authorization: basicAuthHeader(username, password),
    "Content-Type": "application/json; charset=utf-8",
  };
  if (ifMatch && ifMatch !== '""') {
    headers["If-Match"] = ifMatch;
  }
  const res = await fetchWithTimeout(url, {
    method: "PUT",
    headers,
    body,
  });
  checkRateLimit(res);
  if (res.status === 412) {
    return { status: 412, precondition: true };
  }
  if (!res.ok) {
    const hint =
      res.status === 401
        ? t("sync.errUploadAuth")
        : res.status === 403
          ? t("sync.errUploadForbidden")
          : res.status === 404 || res.status === 409
            ? t("sync.errUploadNotFound")
            : t("sync.errUpload");
    throw new Error(`${hint} (HTTP ${res.status})`);
  }
  return {
    status: res.status,
    precondition: false,
    etag: res.headers.get("etag"),
  };
}

export async function mobileWebdavMkcol(
  url: string,
  username: string,
  password: string,
): Promise<{ status: number }> {
  const res = await fetchWithTimeout(url, {
    method: "MKCOL",
    headers: {
      Authorization: basicAuthHeader(username, password),
    },
  });
  checkRateLimit(res);
  return { status: res.status };
}

export async function mobileWebdavUploadBinary(
  url: string,
  username: string,
  password: string,
  base64: string,
): Promise<{ status: number }> {
  const bytes = base64ToBytes(base64);
  const arrayBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  );
  const res = await fetchWithTimeout(url, {
    method: "PUT",
    headers: {
      Authorization: basicAuthHeader(username, password),
      "Content-Type": "application/octet-stream",
    },
    body: arrayBuffer as unknown as BodyInit,
  });
  if (!res.ok) throw new Error(t("sync.errAttachmentUpload", { status: res.status }));
  return { status: res.status };
}

export async function mobileWebdavDownloadBinary(
  url: string,
  username: string,
  password: string,
): Promise<string | null> {
  const res = await fetchWithTimeout(url, {
    method: "GET",
    headers: {
      Authorization: basicAuthHeader(username, password),
      "Cache-Control": "no-cache, no-store",
      Pragma: "no-cache",
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(t("sync.errAttachmentDownload", { status: res.status }));
  const buffer = await res.arrayBuffer();
  return bytesToBase64(new Uint8Array(buffer));
}
