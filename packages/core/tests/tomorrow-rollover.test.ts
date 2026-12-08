import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LIST_ID,
  addDaysISO,
  computeAppBadgeCount,
  createDB,
  createTask,
  createTodoStore,
  defaultCollapsedSections,
  eligibleMyDayRolloverTasks,
  headerInfo,
  isSmartViewVisible,
  isTaskInMyDay,
  isTaskInTomorrow,
  myDaySuggestionGroups,
  myDaySuggestions,
  normalizeDb,
  setActiveLocale,
  smartCounts,
  smartTheme,
  tasksForView,
  completedTasksForView,
  todayISO,
  tomorrowISO,
  tomorrowSuggestionGroups,
  yesterdayISO,
  type DB,
  type PlatformAdapter,
} from "../src";

function makeMemoryAdapter(initialDb?: Partial<DB>): PlatformAdapter {
  let saved: DB | null = initialDb ? normalizeDb(initialDb) : null;
  const kv = new Map<string, string>();
  return {
    loadDb: async () => ({ db: saved, path: "memory" }),
    saveDb: async (db) => {
      saved = db;
    },
    exportData: async () => {},
    importData: async () => "",
    attachmentAdd: async () => {
      throw new Error("not implemented");
    },
    attachmentRead: async () => "",
    attachmentSave: async () => {},
    attachmentExists: async () => false,
    attachmentDelete: async () => {},
    attachmentReveal: async () => {},
    secretSet: async () => {},
    secretGet: async () => null,
    secretDelete: async () => {},
    kvGet: async (k) => kv.get(k) ?? null,
    kvSet: async (k, v) => {
      kv.set(k, v);
    },
    cryptoEncrypt: async (_p, text) => text,
    cryptoDecrypt: async (_p, payload) => payload,
    webdavTest: async () => ({ status: 200 }),
    webdavDownload: async () => null,
    webdavUpload: async () => ({ status: 200, precondition: true, etag: null }),
    webdavMkcol: async () => ({ status: 201 }),
    webdavUploadBinary: async () => ({ status: 200 }),
    webdavDownloadBinary: async () => null,
  };
}

