import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSyncScheduler,
  createTodoStore,
  fingerprint,
  getActiveLocale,
  resetLogger,
  setActiveLocale,
  type DB,
  type PlatformAdapter,
} from "@macrohard-todo/core";

const start = Date.parse("2026-12-20T04:00:00Z");
const locale = getActiveLocale();

// Reduced persisted fixture from the schema at v0.3.0 (80b7698). Keep it
// independent of createDB and today's defaults, including absent optional fields.
function legacyDocument() {
  const stamps = { createdAt: start - 1000, updatedAt: start - 1000, updatedBy: "old" };
  const task = {
    ...stamps, listId: "work", kind: "todo", completed: false,
    importance: "normal", myDay: null, steps: [], attachments: [],
  };
  return JSON.stringify({
    schemaVersion: 1,
    deviceId: "old",
    lists: [
      { ...stamps, id: "list_default", name: "任务", order: 0 },
      { ...stamps, id: "work", name: "工作", groupId: "group", order: 1 },
    ],
    groups: [{ ...stamps, id: "group", name: "归档", order: 0 }],
    tasks: [
      { ...task, id: "shared", title: "交接", order: 0 },
      { ...task, id: "deleted", title: "已删除", order: 1, deletedAt: start - 500 },
    ],
    shared: {},
    settings: { webdavUrl: "https://dav.invalid/", webdavUser: "test", language: "zh-CN" },
  });
}

function simulatedDav() {
  let body = legacyDocument();
  let revision = 1;
  const tag = () => '"r' + revision + '"';
  async function device(id: string) {
    let disk: DB = { ...JSON.parse(legacyDocument()), deviceId: id };
    const requests: { time: number; status: number; bytes: number }[] = [];
    function record(status: number, data = "") {
      requests.push({ time: Date.now() - start, status, bytes: new TextEncoder().encode(data).length });
    }
    const adapter: Pick<PlatformAdapter, "loadDb" | "saveDb" | "kvSet" | "kvGet" |
      "secretGet" | "webdavDownload" | "webdavUpload"> = {
      loadDb: async () => ({ db: disk, path: "memory://release" }),
      saveDb: async db => { disk = JSON.parse(JSON.stringify(db)); },
      kvGet: () => null,
      kvSet: () => {},
      secretGet: async () => null,
      webdavDownload: async (_url, _user, _pass, validator) => {
        if (validator === tag()) {
          record(304);
          return { body: "", etag: tag(), notModified: true };
        }
        record(200, body);
        return { body, etag: tag() };
      },
      webdavUpload: async (_url, _user, _pass, content, validator) => {
        if (validator !== tag()) {
          record(412, content);
          return { status: 412, precondition: true };
        }
        record(204, content);
        body = content;
        revision++;
        return { status: 204, precondition: false, etag: tag() };
      },
    };
    const store = createTodoStore(adapter as PlatformAdapter);
    await store.getState().init();
    return { state: store.getState, requests, disk: () => disk };
  }
  return { device, remote: (): DB => JSON.parse(body) };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(start);
});

afterEach(() => {
  vi.useRealTimers();
  setActiveLocale(locale);
  resetLogger();
});

describe("v0.4 release: isolated PC and mobile stores", () => {
  it("upgrades v0.3 data and reconciles two offline editors through a conditional PUT conflict", async () => {
    const dav = simulatedDav();
    const pc = await dav.device("pc");
    const phone = await dav.device("phone");
    expect(pc.disk().settings).toMatchObject({
      webdavAutoSyncOnChange: false, eventsEnabled: true, timeblocksEnabled: true, showListAccentDots: true,
    });
    expect(fingerprint(pc.disk())).toBe(fingerprint(dav.remote()));
    pc.state().updateTask("shared", { title: "较早" });
    pc.state().addTask({ listId: "work", title: "电脑新增" });
    await vi.advanceTimersByTimeAsync(5000);
    phone.state().updateTask("shared", { title: "较晚" });
    phone.state().addTask({ listId: "work", title: "手机新增" });
    await vi.advanceTimersByTimeAsync(5000);
    expect([...pc.requests, ...phone.requests]).toHaveLength(0);
    await Promise.all([pc.state().checkRemote(), phone.state().checkRemote()]);
    const writes = [...pc.requests, ...phone.requests];
    expect(writes.filter(r => r.status === 412)).toHaveLength(1);
    expect(writes.filter(r => r.status === 204)).toHaveLength(2);
    await Promise.all([pc.state().checkRemote(), phone.state().checkRemote()]);
    const remote = dav.remote();
    expect(remote.tasks.filter(t => !t.deletedAt).map(t => t.title).sort())
      .toEqual(["电脑新增", "手机新增", "较晚"].sort());
    expect(remote.tasks.find(t => t.id === "deleted")?.deletedAt).toBe(start - 500);
    expect(remote.lists.find(l => l.id === "work")?.groupId).toBe("group");
    for (const d of [pc, phone]) {
      expect(d.state().sync.error).toBeNull();
      expect(fingerprint(d.disk())).toBe(fingerprint(remote));
    }
    await Promise.all([pc.state().checkRemote(), phone.state().checkRemote()]);
    // No alternating writes when both peers already hold the same tasks.
    expect([...pc.requests, ...phone.requests].filter(r => r.status === 204)).toHaveLength(2);
    for (const d of [pc, phone]) expect(d.requests[d.requests.length - 1].status).toBe(304);
  });

  it("bounds requests for 30 simulated minutes of active, idle and background operation", async () => {
    const dav = simulatedDav();
    const pc = await dav.device("pc");
    const phone = await dav.device("phone");
    const desktop = createSyncScheduler(pc.state().checkRemote);
    const mobile = createSyncScheduler(phone.state().checkRemote);
    try {
      for (let minute = 0; minute < 10; minute++) {
        await vi.advanceTimersByTimeAsync(60_000);
        desktop.activity();
        mobile.activity();
      }
      await vi.advanceTimersByTimeAsync(600_000);
      desktop.setMode("background");
      mobile.setMode("paused");
      await vi.advanceTimersByTimeAsync(600_000);
      for (const d of [pc, phone]) {
        const active = d.requests.filter(r => r.time <= 600_000);
        const idle = d.requests.filter(r => r.time > 600_000 && r.time <= 1_200_000);
        const background = d.requests.filter(r => r.time > 1_200_000);
        expect(active.map(r => r.time)).toEqual(Array.from({ length: 40 }, (_, i) => 6000 + i * 15000));
        expect(idle).toHaveLength(24);
        expect(background).toHaveLength(d === pc ? 10 : 0);
        expect(d.requests[0].status).toBe(200);
        expect(d.requests.slice(1).every(r => r.status === 304)).toBe(true);
        expect(d.requests.reduce((sum, r) => sum + r.bytes, 0)).toBe(new TextEncoder().encode(legacyDocument()).length);
      }
    } finally {
      desktop.dispose();
      mobile.dispose();
    }
  });
});
