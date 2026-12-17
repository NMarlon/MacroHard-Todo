import { describe, expect, it } from "vitest";
import {
  DEFAULT_DESKTOP_WIDGET_OPACITY,
  DEFAULT_DESKTOP_WIDGET_SETTINGS,
  DESKTOP_WIDGET_TYPE_SIZES,
  addDaysISO,
  buildCompletionStats,
  buildTimelineBuckets,
  createDesktopWidgetInstance,
  isValidDesktopWidgetPinMode,
  matchDesktopWidgetSizePreset,
  migrateLegacyDesktopWidget,
  normalizeDb,
  normalizeDesktopWidgetInstance,
  normalizeDesktopWidgetInstances,
  normalizeDesktopWidgetSettings,
  removeDesktopWidgetInstance,
  resolveDesktopWidgetTheme,
  updateDesktopWidgetInstance,
  todayISO,
  widgetTaskSections,
  type Task,
} from "../src";

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: overrides.id ?? "task_1",
    listId: overrides.listId ?? "list_default",
    title: overrides.title ?? "任务",
    completed: overrides.completed ?? false,
    createdAt: overrides.createdAt ?? 0,
    updatedAt: overrides.updatedAt ?? 0,
    importance: overrides.importance ?? "normal",
    steps: [],
    order: overrides.order ?? 0,
    ...overrides,
  };
}

describe("Desktop widget settings normalization (#10)", () => {
  it("validates pin modes and provides safe defaults", () => {
    expect(isValidDesktopWidgetPinMode("normal")).toBe(true);
    expect(isValidDesktopWidgetPinMode("top")).toBe(true);
    expect(isValidDesktopWidgetPinMode("bottom")).toBe(true);
    expect(isValidDesktopWidgetPinMode("floating")).toBe(false);

    expect(normalizeDesktopWidgetSettings(undefined)).toEqual(
      DEFAULT_DESKTOP_WIDGET_SETTINGS,
    );
  });

  it("clamps opacity, width, height and sanitizes invalid fields", () => {
    const normalized = normalizeDesktopWidgetSettings({
      enabled: true,
      viewKey: "invalid-key",
      displayMode: "invalid" as "list",
      pinMode: "bogus" as "normal",
      locked: true,
      opacity: -0.2,
      x: 120.7,
      y: Number.NaN,
      width: 50,
      height: 5000,
    });

    expect(normalized).toEqual({
      enabled: true,
      viewKey: "smart:myday",
      displayMode: "list",
      pinMode: "normal",
      sizePreset: "custom",
      themeMode: "follow",
      showCompleted: true,
      clickThrough: false,
      locked: true,
      opacity: 0,
      x: 121,
      y: undefined,
      width: 240,
      height: 1000,
    });

    expect(
      normalizeDesktopWidgetSettings({
        viewKey: "list:list_work",
        displayMode: "calendar",
        pinMode: "top",
        opacity: 1.8,
        width: 420.4,
        height: 510.6,
      }),
    ).toEqual({
      enabled: false,
      viewKey: "list:list_work",
      displayMode: "calendar",
      pinMode: "top",
      sizePreset: "custom",
      themeMode: "follow",
      showCompleted: true,
      clickThrough: false,
      locked: false,
      opacity: 1,
      x: undefined,
      y: undefined,
      width: 420,
      height: 511,
    });
  });

  it("matches size presets and resolves widget theme", () => {
    expect(matchDesktopWidgetSizePreset(320, 440)).toBe("standard");
    expect(matchDesktopWidgetSizePreset(280, 262)).toBe("compact");
    expect(matchDesktopWidgetSizePreset(400, 620)).toBe("large");
    expect(matchDesktopWidgetSizePreset(360, 500)).toBe("custom");
    expect(matchDesktopWidgetSizePreset(undefined, 440)).toBe("custom");
    expect(matchDesktopWidgetSizePreset(320, 440)).toBe("standard");

    const night = new Date(2026, 0, 1, 22, 0, 0);
    const morning = new Date(2026, 0, 1, 9, 0, 0);
    expect(resolveDesktopWidgetTheme("follow", "light", night)).toBe("light");
    expect(resolveDesktopWidgetTheme("light", "dark", night)).toBe("light");
    expect(resolveDesktopWidgetTheme("dark", "light", morning)).toBe("dark");
    expect(resolveDesktopWidgetTheme("night", "light", night)).toBe("dark");
    expect(resolveDesktopWidgetTheme("night", "light", morning)).toBe("light");
  });

  it("normalizeDb leaves desktopWidget undefined for legacy files and normalizes when present", () => {
    const legacy = normalizeDb({ deviceId: "dev_legacy" });
    expect(legacy.settings.desktopWidget).toBeUndefined();

    const withWidget = normalizeDb({
      deviceId: "dev_widget",
      settings: {
        desktopWidget: {
          enabled: true,
          viewKey: "smart:tomorrow",
          displayMode: "calendar",
          pinMode: "bottom",
          locked: false,
          opacity: 0.85,
          x: 300,
          y: 120,
          width: 340,
          height: 480,
        },
      } as never,
    });
    expect(withWidget.settings.desktopWidget).toEqual({
      enabled: true,
      viewKey: "smart:tomorrow",
      displayMode: "calendar",
      pinMode: "bottom",
      sizePreset: "custom",
      themeMode: "follow",
      showCompleted: true,
      clickThrough: false,
      locked: false,
      opacity: 0.85,
      x: 300,
      y: 120,
      width: 340,
      height: 480,
    });
  });
});

