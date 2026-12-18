import { describe, expect, it } from "vitest";
import {
  DEFAULT_LIST_ID,
  buildDesktopWidgetTaskListSnapshot,
  createDB,
  createTask,
  desktopWidgetListViewOptions,
  getActiveLocale,
  setActiveLocale,
  type Task,
} from "../src";

const today = "2026-12-17";

function fixture() {
  const db = createDB("widget-list");
  db.settings.language = "zh-CN";
  db.lists.push({ ...db.lists[0], id: "work", name: "工作", order: 1 });
  db.lists.push({ ...db.lists[0], id: "gone", name: "已删除", order: 2, deletedAt: 1 });
  const add = (title: string, input: Partial<Task> = {}) => {
    const task = createTask(db.deviceId, { listId: DEFAULT_LIST_ID, title, ...input });
    db.tasks.push(task);
    return task;
  };
  add("今天手动加入", { myDay: today });
  add("今日到期", { listId: "work", dueDate: today, dueTime: "17:00", order: 2 });
  add("昨天逾期", { dueDate: "2026-12-16", dueTime: "09:00", order: 3 });
  add("标星事项", { importance: "high", dueDate: "2026-12-18", order: 4 });
  add("明天计划", { dueDate: "2026-12-18", order: 5 });
  add("工作区无日期", { listId: "work", order: 6 });
  add("已经完成", { listId: "work", completed: true, completedAt: 100, dueDate: today });
  add("今日会议", {
    listId: "work",
    kind: "event",
    startDate: today,
    startTime: "09:00",
    dueDate: today,
    dueTime: "10:00",
  });
  add("昨日复盘会", {
    listId: "work",
    kind: "event",
    startDate: "2026-12-16",
    startTime: "15:00",
    dueDate: "2026-12-16",
    dueTime: "16:00",
  });
  add("明日培训", {
    kind: "event",
    startDate: "2026-12-18",
    dueDate: "2026-12-18",
    isAllDay: true,
  });
  const options = { today, now: Date.UTC(2026, 11, 17, 12), nowTime: "12:00", locale: "zh-CN" as const };
  return { db, options };
}

