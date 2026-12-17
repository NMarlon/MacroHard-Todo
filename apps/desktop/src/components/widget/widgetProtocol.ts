import {
  addDaysISO,
  type DesktopWidgetListViewKey,
} from "@macrohard-todo/core";
import type {
  DB,
  DesktopWidgetInstance,
  Locale,
  SmartViewId,
  View,
} from "@macrohard-todo/core";

export const WIDGET_EVENT_STATE = "widget:state";
export const WIDGET_EVENT_REQUEST_STATE = "widget:request-state";
export const WIDGET_EVENT_ACTION = "widget:action";
export const WIDGET_EVENT_BOUNDS = "widget:bounds";
export const WIDGET_EVENT_CLOSED = "widget:closed";
export const TRAY_EVENT_TOGGLE_WIDGET = "toggle-desktop-widget";
export const TRAY_EVENT_TOGGLE_CLICKTHROUGH = "toggle-widget-clickthrough";

export const LEGACY_WIDGET_INSTANCE_ID = "widget-legacy";

/** 清单组件按所选智能列表补充新待办的归属语义。 */
export function widgetListAddDefaults(
  viewKey: DesktopWidgetListViewKey,
  today: string,
): { myDay?: string; dueDate?: string; important?: true } {
  switch (viewKey) {
    case "smart:myday": return { myDay: today };
    case "smart:important": return { important: true };
    case "smart:planned": return { dueDate: today };
    case "smart:tomorrow": return { dueDate: addDaysISO(today, 1) };
    default: return {};
  }
}

export interface WidgetStatePayload {
  db: DB;
  resolvedTheme: "light" | "dark";
  locale: Locale;
  /** 目标实例 ID（主窗口按实例定向广播） */
  instanceId?: string;
}

export interface WidgetRequestStatePayload {
  instanceId?: string;
}

export interface WidgetBoundsPayload {
  instanceId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WidgetClosedPayload {
  instanceId: string;
}

export type WidgetActionPayload =
  | { type: "toggleComplete"; instanceId: string; id: string }
  | { type: "toggleImportance"; instanceId: string; id: string }
  | {
      type: "addTask";
      instanceId: string;
      listId: string;
      title: string;
      myDay?: boolean | string;
      important?: boolean;
      dueDate?: string;
      dueTime?: string;
      kind?: "todo" | "event";
      startDate?: string;
      startTime?: string;
      isAllDay?: boolean;
    }
  | {
      type: "updatePrefs";
      instanceId: string;
      patch: Partial<DesktopWidgetInstance>;
    }
  | {
      type: "openMain";
      instanceId: string;
      viewKey?: string;
      taskId?: string;
      openSettings?: boolean;
    }
  | { type: "closeWidget"; instanceId: string }
  | { type: "removeWidget"; instanceId: string };

const ALLOWED_SMART_VIEWS: readonly SmartViewId[] = [
  "myday",
  "tomorrow",
  "important",
  "planned",
  "calendar",
  "all",
  "completed",
];

export function parseWidgetViewKey(viewKey: string): View {
  if (viewKey.startsWith("list:")) {
    return { type: "list", id: viewKey.slice(5) };
  }
  if (viewKey.startsWith("smart:")) {
    const id = viewKey.slice(6) as SmartViewId;
    if (ALLOWED_SMART_VIEWS.includes(id)) {
      return { type: "smart", id };
    }
  }
  return { type: "smart", id: "myday" };
}

/** Tauri 窗口标签：每个实例一个稳定窗口（仅允许字母数字、-、_、/、:） */
export function widgetWindowLabel(instanceId: string): string {
  const safe = instanceId.replace(/[^a-zA-Z0-9_:-]/g, "_");
  return `widget-${safe}`;
}

/** 从窗口 URL query 读取实例 ID（旧窗口无参数时返回 null） */
export function parseWidgetInstanceParam(search: string): string | null {
  const value = new URLSearchParams(search).get("instance");
  return value && value.trim() ? value.trim() : null;
}

/**
 * 解析当前窗口对应的实例：优先 URL 指定；旧窗口（无参数）回退 legacy 实例，
 * 再回退第一个实例。只读，不会创建或启用实例。
 */
export function resolveWidgetInstance(
  instances: readonly DesktopWidgetInstance[],
  requestedId: string | null | undefined,
): DesktopWidgetInstance | null {
  if (requestedId) {
    return instances.find((instance) => instance.id === requestedId) ?? null;
  }
  return (
    instances.find((instance) => instance.id === LEGACY_WIDGET_INSTANCE_ID) ??
    instances[0] ??
    null
  );
}

/**
 * 校验来自某个窗口/旧回调的动作：实例必须仍存在且启用；
 * 已关闭、已删除或未知实例的动作返回 null，避免影响其他实例。
 */
export function findActionInstance(
  instances: readonly DesktopWidgetInstance[],
  instanceId: unknown,
): DesktopWidgetInstance | null {
  if (typeof instanceId !== "string" || !instanceId) return null;
  const instance = instances.find((item) => item.id === instanceId);
  if (!instance || !instance.enabled) return null;
  return instance;
}

/** 归一化并校验窗口动作负载（纯函数，便于单测） */
export function normalizeWidgetAction(
  raw: unknown,
  instances: readonly DesktopWidgetInstance[],
): WidgetActionPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const action = raw as Partial<WidgetActionPayload> & Record<string, unknown>;
  const instance = findActionInstance(instances, action.instanceId);
  if (!instance) return null;
  const instanceId = instance.id;
  switch (action.type) {
    case "toggleComplete":
    case "toggleImportance": {
      const id = action.id;
      if (typeof id !== "string" || !id) return null;
      return { type: action.type, instanceId, id };
    }
    case "addTask": {
      const title = typeof action.title === "string" ? action.title.trim() : "";
      const listId = typeof action.listId === "string" ? action.listId : "";
      if (!title || !listId) return null;
      return {
        type: "addTask",
        instanceId,
        listId,
        title,
        myDay:
          typeof action.myDay === "boolean" || typeof action.myDay === "string"
            ? (action.myDay as boolean | string)
            : undefined,
        important: action.important === true ? true : undefined,
        dueDate: typeof action.dueDate === "string" ? action.dueDate : undefined,
        dueTime: typeof action.dueTime === "string" ? action.dueTime : undefined,
        kind:
          action.kind === "event" || action.kind === "todo"
            ? action.kind
            : undefined,
        startDate:
          typeof action.startDate === "string" ? action.startDate : undefined,
        startTime:
          typeof action.startTime === "string" ? action.startTime : undefined,
        isAllDay: typeof action.isAllDay === "boolean" ? action.isAllDay : undefined,
      };
    }
    case "updatePrefs": {
      const patch =
        action.patch && typeof action.patch === "object"
          ? (action.patch as Partial<DesktopWidgetInstance>)
          : null;
      if (!patch) return null;
      return { type: "updatePrefs", instanceId, patch: { ...patch, id: undefined } };
    }
    case "openMain":
      return {
        type: "openMain",
        instanceId,
        viewKey:
          typeof action.viewKey === "string" ? action.viewKey : undefined,
        taskId: typeof action.taskId === "string" ? action.taskId : undefined,
        openSettings: action.openSettings === true ? true : undefined,
      };
    case "closeWidget":
      return { type: "closeWidget", instanceId };
    case "removeWidget":
      return { type: "removeWidget", instanceId };
    default:
      return null;
  }
}
