import { describe, expect, it } from "vitest";
import {
  buildMyDayWidgetSnapshot,
  buildWidgetCalendarSnapshot,
  listAccentColor,
  widgetCompletionTarget,
  type WidgetCalendarSnapshot,
} from "../src";
import {
  WIDGET_V6_LIST_IDS,
  WIDGET_V6_NOW,
  WIDGET_V6_NOW_TIME,
  WIDGET_V6_TASK_IDS,
  WIDGET_V6_TODAY,
  createWidgetV6SampleDb,
} from "./fixtures/widget-v6-sample";

function buildSampleSnapshot(
  overrides: Parameters<typeof buildWidgetCalendarSnapshot>[1] = {},
): WidgetCalendarSnapshot {
  return buildWidgetCalendarSnapshot(createWidgetV6SampleDb(), {
    today: WIDGET_V6_TODAY,
    now: WIDGET_V6_NOW,
    nowTime: WIDGET_V6_NOW_TIME,
    locale: "zh-CN",
    rangeStart: "2026-11-30",
    rangeEnd: "2027-01-03",
    ...overrides,
  });
}

function dayOf(snap: WidgetCalendarSnapshot, date: string) {
  const day = snap.days.find((d) => d.date === date);
  if (!day) throw new Error(`missing day ${date}`);
  return day;
}

