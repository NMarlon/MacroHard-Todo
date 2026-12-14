import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_LIST_ID,
  buildCalendarAgendaSections,
  buildDayTimeBlocks,
  buildWeekSpanLanes,
  calendarMonthGrid,
  calendarWeekDays,
  createDB,
  createTask,
  eventsForView,
  formatCalendarWeekRange,
  getChineseDayBadge,
  groupTasksByCalendarDate,
  headerInfo,
  isCalendarItemEnded,
  listAccentColor,
  normalizeDb,
  partitionWeekCalendarTasks,
  setActiveLocale,
  smartCounts,
  taskCalendarDate,
  tasksForView,
  viewSupportsKindSwitch,
} from "../src";

describe("Calendar domain helpers & view integration (#9)", () => {
  beforeEach(() => {
    setActiveLocale("zh-CN");
  });

  it("builds aligned month grids respecting weekStartsOn (Mon vs Sun)", () => {
    // Dec 2026: Dec 1 is Tuesday, 31 days
    // Week starting Monday (1): leading Mon Nov 30 (1 day) + 31 days = 32 -> 35 cells (5 rows)
    const monGrid = calendarMonthGrid(2026, 11, 1);
    expect(monGrid).toHaveLength(35);
    expect(monGrid[0]).toEqual({
      iso: "2026-11-30",
      year: 2026,
      month: 10,
      day: 30,
      inMonth: false,
    });
    expect(monGrid[1].iso).toBe("2026-12-01");
    expect(monGrid[1].inMonth).toBe(true);
    expect(monGrid[monGrid.length - 1].iso).toBe("2027-01-03");

    // Week starting Sunday (0): leading Sun Nov 29, Mon Nov 30 (2 days) + 31 days = 33 -> 35 cells
    const sunGrid = calendarMonthGrid(2026, 11, 0);
    expect(sunGrid).toHaveLength(35);
    expect(sunGrid[0].iso).toBe("2026-11-29");

    // Feb 2026 (28 days, starts Sunday): Sun start -> exactly 28 cells (4 rows)
    const febSun = calendarMonthGrid(2026, 1, 0);
    expect(febSun).toHaveLength(28);
    expect(febSun[0].iso).toBe("2026-02-01");
    expect(febSun[27].iso).toBe("2026-02-28");
  });

  it("builds 7-day week sequences respecting weekStartsOn", () => {
    // 2026-12-09 is Wednesday
    const monWeek = calendarWeekDays("2026-12-09", 1);
    expect(monWeek.map((c) => c.iso)).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);

    const sunWeek = calendarWeekDays("2026-12-09", 0);
    expect(sunWeek[0].iso).toBe("2026-12-06");
    expect(sunWeek[6].iso).toBe("2026-12-12");
  });

  it("groups tasks by dueDate or reminderAt, sorts by completion/time/importance/order, and filters completed", () => {
    const db = createDB("dev_1");
    const tLate = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Afternoon",
      dueDate: "2026-12-08",
      dueTime: "15:00",
      order: 2,
    });
    const tEarly = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Morning",
      dueDate: "2026-12-08",
      dueTime: "09:00",
      order: 3,
    });
    const tStarUntimed = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Starred untimed",
      dueDate: "2026-12-08",
      importance: "high",
      order: 4,
    });
    const tNormalUntimed = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Normal untimed",
      dueDate: "2026-12-08",
      order: 0,
    });
    const tDone = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Completed",
      dueDate: "2026-12-08",
      completed: true,
      completedAt: Date.now(),
      order: 1,
    });
    const tReminderOnly = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Reminder only",
      reminderAt: new Date(2026, 11, 10, 10, 30, 0).getTime(),
      order: 5,
    });
    const tUnscheduled = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "No date",
      order: 6,
    });
    db.tasks.push(
      tLate,
      tEarly,
      tStarUntimed,
      tNormalUntimed,
      tDone,
      tReminderOnly,
      tUnscheduled,
    );

    expect(taskCalendarDate(tReminderOnly)).toBe("2026-12-10");
    expect(taskCalendarDate(tUnscheduled)).toBeUndefined();

    const withCompleted = groupTasksByCalendarDate(db, { includeCompleted: true });
    expect(withCompleted.get("2026-12-08")?.map((t) => t.id)).toEqual([
      tEarly.id,
      tLate.id,
      tStarUntimed.id,
      tNormalUntimed.id,
      tDone.id,
    ]);
    expect(withCompleted.get("2026-12-10")?.map((t) => t.id)).toEqual([
      tReminderOnly.id,
    ]);

    const incompleteOnly = groupTasksByCalendarDate(db, {
      includeCompleted: false,
    });
    expect(incompleteOnly.get("2026-12-08")?.map((t) => t.id)).toEqual([
      tEarly.id,
      tLate.id,
      tStarUntimed.id,
      tNormalUntimed.id,
    ]);

    const eventsOnly = groupTasksByCalendarDate(db, {
      includeCompleted: true,
      includeTodos: false,
    });
    expect(eventsOnly.size).toBe(0);

    expect(smartCounts(db).calendar).toBe(0);
    expect(tasksForView(db, { type: "smart", id: "calendar" })).toHaveLength(5);
    expect(headerInfo(db, { type: "smart", id: "calendar" }, "zh-CN")).toEqual({
      title: "日历",
    });
    expect(headerInfo(db, { type: "smart", id: "calendar" }, "en")).toEqual({
      title: "Calendar",
    });
  });

  it("exposes Chinese holiday/makeup badges and defaults smartListVisibility.calendar to true", () => {
    expect(getChineseDayBadge("2026-02-15")).toBe("holiday");
    expect(getChineseDayBadge("2026-02-14")).toBe("makeup");
    expect(getChineseDayBadge("2026-02-24")).toBeNull();
    expect(getChineseDayBadge("2030-05-01")).toBeNull();

    const db = normalizeDb({ deviceId: "dev_old" });
    expect(db.settings.smartListVisibility.calendar).toBe(true);
  });

  it("formats calendar week range cleanly without weekday commas", () => {
    expect(
      formatCalendarWeekRange(
        new Date(2026, 11, 7),
        new Date(2026, 11, 13),
        "zh-CN",
      ),
    ).toBe("2026年12月7日 – 12月13日");
    expect(
      formatCalendarWeekRange(
        new Date(2026, 6, 27),
        new Date(2026, 7, 2),
        "zh-CN",
      ),
    ).toBe("2026年7月27日 – 8月2日");
    expect(
      formatCalendarWeekRange(
        new Date(2026, 11, 28),
        new Date(2027, 0, 3),
        "zh-CN",
      ),
    ).toBe("2026年12月28日 – 2027年1月3日");

    expect(
      formatCalendarWeekRange(
        new Date(2026, 11, 7),
        new Date(2026, 11, 13),
        "en",
      ),
    ).toBe("Dec 7 – 13, 2026");
    expect(
      formatCalendarWeekRange(
        new Date(2026, 6, 27),
        new Date(2026, 7, 2),
        "en",
      ),
    ).toBe("Jul 27 – Aug 2, 2026");
    expect(
      formatCalendarWeekRange(
        new Date(2026, 11, 28),
        new Date(2027, 0, 3),
        "en",
      ),
    ).toBe("Dec 28, 2026 – Jan 3, 2027");
  });

  it("partitions multi-day timed events into week banner only without duplicating into hourly grid", () => {
    const multiDayTimed = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Hangzhou Summit",
      startDate: "2026-12-14",
      startTime: "09:00",
      dueDate: "2026-12-26",
      dueTime: "18:00",
      isAllDay: false,
      order: 0,
    });
    const singleDayTimed = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Architecture Sync",
      startDate: "2026-12-14",
      startTime: "14:00",
      dueDate: "2026-12-14",
      dueTime: "15:30",
      isAllDay: false,
      order: 1,
    });
    const allDayEvent = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Release Day",
      startDate: "2026-12-15",
      dueDate: "2026-12-15",
      isAllDay: true,
      order: 2,
    });

    const { allDayOrMulti, singleDayTimed: timed } = partitionWeekCalendarTasks([
      multiDayTimed,
      singleDayTimed,
      allDayEvent,
    ]);

    expect(allDayOrMulti.map((t) => t.id)).toEqual([
      multiDayTimed.id,
      allDayEvent.id,
    ]);
    expect(timed.map((t) => t.id)).toEqual([singleDayTimed.id]);

    const weekDates = calendarWeekDays("2026-12-14", 1).map((c) => c.iso);
    const lanes = buildWeekSpanLanes(allDayOrMulti, weekDates);
    expect(lanes.some((seg) => seg.task.id === multiDayTimed.id)).toBe(true);

    // Multi-day timed event must NOT flood hourly grid columns
    expect(buildDayTimeBlocks(timed, "2026-12-15")).toEqual([]);
    expect(buildDayTimeBlocks(timed, "2026-12-14").map((b) => b.task.id)).toEqual([
      singleDayTimed.id,
    ]);
  });

  it("groups agenda sections into chronological upcoming and collapsible past buckets without duplicating ongoing multi-day events", () => {
    const ongoing = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Ongoing Summit",
      startDate: "2026-12-12",
      dueDate: "2026-12-18",
      isAllDay: true,
      order: 0,
    });
    const pastEvent = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Past Review",
      startDate: "2026-12-10",
      dueDate: "2026-12-10",
      isAllDay: true,
      order: 1,
    });
    const earlierPast = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Earlier Kickoff",
      startDate: "2026-12-05",
      dueDate: "2026-12-05",
      isAllDay: true,
      order: 2,
    });
    const tomorrowEvent = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Tomorrow Sync",
      startDate: "2026-12-15",
      startTime: "10:00",
      dueDate: "2026-12-15",
      dueTime: "11:00",
      isAllDay: false,
      order: 3,
    });
    const unscheduled = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "todo",
      title: "Someday",
      order: 4,
    });

    const result = buildCalendarAgendaSections(
      [ongoing, pastEvent, earlierPast, tomorrowEvent, unscheduled],
      "2026-12-14",
    );

    expect(result.upcomingCount).toBe(2);
    expect(result.pastCount).toBe(2);
    expect(result.upcoming.map((s) => ({ date: s.date, isToday: s.isToday, isTomorrow: s.isTomorrow }))).toEqual([
      { date: "2026-12-14", isToday: true, isTomorrow: false },
      { date: "2026-12-15", isToday: false, isTomorrow: true },
    ]);
    expect(result.upcoming[0].tasks.map((t) => t.id)).toEqual([ongoing.id]);
    expect(result.upcoming[1].tasks.map((t) => t.id)).toEqual([tomorrowEvent.id]);
    // Past sorted newest first
    expect(result.past.map((s) => s.date)).toEqual(["2026-12-10", "2026-12-05"]);
  });

  it("exposes viewSupportsKindSwitch and eventsForView for list, important, planned, all, and completed views", () => {
    expect(viewSupportsKindSwitch({ type: "list", id: DEFAULT_LIST_ID })).toBe(true);
    expect(viewSupportsKindSwitch({ type: "list", id: "list_work" })).toBe(true);
    expect(viewSupportsKindSwitch({ type: "smart", id: "important" })).toBe(true);
    expect(viewSupportsKindSwitch({ type: "smart", id: "planned" })).toBe(true);
    expect(viewSupportsKindSwitch({ type: "smart", id: "all" })).toBe(true);
    expect(viewSupportsKindSwitch({ type: "smart", id: "completed" })).toBe(true);
    expect(viewSupportsKindSwitch({ type: "smart", id: "myday" })).toBe(false);
    expect(viewSupportsKindSwitch({ type: "smart", id: "tomorrow" })).toBe(false);
    expect(viewSupportsKindSwitch({ type: "smart", id: "calendar" })).toBe(false);

    const db = createDB("dev_1");
    const pastEvOld = createTask("dev_1", {
      listId: "list_work",
      kind: "event",
      title: "Kickoff",
      startDate: "2026-12-08",
      dueDate: "2026-12-09",
      order: 0,
    });
    const pastEvRecent = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Retro",
      startDate: "2026-12-14",
      dueDate: "2026-12-14",
      order: 1,
    });
    const workEv = createTask("dev_1", {
      listId: "list_work",
      kind: "event",
      title: "Work Summit",
      startDate: "2026-12-20",
      dueDate: "2026-12-21",
      importance: "high",
      order: 2,
    });
    const defaultEv = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Dentist",
      startDate: "2026-12-15",
      startTime: "10:00",
      dueDate: "2026-12-15",
      dueTime: "11:00",
      isAllDay: false,
      order: 3,
    });
    const workTodo = createTask("dev_1", {
      listId: "list_work",
      kind: "todo",
      title: "Prepare slides",
      importance: "high",
      order: 4,
    });
    db.tasks.push(pastEvOld, pastEvRecent, workEv, defaultEv, workTodo);

    expect(
      eventsForView(db, { type: "list", id: "list_work" }, "2026-12-15").map((t) => t.id),
    ).toEqual([pastEvOld.id, workEv.id]);
    expect(
      eventsForView(db, { type: "smart", id: "important" }, "2026-12-15").map((t) => t.id),
    ).toEqual([workEv.id]);
    expect(
      eventsForView(db, { type: "smart", id: "planned" }, "2026-12-15").map((t) => t.id),
    ).toEqual([defaultEv.id, workEv.id]);
    expect(
      eventsForView(db, { type: "smart", id: "completed" }, "2026-12-15").map((t) => t.id),
    ).toEqual([pastEvRecent.id, pastEvOld.id]);
    expect(
      eventsForView(db, { type: "smart", id: "all" }, "2026-12-15").map((t) => t.id),
    ).toEqual([pastEvOld.id, pastEvRecent.id, defaultEv.id, workEv.id]);
    expect(eventsForView(db, { type: "smart", id: "myday" }, "2026-12-15")).toEqual([]);
  });

  it("never hides calendar events when includeCompleted is false even with stale completed flag", () => {
    const db = createDB("dev_1");
    const staleEvent = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Beijing Trip",
      startDate: "2026-12-08",
      dueDate: "2026-12-08",
      isAllDay: true,
      order: 0,
    });
    staleEvent.completed = true;
    const doneTodo = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "todo",
      title: "Done Todo",
      dueDate: "2026-12-08",
      order: 1,
    });
    doneTodo.completed = true;
    db.tasks.push(staleEvent, doneTodo);

    const grouped = groupTasksByCalendarDate(db, { includeCompleted: false });
    expect((grouped.get("2026-12-08") ?? []).map((t) => t.id)).toEqual([
      staleEvent.id,
    ]);
  });

  it("places timeblocked todos on timeblock.date in hourly grid while preserving original dueDate and supports listIds filter", () => {
    const db = createDB("dev_1");
    const meeting = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Design Review",
      startDate: "2026-12-16",
      startTime: "14:00",
      dueDate: "2026-12-16",
      dueTime: "15:00",
      isAllDay: false,
      order: 0,
    });
    const focusTodo = createTask("dev_1", {
      listId: "list_work",
      kind: "todo",
      title: "Write Architecture RFC",
      dueDate: "2026-12-18",
      isAllDay: true,
      order: 1,
    });
    focusTodo.timeblock = {
      date: "2026-12-16",
      startTime: "14:30",
      endTime: "15:30",
    };
    db.tasks.push(meeting, focusTodo);

    // Appears on timeblock.date (Dec 16), not Dec 18, while dueDate stays Dec 18
    expect(focusTodo.dueDate).toBe("2026-12-18");
    expect(taskCalendarDate(focusTodo)).toBe("2026-12-16");

    const groupedAll = groupTasksByCalendarDate(db);
    expect((groupedAll.get("2026-12-16") ?? []).map((t) => t.id)).toEqual([
      meeting.id,
      focusTodo.id,
    ]);
    expect(groupedAll.get("2026-12-18")).toBeUndefined();

    // Respects listIds filter
    const groupedWork = groupTasksByCalendarDate(db, { listIds: ["list_work"] });
    expect((groupedWork.get("2026-12-16") ?? []).map((t) => t.id)).toEqual([
      focusTodo.id,
    ]);

    // Partition places timeblocked all-day todo in hourly singleDayTimed
    const { allDayOrMulti, singleDayTimed } = partitionWeekCalendarTasks([
      meeting,
      focusTodo,
    ]);
    expect(allDayOrMulti).toEqual([]);
    expect(singleDayTimed.map((t) => t.id)).toEqual([meeting.id, focusTodo.id]);

    // Overlaps side-by-side with event in buildDayTimeBlocks
    const blocks = buildDayTimeBlocks(singleDayTimed, "2026-12-16");
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toMatchObject({
      task: meeting,
      startMinutes: 14 * 60,
      endMinutes: 15 * 60,
      totalColumns: 2,
      isTimeblock: false,
    });
    expect(blocks[1]).toMatchObject({
      task: focusTodo,
      startMinutes: 14 * 60 + 30,
      endMinutes: 15 * 60 + 30,
      totalColumns: 2,
      isTimeblock: true,
    });

    // List accent color resolves explicit accent > color theme > preset hue > image slate > default blue
    expect(listAccentColor(undefined, false)).toBe("#0f6cbd");
    expect(listAccentColor(undefined, true)).toBe("#58a6ff");
    expect(
      listAccentColor({ color: "linear-gradient(135deg,#e46b67,#d14545)" }, false),
    ).toBe("#d14545");
    expect(listAccentColor({ preset: "forest" }, false)).toBe("#2d7a4f");
    expect(listAccentColor({ preset: "sakura" }, false)).toBe("#d65a8a");
    expect(
      listAccentColor({ preset: "forest", accent: "#c2396a" }, false),
    ).toBe("#c2396a");
    expect(listAccentColor({ accent: "#107c10" }, true)).not.toBe("#107c10");
  });

  it("identifies ended calendar items (completed todos + past events) and filters them cleanly", () => {
    const db = createDB("dev_1");
    const today = "2026-12-14";
    const pastEvent = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Past conference",
      startDate: "2026-12-10",
      dueDate: "2026-12-11",
    });
    const ongoingSpanEvent = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Ongoing sprint",
      startDate: "2026-12-12",
      dueDate: "2026-12-16",
    });
    const doneTodo = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Finished todo",
      dueDate: "2026-12-14",
      completed: true,
      completedAt: Date.now(),
    });
    const openTodo = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Open todo",
      dueDate: "2026-12-14",
    });
    db.tasks.push(pastEvent, ongoingSpanEvent, doneTodo, openTodo);

    expect(isCalendarItemEnded(pastEvent, today)).toBe(true);
    expect(isCalendarItemEnded(ongoingSpanEvent, today)).toBe(false);
    expect(isCalendarItemEnded(doneTodo, today)).toBe(true);
    expect(isCalendarItemEnded(openTodo, today)).toBe(false);

    // Default includes both ended and active items for review
    const allGrouped = groupTasksByCalendarDate(db, { today });
    expect((allGrouped.get("2026-12-10") ?? []).map((t) => t.id)).toEqual([pastEvent.id]);
    expect((allGrouped.get("2026-12-14") ?? []).map((t) => t.id)).toContain(doneTodo.id);
    expect((allGrouped.get("2026-12-14") ?? []).map((t) => t.id)).toContain(openTodo.id);

    // Hiding ended removes completed todos and past events while preserving ongoing span events & open todos
    const activeOnly = groupTasksByCalendarDate(db, {
      includeCompleted: false,
      includePastEvents: false,
      today,
    });
    expect(activeOnly.get("2026-12-10")).toBeUndefined();
    expect((activeOnly.get("2026-12-14") ?? []).map((t) => t.id)).toEqual([
      ongoingSpanEvent.id,
      openTodo.id,
    ]);
  });
});
