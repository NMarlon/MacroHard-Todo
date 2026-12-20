import { afterEach, describe, expect, it } from "vitest";
import {
  SHARED_PROFILE_KEY,
  configureLogger,
  createDB,
  createTodoStore,
  resetLogger,
  type DB,
  type LogEntry,
  type PlatformAdapter,
} from "@macrohard-todo/core";

function createSyncHarness(options?: {
  initialDb?: DB;
  localFiles?: Record<string, string>;
  kvInitial?: Record<string, string>;
  failingUploadUrls?: Set<string>;
}) {
  const kv = new Map<string, string>(Object.entries(options?.kvInitial ?? {}));
  const secrets = new Map<string, string>([["webdav-password", "secret-pass"]]);
  const localFiles = new Map<string, string>(
    Object.entries(options?.localFiles ?? {}),
  );
  const remoteJson = new Map<string, string>();
  const remoteBinaries = new Map<string, string>();
  const uploadedBinaryUrls: string[] = [];
  let storedDb: DB | null = options?.initialDb ?? null;

  const adapter: PlatformAdapter = {
    loadDb: async () => ({ db: storedDb, path: "memory://todo-data.json" }),
    saveDb: async (db) => {
      storedDb = db;
    },
    exportData: async () => {},
    importData: async () => "{}",
    attachmentAdd: async () => {
      throw new Error("not implemented");
    },
    attachmentRead: async (relPath) => {
      const value = localFiles.get(relPath);
      if (value === undefined) throw new Error(`missing local file: ${relPath}`);
      return value;
    },
    attachmentSave: async (relPath, base64) => {
      localFiles.set(relPath, base64);
    },
    attachmentExists: async (relPath) => localFiles.has(relPath),
    attachmentDelete: async (relPath) => {
      localFiles.delete(relPath);
    },
    attachmentReveal: async () => {},
    secretSet: async (k, v) => {
      secrets.set(k, v);
    },
    secretGet: async (k) => secrets.get(k) ?? null,
    secretDelete: async (k) => {
      secrets.delete(k);
    },
    cryptoEncrypt: async (_p, plain) => plain,
    cryptoDecrypt: async (_p, payload) => payload,
    webdavTest: async () => ({ status: 207 }),
    webdavDownload: async (url) => {
      const body = remoteJson.get(url);
      return body ? { body, etag: '"v1"' } : null;
    },
    webdavUpload: async (url, _user, _pass, body) => {
      remoteJson.set(url, body);
      return { status: 201, precondition: false, etag: '"v2"' };
    },
    webdavMkcol: async () => ({ status: 201 }),
    webdavUploadBinary: async (url, _user, _pass, base64) => {
      if (options?.failingUploadUrls?.has(url)) {
        throw new Error("HTTP 500 simulated upload failure");
      }
      uploadedBinaryUrls.push(url);
      remoteBinaries.set(url, base64);
      return { status: 201 };
    },
    webdavDownloadBinary: async (url) => remoteBinaries.get(url) ?? null,
    kvGet: (k) => kv.get(k) ?? null,
    kvSet: (k, v) => {
      kv.set(k, v);
    },
    kvGetSync: (k) => kv.get(k) ?? null,
  };

  return { adapter, kv, localFiles, remoteBinaries, uploadedBinaryUrls };
}

afterEach(() => {
  resetLogger();
});

