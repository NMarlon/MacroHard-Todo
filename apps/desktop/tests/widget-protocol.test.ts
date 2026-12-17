import { describe, expect, it } from "vitest";
import {
  normalizeDesktopWidgetInstance,
  type DesktopWidgetInstance,
} from "@macrohard-todo/core";
import {
  LEGACY_WIDGET_INSTANCE_ID,
  findActionInstance,
  normalizeWidgetAction,
  parseWidgetViewKey,
  widgetListAddDefaults,
  parseWidgetInstanceParam,
  resolveWidgetInstance,
  widgetWindowLabel,
} from "../src/components/widget/widgetProtocol";

function instance(
  id: string,
  overrides: Partial<DesktopWidgetInstance> = {},
): DesktopWidgetInstance {
  return normalizeDesktopWidgetInstance({ id, type: "month", ...overrides });
}

describe("v6 widget protocol instance routing", () => {
  it("derives stable window labels and parses the instance query param", () => {
    expect(widgetWindowLabel("widget-legacy")).toBe("widget-widget-legacy");
    expect(widgetWindowLabel("w-1")).toBe("widget-w-1");
    expect(widgetWindowLabel("a b/c")).toBe("widget-a_b_c");
    expect(parseWidgetInstanceParam("?window=widget&instance=w-2")).toBe("w-2");
    expect(parseWidgetInstanceParam("?window=widget")).toBeNull();
    expect(parseWidgetInstanceParam("?instance=%20w-3%20")).toBe("w-3");
  });

  it("resolves requested instances and falls back to legacy/first only for old windows", () => {
    const instances = [
      instance("w-a", { type: "day" }),
      instance(LEGACY_WIDGET_INSTANCE_ID, { type: "month" }),
    ];
    expect(resolveWidgetInstance(instances, "w-a")?.id).toBe("w-a");
    expect(resolveWidgetInstance(instances, "missing")).toBeNull();
    expect(resolveWidgetInstance(instances, null)?.id).toBe(
      LEGACY_WIDGET_INSTANCE_ID,
    );
    expect(resolveWidgetInstance([instance("w-only")], null)?.id).toBe("w-only");
    expect(resolveWidgetInstance([], null)).toBeNull();
  });

  it("rejects stale, closed, disabled or unknown instance callbacks", () => {
    const instances = [
      instance("w-open"),
      instance("w-disabled", { enabled: false }),
    ];
    expect(findActionInstance(instances, "w-open")?.id).toBe("w-open");
    expect(findActionInstance(instances, "w-disabled")).toBeNull();
    expect(findActionInstance(instances, "w-closed")).toBeNull();
    expect(findActionInstance(instances, undefined)).toBeNull();

    expect(
      normalizeWidgetAction(
        { type: "toggleComplete", instanceId: "w-closed", id: "task_1" },
        instances,
      ),
    ).toBeNull();
    expect(
      normalizeWidgetAction(
        { type: "toggleComplete", instanceId: "w-open", id: "task_1" },
        instances,
      ),
    ).toEqual({ type: "toggleComplete", instanceId: "w-open", id: "task_1" });
  });

  it("normalizes actions and strips id overrides from preference patches", () => {
    const instances = [instance("w-1")];
    expect(
      normalizeWidgetAction(
        {
          type: "updatePrefs",
          instanceId: "w-1",
          patch: { id: "hijack", type: "week", opacity: 0.5 },
        },
        instances,
      ),
    ).toEqual({
      type: "updatePrefs",
      instanceId: "w-1",
      patch: { id: undefined, type: "week", opacity: 0.5 },
    });
    expect(
      normalizeWidgetAction(
        {
          type: "addTask",
          instanceId: "w-1",
          listId: "list_work",
          title: "  新任务  ",
          dueDate: "2026-12-15",
        },
        instances,
      ),
    ).toEqual({
      type: "addTask",
      instanceId: "w-1",
      listId: "list_work",
      title: "新任务",
      myDay: undefined,
      important: undefined,
      dueDate: "2026-12-15",
      dueTime: undefined,
      kind: undefined,
      startDate: undefined,
      startTime: undefined,
      isAllDay: undefined,
    });
    expect(
      normalizeWidgetAction(
        { type: "addTask", instanceId: "w-1", listId: "list_work", title: "   " },
        instances,
      ),
    ).toBeNull();
    expect(
      normalizeWidgetAction({ type: "unknown", instanceId: "w-1" }, instances),
    ).toBeNull();
    expect(normalizeWidgetAction(null, instances)).toBeNull();
  });

  it("isolates two instances of the same type and removal of one keeps the other", () => {
    const instances = [
      instance("w-m1", { type: "month", themeMode: "light" }),
      instance("w-m2", { type: "month", themeMode: "dark" }),
    ];
    const action = normalizeWidgetAction(
      {
        type: "updatePrefs",
        instanceId: "w-m2",
        patch: { themeMode: "light", opacity: 0.4 },
      },
      instances,
    );
    expect(action).not.toBeNull();
    expect(action?.instanceId).toBe("w-m2");
    expect(
      normalizeWidgetAction(
        { type: "closeWidget", instanceId: "w-m1" },
        instances,
      ),
    ).toEqual({ type: "closeWidget", instanceId: "w-m1" });
    // 移除 w-m1 后，属于 w-m1 的迟到回调被忽略，w-m2 仍有效
    const remaining = instances.filter((w) => w.id !== "w-m1");
    expect(
      normalizeWidgetAction(
        { type: "toggleComplete", instanceId: "w-m1", id: "task_1" },
        remaining,
      ),
    ).toBeNull();
    expect(
      normalizeWidgetAction(
        { type: "toggleComplete", instanceId: "w-m2", id: "task_1" },
        remaining,
      ),
    ).not.toBeNull();
  });

  it("maps every list widget view to the corresponding main-app view", () => {
    expect(parseWidgetViewKey("smart:all")).toEqual({ type: "smart", id: "all" });
    expect(parseWidgetViewKey("smart:completed")).toEqual({ type: "smart", id: "completed" });
    expect(parseWidgetViewKey("smart:planned")).toEqual({ type: "smart", id: "planned" });
    expect(parseWidgetViewKey("list:work")).toEqual({ type: "list", id: "work" });
  });

  it("assigns quick-add defaults according to the selected smart list", () => {
    expect(widgetListAddDefaults("smart:myday", "2026-12-17")).toEqual({ myDay: "2026-12-17" });
    expect(widgetListAddDefaults("smart:important", "2026-12-17")).toEqual({ important: true });
    expect(widgetListAddDefaults("smart:planned", "2026-12-17")).toEqual({ dueDate: "2026-12-17" });
    expect(widgetListAddDefaults("smart:tomorrow", "2026-12-17")).toEqual({ dueDate: "2026-12-18" });
    expect(widgetListAddDefaults("smart:all", "2026-12-17")).toEqual({});
    expect(widgetListAddDefaults("list:work", "2026-12-17")).toEqual({});
  });
});
