import { matchesQuery } from "./search";
import { getActiveLocale, t, type Locale } from "../i18n";
import {
  DEFAULT_LIST_ID,
  activeGroups,
  activeLists,
  activeTasks,
  displayListName,
  taskById,
  type DB,
  type Settings,
  type SmartViewId,
  type SortKey,
  type Task,
  type TaskGroup,
  type TaskList,
  type ToggleableSmartViewId,
} from "./model";
import {
  addDaysISO,
  dateToISO,
  isoToDate,
  todayISO,
  tomorrowISO,
} from "./dates";
import {
  isEventTask,
  isTaskActiveOnDate,
  isTaskAllDay,
  isTaskOverdueOnDate,
  isValidISODate,
} from "./schedule";

export type View =
  | { type: "smart"; id: SmartViewId }
  | { type: "list"; id: string };

/** 排序选项，顺序与 To Do 一致 */
export const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "importance", label: "重要" },
  { key: "due", label: "截止日期" },
  { key: "added", label: "已添加" },
  { key: "alpha", label: "字母顺序" },
  { key: "manual", label: "我的顺序" },
];

export function getSortOptions(locale?: Locale): { key: SortKey; label: string }[] {
  return [
    { key: "importance", label: t("sort.importance", undefined, locale) },
    { key: "due", label: t("sort.due", undefined, locale) },
    { key: "added", label: t("sort.added", undefined, locale) },
    { key: "alpha", label: t("sort.alpha", undefined, locale) },
    { key: "manual", label: t("sort.manual", undefined, locale) },
  ];
}

/** 视图在 settings.sortBy 中的键 */
export function viewKey(view: View): string {
  return `${view.type}:${view.id}`;
}

/** 比较排期日期：段状优先按 startDate，否则 dueDate；升序，无日期视为最大值 */
function compareDueDate(a: Task, b: Task): number {
  const dateA = a.startDate ?? a.dueDate ?? "9999-99-99";
  const dateB = b.startDate ?? b.dueDate ?? "9999-99-99";
  if (dateA === dateB) return 0;
  return dateA < dateB ? -1 : 1;
}

/** 稳定排序：相同比较结果保持 tasksForView 的原始顺序 */
export function sortTasks(
  tasks: Task[],
  sort: SortKey,
  locale: Locale = getActiveLocale(),
): Task[] {
  if (sort === "manual" || tasks.length < 2) return tasks.slice();
  const indexed = tasks.map((task, index) => ({ task, index }));
  indexed.sort((a, b) => {
    const diff = compareBySort(a.task, b.task, sort, locale);
    return diff !== 0 ? diff : a.index - b.index;
  });
  return indexed.map((item) => item.task);
}

function compareBySort(
  a: Task,
  b: Task,
  sort: SortKey,
  locale: Locale,
): number {
  switch (sort) {
    case "importance": {
      const rankA = a.importance === "high" ? 0 : 1;
      const rankB = b.importance === "high" ? 0 : 1;
      return rankA - rankB;
    }
    case "due": {
      const byDate = compareDueDate(a, b);
      if (byDate !== 0) return byDate;
      const timeA = isTaskAllDay(a) ? "99:99" : (a.startTime ?? a.dueTime ?? "99:99");
      const timeB = isTaskAllDay(b) ? "99:99" : (b.startTime ?? b.dueTime ?? "99:99");
      if (timeA !== timeB) return timeA < timeB ? -1 : 1;
      return 0;
    }
    case "added":
      return a.createdAt - b.createdAt;
    case "alpha":
      return a.title.localeCompare(b.title, locale, {
        sensitivity: "base",
        numeric: true,
      });
    case "manual":
    default:
      return 0;
  }
}

export interface MyDayOptions {
  includeDueToday?: boolean;
  includeOverdue?: boolean;
}

export function myDayOptionsFromSettings(
  settings: Pick<Settings, "showDueTodayInMyDay" | "showOverdueInMyDay">,
): MyDayOptions {
  return {
    includeDueToday: settings.showDueTodayInMyDay ?? true,
    includeOverdue: settings.showOverdueInMyDay ?? false,
  };
}

/** 判断任务是否属于「我的一天」：日程仅在当天生效时显示；待办支持手动加入、今日到期或未完成已逾期 */
export function isTaskInMyDay(
  task: Task,
  today = todayISO(),
  options: boolean | MyDayOptions = true,
): boolean {
  if (isEventTask(task)) return isTaskActiveOnDate(task, today);
  const includeDueToday =
    typeof options === "boolean" ? options : (options.includeDueToday ?? true);
  const includeOverdue =
    typeof options === "boolean" ? false : (options.includeOverdue ?? false);
  if (task.myDay === today) return true;
  if (includeDueToday && isTaskActiveOnDate(task, today)) return true;
  if (
    includeOverdue &&
    !task.completed &&
    Boolean(task.dueDate && task.dueDate < today)
  ) {
    return true;
  }
  return false;
}

/** 判断任务是否属于「明天」规划视图：日程仅在明天生效时显示；待办支持手动加入或明天到期 */
export function isTaskInTomorrow(
  task: Task,
  tomorrow = tomorrowISO(),
  includeDueTomorrow = true,
): boolean {
  if (isEventTask(task)) return isTaskActiveOnDate(task, tomorrow);
  return task.myDay === tomorrow || (includeDueTomorrow && isTaskActiveOnDate(task, tomorrow));
}