describe("packages/core: WebDAV attachment & avatar sync", () => {
  it("re-uploads local avatar when switching WebDAV server or user, and skips duplicate uploads on same server", async () => {
    const db = createDB("dev_ios");
    db.settings.webdavUrl = "https://old.example.com/dav/";
    db.settings.webdavUser = "alice";
    db.shared[SHARED_PROFILE_KEY] = {
      value: {
        avatar: {
          relPath: "attachments/att_avatar.jpg",
          mime: "image/jpeg",
          name: "IMG_7220.jpg",
          size: 128,
        },
      },
      updatedAt: 1000,
      updatedBy: "dev_ios",
    };

    const harness = createSyncHarness({
      initialDb: db,
      localFiles: { "attachments/att_avatar.jpg": "QUFBQQ==" },
    });
    const store = createTodoStore(harness.adapter);
    await store.getState().init();

    // 1. 首次同步到旧服务器 -> 上传一次
    await store.getState().syncNow();
    expect(harness.uploadedBinaryUrls).toEqual([
      "https://old.example.com/dav/MacroHardTodo/attachments/att_avatar.jpg",
    ]);

    // 2. 再次同步到同一服务器 -> 命中作用域缓存，不重复上传
    await store.getState().syncNow();
    expect(harness.uploadedBinaryUrls).toHaveLength(1);

    // 3. 切换到新服务器 -> 自动重传到新服务器
    store.getState().updateSettings({
      webdavUrl: "https://webdav.new.example.com/",
    });
    await store.getState().syncNow();
    expect(harness.uploadedBinaryUrls).toEqual([
      "https://old.example.com/dav/MacroHardTodo/attachments/att_avatar.jpg",
      "https://webdav.new.example.com/MacroHardTodo/attachments/att_avatar.jpg",
    ]);

    // 4. 同 URL 切换账号 -> 也自动重传
    store.getState().updateSettings({ webdavUser: "bob" });
    await store.getState().syncNow();
    expect(harness.uploadedBinaryUrls).toHaveLength(3);
  });

  it("self-heals legacy unscoped mht-uploaded-attachments cache by re-uploading once to current remote", async () => {
    const db = createDB("dev_ios");
    db.settings.webdavUrl = "https://user:rawpass@webdav.leiaimeng.com/";
    db.settings.webdavUser = "mht";
    db.shared[SHARED_PROFILE_KEY] = {
      value: {
        avatar: {
          relPath: "attachments/att_legacy.jpg",
          mime: "image/jpeg",
          name: "IMG_7220.jpg",
          size: 356107,
        },
      },
      updatedAt: 1000,
      updatedBy: "dev_ios",
    };

    const harness = createSyncHarness({
      initialDb: db,
      localFiles: { "attachments/att_legacy.jpg": "QkJCQg==" },
      kvInitial: {
        "mht-uploaded-attachments": JSON.stringify([
          "attachments/att_legacy.jpg",
        ]),
      },
    });
    const store = createTodoStore(harness.adapter);
    await store.getState().init();

    await store.getState().syncNow();
    expect(harness.uploadedBinaryUrls).toEqual([
      "https://user:rawpass@webdav.leiaimeng.com/MacroHardTodo/attachments/att_legacy.jpg",
    ]);

    // KV 持久化不应包含 URL 内嵌明文凭据
    const persisted = harness.kv.get("mht-uploaded-attachments") ?? "";
    expect(persisted).not.toContain("rawpass");
    expect(persisted).toContain(
      "https://webdav.leiaimeng.com/MacroHardTodo|mht|attachments/att_legacy.jpg",
    );

    // 第二次同步不再重复上传
    await store.getState().syncNow();
    expect(harness.uploadedBinaryUrls).toHaveLength(1);
  });

  it("continues uploading remaining attachments when one file upload fails and logs warning", async () => {
    const entries: LogEntry[] = [];
    configureLogger({ level: "warn", sink: (entry) => entries.push(entry) });

    const db = createDB("dev_ios");
    db.settings.webdavUrl = "https://webdav.example.com/";
    db.settings.webdavUser = "mht";
    db.shared["mydayTheme"] = {
      value: {
        image: {
          relPath: "attachments/att_bad.jpg",
          mime: "image/jpeg",
          name: "bad.jpg",
          size: 10,
        },
      },
      updatedAt: 1000,
      updatedBy: "dev_ios",
    };
    db.shared[SHARED_PROFILE_KEY] = {
      value: {
        avatar: {
          relPath: "attachments/att_good_avatar.jpg",
          mime: "image/jpeg",
          name: "avatar.jpg",
          size: 20,
        },
      },
      updatedAt: 1001,
      updatedBy: "dev_ios",
    };

    const harness = createSyncHarness({
      initialDb: db,
      localFiles: {
        "attachments/att_bad.jpg": "QkFE",
        "attachments/att_good_avatar.jpg": "R09PRA==",
      },
      failingUploadUrls: new Set([
        "https://webdav.example.com/MacroHardTodo/attachments/att_bad.jpg",
      ]),
    });
    const store = createTodoStore(harness.adapter);
    await store.getState().init();

    await store.getState().syncNow();

    expect(harness.uploadedBinaryUrls).toEqual([
      "https://webdav.example.com/MacroHardTodo/attachments/att_good_avatar.jpg",
    ]);
    expect(
      entries.some(
        (e) =>
          e.level === "warn" &&
          e.scope === "core.store" &&
          e.message.includes("Attachment upload failed"),
      ),
    ).toBe(true);
  });

  it("logs warning when ensureAttachment hits remote 404 and succeeds once remote file appears", async () => {
    const entries: LogEntry[] = [];
    configureLogger({ level: "warn", sink: (entry) => entries.push(entry) });

    const db = createDB("dev_pc");
    db.settings.webdavUrl = "https://webdav.example.com/";
    db.settings.webdavUser = "mht";

    const harness = createSyncHarness({ initialDb: db });
    const store = createTodoStore(harness.adapter);
    await store.getState().init();

    const firstTry = await store
      .getState()
      .ensureAttachment("attachments/att_avatar.jpg");
    expect(firstTry).toBe(false);
    expect(
      entries.some(
        (e) =>
          e.level === "warn" &&
          e.scope === "core.store" &&
          e.message.includes("Remote attachment missing"),
      ),
    ).toBe(true);

    harness.remoteBinaries.set(
      "https://webdav.example.com/MacroHardTodo/attachments/att_avatar.jpg",
      "QVZBVEFS",
    );
    const secondTry = await store
      .getState()
      .ensureAttachment("attachments/att_avatar.jpg");
    expect(secondTry).toBe(true);
    expect(harness.localFiles.get("attachments/att_avatar.jpg")).toBe("QVZBVEFS");
  });
});
