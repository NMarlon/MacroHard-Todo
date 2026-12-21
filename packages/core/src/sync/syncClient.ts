import type { SyncTransport } from "../store/adapter";
import { t } from "../i18n";
import { createLogger } from "../logging/logger";
import { fingerprint, mergeDB } from "./merge";
import type { DB } from "../domain/model";

const log = createLogger("core.sync");

/**
 * RFC 9110 §13.1.1: `If-Match` uses strong comparison, so weak ETags (`W/"..."`)
 * always fail with HTTP 412. Return null when the validator cannot be used for `If-Match`.
 */
export function strongIfMatchTag(etag?: string | null): string | undefined {
  const trimmed = etag?.trim();
  if (!trimmed || trimmed === '""' || /^W\//i.test(trimmed)) return undefined;
  return trimmed;
}

export interface SyncConfig {
  url: string;
  user: string;
  password: string;
  encrypt: boolean;
  passphrase?: string;
}

export interface SyncOutcome {
  etag?: string | null;
  notModified?: boolean;
  db: DB;
  uploaded: boolean;
  message: string;
}

/** 允许用户填目录（自动补文件名）或直接填完整文件地址 */
export function resolveDataUrl(folderOrFile: string): string {
  const trimmed = folderOrFile.trim();
  if (/\.json$/i.test(trimmed)) return trimmed;
  const base = trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
  return `${base}MacroHardTodo/data.json`;
}

/** 测试连接时探测用户填写的目录（或 .json 文件的父目录），避免首次尚未建子目录时坚果云返回 409 */
export function resolveTestUrl(folderOrFile: string): string {
  const trimmed = folderOrFile.trim();
  if (/\.json$/i.test(trimmed)) {
    const slash = trimmed.lastIndexOf("/");
    return slash >= 0 ? trimmed.slice(0, slash + 1) : trimmed;
  }
  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
}

async function decodeRemote(
  body: string,
  cfg: SyncConfig,
  transport: SyncTransport,
): Promise<DB> {
  let text = body.trim();
  try {
    return JSON.parse(text) as DB;
  } catch {
    if (!cfg.passphrase) {
      throw new Error(t("sync.errEncryptedNeedsPass"));
    }
    text = await transport.cryptoDecrypt(cfg.passphrase, text);
    try {
      return JSON.parse(text) as DB;
    } catch {
      throw new Error(t("sync.errInvalidDecrypted"));
    }
  }
}

function validateDB(value: unknown): DB {
  const db = value as DB;
  if (!db || typeof db !== "object" || !Array.isArray(db.lists) || !Array.isArray(db.tasks)) {
    throw new Error(t("sync.errInvalidFormat"));
  }
  return db;
}

async function createFolders(url: string, cfg: SyncConfig, transport: SyncTransport) {
  const folderUrl = url.replace(/[^/]+$/, "");
  const baseFolderUrl = resolveTestUrl(cfg.url);

  const dirs =
    baseFolderUrl !== folderUrl
      ? [baseFolderUrl, folderUrl, `${folderUrl}attachments`]
      : [folderUrl, `${folderUrl}attachments`];
  for (const dir of dirs) {
    try {
      await transport.webdavMkcol(dir, cfg.user, cfg.password);
    } catch (error) {
      if (/HTTP 429\b/.test(String(error))) throw error;
      /* 目录可能已存在或服务器不支持 MKCOL */
    }
  }

}

export async function doSyncWith(
  local: DB,
  cfg: SyncConfig,
  transport: SyncTransport,
  ifNoneMatch?: string,
): Promise<SyncOutcome> {
  const url = resolveDataUrl(cfg.url);
  const download = ifNoneMatch
    ? await transport.webdavDownload(url, cfg.user, cfg.password, ifNoneMatch)
    : await transport.webdavDownload(url, cfg.user, cfg.password);
  if (download?.notModified) {
    if (!ifNoneMatch) throw new Error(t("sync.errInvalidFormat"));
    return { db: local, uploaded: false, notModified: true, etag: ifNoneMatch, message: t("sync.upToDate") };
  }
  if (!download) await createFolders(url, cfg, transport);

  let remote: DB | null = null;
  if (download?.body) {
    remote = validateDB(await decodeRemote(download.body, cfg, transport));
  }

  let merged = remote ? mergeDB(local, remote).db : local;
  const remoteFingerprint = remote ? fingerprint(remote) : "";

  const needsUpload = !remote || fingerprint(merged) !== remoteFingerprint;
  if (!needsUpload) {
    return {
      db: merged,
      etag: download?.etag,
      uploaded: false,
      message: remote ? t("sync.upToDate") : t("sync.uploaded"),
    };
  }

  const upload = async (ifMatch: string | null | undefined) => {
    const payload = JSON.stringify(merged);
    const body = cfg.encrypt
      ? await transport.cryptoEncrypt(cfg.passphrase ?? "", payload)
      : payload;
    return transport.webdavUpload(url, cfg.user, cfg.password, body, ifMatch);
  };

  const initialIfMatch = strongIfMatchTag(download?.etag);
  if (download?.etag && !initialIfMatch) {
    log.warn("Weak or empty ETag from WebDAV; skipping If-Match (check reverse-proxy gzip)", {
      etag: download.etag,
    });
  }

  let result = await upload(initialIfMatch);
  if (result.precondition) {
    const again = await transport.webdavDownload(url, cfg.user, cfg.password);
    if (again?.body) {
      const latest = validateDB(await decodeRemote(again.body, cfg, transport));
      merged = mergeDB(merged, latest).db;
    }
    if (!again?.body || !again.etag) throw new Error(t("sync.errConflict"));
    const retryIfMatch = strongIfMatchTag(again.etag);
    if (!retryIfMatch) {
      log.warn("WebDAV returned weak ETag on 412 retry; skipping If-Match after merge", {
        etag: again.etag,
      });
    }
    result = await upload(retryIfMatch);
    if (result.precondition) {
      throw new Error(t("sync.errConflict"));
    }
  }

  return {
    db: merged,
    etag: result.etag,
    uploaded: true,
    message: remote ? t("sync.mergedAndUploaded") : t("sync.createdAndUploaded"),
  };
}
