import { expect, it } from "vitest";
import { readShortcut, shortcutDecision } from "../src/components/settings/shortcutRecording";

const key = {
  code: "KeyA", ctrlKey: true, shiftKey: true, altKey: false, metaKey: false,
  repeat: false, isComposing: false, getModifierState: () => false,
};

it("records physical combinations and preserves previous function key bindings", () => {
  expect(readShortcut(key)).toBe("Ctrl+Shift+A");
  expect(readShortcut({ ...key, code: "F12" })).toBe("Ctrl+Shift+F12");
  expect(readShortcut({ ...key, code: "Digit2", ctrlKey: false, metaKey: true })).toBe("Shift+Super+2");
  expect(shortcutDecision("Ctrl+Shift+A", "")).toBe("save");
});

it("requires confirmation for Ctrl+Alt and AltGraph and rejects duplicate actions", () => {
  const altGr = readShortcut({ ...key, code: "KeyW", ctrlKey: false, shiftKey: false, getModifierState: () => true });
  expect(altGr).toBe("Ctrl+Alt+W");
  expect(shortcutDecision(altGr, "")).toBe("confirm");
  expect(shortcutDecision(altGr, altGr)).toBe("duplicate");
  expect(shortcutDecision("Ctrl+Alt+Shift+T", "")).toBe("confirm");
});

it("handles cancellation and ignores partial combinations, repeats and composition", () => {
  expect(readShortcut({ ...key, code: "Escape" })).toBe("cancel");
  expect(readShortcut({ ...key, code: "ControlLeft" })).toBe("wait");
  expect(readShortcut({ ...key, repeat: true })).toBe("wait");
  expect(readShortcut({ ...key, isComposing: true })).toBe("wait");
  expect(readShortcut({ ...key, ctrlKey: false })).toBe("invalid");
  expect(readShortcut({ ...key, code: "Unidentified" })).toBe("invalid");
});