describe("Desktop widget list sections", () => {
  const today = todayISO();
  const db = normalizeDb({
    deviceId: "dev_sections",
    lists: [
      {
        id: "list_default",
        name: "默认",
        order: 0,
        createdAt: 0,
        updatedAt: 0,
      },
    ],
    tasks: [
      makeTask({ id: "overdue", dueDate: addDaysISO(today, -5), order: 0 }),
      makeTask({ id: "today", dueDate: today, order: 1 }),
      makeTask({ id: "tomorrow", dueDate: addDaysISO(today, 1), order: 2 }),
      makeTask({ id: "later", dueDate: addDaysISO(today, 10), order: 3 }),
      makeTask({ id: "noDate", order: 4 }),
    ],
  });

  it("buckets flat list tasks by due date", () => {
    const tasks = db.tasks;
    const sections = widgetTaskSections(
      db,
      { type: "list", id: "list_default" },
      tasks,
      "zh-CN",
    );
    expect(sections.map((section) => section.key)).toEqual([
      "overdue",
      "today",
      "tomorrow",
      "later",
      "noDate",
    ]);
    expect(sections.map((section) => section.tasks.length)).toEqual([
      1, 1, 1, 1, 1,
    ]);
    expect(sections[4].title).toBe("无日期");
  });

  it("returns no sections for completed view", () => {
    expect(
      widgetTaskSections(db, { type: "smart", id: "completed" }, db.tasks),
    ).toEqual([]);
  });

  it("buckets My Day tasks without due dates under today", () => {
    const myDayDb = normalizeDb({
      deviceId: "dev_myday_sections",
      tasks: [
        makeTask({ id: "manual", myDay: today, order: 0 }),
        makeTask({ id: "dated", dueDate: addDaysISO(today, 2), order: 1 }),
      ],
    });
    const sections = widgetTaskSections(
      myDayDb,
      { type: "smart", id: "myday" },
      myDayDb.tasks,
      "zh-CN",
    );
    expect(sections.map((section) => section.key)).toEqual(["today", "later"]);
    expect(sections[0].tasks.map((task) => task.id)).toEqual(["manual"]);
  });
});

describe("Desktop widget timeline & completion stats", () => {
  it("splits timed and all-day tasks", () => {
    const buckets = buildTimelineBuckets([
      makeTask({ id: "b", dueTime: "14:00", order: 0 }),
      makeTask({ id: "a", dueTime: "09:00", order: 1 }),
      makeTask({ id: "c", order: 2 }),
    ]);
    expect(buckets.timed.map((task) => task.id)).toEqual(["a", "b"]);
    expect(buckets.allDay.map((task) => task.id)).toEqual(["c"]);
  });

  it("aggregates the last 30 days of completions", () => {
    const now = new Date(2026, 11, 8, 12, 0, 0);
    const at = (iso: string) => new Date(`${iso}T10:00:00`).getTime();
    const stats = buildCompletionStats(
      [
        makeTask({ id: "1", completed: true, completedAt: at("2026-12-08") }),
        makeTask({ id: "2", completed: true, completedAt: at("2026-12-08") }),
        makeTask({ id: "3", completed: true, completedAt: at("2026-12-01") }),
        makeTask({ id: "4", completed: true, completedAt: at("2026-01-01") }),
        makeTask({ id: "5", completed: false }),
      ],
      now,
      30,
    );

    expect(stats.days).toHaveLength(30);
    expect(stats.days[stats.days.length - 1]).toEqual({
      iso: "2026-12-08",
      count: 2,
    });
    expect(stats.today).toBe(2);
    expect(stats.total).toBe(3);
    expect(stats.average).toBe(0.1);
    expect(stats.best).toEqual({ iso: "2026-12-08", count: 2 });
  });
});

