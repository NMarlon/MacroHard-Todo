import {
  activeLists,
  normalizeDesktopWidgetInstances,
  updateDesktopWidgetInstance,
  type DesktopWidgetInstance,
  type StoreState,
} from "@macrohard-todo/core";

type WindowEdit = Pick<DesktopWidgetInstance, "clickThrough">;
export type WidgetEdit =
  | WindowEdit
  | Partial<Pick<DesktopWidgetInstance, "type" | "viewKey" | "includeCompleted" | "includeTimeblocks" | "opacity">>
  | { toggleSource: string };

export function selectedWidgetSources(instance: DesktopWidgetInstance, activeIds: string[]) {
  const selected = instance.sourceIds;
  return selected === undefined ? activeIds : activeIds.filter((id) => selected.includes(id));
}

/** 以最新实例为准，避免覆盖拖动窗口或其他入口刚刚更新的设置。 */
export function applyWidgetEdit(
  { db, updateSettings }: Pick<StoreState, "db" | "updateSettings">,
  id: string,
  edit: WidgetEdit,
): WindowEdit | undefined {
  const instances = normalizeDesktopWidgetInstances(
    db.settings.desktopWidgets,
    db.settings.desktopWidget,
  );
  const current = instances.find((instance) => instance.id === id);
  if (!current) return;

  let patch: Partial<DesktopWidgetInstance>;
  if ("toggleSource" in edit) {
    const ids = activeLists(db).map((list) => list.id);
    if (!ids.includes(edit.toggleSource)) return;
    const selected = selectedWidgetSources(current, ids);
    const next = selected.includes(edit.toggleSource)
      ? selected.filter((sourceId) => sourceId !== edit.toggleSource)
      : [...selected, edit.toggleSource];
    if (next.length === 0) return;
    patch = { sourceIds: next.length === ids.length ? undefined : next };
  } else {
    patch = { ...edit };
  }

  updateSettings(
    { desktopWidgets: updateDesktopWidgetInstance(instances, id, patch) },
    { debounceSave: patch.opacity !== undefined },
  );
  // 展示项（含不透明度）由主窗口广播，原生层只接收本次改动的窗口属性。
  if (current.enabled && "clickThrough" in edit) {
    return edit;
  }
}
