type KeyInput = Pick<KeyboardEvent, "code" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey" | "repeat" | "isComposing" | "getModifierState">;

export function readShortcut(e: KeyInput) {
  if (e.code === "Escape") return "cancel";
  if (e.repeat || e.isComposing || /^(Control|Alt|Shift|Meta)(Left|Right)$/.test(e.code)) {
    return "wait";
  }
  const altGr = e.getModifierState("AltGraph");
  if (!e.ctrlKey && !e.altKey && !e.metaKey && !altGr) return "invalid";
  if (!/^(Key[A-Z]|Digit\d|F([1-9]|1\d|2[0-4])|Numpad(\d|Add|Subtract|Multiply|Divide|Decimal|Enter)|Space|Enter|Backspace|Delete|Home|End|Insert|PageUp|PageDown|Arrow(Left|Right|Up|Down)|Comma|Period|Slash|Backslash|Minus|Equal|BracketLeft|BracketRight|Semicolon|Quote|Backquote)$/.test(e.code)) {
    return "invalid";
  }
  const key = e.code.replace(/^(Key|Digit)/, "");
  return [
    (e.ctrlKey || altGr) && "Ctrl",
    (e.altKey || altGr) && "Alt",
    e.shiftKey && "Shift",
    e.metaKey && "Super",
    key,
  ].filter(Boolean).join("+");
}

export function shortcutDecision(key: string, other: string) {
  if (key === other) return "duplicate";
  return key.startsWith("Ctrl+Alt+") ? "confirm" : "save";
}

// Already registered keys can reach Tauri instead of the focused WebView.
export const recordedShortcutEvent = "record-global-shortcut";

export function captureRegisteredShortcut(key: string | null) {
  return !!key && !window.dispatchEvent(
    new CustomEvent(recordedShortcutEvent, { detail: key, cancelable: true }),
  );
}