/** 返回满足顺延条件的历史未完成 My Day 任务（支持跨周末/休假 + 水位线保护） */
export function eligibleMyDayRolloverTasks(
  db: DB,
  today = todayISO(),
): Task[] {
  const mode = db.settings.myDayRollover ?? "off";
  if (mode === "off") return [];
  const watermark = db.settings.myDayRolloverWatermark;
  if (watermark && watermark >= today) return [];
  const myDayOpts = myDayOptionsFromSettings(db.settings);
  return activeTasks(db)
    .filter(
      (t) =>
        !isEventTask(t) &&
        !t.completed &&
        Boolean(t.myDay) &&
        t.myDay! < today &&
        (!watermark || t.myDay! >= watermark) &&
        !isTaskInMyDay(t, today, myDayOpts),
    )
    .sort((a, b) => a.order - b.order);
}

/** 侧栏智能列表是否显示（兼顾逐项开关与“自动隐藏空列表”，当前激活视图保持可见） */
export function isSmartViewVisible(
  db: DB,
  id: ToggleableSmartViewId,
  counts: Record<SmartViewId, number>,
  activeView?: View,
): boolean {
  if (db.settings.smartListVisibility?.[id] === false) return false;
  if (db.settings.autoHideEmptySmartLists && (counts[id] ?? 0) === 0) {
    if (activeView?.type === "smart" && activeView.id === id) return true;
    return false;
  }
  return true;
}

export function tasksForView(db: DB, view: View, today = todayISO()): Task[] {
  const all = activeTasks(db);
  const eventsOn = db.settings.eventsEnabled !== false;
  if (view.type === "list") {
    return all
      .filter((t) => !isEventTask(t) && t.listId === view.id && !t.completed)
      .sort((a, b) => a.order - b.order);
  }
  switch (view.id) {
    case "myday": {
      const myDayOpts = myDayOptionsFromSettings(db.settings);
      return all
        .filter(
          (t) =>
            !t.completed &&
            (eventsOn || !isEventTask(t)) &&
            isTaskInMyDay(t, today, myDayOpts),
        )
        .sort((a, b) => a.order - b.order);
    }
    case "tomorrow": {
      const tomorrow = tomorrowISO(today);
      const includeDueTomorrow = db.settings.showDueTodayInMyDay ?? true;
      return all
        .filter(
          (t) =>
            !t.completed &&
            (eventsOn || !isEventTask(t)) &&
            isTaskInTomorrow(t, tomorrow, includeDueTomorrow),
        )
        .sort((a, b) => a.order - b.order);
    }
    case "important":
      return all
        .filter((t) => !isEventTask(t) && !t.completed && t.importance === "high")
        .sort((a, b) => a.order - b.order);
    case "planned":
      return all
        .filter(
          (t) =>
            !isEventTask(t) &&
            !t.completed &&
            (t.dueDate || t.reminderAt || (t.reminders?.length ?? 0) > 0),
        )
        .sort((a, b) => compareDueDate(a, b) || a.order - b.order);
    case "calendar":
      return all
        .filter(
          (t) =>
            (eventsOn && isEventTask(t)) ||
            (!isEventTask(t) &&
              !t.completed &&
              (t.startDate || t.dueDate || t.reminderAt || (t.reminders?.length ?? 0) > 0)),
        )
        .sort((a, b) => compareDueDate(a, b) || a.order - b.order);
    case "completed":
      return all
        .filter((t) => !isEventTask(t) && t.completed)
        .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
    case "all":
    default:
      return all
        .filter((t) => !isEventTask(t) && !t.completed)
        .sort((a, b) => a.order - b.order);
  }
}

export function searchTasks(tasks: Task[], query: string): Task[] {
  if (!query.trim()) return tasks;
  return tasks.filter((t) => matchesQuery(t, query));
}

/**
 * 判断视图是否支持「待办 | 日程」并排切换：
 * - 自定义清单与默认「任务」清单、`smart:important`、`smart:planned`、`smart:all`、`smart:completed` 均支持；
 * - 「我的一天 / 明天」已内置对称「今日日程 / 今日任务」分组与今天/明天切换；
 * - 「日历」本身是时间看板，底部快捷添加已提供「待办 | 日程」切换。
 */
export function viewSupportsKindSwitch(view: View): boolean {
  if (view.type === "list") return true;
  return (
    view.id === "important" ||
    view.id === "planned" ||
    view.id === "all" ||
    view.id === "completed"
  );
}

