import { describe, expect, it } from "vitest";
import {
  DEFAULT_DESKTOP_WIDGET_SETTINGS,
  isValidDesktopWidgetPinMode,
  normalizeDb,
  normalizeDesktopWidgetSettings,
} from "../src";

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
      locked: true,
      opacity: 0,
      x: 121,
      y: undefined,
      width: 260,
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
      locked: false,
      opacity: 1,
      x: undefined,
      y: undefined,
      width: 420,
      height: 511,
    });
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
      locked: false,
      opacity: 0.85,
      x: 300,
      y: 120,
      width: 340,
      height: 480,
    });
  });
});
