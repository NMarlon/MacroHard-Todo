/** 主窗口内部通知：打开设置页并聚焦指定桌面小组件实例的设置行 */
let pendingFocusId: string | null = null;
const listeners = new Set<(instanceId: string) => void>();

export function requestWidgetSettingsFocus(instanceId: string): void {
  pendingFocusId = instanceId;
  for (const listener of listeners) {
    try {
      listener(instanceId);
    } catch {
      /* ignore listener errors */
    }
  }
}

export function consumeWidgetSettingsFocus(): string | null {
  const id = pendingFocusId;
  pendingFocusId = null;
  return id;
}

export function subscribeWidgetSettingsFocus(
  listener: (instanceId: string) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