/** 返回指定视图下可见的日程（`kind === "event"`）；「计划内」返回未结束日程，「已完成」返回已过去日程（按结束日降序） */
export function eventsForView(
  db: DB,
  view: View,
  today = todayISO(),
): Task[] {
  if (db.settings.eventsEnabled === false || !viewSupportsKindSwitch(view)) {
    return [];
  }
  const allEvents = activeTasks(db).filter(isEventTask);
  let filtered: Task[];
  if (view.type === "list") {
    filtered = allEvents.filter((t) => t.listId === view.id);
  } else if (view.id === "important") {
    filtered = allEvents.filter((t) => t.importance === "high");
  } else if (view.id === "planned") {
    filtered = allEvents.filter((t) => {
      const endDate = t.dueDate ?? t.startDate;
      return Boolean(endDate && endDate >= today);
    });
  } else if (view.id === "completed") {
    filtered = allEvents.filter((t) => {
      const endDate = t.dueDate ?? t.startDate;
      return Boolean(endDate && endDate < today);
    });
    return filtered.sort((a, b) => {
      const endA = a.dueDate ?? a.startDate ?? "";
      const endB = b.dueDate ?? b.startDate ?? "";
      if (endA !== endB) return endB.localeCompare(endA);
      const startA = a.startDate ?? "";
      const startB = b.startDate ?? "";
      if (startA !== startB) return startB.localeCompare(startA);
      const timeA = isTaskAllDay(a) ? "99:99" : (a.startTime ?? a.dueTime ?? "99:99");
      const timeB = isTaskAllDay(b) ? "99:99" : (b.startTime ?? b.dueTime ?? "99:99");
      if (timeA !== timeB) return timeA < timeB ? -1 : 1;
      return a.order - b.order;
    });
  } else {
    filtered = allEvents;
  }
  return filtered.sort((a, b) => {
    const byDate = compareDueDate(a, b);
    if (byDate !== 0) return byDate;
    const timeA = isTaskAllDay(a) ? "99:99" : (a.startTime ?? a.dueTime ?? "99:99");
    const timeB = isTaskAllDay(b) ? "99:99" : (b.startTime ?? b.dueTime ?? "99:99");
    if (timeA !== timeB) return timeA < timeB ? -1 : 1;
    return a.order - b.order;
  });
}

/** 视图内的任务分组（计划内日期桶 / 全部与已完成按列表分组） */
export interface TaskSection {
  /** list:<id> | overdue | today | tomorrow | next5 | later */
  key: string;
  /** 组标题；全部/已完成为列表原始名称（保留开头 emoji） */
  title: string;
  /** 已按当前视图排序 */
  tasks: Task[];
}

export type PlannedBucketKey = "overdue" | "today" | "tomorrow" | "next5" | "later";

/** 计划内任务的生效日期：段状优先 startDate，点状优先 dueDate，否则取提醒时间的日期 */
function effectiveDate(task: Task): string | undefined {
  if (isValidISODate(task.startDate)) return task.startDate;
  if (isValidISODate(task.dueDate)) return task.dueDate;
  if (task.reminderAt != null) return dateToISO(new Date(task.reminderAt));
  return undefined;
}

/** 计划内日期桶：跨天进行中归入「今天」，已过结束日归入「逾期」 */
export function plannedBucketKey(
  task: Task,
  today: string,
  tomorrow: string,
  next5End: string,
): PlannedBucketKey {
  if (isEventTask(task)) {
    const eventDate = effectiveDate(task);
    if (!eventDate) return "later";
    if (eventDate <= today) return "today";
    if (eventDate === tomorrow) return "tomorrow";
    if (eventDate <= next5End) return "next5";
    return "later";
  }
  if (isValidISODate(task.dueDate) && task.dueDate < today) return "overdue";
  if (isTaskActiveOnDate(task, today)) return "today";
  const date = effectiveDate(task);
  if (!date) return "later";
  if (date < today) return "overdue";
  if (date === today) return "today";
  if (date === tomorrow) return "tomorrow";
  if (date <= next5End) return "next5";
  return "later";
}

const EN_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const EN_WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** 计划内「接下来 5 天」标题：M月d日 周X – M月d日 周X / Tue, Dec 1 – Sat, Dec 5 */
export function plannedRangeTitle(start: Date, end: Date, locale?: Locale): string {
  const loc = locale ?? getActiveLocale();
  if (loc === "zh-CN") {
    const label = (d: Date) =>
      `${d.getMonth() + 1}月${d.getDate()}日 周${"日一二三四五六"[d.getDay()]}`;
    return `${label(start)} – ${label(end)}`;
  }
  const label = (d: Date) =>
    `${EN_WEEKDAYS_SHORT[d.getDay()]}, ${EN_MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`;
  return `${label(start)} – ${label(end)}`;
}

function byCompletedAtDesc(a: Task, b: Task): number {
  return (b.completedAt ?? 0) - (a.completedAt ?? 0);
}

function plannedSections(
  db: DB,
  view: View,
  tasks: Task[],
  locale?: Locale,
): TaskSection[] {
  const today = todayISO();
  const tomorrow = addDaysISO(today, 1);
  const next5End = addDaysISO(today, 6);
  const sort = db.settings.sortBy?.[viewKey(view)] ?? "manual";

  const buckets = new Map<PlannedBucketKey, Task[]>();
  for (const task of tasks) {
    // 日程不进入计划内视图（计划内为纯待办时间轴）
    if (isEventTask(task)) continue;
    const key = plannedBucketKey(task, today, tomorrow, next5End);
    const bucket = buckets.get(key);
    if (bucket) bucket.push(task);
    else buckets.set(key, [task]);
  }

  const order: { key: PlannedBucketKey; title: string }[] = [
    { key: "overdue", title: t("section.overdue", undefined, locale) },
    { key: "today", title: t("section.today", undefined, locale) },
    { key: "tomorrow", title: t("section.tomorrow", undefined, locale) },
    {
      key: "next5",
      title: plannedRangeTitle(
        isoToDate(addDaysISO(today, 2)),
        isoToDate(next5End),
        locale,
      ),
    },
    { key: "later", title: t("section.later", undefined, locale) },
  ];

  const sections: TaskSection[] = [];
  for (const { key, title } of order) {
    const bucket = buckets.get(key);
    if (!bucket || bucket.length === 0) continue;
    sections.push({ key, title, tasks: sortTasks(bucket, sort) });
  }
  return sections;
}

