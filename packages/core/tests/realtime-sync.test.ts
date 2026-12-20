import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LIST_ID,
  REALTIME_SYNC_DEBOUNCE_MS,
  createDB,
  createTodoStore,
  normalizeDb,
  type DB,
  type PlatformAdapter,
} from "@macrohard-todo/core";

function createRealtimeSyncAdapter(options?: {
  initialDb?: DB;
  uploadGate?: () => Promise<void>;
}) {
  const kv = new Map<string, string>();
  const secrets = new Map<string, string>([["webdav-password", "pass"]]);
  let storedDb: DB | null = options?.initialDb ?? null;
  let remoteBody: string | null = null;
  let uploadCount = 0;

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
    attachmentRead: async () => "",
    attachmentSave: async () => {},
    attachmentExists: async () => false,
    attachmentDelete: async () => {},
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
    webdavDownload: async () =>
      remoteBody ? { body: remoteBody, etag: `"v${uploadCount}"` } : null,
    webdavUpload: async (_url, _user, _pass, body) => {
      if (options?.uploadGate) {
        await options.uploadGate();
      }
      uploadCount += 1;
      remoteBody = body;
      return {
        status: 201,
        precondition: false,
        etag: `"v${uploadCount}"`,
      };
    },
    webdavMkcol: async () => ({ status: 201 }),
    webdavUploadBinary: async () => ({ status: 201 }),
    webdavDownloadBinary: async () => null,
    kvGet: (k) => kv.get(k) ?? null,
    kvSet: (k, v) => {
      kv.set(k, v);
    },
    kvGetSync: (k) => kv.get(k) ?? null,
  };

  return {
    adapter,
    getUploadCount: () => uploadCount,
    getRemoteDb: () => (remoteBody ? (JSON.parse(remoteBody) as DB) : null),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("packages/core: realtime WebDAV auto-sync on change (#28)", () => {
  it("defaults webdavAutoSyncOnChange to false in normalizeDb and respects explicit boolean", () => {
    expect(normalizeDb({ deviceId: "d1" }).settings.webdavAutoSyncOnChange).toBe(
      false,
    );
    expect(
      normalizeDb({
        deviceId: "d1",
        settings: {
          ...createDB("d1").settings,
          webdavAutoSyncOnChange: true,
        },
      }).settings.webdavAutoSyncOnChange,
    ).toBe(true);
  });

  it("does not trigger sync after mutations when webdavAutoSyncOnChange is disabled", async () => {
    const db = createDB("dev_off");
    db.settings.webdavUrl = "https://webdav.example.com/";
    db.settings.webdavUser = "mht";
    db.settings.webdavAutoSyncOnChange = false;

    const harness = createRealtimeSyncAdapter({ initialDb: db });
    const store = createTodoStore(harness.adapter);
    await store.getState().init();

    store.getState().addTask({ listId: DEFAULT_LIST_ID, title: "Local only" });
    await vi.advanceTimersByTimeAsync(REALTIME_SYNC_DEBOUNCE_MS * 3);

    expect(harness.getUploadCount()).toBe(0);
  });

  it("debounces rapid task edits into a single WebDAV sync and ignores pure local settings changes", async () => {
    const db = createDB("dev_rt");
    db.settings.webdavUrl = "https://webdav.example.com/";
    db.settings.webdavUser = "mht";
    db.settings.webdavAutoSyncOnChange = true;

    const harness = createRealtimeSyncAdapter({ initialDb: db });
    const store = createTodoStore(harness.adapter);
    await store.getState().init();

    const id = store
      .getState()
      .addTask({ listId: DEFAULT_LIST_ID, title: "Step 1" })!;
    await vi.advanceTimersByTimeAsync(500);
    store.getState().updateTask(id, { title: "Step 1 edited" });
    store.getState().toggleImportance(id);

    // 防抖时间未到不上传
    await vi.advanceTimersByTimeAsync(REALTIME_SYNC_DEBOUNCE_MS - 100);
    expect(harness.getUploadCount()).toBe(0);

    // 防抖到期后合并成一次上传
    await vi.advanceTimersByTimeAsync(200);
    expect(harness.getUploadCount()).toBe(1);
    expect(harness.getRemoteDb()?.tasks.find((t) => t.id === id)?.title).toBe(
      "Step 1 edited",
    );

    // 纯本地设置变更（以及 syncNow 写回 lastSyncAt）不触发新的同步循环
    store.getState().updateSettings({ sidebarWidth: 280 });
    store.getState().setSort("smart:myday", "due");
    await vi.advanceTimersByTimeAsync(REALTIME_SYNC_DEBOUNCE_MS * 3);
    expect(harness.getUploadCount()).toBe(1);
  });

  it("queues a follow-up sync when an edit occurs while a sync is already in flight", async () => {
    const db = createDB("dev_inflight");
    db.settings.webdavUrl = "https://webdav.example.com/";
    db.settings.webdavUser = "mht";
    db.settings.webdavAutoSyncOnChange = true;

    let releaseFirstUpload: (() => void) | null = null;
    let firstBlocked = true;
    const harness = createRealtimeSyncAdapter({
      initialDb: db,
      uploadGate: () => {
        if (!firstBlocked) return Promise.resolve();
        firstBlocked = false;
        return new Promise<void>((resolve) => {
          releaseFirstUpload = resolve;
        });
      },
    });
    const store = createTodoStore(harness.adapter);
    await store.getState().init();

    // 触发第一次同步并阻塞在上传中
    const firstId = store
      .getState()
      .addTask({ listId: DEFAULT_LIST_ID, title: "First" })!;
    await vi.advanceTimersByTimeAsync(REALTIME_SYNC_DEBOUNCE_MS);
    expect(store.getState().sync.running).toBe(true);

    // 同步进行中又修改任务 -> 排队等待后续同步
    store.getState().updateTask(firstId, { title: "Updated during sync" });

    // 放行第一次上传
    releaseFirstUpload!();
    await vi.advanceTimersByTimeAsync(50);
    expect(harness.getUploadCount()).toBe(1);

    // 防抖后自动补发第二次同步，把同步期间的修改推上去
    await vi.advanceTimersByTimeAsync(REALTIME_SYNC_DEBOUNCE_MS + 100);
    expect(harness.getUploadCount()).toBe(2);
    expect(
      harness.getRemoteDb()?.tasks.find((t) => t.id === firstId)?.title,
    ).toBe("Updated during sync");
  });

  it("cancels a pending realtime sync when the user turns off the switch", async () => {
    const db = createDB("dev_cancel");
    db.settings.webdavUrl = "https://webdav.example.com/";
    db.settings.webdavUser = "mht";
    db.settings.webdavAutoSyncOnChange = true;

    const harness = createRealtimeSyncAdapter({ initialDb: db });
    const store = createTodoStore(harness.adapter);
    await store.getState().init();

    store.getState().addTask({ listId: DEFAULT_LIST_ID, title: "Cancel me" });
    await vi.advanceTimersByTimeAsync(500);
    store.getState().updateSettings({ webdavAutoSyncOnChange: false });

    await vi.advanceTimersByTimeAsync(REALTIME_SYNC_DEBOUNCE_MS * 2);
    expect(harness.getUploadCount()).toBe(0);
  });
});
