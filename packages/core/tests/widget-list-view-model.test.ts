import { describe, expect, it } from "vitest";
import {
  createDesktopWidgetInstance,
  normalizeDesktopWidgetInstance,
  updateDesktopWidgetInstance,
} from "../src";

describe("desktop list widget view selection", () => {
  it("defaults list widgets to My Day without migrating unreleased legacy selections", () => {
    expect(createDesktopWidgetInstance("list", { id: "new" }).viewKey).toBe("smart:myday");
    expect(normalizeDesktopWidgetInstance({ id: "legacy", type: "list", legacyViewKey: "smart:planned" }).viewKey).toBe("smart:myday");
    expect(normalizeDesktopWidgetInstance({ id: "single", type: "list", sourceIds: ["work"] }).viewKey).toBe("smart:myday");
    expect(normalizeDesktopWidgetInstance({ id: "missing", type: "list" }).viewKey).toBe("smart:myday");
    expect(normalizeDesktopWidgetInstance({ id: "day", type: "day" }).viewKey).toBeUndefined();
  });

  it("accepts explicit supported views and updates only the targeted instance", () => {
    const first = normalizeDesktopWidgetInstance({ id: "first", type: "list", viewKey: "smart:completed" });
    const second = createDesktopWidgetInstance("list", { id: "second" });
    expect(first.viewKey).toBe("smart:completed");
    const updated = updateDesktopWidgetInstance([first, second], "first", { viewKey: "list:work" });
    expect(updated[0].viewKey).toBe("list:work");
    expect(updated[1].viewKey).toBe("smart:myday");
    expect(normalizeDesktopWidgetInstance({ id: "invalid", type: "list", viewKey: "smart:calendar" as never, sourceIds: ["work"] }).viewKey).toBe("smart:myday");
  });
});
