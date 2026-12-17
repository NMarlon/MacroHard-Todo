import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createDB,
  createDesktopWidgetInstance,
  DEFAULT_LIST_ID,
  type StoreState,
} from "@macrohard-todo/core";
import { applyWidgetEdit } from "../src/components/settings/widgetSettings";

function setup() {
  const db = createDB("desktop");
  db.lists.push({ ...db.lists[0], id: "work", name: "工作" });
  db.settings.desktopWidgets = [
    createDesktopWidgetInstance("month", { id: "first" }),
    { ...createDesktopWidgetInstance("list", { id: "second" }), enabled: false },
  ];
  const updateSettings = vi.fn<StoreState["updateSettings"]>((patch) => {
    db.settings = { ...db.settings, ...patch };
  });
  return { db, updateSettings };
}

describe("desktop widget editor", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 17, 10));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("applies edits immediately, preserving other instances and intervening changes", () => {
    const state = setup();
    const second = state.db.settings.desktopWidgets?.[1];
    expect(applyWidgetEdit(state, "first", { type: "week" })).toBeUndefined();
    expect(state.db.settings.desktopWidgets?.[0].type).toBe("week");
    const instances = state.db.settings.desktopWidgets!;
    instances[0] = { ...instances[0], x: 123, width: 700, pinMode: "top", locked: true };
    expect(applyWidgetEdit(state, "first", { opacity: 0.64 })).toBeUndefined();
    expect(state.updateSettings).toHaveBeenLastCalledWith(expect.anything(), { debounceSave: true });
    expect(applyWidgetEdit(state, "first", { clickThrough: true })).toEqual({ clickThrough: true });
    expect(state.db.settings.desktopWidgets?.[0]).toMatchObject({
      x: 123, width: 700, type: "week", pinMode: "top", opacity: 0.64, locked: true, clickThrough: true,
    });
    expect(state.db.settings.desktopWidgets?.[1]).toEqual(second);
  });

  it("preserves the last selected source and restores automatic selection of all lists", () => {
    const state = setup();
    const selected = () => state.db.settings.desktopWidgets?.[0].sourceIds;
    applyWidgetEdit(state, "first", { toggleSource: DEFAULT_LIST_ID });
    expect(selected()).toEqual(["work"]);
    applyWidgetEdit(state, "first", { toggleSource: "work" });
    expect(selected()).toEqual(["work"]);
    expect(state.updateSettings).toHaveBeenCalledTimes(1);
    applyWidgetEdit(state, "first", { toggleSource: DEFAULT_LIST_ID });
    expect(selected()).toBeUndefined();
  });

  it("keeps hidden widgets closed and ignores an editor whose instance was removed", () => {
    const state = setup();
    expect(applyWidgetEdit(state, "second", { clickThrough: true })).toBeUndefined();
    expect(state.db.settings.desktopWidgets?.[1]).toMatchObject({ enabled: false, clickThrough: true });
    expect(applyWidgetEdit(state, "removed", { clickThrough: true })).toBeUndefined();
    expect(state.updateSettings).toHaveBeenCalledTimes(1);
  });

  it("applies a selected smart list or custom list view immediately to the edited instance", () => {
    const state = setup();
    expect(applyWidgetEdit(state, "first", { type: "list" })).toBeUndefined();
    expect(state.db.settings.desktopWidgets?.[0]).toMatchObject({ type: "list", viewKey: "smart:myday" });
    expect(applyWidgetEdit(state, "second", { viewKey: "smart:completed" })).toBeUndefined();
    expect(state.db.settings.desktopWidgets?.[1].viewKey).toBe("smart:completed");
    expect(state.db.settings.desktopWidgets?.[0].viewKey).toBe("smart:myday");
    expect(applyWidgetEdit(state, "second", { viewKey: "list:work" })).toBeUndefined();
    expect(state.db.settings.desktopWidgets?.[1].viewKey).toBe("list:work");
  });
});