describe("desktop widget smart list views", () => {
  it("offers smart lists first and then active custom lists", () => {
    const { db } = fixture();
    const options = desktopWidgetListViewOptions(db, "zh-CN");
    expect(options.map((option) => option.key)).toEqual([
      "smart:myday", "smart:tomorrow", "smart:important", "smart:planned",
      "smart:all", "smart:completed", `list:${DEFAULT_LIST_ID}`, "list:work",
    ]);
    expect(options.slice(0, 6).map((option) => option.label)).toEqual([
      "我的一天", "明天", "重要", "计划内", "全部", "已完成",
    ]);
    expect(options[7]).toMatchObject({ label: "工作", kind: "list" });
  });

  it("builds My Day with today's read-only events and open todos", () => {
    const { db, options } = fixture();
    const snapshot = buildDesktopWidgetTaskListSnapshot(db, options);
    expect(snapshot).toMatchObject({
      viewKey: "smart:myday", title: "我的一天", openCount: 2, todoCount: 2, eventCount: 1, totalCount: 3, hasValidView: true,
      defaultListId: DEFAULT_LIST_ID,
    });
    expect(snapshot.entries.map((entry) => entry.title)).toEqual(["今天手动加入", "今日到期"]);
    expect(snapshot.entries[1]).toMatchObject({
      listName: "工作", checkable: true, completed: false, overdue: false, dueTime: "17:00",
    });
    expect(snapshot.events.map((event) => event.title)).toEqual(["今日会议"]);
    expect(snapshot.events[0]).toMatchObject({
      kind: "event", checkable: false, completed: false, overdue: false,
      startTime: "09:00", endTime: "10:00", ended: false, listName: "工作",
    });
  });

  it("filters Important, Planned, All and Completed with the main-app semantics", () => {
    const { db, options } = fixture();
    const titles = (viewKey: string) =>
      buildDesktopWidgetTaskListSnapshot(db, { ...options, viewKey }).entries.map((entry) => entry.title);
    expect(titles("smart:important")).toEqual(["标星事项"]);
    expect(titles("smart:planned")).toEqual(["昨天逾期", "今日到期", "标星事项", "明天计划"]);
    expect(titles("smart:all")).toEqual([
      "今天手动加入", "今日到期", "昨天逾期", "标星事项", "明天计划", "工作区无日期",
    ]);
    expect(titles("smart:completed")).toEqual(["已经完成"]);
    expect(buildDesktopWidgetTaskListSnapshot(db, { ...options, viewKey: "smart:completed" })).toMatchObject({ openCount: 0 });
    const events = (viewKey: string) => buildDesktopWidgetTaskListSnapshot(db, { ...options, viewKey }).events;
    expect(events("smart:important")).toEqual([]);
    expect(events("smart:planned").map((event) => event.title)).toEqual(["今日会议", "明日培训"]);
    expect(events("smart:all").map((event) => event.title)).toEqual(["昨日复盘会", "今日会议", "明日培训"]);
    expect(events("smart:completed").map((event) => ({ title: event.title, ended: event.ended }))).toEqual([{ title: "昨日复盘会", ended: true }]);
    expect(events("smart:tomorrow").map((event) => event.title)).toEqual(["明日培训"]);
    expect(events("smart:tomorrow")[0]).toMatchObject({ display: "allDayEvent", allDay: true, date: "2026-12-18" });
  });

  it("keeps list instances isolated and respects completed visibility and explicit sorting", () => {
    const { db, options } = fixture();
    const work = buildDesktopWidgetTaskListSnapshot(db, {
      ...options, viewKey: "list:work", includeCompleted: true,
    });
    expect(work).toMatchObject({ title: "工作", openCount: 2, todoCount: 3, eventCount: 2, totalCount: 5, defaultListId: "work" });
    expect(work.entries.map((entry) => entry.title)).toEqual(["今日到期", "工作区无日期", "已经完成"]);
    expect(work.events.map((event) => event.title)).toEqual(["昨日复盘会", "今日会议"]);
    db.settings.sortBy = { "list:work": "alpha" };
    const prevLocale = getActiveLocale();
    try {
      setActiveLocale("en");
      expect(buildDesktopWidgetTaskListSnapshot(db, { ...options, viewKey: "list:work" }).entries.map((entry) => entry.title)).toEqual(["工作区无日期", "今日到期"]);
    } finally {
      setActiveLocale(prevLocale);
    }
    expect(buildDesktopWidgetTaskListSnapshot(db, { ...options, viewKey: "smart:important" }).title).toBe("重要");
  });

  it("marks injected-time overdue tasks and removes missing timeblocks from the snapshot", () => {
    const { db, options } = fixture();
    const task = db.tasks.find((item) => item.title === "今日到期")!;
    task.timeblock = { date: today, startTime: "15:00", endTime: "16:00" };
    const late = buildDesktopWidgetTaskListSnapshot(db, { ...options, nowTime: "18:00", viewKey: "list:work" });
    expect(late.entries.find((entry) => entry.taskId === task.id)).toMatchObject({ overdue: true, status: "overdue" });
    expect(late.entries.find((entry) => entry.taskId === task.id)?.timeblock).toEqual(task.timeblock);
    const hidden = buildDesktopWidgetTaskListSnapshot(db, { ...options, viewKey: "list:work", includeTimeblocks: false });
    expect(hidden.entries.find((entry) => entry.taskId === task.id)?.timeblock).toBeUndefined();
  });

  it("reports a deleted selected list without falling back to another list", () => {
    const { db, options } = fixture();
    expect(buildDesktopWidgetTaskListSnapshot(db, { ...options, viewKey: "list:gone" })).toMatchObject({
      viewKey: "list:gone", title: "清单已不存在", entries: [], events: [], totalCount: 0, hasValidView: false,
    });
  });

  it("defaults a missing event end time without wrapping past midnight", () => {
    const { db, options } = fixture();
    db.tasks.push(createTask(db.deviceId, {
      listId: "work", title: "深夜发布", kind: "event",
      startDate: today, startTime: "23:30", dueDate: today,
    }));
    const event = buildDesktopWidgetTaskListSnapshot(db, options).events.find((item) => item.title === "深夜发布");
    expect(event).toMatchObject({ startTime: "23:30", endTime: "24:00" });
  });
});