/** 按侧栏顺序把任务按列表分组；找不到所属列表的任务直接跳过 */
function listTaskSections(
  db: DB,
  view: View,
  tasks: Task[],
  completed: boolean,
  locale?: Locale,
): TaskSection[] {
  const lists = activeLists(db);
  const byId = new Map(lists.map((list) => [list.id, list]));
  const defaultList = lists.find((list) => list.id === DEFAULT_LIST_ID);
  const customLists = lists.filter((list) => list.id !== DEFAULT_LIST_ID);
  const customOrder = sidebarItems(customLists, activeGroups(db)).flatMap(
    (item) => (item.kind === "list" ? [item.id] : item.listIds),
  );
  const order = defaultList ? [defaultList.id, ...customOrder] : customOrder;
  const sort = db.settings.sortBy?.[viewKey(view)] ?? "manual";

  const buckets = new Map<string, Task[]>();
  for (const task of tasks) {
    if (!byId.has(task.listId)) continue;
    const bucket = buckets.get(task.listId);
    if (bucket) bucket.push(task);
    else buckets.set(task.listId, [task]);
  }

  const sections: TaskSection[] = [];
  for (const id of order) {
    const bucket = buckets.get(id);
    if (!bucket || bucket.length === 0) continue;
    sections.push({
      key: `list:${id}`,
      title: displayListName(byId.get(id), locale),
      tasks: completed
        ? bucket.slice().sort(byCompletedAtDesc)
        : sortTasks(bucket, sort),
    });
  }
  return sections;
}

/** 需要分组的视图返回分组；平铺视图返回 [] */
export function sectionsForView(
  db: DB,
  view: View,
  tasks: Task[],
  locale?: Locale,
): TaskSection[] {
  if (view.type !== "smart") return [];
  switch (view.id) {
    case "planned":
      return plannedSections(db, view, tasks, locale);
    case "all":
      return listTaskSections(db, view, tasks, false, locale);
    case "completed":
      return listTaskSections(db, view, tasks, true, locale);
    default:
      return [];
  }
}

/**
 * 视图分组的默认折叠状态（本地未记录时使用）。
 * 平铺视图（列表 / 我的一天 / 重要）底部的「已完成」区默认折叠，与旧行为一致；
 * 计划内 / 全部 / 已完成的列表或日期分组默认展开。
 */
export function defaultCollapsedSections(viewKey: string): string[] {
  return viewKey.startsWith("list:") ||
    viewKey === "smart:myday" ||
    viewKey === "smart:tomorrow" ||
    viewKey === "smart:important"
    ? ["completed"]
    : [];
}

/** 底部「已完成 N」区；返回 [] 表示该视图不显示已完成区 */
export function completedTasksForView(
  db: DB,
  view: View,
  today = todayISO(),
): Task[] {
  const all = activeTasks(db);
  if (view.type === "list") {
    return all
      .filter((t) => !isEventTask(t) && t.listId === view.id && t.completed)
      .sort(byCompletedAtDesc);
  }
  switch (view.id) {
    case "myday": {
      const myDayOpts = myDayOptionsFromSettings(db.settings);
      return all
        .filter(
          (t) =>
            !isEventTask(t) && t.completed && isTaskInMyDay(t, today, myDayOpts),
        )
        .sort(byCompletedAtDesc);
    }
    case "tomorrow": {
      const tomorrow = tomorrowISO(today);
      const includeDueTomorrow = db.settings.showDueTodayInMyDay ?? true;
      return all
        .filter(
          (t) =>
            !isEventTask(t) &&
            t.completed &&
            isTaskInTomorrow(t, tomorrow, includeDueTomorrow),
        )
        .sort(byCompletedAtDesc);
    }
    case "important":
      return all
        .filter((t) => !isEventTask(t) && t.completed && t.importance === "high")
        .sort(byCompletedAtDesc);
    case "planned":
    case "calendar":
    case "all":
    case "completed":
    default:
      return [];
  }
}

/**
 * 桌面小组件列表分组：计划内 / 全部复用应用侧分组；
 * 其余平铺视图按「逾期 / 今天 / 明天 / 更晚 / 无日期」分桶，便于小组件呈现信息层级。
 */
