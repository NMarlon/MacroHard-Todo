import React from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Keep the root TypeScript project independent of the mobile app's native dependencies.
const componentPath = "../apps/mobile/src/components/PickerValueRow.tsx";
const { PickerValueRow, SwitchRow } = await import(componentPath);

// The assets project uses classic JSX and also runs without Expo installed.
beforeAll(() => { vi.stubGlobal("React", React); });
afterAll(() => { vi.unstubAllGlobals(); });
const native = vi.hoisted(() => ({
  StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 0.5 },
  Text: "Text", View: "View", Pressable: "Pressable", Switch: "Switch",
}));
const icons = vi.hoisted(() => ({ ChevronRight: "ChevronRight" }));
vi.mock("react-native", () => native);
vi.mock("../apps/mobile/node_modules/react-native/index.js", () => native);
vi.mock("lucide-react-native", () => icons);
vi.mock("../apps/mobile/node_modules/lucide-react-native/dist/esm/lucide-react-native.js", () => icons);
vi.mock("../apps/mobile/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js", () => icons);
vi.mock("../apps/mobile/src/theme/colors", () => ({
  usePalette: () => ({ accent: "#2564cf", textMuted: "#8e8e93", textSecondary: "#636366" }),
}));

const flatten = (styles: unknown[]) => Object.assign({}, ...styles);
type MockProps = {
  children: React.ReactNode;
  style: unknown[] | ((state: { pressed: boolean }) => unknown[]);
  size: number;
  onPress: () => void;
  accessibilityState: { expanded: boolean };
  value: boolean;
  onValueChange: (value: boolean) => void;
};
function children(el: React.ReactElement<{ children: React.ReactNode }>) {
  return React.Children.toArray(el.props.children).filter(React.isValidElement<MockProps>);
}
function styleOf(el: React.ReactElement<MockProps>) {
  const { style } = el.props;
  return flatten(typeof style === "function" ? style({ pressed: false }) : style);
}

describe("mobile form rows", () => {
  it("uses a regular blue value with a chevron for navigation", () => {
    const onPress = vi.fn();
    const row = PickerValueRow({ mode: "navigate", label: "选择时间", value: "09:00", onPress });
    const [target] = children(row);
    const [, value, arrow] = children(target);
    expect(value.props.children).toBe("09:00");
    expect(styleOf(value)).toMatchObject({ fontSize: 16, fontWeight: "400", color: "#2564cf" });
    expect(arrow.type).toBe("ChevronRight");
    expect(arrow.props.size).toBe(18);
    target.props.onPress();
    expect(onPress).toHaveBeenCalledOnce();
  });

  it.each([false, true])("highlights only the expanded inline row (expanded=%s)", (expanded) => {
    const row = PickerValueRow({
      mode: "inline", label: "专注时长", hint: "12:00 – 13:00", value: "1 小时", expanded, onPress: vi.fn(),
    });
    const [target] = children(row);
    expect(flatten(row.props.style).backgroundColor).toBe(expanded ? "#f0f6fc" : undefined);
    expect(styleOf(target)).toMatchObject({ minHeight: 52, paddingHorizontal: 20, gap: 12 });
    expect(target.props.accessibilityState.expanded).toBe(expanded);
    const fields = children(target);
    expect(fields.map((el) => el.type)).toEqual(["Text", "Text", "Text"]);
    expect(styleOf(fields[1])).toMatchObject({ fontSize: 14, color: "#636366" });
    const valueStyle = styleOf(fields[2]);
    expect(valueStyle).toMatchObject({ color: "#2564cf", fontWeight: "400", fontSize: 16 });
    expect(valueStyle.backgroundColor).toBeUndefined();
  });

  it("keeps the event date and time independent and hides all-day time", () => {
    const props = { mode: "range" as const, label: "开始", value: "2026-12-15", dateSelected: true,
      expanded: false, onPress: vi.fn(), onTimePress: vi.fn() };
    const [date, time] = children(PickerValueRow({ ...props, time: "09:30" }));
    time.props.onPress();
    expect(props.onTimePress).toHaveBeenCalledOnce();
    expect(props.onPress).not.toHaveBeenCalled();
    date.props.onPress();
    expect(props.onPress).toHaveBeenCalledOnce();
    expect(children(PickerValueRow(props))).toHaveLength(1);
  });

  it("exposes switch state and forwards changes", () => {
    const onValueChange = vi.fn();
    const row = SwitchRow({ label: "全天", value: false, onValueChange });
    const [, toggle] = children(children(row)[0]);
    expect(toggle.props.value).toBe(false);
    toggle.props.onValueChange(true);
    expect(onValueChange).toHaveBeenCalledWith(true);
  });
});
