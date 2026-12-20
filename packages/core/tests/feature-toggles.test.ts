import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LIST_ID,
  createDB,
  createTask,
  dateToISO,
  eventsForView,
  formatTimestamp,
  groupTasksByCalendarDate,
  listCounts,
  normalizeDb,
  shouldShowListAccentDot,
  smartCounts,
  taskCalendarRange,
  tasksForView,
} from "../src";

describe("optional feature toggles and list accent dot rules", () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  it("defaults feature toggles to true in normalizeDb and respects explicit booleans", () => {
    const legacy = normalizeDb({ deviceId: "dev_legacy" });
    expect(legacy.settings.eventsEnabled).toBe(true);
    expect(legacy.settings.timeblocksEnabled).toBe(true);
    expect(legacy.settings.showListAccentDots).toBe(true);
    expect(legacy.settings.smartListVisibility.calendar).toBe(true);

    const disabled = normalizeDb({
      deviceId: "dev_off",
      settings: {
        ...legacy.settings,
        eventsEnabled: false,
        timeblocksEnabled: false,
        showListAccentDots: false,
      },
    });
    expect(disabled.settings.eventsEnabled).toBe(false);
    expect(disabled.settings.timeblocksEnabled).toBe(false);
    expect(disabled.settings.showListAccentDots).toBe(false);

    const invalid = normalizeDb({
      deviceId: "dev_bad",
      settings: {
        ...legacy.settings,
        eventsEnabled: "nope" as unknown as boolean,
        timeblocksEnabled: 0 as unknown as boolean,
        showListAccentDots: null as unknown as boolean,
      },
    });
    expect(invalid.settings.eventsEnabled).toBe(true);
    expect(invalid.settings.timeblocksEnabled).toBe(true);
    expect(invalid.settings.showListAccentDots).toBe(true);
  });

  it("shows list accent dot only when enabled and an explicit accent color is set", () => {
    const on = { showListAccentDots: true };
    const off = { showListAccentDots: false };
    expect(shouldShowListAccentDot({ theme: undefined }, on)).toBe(false);
    expect(shouldShowListAccentDot({ theme: { preset: "forest" } }, on)).toBe(false);
    expect(shouldShowListAccentDot({ theme: { accent: "#c2396a" } }, on)).toBe(true);
    expect(shouldShowListAccentDot({ theme: { accent: "#c2396a" } }, off)).toBe(false);
  });

  it("hides events from views and counts when eventsEnabled is false without removing data", () => {
    const today = "2026-12-19";
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-19T12:00:00"));
    const db = normalizeDb(createDB("dev_1"));
    const todo = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Buy milk",
      myDay: today,
      dueDate: today,
    });
    const ev = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Team standup",
      startDate: today,
      dueDate: today,
    });
    db.tasks = [todo, ev];

    expect(tasksForView(db, { type: "smart", id: "myday" }, today)).toHaveLength(2);
    expect(eventsForView(db, { type: "list", id: DEFAULT_LIST_ID }, today)).toHaveLength(1);
    expect(smartCounts(db).myday).toBe(2);
    expect(smartCounts(db).all).toBe(2);
    expect(listCounts(db)[DEFAULT_LIST_ID]).toBe(2);

    db.settings.eventsEnabled = false;
    expect(tasksForView(db, { type: "smart", id: "myday" }, today).map((t) => t.id)).toEqual([
      todo.id,
    ]);
    expect(eventsForView(db, { type: "list", id: DEFAULT_LIST_ID }, today)).toHaveLength(0);
    expect(smartCounts(db).myday).toBe(1);
    expect(smartCounts(db).all).toBe(1);
    expect(smartCounts(db).calendar).toBe(0);
    expect(listCounts(db)[DEFAULT_LIST_ID]).toBe(1);
    expect(db.tasks).toHaveLength(2);
  });

  it("filters events and timeblocks in calendar range and grouping helpers", () => {
    const today = "2026-12-19";
    const db = normalizeDb(createDB("dev_1"));
    const tbOnly = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      title: "Focus block",
    });
    tbOnly.timeblock = { date: today, startTime: "09:00", endTime: "10:00" };
    const ev = createTask("dev_1", {
      listId: DEFAULT_LIST_ID,
      kind: "event",
      title: "Meeting",
      startDate: today,
      dueDate: today,
    });
    db.tasks = [tbOnly, ev];

    expect(taskCalendarRange(tbOnly, { includeTimeblocks: true })).toEqual({
      start: today,
      end: today,
    });
    expect(taskCalendarRange(tbOnly, { includeTimeblocks: false })).toBeNull();

    const both = groupTasksByCalendarDate(db, { today });
    expect(both.get(today)?.length).toBe(2);

    const noEvents = groupTasksByCalendarDate(db, { today, includeEvents: false });
    expect(noEvents.get(today)?.map((t) => t.id)).toEqual([tbOnly.id]);

    const noTimeblocks = groupTasksByCalendarDate(db, { today, includeTimeblocks: false });
    expect(noTimeblocks.get(today)?.map((t) => t.id)).toEqual([ev.id]);
  });

  it("formats ISO dates and timestamps consistently without date-fns format overhead", () => {
    const d = new Date(2026, 0, 5, 7, 9, 0);
    expect(dateToISO(d)).toBe("2026-01-05");
    expect(formatTimestamp(d.getTime())).toBe("2026-01-05 07:09");
  });
});