export function widgetTaskSections(
  db: DB,
  view: View,
  tasks: Task[],
  locale?: Locale,
): TaskSection[] {
  if (view.type === "smart" && (view.id === "planned" || view.id === "all")) {
    return sectionsForView(db, view, tasks, locale);
  }
  if (view.type === "smart" && view.id === "completed") return [];

  const today = todayISO();
  const tomorrow = addDaysISO(today, 1);
  const fallbackDate =
    view.type === "smart" && view.id === "myday"
      ? today
      : view.type === "smart" && view.id === "tomorrow"
        ? tomorrow
        : undefined;
  const buckets: Record<
    "overdue" | "today" | "tomorrow" | "later" | "noDate",
    Task[]
  > = { overdue: [], today: [], tomorrow: [], later: [], noDate: [] };

  for (const task of tasks) {
    // 跨天进行中归入今天；已过结束日的待办归入逾期（日程永不逾期）
    if (!isEventTask(task) && isValidISODate(task.dueDate) && task.dueDate < today) {
      buckets.overdue.push(task);
      continue;
    }
    if (isTaskActiveOnDate(task, today)) {
      buckets.today.push(task);
      continue;
    }
    // 「我的一天 / 明天」中手动加入但无截止日期的任务，应归入对应日期桶
    const date = task.startDate ?? task.dueDate ?? fallbackDate;
    if (!date) buckets.noDate.push(task);
    else if (!isEventTask(task) && date < today) buckets.overdue.push(task);
    else if (date === today) buckets.today.push(task);
    else if (date === tomorrow) buckets.tomorrow.push(task);
    else buckets.later.push(task);
  }

  const sort = db.settings.sortBy?.[viewKey(view)] ?? "manual";
  const order: { key: keyof typeof buckets; title: string }[] = [
    { key: "overdue", title: t("section.overdue", undefined, locale) },
    { key: "today", title: t("section.today", undefined, locale) },
    { key: "tomorrow", title: t("section.tomorrow", undefined, locale) },
    { key: "later", title: t("section.later", undefined, locale) },
    { key: "noDate", title: t("widget.noDate", undefined, locale) },
  ];

  const sections: TaskSection[] = [];
  for (const { key, title } of order) {
    const bucket = buckets[key];
    if (bucket.length === 0) continue;
    sections.push({ key, title, tasks: sortTasks(bucket, sort) });
  }
  return sections;
}

function isUpcomingEvent(task: Task, today: string): boolean {
  if (!isEventTask(task)) return false;
  const endDate = task.dueDate ?? task.startDate;
  return Boolean(endDate && endDate >= today);
}

function isPastEvent(task: Task, today: string): boolean {
  if (!isEventTask(task)) return false;
  const endDate = task.dueDate ?? task.startDate;
  return Boolean(endDate && endDate < today);
}

export function smartCounts(db: DB): Record<SmartViewId, number> {
  const eventsOn = db.settings.eventsEnabled !== false;
  const all = eventsOn
    ? activeTasks(db)
    : activeTasks(db).filter((t) => !isEventTask(t));
  const today = todayISO();
  const tomorrow = tomorrowISO(today);
  const myDayOpts = myDayOptionsFromSettings(db.settings);
  const includeDueTomorrow = db.settings.showDueTodayInMyDay ?? true;
  return {
    myday: all.filter((t) => !t.completed && isTaskInMyDay(t, today, myDayOpts))
      .length,
    tomorrow: all.filter(
      (t) => !t.completed && isTaskInTomorrow(t, tomorrow, includeDueTomorrow),
    ).length,
    important: all.filter(
      (t) =>
        t.importance === "high" &&
        (isEventTask(t) ? isUpcomingEvent(t, today) : !t.completed),
    ).length,
    planned: all.filter(
      (t) =>
        isUpcomingEvent(t, today) ||
        (!isEventTask(t) &&
          !t.completed &&
          Boolean(t.dueDate || t.reminderAt || (t.reminders?.length ?? 0) > 0)),
    ).length,
    calendar: all.filter((t) => isUpcomingEvent(t, today)).length,
    all: all.filter(
      (t) => isUpcomingEvent(t, today) || (!isEventTask(t) && !t.completed),
    ).length,
    completed: all.filter(
      (t) => isPastEvent(t, today) || (!isEventTask(t) && t.completed),
    ).length,
  };
}

export function listCounts(db: DB): Record<string, number> {
  const counts: Record<string, number> = {};
  const today = todayISO();
  const eventsOn = db.settings.eventsEnabled !== false;
  for (const t of activeTasks(db)) {
    if ((eventsOn && isUpcomingEvent(t, today)) || (!isEventTask(t) && !t.completed)) {
      counts[t.listId] = (counts[t.listId] ?? 0) + 1;
    }
  }
  return counts;
}

/** 侧栏分组区块：未分组在最前，其后按分组创建顺序排列 */
export interface ListSection {
  key: string;
  groupId?: string;
  ids: string[];
}

export const UNGROUPED_SECTION_KEY = "ungrouped";

/** 侧栏顶层混排项：支持普通清单与文件夹（分组）自由穿插排序 */
export type SidebarItem =
  | { kind: "list"; id: string }
  | { kind: "group"; id: string; listIds: string[] };

/**
 * 构建侧栏顶层混排序列：
 * - 若存在任意顶层项（未分组清单或分组）设置了 `sidebarOrder`，按统一 `sidebarOrder` 混排；
 * - 未设置 `sidebarOrder` 的旧数据（兼容 v0.3.0）保持「未分组清单在前、分组在后」的既有顺序。
 */