describe("buildWidgetCalendarSnapshot", () => {
  it("exposes a versioned, loaded snapshot with range, clock and all active sources", () => {
    const snap = buildSampleSnapshot();
    expect(snap.version).toBe(2);
    expect(snap.loaded).toBe(true);
    expect(snap.rangeStart).toBe("2026-11-30");
    expect(snap.rangeEnd).toBe("2027-01-03");
    expect(snap.today).toBe(WIDGET_V6_TODAY);
    expect(snap.updatedAt).toBe(WIDGET_V6_NOW);
    expect(snap.locale).toBe("zh-CN");
    expect(snap.weekStartsOn).toBe(1);
    expect(snap.days).toHaveLength(35);
    expect(snap.days[0].date).toBe("2026-11-30");
    expect(snap.days[snap.days.length - 1].date).toBe("2027-01-03");
    // 不包含已删除清单；已删除清单上的任务也不得泄漏
    const sourceIds = snap.sources.map((s) => s.id);
    expect(sourceIds).toContain(WIDGET_V6_LIST_IDS.work);
    expect(sourceIds).not.toContain(WIDGET_V6_LIST_IDS.deleted);
    expect(snap.selectedSourceIds).toEqual(sourceIds);
    const titles = snap.days.flatMap((d) => d.items.map((i) => i.title));
    expect(titles).not.toContain("不应显示");
    expect(snap.list.entries.map((e) => e.title)).not.toContain("不应显示");
  });

  it("matches main calendar semantics for cross-day all-day events and ended status", () => {
    const snap = buildSampleSnapshot();
    const day15 = dayOf(snap, "2026-12-15");
    const day16 = dayOf(snap, "2026-12-16");

    const visit15 = day15.items.find((i) => i.taskId === WIDGET_V6_TASK_IDS.visit);
    const visit16 = day16.items.find((i) => i.taskId === WIDGET_V6_TASK_IDS.visit);
    expect(visit15).toMatchObject({
      kind: "event",
      display: "allDayEvent",
      allDay: true,
      status: "open",
      ended: false,
      checkable: false,
      startDate: "2026-12-15",
      endDate: "2026-12-16",
      spanDayIndex: 1,
      spanDays: 2,
      continuesBefore: false,
      continuesAfter: true,
    });
    expect(visit16).toMatchObject({
      date: "2026-12-16",
      spanDayIndex: 2,
      spanDays: 2,
      continuesBefore: true,
      continuesAfter: false,
    });

    const ended = dayOf(snap, "2026-12-14").items.find(
      (i) => i.taskId === WIDGET_V6_TASK_IDS.endedEvent,
    );
    expect(ended).toMatchObject({
      kind: "event",
      display: "event",
      status: "ended",
      ended: true,
      checkable: false,
      completed: false,
      startTime: "10:00",
      endTime: "11:00",
    });
    expect(widgetCompletionTarget(ended!)).toBeNull();
  });

  it("keeps timeblock and next-day due as two time meanings while deduping the list entry", () => {
    const snap = buildSampleSnapshot();
    const day15 = dayOf(snap, "2026-12-15");
    const day16 = dayOf(snap, "2026-12-16");

    const focus = day15.items.find(
      (i) =>
        i.taskId === WIDGET_V6_TASK_IDS.designFocus && i.display === "timeblock",
    );
    expect(focus).toMatchObject({
      display: "timeblock",
      kind: "todo",
      checkable: true,
      completed: false,
      startDate: "2026-12-15",
      endDate: "2026-12-15",
      startTime: "13:30",
      endTime: "14:30",
      dueDate: "2026-12-16",
      dueTime: "10:00",
      live: true,
      status: "open",
    });
    expect(focus?.timeblock).toEqual({
      date: "2026-12-15",
      startTime: "13:30",
      endTime: "14:30",
    });

    const due = day16.items.find(
      (i) =>
        i.taskId === WIDGET_V6_TASK_IDS.designFocus && i.display === "due",
    );
    expect(due).toMatchObject({
      display: "due",
      kind: "todo",
      checkable: true,
      dueDate: "2026-12-16",
      dueTime: "10:00",
      status: "open",
      allDay: false,
    });
    expect(due?.timeblock).toEqual(focus?.timeblock);
    expect(due?.key).not.toBe(focus?.key);
    expect(due?.taskId).toBe(focus?.taskId);

    const listMatches = snap.list.entries.filter(
      (e) => e.taskId === WIDGET_V6_TASK_IDS.designFocus,
    );
    expect(listMatches).toHaveLength(1);
    expect(listMatches[0]).toMatchObject({
      dueDate: "2026-12-16",
      dueTime: "10:00",
      timeblock: {
        date: "2026-12-15",
        startTime: "13:30",
        endTime: "14:30",
      },
    });

    // 同一待办的各个展示都指向同一 taskId，完成 / 恢复只作用于原始待办
    expect(widgetCompletionTarget(focus!)).toEqual({
      taskId: WIDGET_V6_TASK_IDS.designFocus,
      complete: true,
    });
    expect(widgetCompletionTarget(due!)).toEqual({
      taskId: WIDGET_V6_TASK_IDS.designFocus,
      complete: true,
    });
    expect(widgetCompletionTarget(listMatches[0])).toEqual({
      taskId: WIDGET_V6_TASK_IDS.designFocus,
      complete: true,
    });
  });

  it("keeps due information when timeblocks are disabled", () => {
    const snap = buildSampleSnapshot({ includeTimeblocks: false });
    const day15 = dayOf(snap, "2026-12-15");
    expect(
      day15.items.some((i) => i.taskId === WIDGET_V6_TASK_IDS.designFocus),
    ).toBe(false);
    const due = dayOf(snap, "2026-12-16").items.find(
      (i) => i.taskId === WIDGET_V6_TASK_IDS.designFocus,
    );
    expect(due).toMatchObject({
      display: "due",
      dueDate: "2026-12-16",
      dueTime: "10:00",
    });
    expect(due?.timeblock).toBeUndefined();
    const entry = snap.list.entries.find(
      (e) => e.taskId === WIDGET_V6_TASK_IDS.designFocus,
    );
    expect(entry).toMatchObject({ dueDate: "2026-12-16", dueTime: "10:00" });
    expect(entry?.timeblock).toBeUndefined();
  });

  it("computes timed overlaps using injected current clock", () => {
    const snap = buildSampleSnapshot();
    const day15 = dayOf(snap, "2026-12-15");
    expect(day15.overlaps).toHaveLength(1);
    expect(day15.overlaps[0]).toMatchObject({
      startTime: "14:00",
      endTime: "14:20",
      minutes: 20,
      maxConcurrent: 2,
    });
    expect(day15.overlaps[0].itemKeys).toEqual(
      expect.arrayContaining([
        expect.stringContaining(WIDGET_V6_TASK_IDS.sync),
        expect.stringContaining(WIDGET_V6_TASK_IDS.designFocus),
      ]),
    );
    // 没有重叠的日期不产生提示
    expect(dayOf(snap, "2026-12-16").overlaps).toEqual([]);
  });

  it("marks overdue todos from injected nowTime rather than wall-clock time", () => {
    const late = buildSampleSnapshot({ nowTime: "13:40" });
    const quoteLate = dayOf(late, "2026-12-15").items.find(
      (i) => i.taskId === WIDGET_V6_TASK_IDS.quote,
    );
    expect(quoteLate).toMatchObject({ status: "overdue", overdue: true });
    expect(widgetCompletionTarget(quoteLate!)).toEqual({
      taskId: WIDGET_V6_TASK_IDS.quote,
      complete: true,
    });

    const early = buildSampleSnapshot({ nowTime: "10:30" });
    const quoteEarly = dayOf(early, "2026-12-15").items.find(
      (i) => i.taskId === WIDGET_V6_TASK_IDS.quote,
    );
    expect(quoteEarly).toMatchObject({ status: "open", overdue: false });
  });

  it("distinguishes recurring occurrences and applies completion visibility toggle", () => {
    const defaultSnap = buildSampleSnapshot();
    const day15 = dayOf(defaultSnap, "2026-12-15");
    const weekB = day15.items.find(
      (i) => i.taskId === WIDGET_V6_TASK_IDS.weeklyB,
    );
    const weekA = dayOf(defaultSnap, "2026-12-08").items.find(
      (i) => i.taskId === WIDGET_V6_TASK_IDS.weeklyA,
    );
    expect(weekB?.occurrenceId).toBe("series_weekly:2026-12-15");
    expect(weekA?.occurrenceId).toBe("series_weekly:2026-12-08");
    expect(weekB?.key).not.toBe(weekA?.key);

    // 默认隐藏已完成待办
    expect(
      day15.items.some((i) => i.taskId === WIDGET_V6_TASK_IDS.doneToday),
    ).toBe(false);
    expect(
      defaultSnap.list.entries.some(
        (e) => e.taskId === WIDGET_V6_TASK_IDS.doneToday,
      ),
    ).toBe(false);

    const withCompleted = buildSampleSnapshot({ includeCompleted: true });
    const done = dayOf(withCompleted, "2026-12-15").items.find(
      (i) => i.taskId === WIDGET_V6_TASK_IDS.doneToday,
    );
    expect(done).toMatchObject({ status: "completed", completed: true });
    expect(widgetCompletionTarget(done!)).toEqual({
      taskId: WIDGET_V6_TASK_IDS.doneToday,
      complete: false,
    });
    const doneList = withCompleted.list.entries.find(
      (e) => e.taskId === WIDGET_V6_TASK_IDS.doneToday,
    );
    expect(doneList?.status).toBe("completed");
    // 已完成待办排在清单末尾
    expect(withCompleted.list.entries[withCompleted.list.entries.length - 1].taskId).toBe(
      WIDGET_V6_TASK_IDS.doneToday,
    );
  });

  it("sorts list entries by due date/time and dedupes every source todo once", () => {
    const snap = buildSampleSnapshot();
    const ids = snap.list.entries.map((e) => e.taskId);
    expect(new Set(ids).size).toBe(ids.length);
    // 逾期最早的待办排在最前，其余按截止日期 / 时间升序
    expect(snap.list.entries[0].taskId).toBe(WIDGET_V6_TASK_IDS.weeklyA);
    const quoteIdx = ids.indexOf(WIDGET_V6_TASK_IDS.quote);
    const minutesIdx = ids.indexOf(WIDGET_V6_TASK_IDS.minutes);
    const designIdx = ids.indexOf(WIDGET_V6_TASK_IDS.designFocus);
    const nextMonthIdx = ids.indexOf(WIDGET_V6_TASK_IDS.nextMonth);
    expect(quoteIdx).toBeGreaterThan(0);
    expect(minutesIdx).toBeGreaterThan(quoteIdx);
    expect(designIdx).toBeGreaterThan(minutesIdx);
    expect(nextMonthIdx).toBeGreaterThan(designIdx);
    // 时间块待办同时保留时间块与截止时间
    expect(snap.list.entries[designIdx]).toMatchObject({
      status: "open",
      dueDate: "2026-12-16",
      dueTime: "10:00",
    });
    expect(snap.list.openCount).toBe(
      snap.list.entries.filter((e) => !e.completed).length,
    );
    expect(snap.list.entries.some((e) => e.checkable !== true)).toBe(false);
  });

  it("filters sources strictly and never leaks other lists or deleted sources", () => {
    const workOnly = buildSampleSnapshot({
      sourceIds: [WIDGET_V6_LIST_IDS.work],
    });
    expect(workOnly.hasValidSource).toBe(true);
    expect(workOnly.selectedSourceIds).toEqual([WIDGET_V6_LIST_IDS.work]);
    expect(workOnly.emptyReason).toBe("none");
    const allTaskIds = [
      ...workOnly.days.flatMap((d) => d.items.map((i) => i.listId)),
      ...workOnly.list.entries.map((e) => e.listId),
    ];
    expect(new Set(allTaskIds)).toEqual(new Set([WIDGET_V6_LIST_IDS.work]));
    expect(
      workOnly.days.some((d) => d.items.some((i) => i.title === "客户来访")),
    ).toBe(false);

    const deletedOnly = buildSampleSnapshot({
      sourceIds: [WIDGET_V6_LIST_IDS.deleted],
    });
    expect(deletedOnly.hasValidSource).toBe(false);
    expect(deletedOnly.selectedSourceIds).toEqual([]);
    expect(deletedOnly.emptyReason).toBe("noSource");
    expect(deletedOnly.days.every((d) => d.items.length === 0)).toBe(true);
    expect(deletedOnly.list.entries).toEqual([]);

    const emptySelection = buildSampleSnapshot({ sourceIds: [] });
    expect(emptySelection.hasValidSource).toBe(false);
    expect(emptySelection.emptyReason).toBe("noSource");

    const mixed = buildSampleSnapshot({
      sourceIds: [WIDGET_V6_LIST_IDS.deleted, WIDGET_V6_LIST_IDS.admin],
    });
    expect(mixed.selectedSourceIds).toEqual([WIDGET_V6_LIST_IDS.admin]);
    expect(
      mixed.days.every((d) =>
        d.items.every((i) => i.listId === WIDGET_V6_LIST_IDS.admin),
      ),
    ).toBe(true);
  });

  it("reports emptyReason=noItems for a valid source range without data", () => {
    const snap = buildSampleSnapshot({
      rangeStart: "2026-12-24",
      rangeEnd: "2026-12-25",
      sourceIds: [WIDGET_V6_LIST_IDS.work],
    });
    expect(snap.hasValidSource).toBe(true);
    expect(snap.days.map((d) => d.date)).toEqual(["2026-12-24", "2026-12-25"]);
    expect(snap.emptyReason).toBe("noItems");
  });

  it("applies visible limits after filtering and reports overflow counts", () => {
    const full = buildSampleSnapshot();
    const totalDay15 = dayOf(full, "2026-12-15").totalCount;
    expect(totalDay15).toBe(8);

    const limited = buildSampleSnapshot({ maxItemsPerDay: 3 });
    const day15 = dayOf(limited, "2026-12-15");
    expect(day15.items).toHaveLength(3);
    expect(day15.totalCount).toBe(totalDay15);
    expect(day15.overflowCount).toBe(totalDay15 - 3);
    // 月历规则：>3 项显示 2 项，否则显示 3 项
    const month = buildSampleSnapshot({ maxItemsPerDay: "month" });
    const monthDay15 = dayOf(month, "2026-12-15");
    expect(monthDay15.items).toHaveLength(2);
    expect(monthDay15.overflowCount).toBe(totalDay15 - 2);
    const monthDay8 = dayOf(month, "2026-12-08");
    expect(monthDay8.totalCount).toBeLessThanOrEqual(3);
    expect(monthDay8.items).toHaveLength(monthDay8.totalCount);

    const listLimited = buildSampleSnapshot({ listLimit: 2 });
    expect(listLimited.list.entries).toHaveLength(2);
    expect(listLimited.list.totalCount).toBe(full.list.totalCount);
    expect(listLimited.list.overflowCount).toBe(full.list.totalCount - 2);
  });

  it("resolves list accent colors per theme consistent with the main calendar", () => {
    const db = createWidgetV6SampleDb();
    const light = buildWidgetCalendarSnapshot(db, {
      today: WIDGET_V6_TODAY,
      now: WIDGET_V6_NOW,
      nowTime: WIDGET_V6_NOW_TIME,
      locale: "zh-CN",
      theme: "light",
      rangeStart: WIDGET_V6_TODAY,
      rangeEnd: "2026-12-16",
    });
    const dark = buildWidgetCalendarSnapshot(db, {
      today: WIDGET_V6_TODAY,
      now: WIDGET_V6_NOW,
      nowTime: WIDGET_V6_NOW_TIME,
      locale: "zh-CN",
      theme: "dark",
      rangeStart: WIDGET_V6_TODAY,
      rangeEnd: "2026-12-16",
    });

    const workList = db.lists.find((l) => l.id === WIDGET_V6_LIST_IDS.work)!;
    const workLight = light.sources.find(
      (s) => s.id === WIDGET_V6_LIST_IDS.work,
    )!;
    const workDark = dark.sources.find((s) => s.id === WIDGET_V6_LIST_IDS.work)!;
    expect(workLight.color).toBe(listAccentColor(workList.theme, false));
    expect(workLight.colorLight).toBe(listAccentColor(workList.theme, false));
    expect(workLight.colorDark).toBe(listAccentColor(workList.theme, true));
    expect(workDark.color).toBe(listAccentColor(workList.theme, true));
    expect(workDark.color).not.toBe(workLight.color);

    // 不同清单具有不同标识色，条目携带其来源颜色
    const clientLight = light.sources.find(
      (s) => s.id === WIDGET_V6_LIST_IDS.client,
    )!;
    expect(clientLight.color).not.toBe(workLight.color);
    const review = dayOf(light, WIDGET_V6_TODAY).items.find(
      (i) => i.taskId === WIDGET_V6_TASK_IDS.review,
    );
    expect(review?.color).toBe(workLight.color);
    const reviewDark = dayOf(dark, WIDGET_V6_TODAY).items.find(
      (i) => i.taskId === WIDGET_V6_TASK_IDS.review,
    );
    expect(reviewDark?.color).toBe(workDark.color);
  });

  it("preserves legacy MyDay snapshot and completion stats on the same fixture", () => {
    const db = createWidgetV6SampleDb();
    const legacy = buildMyDayWidgetSnapshot(db, {
      today: WIDGET_V6_TODAY,
      now: WIDGET_V6_NOW,
      locale: "zh-CN",
    });
    expect(legacy.version).toBe(1);
    expect(legacy.dateISO).toBe(WIDGET_V6_TODAY);
    expect(legacy.updatedAt).toBe(WIDGET_V6_NOW);
    expect(legacy.lists.length).toBeGreaterThan(0);
    expect(legacy.stats.days).toHaveLength(30);
    expect(
      legacy.stats.days.some((d) => d.iso === WIDGET_V6_TODAY && d.count >= 1),
    ).toBe(true);
  });
});