describe("Desktop widget v6 multi-instance config", () => {
  it("normalizes per-instance settings with type defaults and deduped sources", () => {
    const instance = normalizeDesktopWidgetInstance(
      {
        id: "  widget-a  ",
        type: "week",
        sourceIds: ["list_a", "list_a", "", "list_b"],
        opacity: 1.4,
        width: 9999,
        height: 10,
        themeMode: "night",
        includeTimeblocks: false,
      },
      3,
    );
    expect(instance).toMatchObject({
      id: "widget-a",
      type: "week",
      sourceIds: ["list_a", "list_b"],
      opacity: 1,
      width: 800,
      height: 120,
      themeMode: "night",
      includeTimeblocks: false,
      includeCompleted: false,
      enabled: true,
      pinMode: "bottom",
      locked: false,
      clickThrough: false,
    });
    const fallback = normalizeDesktopWidgetInstance(undefined, 1);
    expect(fallback.id).toBe("widget-2");
    expect(fallback.type).toBe("list");
    expect(fallback.width).toBe(DESKTOP_WIDGET_TYPE_SIZES.list.width);
    expect(fallback.sourceIds).toBeUndefined();
  });

  it("maps old normal windows to desktop while preserving top and lock state per instance", () => {
    const normalized = normalizeDesktopWidgetInstances([
      { id: "old", pinMode: "normal", locked: true },
      { id: "pinned", pinMode: "top", locked: false },
      { id: "invalid", pinMode: "unknown" },
    ]);
    expect(normalized).toMatchObject([
      { id: "old", pinMode: "bottom", locked: true },
      { id: "pinned", pinMode: "top", locked: false },
      { id: "invalid", pinMode: "bottom" },
    ]);
    expect(normalizeDesktopWidgetInstances(normalized)).toEqual(normalized);
    expect(migrateLegacyDesktopWidget({ enabled: true, pinMode: "normal", locked: true }))
      .toMatchObject([{ pinMode: "bottom", locked: true }]);
  });

  it("migrates enabled legacy single-window settings into one instance and never auto-adds when disabled", () => {
    const migrated = migrateLegacyDesktopWidget({
      enabled: true,
      viewKey: "list:list_work",
      displayMode: "calendar",
      pinMode: "bottom",
      sizePreset: "custom",
      themeMode: "dark",
      showCompleted: true,
      clickThrough: true,
      locked: true,
      opacity: 0.6,
      x: 120,
      y: 80,
      width: 500,
      height: 420,
    });
    expect(migrated).toHaveLength(1);
    expect(migrated[0]).toMatchObject({
      id: "widget-legacy",
      type: "month",
      enabled: true,
      sourceIds: ["list_work"],
      includeCompleted: true,
      themeMode: "dark",
      pinMode: "bottom",
      locked: true,
      clickThrough: true,
      opacity: 0.6,
      x: 120,
      y: 80,
      width: 500,
      height: 420,
      legacyViewKey: "list:list_work",
      legacyDisplayMode: "calendar",
    });

    expect(migrateLegacyDesktopWidget(undefined)).toEqual([]);
    expect(migrateLegacyDesktopWidget({ enabled: false })).toEqual([]);
  });

  it("is idempotent across normalizeDb calls and respects explicit empty instance lists", () => {
    const legacyEnabled = normalizeDb({
      deviceId: "dev_migrate",
      settings: {
        desktopWidget: {
          enabled: true,
          viewKey: "smart:myday",
          displayMode: "list",
          pinMode: "top",
          locked: false,
          opacity: 0.85,
          width: 320,
          height: 440,
          x: 40,
          y: 60,
        },
      } as never,
    });
    expect(legacyEnabled.settings.desktopWidgets).toHaveLength(1);
    expect(legacyEnabled.settings.desktopWidgets?.[0]).toMatchObject({
      id: "widget-legacy",
      type: "list",
      pinMode: "top",
      legacyViewKey: "smart:myday",
    });
    const second = normalizeDb(legacyEnabled);
    expect(second.settings.desktopWidgets).toEqual(
      legacyEnabled.settings.desktopWidgets,
    );

    // 用户主动移除最后一个实例后显式保存 []，旧配置不得复活
    const cleared = normalizeDb({
      ...legacyEnabled,
      settings: { ...legacyEnabled.settings, desktopWidgets: [] },
    });
    expect(cleared.settings.desktopWidgets).toEqual([]);

    // 新实例列表存在时不再读取 legacy 字段
    const kept = normalizeDb({
      ...legacyEnabled,
      settings: {
        ...legacyEnabled.settings,
        desktopWidgets: [
          normalizeDesktopWidgetInstance({ id: "w1", type: "day", dateISO: "2026-12-15" }),
        ],
      },
    });
    expect(kept.settings.desktopWidgets?.map((w) => w.id)).toEqual(["w1"]);
  });

  it("creates unique instances and updates/removes one instance without touching others", () => {
    const a = createDesktopWidgetInstance("month", {
      id: "w-month",
      dateISO: "2026-12-15",
    });
    const b = createDesktopWidgetInstance("month", {
      id: "w-month-2",
      dateISO: "2026-12-15",
    });
    expect(a).toMatchObject({
      id: "w-month",
      type: "month",
      dateISO: "2026-12-15",
      enabled: true,
      includeCompleted: false,
      includeTimeblocks: true,
      opacity: DEFAULT_DESKTOP_WIDGET_OPACITY,
      pinMode: "bottom",
    });
    const auto = createDesktopWidgetInstance("day", {
      existingIds: ["w-abc"],
      now: 0xabc,
    });
    expect(auto.id).not.toBe("w-abc");

    const instances = [a, b];
    const updated = updateDesktopWidgetInstance(instances, "w-month", {
      themeMode: "dark",
      opacity: 0.5,
    });
    expect(updated[0]).toMatchObject({ id: "w-month", themeMode: "dark", opacity: 0.5 });
    expect(updated[1]).toEqual(b);

    const removed = removeDesktopWidgetInstance(instances, "w-month");
    expect(removed.map((w) => w.id)).toEqual(["w-month-2"]);
  });
});