export function sidebarItems(
  lists: TaskList[],
  groups: TaskGroup[],
): SidebarItem[] {
  const known = new Set(groups.map((g) => g.id));
  const ungrouped: TaskList[] = [];
  const byGroup = new Map<string, string[]>();
  for (const group of groups) byGroup.set(group.id, []);
  for (const list of lists) {
    if (list.groupId && known.has(list.groupId)) {
      const bucket = byGroup.get(list.groupId);
      if (bucket) bucket.push(list.id);
    } else {
      ungrouped.push(list);
    }
  }

  const hasMixedOrder =
    ungrouped.some((l) => typeof l.sidebarOrder === "number") ||
    groups.some((g) => typeof g.sidebarOrder === "number");

  if (!hasMixedOrder) {
    return [
      ...ungrouped.map((list): SidebarItem => ({ kind: "list", id: list.id })),
      ...groups.map(
        (group): SidebarItem => ({
          kind: "group",
          id: group.id,
          listIds: byGroup.get(group.id) ?? [],
        }),
      ),
    ];
  }

  type Entry = {
    item: SidebarItem;
    sidebarOrder?: number;
    kindRank: number;
    order: number;
    id: string;
  };
  const entries: Entry[] = [
    ...ungrouped.map((list) => ({
      item: { kind: "list", id: list.id } as SidebarItem,
      sidebarOrder:
        typeof list.sidebarOrder === "number" ? list.sidebarOrder : undefined,
      kindRank: 0,
      order: list.order,
      id: list.id,
    })),
    ...groups.map((group) => ({
      item: {
        kind: "group",
        id: group.id,
        listIds: byGroup.get(group.id) ?? [],
      } as SidebarItem,
      sidebarOrder:
        typeof group.sidebarOrder === "number" ? group.sidebarOrder : undefined,
      kindRank: 1,
      order: group.order,
      id: group.id,
    })),
  ];

  entries.sort((a, b) => {
    const aHas = a.sidebarOrder !== undefined;
    const bHas = b.sidebarOrder !== undefined;
    if (aHas && bHas && a.sidebarOrder !== b.sidebarOrder) {
      return a.sidebarOrder! - b.sidebarOrder!;
    }
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (a.kindRank !== b.kindRank) return a.kindRank - b.kindRank;
    if (a.order !== b.order) return a.order - b.order;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  return entries.map((entry) => entry.item);
}

/**
 * 计算侧栏混排拖拽后的新序列：
 * - `activeKey` 为 `group:<id>` 时，可与任意其他分组或普通清单自由互换位置；
 * - `activeKey` 为列表 id 时：
 *   - `overKey` 为 `group:ungrouped` → 移出分组并置为顶层普通清单；
 *   - `overKey` 为 `group:<groupId>` → 追加到目标分组末尾；
 *   - `overKey` 为顶层普通清单 id → 置为顶层并插入该位置；
 *   - `overKey` 为某分组内子清单 id → 移入该分组并插入该位置。
 */
export function moveSidebarItem(
  items: SidebarItem[],
  activeKey: string,
  overKey: string,
  options?: { ungroupPosition?: "start" | "after-source-group" | "end" },
): SidebarItem[] | null {
  if (!activeKey || !overKey || activeKey === overKey) return null;
  const next: SidebarItem[] = items.map((item) =>
    item.kind === "group" ? { ...item, listIds: [...item.listIds] } : { ...item },
  );

  // 1. 拖动分组（文件夹）：允许落到任意顶层普通清单或分组（含其子清单映射到的父分组）
  if (activeKey.startsWith("group:")) {
    const activeGroupId = activeKey.slice("group:".length);
    const fromIdx = next.findIndex(
      (item) => item.kind === "group" && item.id === activeGroupId,
    );
    if (fromIdx < 0) return null;

    let toIdx = -1;
    if (overKey === `group:${UNGROUPED_SECTION_KEY}`) {
      return null;
    } else if (overKey.startsWith("group:")) {
      const targetGroupId = overKey.slice("group:".length);
      toIdx = next.findIndex(
        (item) => item.kind === "group" && item.id === targetGroupId,
      );
    } else {
      toIdx = next.findIndex(
        (item) =>
          (item.kind === "list" && item.id === overKey) ||
          (item.kind === "group" && item.listIds.includes(overKey)),
      );
    }
    if (toIdx < 0 || toIdx === fromIdx) return null;
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    return next;
  }

  // 2. 拖动列表（未分组或分组内子清单）
  const activeId = activeKey;
  const srcTopIdx = next.findIndex(
    (item) => item.kind === "list" && item.id === activeId,
  );
  const srcGroupIdx =
    srcTopIdx >= 0
      ? -1
      : next.findIndex(
          (item) => item.kind === "group" && item.listIds.includes(activeId),
        );
  if (srcTopIdx < 0 && srcGroupIdx < 0) return null;

  const removeActive = () => {
    if (srcTopIdx >= 0) {
      next.splice(srcTopIdx, 1);
    } else {
      const group = next[srcGroupIdx];
      if (group.kind === "group") {
        group.listIds = group.listIds.filter((id) => id !== activeId);
      }
    }
  };

  if (overKey === `group:${UNGROUPED_SECTION_KEY}`) {
    const pos = options?.ungroupPosition ?? "start";
    if (srcTopIdx >= 0) {
      if (pos === "start" && srcTopIdx === 0) return null;
      if (pos === "end" && srcTopIdx === next.length - 1) return null;
    }
    removeActive();
    const listItem: SidebarItem = { kind: "list", id: activeId };
    if (pos === "after-source-group" && srcGroupIdx >= 0) {
      next.splice(srcGroupIdx + 1, 0, listItem);
    } else if (pos === "end") {
      next.push(listItem);
    } else {
      next.unshift(listItem);
    }
    return next;
  }

  if (overKey.startsWith("group:")) {
    const targetGroupId = overKey.slice("group:".length);
    const targetGroup = next.find(
      (item): item is Extract<SidebarItem, { kind: "group" }> =>
        item.kind === "group" && item.id === targetGroupId,
    );
    if (!targetGroup) return null;
    if (
      srcGroupIdx >= 0 &&
      next[srcGroupIdx] === targetGroup &&
      targetGroup.listIds[targetGroup.listIds.length - 1] === activeId
    ) {
      return null;
    }
    removeActive();
    targetGroup.listIds.push(activeId);
    return next;
  }

  const overTopIdx = next.findIndex(
    (item) => item.kind === "list" && item.id === overKey,
  );
  if (overTopIdx >= 0) {
    if (srcTopIdx >= 0) {
      if (srcTopIdx === overTopIdx) return null;
      const [moved] = next.splice(srcTopIdx, 1);
      next.splice(overTopIdx, 0, moved);
      return next;
    }
    removeActive();
    next.splice(overTopIdx, 0, { kind: "list", id: activeId });
    return next;
  }

  const targetGroup = next.find(
    (item): item is Extract<SidebarItem, { kind: "group" }> =>
      item.kind === "group" && item.listIds.includes(overKey),
  );
  if (!targetGroup) return null;

  if (srcGroupIdx >= 0 && next[srcGroupIdx] === targetGroup) {
    const fromIdx = targetGroup.listIds.indexOf(activeId);
    const toIdx = targetGroup.listIds.indexOf(overKey);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return null;
    const [moved] = targetGroup.listIds.splice(fromIdx, 1);
    targetGroup.listIds.splice(toIdx, 0, moved);
    return next;
  }

  removeActive();
  const toIdx = targetGroup.listIds.indexOf(overKey);
  targetGroup.listIds.splice(toIdx < 0 ? targetGroup.listIds.length : toIdx, 0, activeId);
  return next;
}

export function listSections(
  lists: TaskList[],
  groups: TaskGroup[],
): ListSection[] {
  const known = new Set(groups.map((g) => g.id));
  const ungrouped: string[] = [];
  const byGroup = new Map<string, string[]>();
  for (const group of groups) byGroup.set(group.id, []);
  for (const list of lists) {
    if (list.groupId && known.has(list.groupId)) {
      const bucket = byGroup.get(list.groupId);
      if (bucket) bucket.push(list.id);
    } else {
      ungrouped.push(list.id);
    }
  }
  return [
    { key: UNGROUPED_SECTION_KEY, groupId: undefined, ids: ungrouped },
    ...groups.map((group) => ({
      key: group.id,
      groupId: group.id,
      ids: byGroup.get(group.id) ?? [],
    })),
  ];
}

/**
 * 计算拖拽后的分组区块顺序。
 * `overId` 为列表 id 时插入到该列表位置；为 `group:<key>` 时追加到该分组末尾。
 * 返回新的区块数组，找不到目标时返回 null。
 */
export function moveList(
  sections: ListSection[],
  activeId: string,
  overId: string,
): ListSection[] | null {
  const next = sections.map((section) => ({ ...section, ids: [...section.ids] }));
  const source = next.find((section) => section.ids.includes(activeId));
  if (!source) return null;

  const isGroupDrop = overId.startsWith("group:");
  const target = isGroupDrop
    ? next.find((section) => section.key === overId.slice("group:".length))
    : next.find((section) => section.ids.includes(overId));
  if (!target) return null;

  if (source === target) {
    const fromIdx = target.ids.indexOf(activeId);
    const toIdx = isGroupDrop ? target.ids.length - 1 : target.ids.indexOf(overId);
    if (fromIdx < 0 || toIdx < 0) return null;
    const [moved] = target.ids.splice(fromIdx, 1);
    target.ids.splice(toIdx, 0, moved);
  } else {
    const fromIdx = source.ids.indexOf(activeId);
    if (fromIdx < 0) return null;
    const [moved] = source.ids.splice(fromIdx, 1);
    if (isGroupDrop) {
      target.ids.push(moved);
    } else {
      const toIdx = target.ids.indexOf(overId);
      target.ids.splice(toIdx < 0 ? target.ids.length : toIdx, 0, moved);
    }
  }
  return next;
}

/**
 * 计算拖拽后的分组顺序：把 `activeId` 移到 `overId` 所在位置（与 arrayMove 一致）。
 * 任一 id 不存在或二者相同时返回 null。
 */
export function moveGroupId(
  orderedIds: string[],
  activeId: string,
  overId: string,
): string[] | null {
  if (activeId === overId) return null;
  const from = orderedIds.indexOf(activeId);
  const to = orderedIds.indexOf(overId);
  if (from < 0 || to < 0) return null;
  const next = orderedIds.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** 我的一天建议：昨天未完成 + 今天到期，排除已在 My Day 中的任务 */
export function myDaySuggestions(db: DB): Task[] {
  const today = todayISO();
  const myDayOpts = myDayOptionsFromSettings(db.settings);
  return activeTasks(db)
    .filter(
      (t) =>
        !isEventTask(t) &&
        !t.completed &&
        !isTaskInMyDay(t, today, myDayOpts) &&
        (isTaskActiveOnDate(t, today) || isTaskOverdueOnDate(t, today)),
    )
    .sort((a, b) => compareDueDate(a, b) || a.order - b.order);
}

export function headerInfo(
  db: DB,
  view: View,
  locale?: Locale,
): { title: string; subtitle?: string } {
  if (view.type === "list") {
    const list = db.lists.find((l) => l.id === view.id && !l.deletedAt);
    return { title: displayListName(list, locale) };
  }
  switch (view.id) {
    case "myday":
      return { title: t("view.myday", undefined, locale), subtitle: todayISO() };
    case "tomorrow":
      return { title: t("view.tomorrow", undefined, locale), subtitle: tomorrowISO() };
    case "important":
      return { title: t("view.important", undefined, locale) };
    case "planned":
      return { title: t("view.planned", undefined, locale) };
    case "calendar":
      return { title: t("view.calendar", undefined, locale) };
    case "completed":
      return { title: t("view.completed", undefined, locale) };
    case "all":
    default:
      return { title: t("view.all", undefined, locale) };
  }
}

export function stepProgress(task: Task | undefined): { done: number; total: number } {
  if (!task) return { done: 0, total: 0 };
  const steps = task.steps.filter((s) => !s.deletedAt);
  return { done: steps.filter((s) => s.completed).length, total: steps.length };
}

export interface SuggestionGroup {
  title: string;
  tasks: Task[];
}

/** 「我的一天」右侧建议：按逾期、今天、稍后、最近添加、其他分组 */
export function myDaySuggestionGroups(db: DB, locale?: Locale): SuggestionGroup[] {
  const today = todayISO();
  const myDayOpts = myDayOptionsFromSettings(db.settings);
  const all = activeTasks(db).filter(
    (t) => !isEventTask(t) && !t.completed && !isTaskInMyDay(t, today, myDayOpts),
  );
  const used = new Set<string>();

  const take = (pred: (t: Task) => boolean, limit = 30): Task[] => {
    const out: Task[] = [];
    for (const task of all) {
      if (out.length >= limit) break;
      if (used.has(task.id) || !pred(task)) continue;
      used.add(task.id);
      out.push(task);
    }
    return out;
  };

  const overdue = take((t) => Boolean(t.dueDate && t.dueDate < today));
  const dueToday = take((t) => t.dueDate === today);
  const later = take((t) => Boolean(t.dueDate && t.dueDate > today));
  const recent = take((t) => !t.dueDate && t.createdAt > Date.now() - 14 * 86400000);
  const rest = take(() => true, 20);

  return [
    { title: t("section.overdue", undefined, locale), tasks: overdue },
    { title: t("section.dueToday", undefined, locale), tasks: dueToday },
    { title: t("section.laterShort", undefined, locale), tasks: later },
    { title: t("section.recent", undefined, locale), tasks: recent },
    { title: t("section.otherTasks", undefined, locale), tasks: rest },
  ].filter((group) => group.tasks.length > 0);
}

/** 「明天」右侧建议：排除已在明天中的任务，按逾期、今天、明天到期、稍后、最近添加、其他分组 */
export function tomorrowSuggestionGroups(db: DB, locale?: Locale): SuggestionGroup[] {
  const today = todayISO();
  const tomorrow = tomorrowISO();
  const includeDueTomorrow = db.settings.showDueTodayInMyDay ?? true;
  const all = activeTasks(db).filter(
    (t) =>
      !isEventTask(t) &&
      !t.completed &&
      !isTaskInTomorrow(t, tomorrow, includeDueTomorrow),
  );
  const used = new Set<string>();

  const take = (pred: (t: Task) => boolean, limit = 30): Task[] => {
    const out: Task[] = [];
    for (const task of all) {
      if (out.length >= limit) break;
      if (used.has(task.id) || !pred(task)) continue;
      used.add(task.id);
      out.push(task);
    }
    return out;
  };

  const overdue = take((t) => Boolean(t.dueDate && t.dueDate < today));
  const todayItems = take(
    (t) => t.dueDate === today || t.myDay === today,
  );
  const dueTomorrow = take((t) => t.dueDate === tomorrow);
  const later = take((t) => Boolean(t.dueDate && t.dueDate > tomorrow));
  const recent = take((t) => !t.dueDate && t.createdAt > Date.now() - 14 * 86400000);
  const rest = take(() => true, 20);

  return [
    { title: t("section.overdue", undefined, locale), tasks: overdue },
    { title: t("section.today", undefined, locale), tasks: todayItems },
    { title: t("section.tomorrow", undefined, locale), tasks: dueTomorrow },
    { title: t("section.laterShort", undefined, locale), tasks: later },
    { title: t("section.recent", undefined, locale), tasks: recent },
    { title: t("section.otherTasks", undefined, locale), tasks: rest },
  ].filter((group) => group.tasks.length > 0);
}
