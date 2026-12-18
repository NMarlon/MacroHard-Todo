import {
  DEFAULT_LIST_ID,
  createLogger,
  formatLogError,
} from "@macrohard-todo/core";
import { useMobileStore } from "../store/useMobileStore";
import {
  clearPendingWidgetActions,
  readPendingWidgetActions,
} from "./mobileAdapter";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_RE = /^\d{2}:\d{2}$/;
const widgetLog = createLogger("mobile.widget");

let inFlightDrain: Promise<Map<string, string>> | null = null;

/**
 * 消费原生小组件在后台排队的添加 / 完成 / 恢复操作。
 * 复用 core store 的 `addTask` / `toggleComplete`，确保重复任务、日志、通知与 WebDAV 同步一致。
 * 返回临时任务 ID 到正式任务 ID 的映射表，供点击刚添加的任务跳转详情时使用。
 */
export function drainPendingWidgetActions(): Promise<Map<string, string>> {
  if (inFlightDrain) return inFlightDrain;
  const run = (async () => {
    const tempIdMap = new Map<string, string>();
    try {
      const actions = await readPendingWidgetActions();
      if (actions.length === 0) return tempIdMap;
      const consumed: string[] = [];
      for (const action of actions) {
        consumed.push(action.id);
        const st = useMobileStore.getState();
        if (action.type === "add") {
          const hasList = st.db.lists.some(
            (list) => list.id === action.listId && !list.deletedAt,
          );
          const listId = hasList ? action.listId : DEFAULT_LIST_ID;
          const kind = action.kind === "event" ? "event" : "todo";
          const startDate =
            kind === "event" &&
            action.startDate &&
            ISO_DATE_RE.test(action.startDate)
              ? action.startDate
              : undefined;
          const dueDate =
            action.dueDate && ISO_DATE_RE.test(action.dueDate)
              ? action.dueDate
              : undefined;
          const startTime =
            kind === "event" &&
            action.startTime &&
            HHMM_RE.test(action.startTime)
              ? action.startTime
              : undefined;
          const dueTime =
            kind === "event" && action.dueTime && HHMM_RE.test(action.dueTime)
              ? action.dueTime
              : undefined;
          const isAllDay =
            kind === "event"
              ? typeof action.isAllDay === "boolean"
                ? action.isAllDay
                : !startTime && !dueTime
              : undefined;
          const myDay =
            kind === "todo" && action.myDay && ISO_DATE_RE.test(action.myDay)
              ? action.myDay
              : undefined;
          const createdId = st.addTask({
            listId,
            title: action.title.trim(),
            kind,
            startDate,
            startTime,
            dueDate,
            dueTime,
            isAllDay,
            myDay,
            importance: kind === "todo" && action.important ? "high" : "normal",
          });
          if (createdId) {
            tempIdMap.set(action.taskId, createdId);
          }
          continue;
        }
        const resolvedId = tempIdMap.get(action.taskId) ?? action.taskId;
        const task = st.db.tasks.find(
          (item) => item.id === resolvedId && !item.deletedAt,
        );
        if (!task) continue;
        if (action.completed !== Boolean(task.completed)) {
          st.toggleComplete(resolvedId);
        }
      }
      if (consumed.length > 0) {
        await clearPendingWidgetActions(consumed);
      }
    } catch (err) {
      widgetLog.warn("Failed to drain pending widget actions", {
        error: formatLogError(err),
      });
    }
    return tempIdMap;
  })();
  inFlightDrain = run;
  void run.finally(() => {
    if (inFlightDrain === run) inFlightDrain = null;
  });
  return run;
}
