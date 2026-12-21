import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  WidgetResizeHandles,
  WidgetWindowButtons,
  computeDraggedWidgetBounds,
  computeResizedWidgetBounds,
  shouldStartWidgetDrag,
} from "../src/components/widget/WidgetWindowControls";

describe("desktop widget window controls", () => {
  it("describes the current state and the next lock and layer actions", () => {
    const render = (locked: boolean, pinMode: "top" | "bottom") =>
      renderToStaticMarkup(createElement(WidgetWindowButtons, {
        instance: { locked, pinMode },
        locale: "zh-CN",
        onChange: vi.fn(),
      }));
    const onDesktop = render(false, "bottom");
    expect(onDesktop).toContain('title="锁定位置与尺寸"');
    expect(onDesktop).toContain("当前贴靠桌面，点击置顶");
    expect(onDesktop.match(/aria-pressed="false"/g)).toHaveLength(2);
    const pinned = render(true, "top");
    expect(pinned).toContain('title="解锁位置与尺寸"');
    expect(pinned).toContain("当前已置顶，点击贴靠桌面");
    expect(pinned.match(/aria-pressed="true"/g)).toHaveLength(2);
  });

  it("exposes all four sides and corners only when mouse resizing is allowed", () => {
    const render = (locked: boolean, clickThrough: boolean) =>
      renderToStaticMarkup(createElement(WidgetResizeHandles, {
        instance: { locked, clickThrough },
      }));
    const handles = render(false, false);
    for (const direction of [
      "North", "South", "East", "West", "NorthEast", "NorthWest", "SouthEast", "SouthWest",
    ]) {
      expect(handles).toContain(`data-resize="${direction}"`);
    }
    expect(render(true, false)).toBe("");
    expect(render(false, true)).toBe("");
  });

  it("computes clamped 8-direction resize bounds while anchoring opposite edges", () => {
    const start = { x: 100, y: 200, width: 320, height: 400 };
    expect(computeResizedWidgetBounds(start, "SouthEast", 80, -50)).toEqual({
      x: 100,
      y: 200,
      width: 400,
      height: 350,
    });
    // West/North dragging past minimum size keeps right/bottom anchored
    expect(computeResizedWidgetBounds(start, "NorthWest", 200, 350)).toEqual({
      x: 180,
      y: 480,
      width: 240,
      height: 120,
    });
    // East/South respects maximum dimensions
    expect(computeResizedWidgetBounds(start, "SouthEast", 900, 900)).toEqual({
      x: 100,
      y: 200,
      width: 800,
      height: 1000,
    });
  });

  it("allows pointer dragging on non-interactive header areas and blocks controls/locked states", () => {
    const mockTarget = (matchesSelector: boolean) =>
      ({
        closest: () => (matchesSelector ? ({} as Element) : null),
      }) as unknown as EventTarget;

    // Unlocked header blank space (including list widget header title area) starts drag
    expect(shouldStartWidgetDrag(mockTarget(false), false, false)).toBe(true);
    // Buttons / view-picker triggers / menu items inside header never start drag
    expect(shouldStartWidgetDrag(mockTarget(true), false, false)).toBe(false);
    // Locked or click-through widget never starts drag
    expect(shouldStartWidgetDrag(mockTarget(false), true, false)).toBe(false);
    expect(shouldStartWidgetDrag(mockTarget(false), false, true)).toBe(false);

    expect(
      computeDraggedWidgetBounds({ x: 100, y: 200, width: 320, height: 400 }, -45.4, 30.6),
    ).toEqual({
      x: 55,
      y: 231,
      width: 320,
      height: 400,
    });
  });
});