describe("Tomorrow view, overdue auto-include & My Day rollover (#11)", () => {
  beforeEach(() => {
    setActiveLocale("zh-CN");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("normalizeDb preserves backward compatibility with legacy todo-data.json", () => {
    const legacy = normalizeDb({
      deviceId: "dev_legacy",
      settings: {
        // simulate older DB missing tomorrow / showOverdueInMyDay / myDayRollover
        smartListVisibility: {
          important: true,
          planned: false,
          all: true,
          completed: true,
        } as DB["settings"]["smartListVisibility"],
        myDayRollover: "invalid_value" as DB["settings"]["myDayRollover"],
        myDayRolloverWatermark: "not-a-date",
      } as DB["settings"],
    });

    expect(legacy.settings.smartListVisibility.tomorrow).toBe(false);
    expect(legacy.settings.smartListVisibility.planned).toBe(false);
    expect(legacy.settings.showOverdueInMyDay).toBe(false);
    expect(legacy.settings.myDayRollover).toBe("off");
    expect(legacy.settings.myDayRolloverWatermark).toBeUndefined();

    const counts = smartCounts(legacy);
    expect(isSmartViewVisible(legacy, "tomorrow", counts)).toBe(false);
  });

  it("filters tomorrow tasks by myDay and dueDate=tomorrow (respecting showDueTodayInMyDay)", () => {
    const today = todayISO();
    const tomorrow = tomorrowISO(today);
    const db = createDB("dev_1");
    const tManual = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Plan tomorrow manually",
      myDay: tomorrow,
      order: 0,
    });
    const tDueTomorrow = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Due tomorrow",
      dueDate: tomorrow,
      order: 1,
    });
    const tToday = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Today only",
      myDay: today,
      order: 2,
    });
    const tCompletedTomorrow = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Done tomorrow",
      myDay: tomorrow,
      completed: true,
      completedAt: Date.now(),
      order: 3,
    });
    db.tasks.push(tManual, tDueTomorrow, tToday, tCompletedTomorrow);

    expect(isTaskInTomorrow(tManual, tomorrow, true)).toBe(true);
    expect(isTaskInTomorrow(tDueTomorrow, tomorrow, true)).toBe(true);
    expect(isTaskInTomorrow(tDueTomorrow, tomorrow, false)).toBe(false);

    const viewTasks = tasksForView(db, { type: "smart", id: "tomorrow" });
    expect(viewTasks.map((t) => t.id)).toEqual([tManual.id, tDueTomorrow.id]);
    expect(completedTasksForView(db, { type: "smart", id: "tomorrow" }).map((t) => t.id)).toEqual([
      tCompletedTomorrow.id,
    ]);
    expect(smartCounts(db).tomorrow).toBe(2);

    // Turning off showDueTodayInMyDay excludes due-tomorrow-only tasks
    db.settings.showDueTodayInMyDay = false;
    expect(tasksForView(db, { type: "smart", id: "tomorrow" }).map((t) => t.id)).toEqual([
      tManual.id,
    ]);
    expect(smartCounts(db).tomorrow).toBe(1);

    // Header info & collapsed sections & theme fallback
    expect(headerInfo(db, { type: "smart", id: "tomorrow" }, "zh-CN")).toEqual({
      title: "明天",
      subtitle: tomorrow,
    });
    expect(headerInfo(db, { type: "smart", id: "tomorrow" }, "en")).toEqual({
      title: "Tomorrow",
      subtitle: tomorrow,
    });
    expect(defaultCollapsedSections("smart:tomorrow")).toEqual(["completed"]);

    db.shared.mydayTheme = {
      value: { preset: "dawn" },
      updatedAt: 1,
      updatedBy: "dev_1",
    };
    expect(smartTheme(db, "tomorrow")).toEqual({ preset: "dawn" });
  });

  it("includes incomplete overdue tasks in My Day, badge, and excludes them from suggestions when showOverdueInMyDay is enabled", () => {
    const today = todayISO();
    const yesterday = yesterdayISO(today);
    const db = createDB("dev_1");
    const overdueActive = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Overdue active",
      dueDate: yesterday,
      order: 0,
    });
    const overdueDone = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Overdue completed",
      dueDate: yesterday,
      completed: true,
      completedAt: Date.now(),
      order: 1,
    });
    db.tasks.push(overdueActive, overdueDone);

    // Default: showOverdueInMyDay = false
    expect(isTaskInMyDay(overdueActive, today, { includeDueToday: true, includeOverdue: false })).toBe(
      false,
    );
    expect(tasksForView(db, { type: "smart", id: "myday" })).toHaveLength(0);
    expect(computeAppBadgeCount(db, { mode: "myday", today })).toBe(0);
    expect(myDaySuggestions(db).map((t) => t.id)).toEqual([overdueActive.id]);

    // Enabled: showOverdueInMyDay = true
    db.settings.showOverdueInMyDay = true;
    expect(tasksForView(db, { type: "smart", id: "myday" }).map((t) => t.id)).toEqual([
      overdueActive.id,
    ]);
    // Completed overdue tasks should NOT pollute My Day's completed section
    expect(completedTasksForView(db, { type: "smart", id: "myday" })).toHaveLength(0);
    expect(smartCounts(db).myday).toBe(1);
    expect(computeAppBadgeCount(db, { mode: "myday", today })).toBe(1);
    // Already in My Day -> excluded from suggestions (no duplicate)
    expect(myDaySuggestions(db)).toHaveLength(0);
    expect(myDaySuggestionGroups(db)).toHaveLength(0);
  });

  it("supports cross-weekend rollover with watermark safety across off / prompt / auto modes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 7, 9, 0, 0));
    const mon = "2026-12-07";
    const tue = "2026-12-08";
    const fri = "2026-12-04";
    const ancient = "2026-09-01";

    const db = createDB("dev_1");
    db.settings.myDayRollover = "prompt";
    db.settings.myDayRolloverWatermark = fri;

    const friTask = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Send weekly report",
      myDay: fri,
      order: 0,
    });
    const ancientTask = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Ancient task",
      myDay: ancient,
      order: 1,
    });
    const completedFri = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Done Friday",
      myDay: fri,
      completed: true,
      completedAt: 100,
      order: 2,
    });
    db.tasks.push(friTask, ancientTask, completedFri);

    // Pure eligibility check on Monday: Friday task eligible, ancient & completed excluded
    expect(eligibleMyDayRolloverTasks(db, mon).map((t) => t.id)).toEqual([friTask.id]);

    // Prompt mode: accept rolls over to Monday and advances watermark to Monday
    const storePrompt = createTodoStore(makeMemoryAdapter(db));
    await storePrompt.getState().init();
    storePrompt.getState().checkMyDayRollover(mon);
    expect(storePrompt.getState().pendingRolloverTaskIds).toEqual([friTask.id]);

    storePrompt.getState().acceptMyDayRollover(mon);
    expect(storePrompt.getState().pendingRolloverTaskIds).toEqual([]);
    expect(storePrompt.getState().db.tasks.find((t) => t.id === friTask.id)?.myDay).toBe(mon);
    expect(storePrompt.getState().db.settings.myDayRolloverWatermark).toBe(mon);

    // Next day (Tuesday): friTask (now myDay=mon >= watermark mon) is eligible again if still incomplete
    storePrompt.getState().checkMyDayRollover(tue);
    expect(storePrompt.getState().pendingRolloverTaskIds).toEqual([friTask.id]);

    // Dismissing on Tuesday advances watermark to Tuesday; friTask won't prompt again on Wednesday
    storePrompt.getState().dismissMyDayRollover(tue);
    expect(storePrompt.getState().pendingRolloverTaskIds).toEqual([]);
    expect(storePrompt.getState().db.settings.myDayRolloverWatermark).toBe(tue);
    expect(storePrompt.getState().db.tasks.find((t) => t.id === friTask.id)?.myDay).toBe(mon);
    storePrompt.getState().checkMyDayRollover(addDaysISO(tue, 1));
    expect(storePrompt.getState().pendingRolloverTaskIds).toEqual([]);
  });

  it("auto mode rolls over Friday tasks on Monday and updates watermark automatically", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 7, 9, 0, 0));
    const mon = "2026-12-07";
    const fri = "2026-12-04";
    const db = createDB("dev_1");
    db.settings.myDayRollover = "auto";
    db.settings.myDayRolloverWatermark = fri;
    const friTask = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Roll me automatically",
      myDay: fri,
      order: 0,
    });
    db.tasks.push(friTask);

    const store = createTodoStore(makeMemoryAdapter(db));
    await store.getState().init();
    store.getState().checkMyDayRollover(mon);

    expect(store.getState().pendingRolloverTaskIds).toEqual([]);
    expect(store.getState().db.tasks.find((t) => t.id === friTask.id)?.myDay).toBe(mon);
    expect(store.getState().db.settings.myDayRolloverWatermark).toBe(mon);
  });

  it("switching off -> prompt initializes watermark to yesterday so ancient tasks are ignored, and addTask accepts explicit myDay ISO date", async () => {
    const today = todayISO();
    const yesterday = yesterdayISO(today);
    const tomorrow = tomorrowISO(today);
    const ancient = addDaysISO(today, -30);

    const db = createDB("dev_1");
    const tAncient = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "30 days ago",
      myDay: ancient,
      order: 0,
    });
    const tYesterday = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Yesterday task",
      myDay: yesterday,
      order: 1,
    });
    db.tasks.push(tAncient, tYesterday);

    const store = createTodoStore(makeMemoryAdapter(db));
    await store.getState().init();
    expect(store.getState().pendingRolloverTaskIds).toEqual([]);

    store.getState().updateSettings({ myDayRollover: "prompt" });
    expect(store.getState().db.settings.myDayRolloverWatermark).toBe(yesterday);
    expect(store.getState().pendingRolloverTaskIds).toEqual([tYesterday.id]);

    // Turning off clears pending prompt
    store.getState().updateSettings({ myDayRollover: "off" });
    expect(store.getState().pendingRolloverTaskIds).toEqual([]);

    // addTask with explicit tomorrow ISO date
    const createdId = store.getState().addTask({
      listId: DEFAULT_LIST_ID,
      title: "Tomorrow explicit",
      myDay: tomorrow,
    });
    expect(store.getState().db.tasks.find((t) => t.id === createdId)?.myDay).toBe(tomorrow);
  });

  it("builds Tomorrow suggestion groups excluding tasks already in Tomorrow", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 9, 0, 0));
    const today = todayISO();
    const yesterday = yesterdayISO(today);
    const tomorrow = tomorrowISO();
    const nextWeek = addDaysISO(today, 5);

    const db = createDB("dev_1");
    const tInTomorrow = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Already in tomorrow",
      myDay: tomorrow,
      order: 0,
    });
    const tDueTomorrow = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Due tomorrow",
      dueDate: tomorrow,
      order: 1,
    });
    const tOverdue = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Overdue item",
      dueDate: yesterday,
      order: 2,
    });
    const tMyDayToday = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Today unfinished",
      myDay: today,
      order: 3,
    });
    const tLater = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Next week item",
      dueDate: nextWeek,
      order: 4,
    });
    const tRecent = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Recent undated",
      order: 5,
    });
    const tDone = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Completed item",
      completed: true,
      completedAt: Date.now(),
      order: 6,
    });
    db.tasks.push(
      tInTomorrow,
      tDueTomorrow,
      tOverdue,
      tMyDayToday,
      tLater,
      tRecent,
      tDone,
    );

    const groups = tomorrowSuggestionGroups(db, "zh-CN");
    expect(groups.map((g) => [g.title, g.tasks.map((x) => x.id)])).toEqual([
      ["已逾期", [tOverdue.id]],
      ["今天", [tMyDayToday.id]],
      ["稍后", [tLater.id]],
      ["最近添加", [tRecent.id]],
    ]);

    // When showDueTodayInMyDay is false, due-tomorrow tasks appear in Tomorrow suggestions
    db.settings.showDueTodayInMyDay = false;
    const groupsWithDueTomorrow = tomorrowSuggestionGroups(db, "zh-CN");
    expect(
      groupsWithDueTomorrow.find((g) => g.title === "明天")?.tasks.map((x) => x.id),
    ).toEqual([tDueTomorrow.id]);
  });
});
