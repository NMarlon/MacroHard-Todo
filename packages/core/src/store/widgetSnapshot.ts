import { dueDateLabel, isOverdue, todayISO } from "../domain/dates";
import { resolveLocale, type Locale } from "../i18n";
import { activeLists, activeTasks, displayListName, type DB } from "../domain/model";
import { myDayTheme, themeAccent } from "../theme/themes";
import {
  isTaskInMyDay,
  myDayOptionsFromSettings,
  sortTasks,
} from "../domain/views";

export interface WidgetTaskItem {
  id: string;
  title: string;
  listId: string;
  listName: string;
  important: boolean;
  dueDate?: string;
  dueLabel?: string;
  overdue: boolean;
  stepsTotal: number;
  stepsDone: number;
}

/** 供 Android / iOS「我的一天」桌面小组件直接渲染的轻量快照 */
export interface MyDayWidgetSnapshot {
  version: 1;
  dateISO: string;
  updatedAt: number;
  accentColor: string;
  myDayCount: number;
  overdueCount: number;
  items: WidgetTaskItem[];
}

export function buildMyDayWidgetSnapshot(
  db: DB,
  options?: { today?: string; maxItems?: number; now?: number; locale?: Locale },
): MyDayWidgetSnapshot {
  const today = options?.today ?? todayISO();
  const maxItems = options?.maxItems ?? 8;
  const locale = options?.locale ?? resolveLocale(db.settings.language);
  const myDayOpts = myDayOptionsFromSettings(db.settings);
  const listById = new Map(activeLists(db).map((l) => [l.id, l]));

  const active = activeTasks(db).filter((t) => !t.completed);
  const myDayRaw = active
    .filter((t) => isTaskInMyDay(t, today, myDayOpts))
    .sort((a, b) => a.order - b.order);

  const sort = db.settings.sortBy?.["smart:myday"] ?? "manual";
  const sortedMyDay = sortTasks(myDayRaw, sort);

  const isTaskOverdue = (dueDate?: string, dueTime?: string): boolean => {
    if (!dueDate) return false;
    if (dueDate < today) return true;
    return dueDate === today && Boolean(dueTime) && isOverdue(dueDate, dueTime);
  };

  const overdueCount = active.filter((t) =>
    isTaskOverdue(t.dueDate, t.dueTime),
  ).length;

  const accent = themeAccent(myDayTheme(db))?.base ?? "#2564cf";

  return {
    version: 1,
    dateISO: today,
    updatedAt: options?.now ?? Date.now(),
    accentColor: accent,
    myDayCount: sortedMyDay.length,
    overdueCount,
    items: sortedMyDay.slice(0, maxItems).map((t) => {
      const steps = t.steps.filter((s) => !s.deletedAt);
      const label = dueDateLabel(t.dueDate, locale);
      const overdue = isTaskOverdue(t.dueDate, t.dueTime);
      const list = listById.get(t.listId);
      return {
        id: t.id,
        title: t.title,
        listId: t.listId,
        listName: list ? displayListName(list, locale) : displayListName({ id: t.listId, name: "" }, locale),
        important: t.importance === "high",
        dueDate: t.dueDate,
        dueLabel: label || undefined,
        overdue,
        stepsTotal: steps.length,
        stepsDone: steps.filter((s) => s.completed).length,
      };
    }),
  };
}
