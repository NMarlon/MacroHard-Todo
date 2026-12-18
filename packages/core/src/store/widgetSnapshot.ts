import {
  addDaysISO,
  dateToISO,
  daysBetweenISO,
  dueDateLabel,
  isOverdue,
  todayISO,
} from "../domain/dates";
import {
  hhmmToMinutes,
  isEventTask,
  isTaskAllDay,
  isTaskOverdueOnDate,
  isTaskActiveOnDate,
  isValidHHmm,
  isValidISODate,
  minutesToHHmm,
  sanitizeTaskTimeblock,
} from "../domain/schedule";
import { isCalendarItemEnded, taskCalendarRange } from "../domain/calendar";
import { resolveLocale, t, type Locale, type MessageKey } from "../i18n";
import {
  DEFAULT_LIST_ID,
  DESKTOP_WIDGET_SMART_VIEWS,
  activeLists,
  activeTasks,
  displayListName,
  isDesktopWidgetListViewKey,
  resolveWeekStartsOn,
  type DB,
  type DesktopWidgetListViewKey,
  type Task,
  type TaskTimeblock,
  type WeekStartDay,
} from "../domain/model";
import { listAccentColor, myDayTheme, themeAccent } from "../theme/themes";
import {
  isTaskInMyDay,
  myDayOptionsFromSettings,
  sortTasks,
  completedTasksForView,
  eventsForView,
  tasksForView,
  type View,
} from "../domain/views";
import {
  buildCompletionStats,
  type WidgetCompletionStats,
} from "../domain/widgetStats";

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

export interface WidgetListOption {
  id: string;
  name: string;
}

/** 供 Android / iOS「我的一天」桌面小组件直接渲染的轻量快照 */
export interface MyDayWidgetSnapshot {
  version: 1;
  dateISO: string;
  updatedAt: number;
  accentColor: string;
  locale: Locale;
  myDayCount: number;
  overdueCount: number;
  items: WidgetTaskItem[];
  /** 供组件配置页选择目标清单 */
  lists: WidgetListOption[];
  /** 近 30 天完成统计（移动端统计型小组件直接读取） */
  stats: WidgetCompletionStats;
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

  const active = activeTasks(db).filter((t) => !isEventTask(t) && !t.completed);
  const myDayRaw = active
    .filter((t) => isTaskInMyDay(t, today, myDayOpts))
    .sort((a, b) => a.order - b.order);

  const sort = db.settings.sortBy?.["smart:myday"] ?? "manual";
  const sortedMyDay = sortTasks(myDayRaw, sort, locale);

  const isTaskOverdue = (dueDate?: string, dueTime?: string): boolean => {
    if (!dueDate) return false;
    if (dueDate < today) return true;
    return dueDate === today && Boolean(dueTime) && isOverdue(dueDate, dueTime);
  };

  const overdueCount = active.filter((t) =>
    isTaskOverdue(t.dueDate, t.dueTime),
  ).length;

  const accent = themeAccent(myDayTheme(db))?.base ?? "#2564cf";
  const now = options?.now ?? Date.now();

  return {
    version: 1,
    dateISO: today,
    updatedAt: now,
    accentColor: accent,
    locale,
    myDayCount: sortedMyDay.length,
    overdueCount,
    lists: activeLists(db).map((list) => ({
      id: list.id,
      name: displayListName(list, locale),
    })),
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
    stats: buildCompletionStats(db.tasks, new Date(now), 30),
  };
}

// ---------------------------------------------------------------------------
// 第六版小组件共享日历快照（日 / 周 / 月 / 清单）
// ---------------------------------------------------------------------------

/** 小组件日历快照时间范围上限（与主日历跨天上限一致，避免异常区间生成海量日期） */
export const MAX_WIDGET_CALENDAR_RANGE_DAYS = 366;

export type WidgetCalendarTheme = "light" | "dark";

export interface WidgetCalendarSource {
  id: string;
  name: string;
  /** 当前请求主题下解析后的标识色（与主日历 `listAccentColor` 一致） */
  color: string;
  colorLight: string;
  colorDark: string;
}

export type WidgetCalendarItemKind = "event" | "todo";

/** 展示形态：日程 / 全天或跨天日程 / 待办专注时间块 / 待办截止项 */
export type WidgetCalendarItemDisplay =
  | "event"
  | "allDayEvent"
  | "timeblock"
  | "due";

export type WidgetCalendarItemStatus =
  | "open"
  | "completed"
  | "overdue"
  | "ended";

export interface WidgetCalendarItem {
  /** 当前展示项的唯一稳定键（同一任务的专注时间块与截止项拥有不同 key） */
  key: string;
  /** 源任务 ID：完成 / 恢复 / 详情始终作用于该 ID */
  taskId: string;
  /** 发生标识：优先 `task.occurrenceKey`，否则任务 ID；用于区分重复实例 */
  occurrenceId: string;
  /** 该项归属的本地日期（YYYY-MM-DD） */
  date: string;
  kind: WidgetCalendarItemKind;
  display: WidgetCalendarItemDisplay;
  status: WidgetCalendarItemStatus;
  /** 仅待办与时间块可勾选；日程不可完成 */
  checkable: boolean;
  title: string;
  listId: string;
  listName: string;
  color: string;
  important: boolean;
  completed: boolean;
  overdue: boolean;
  ended: boolean;
  allDay: boolean;
  /** 展示区间（单日项 start === end） */
  startDate: string;
  endDate: string;
  /** 定时日程的开始 / 结束时间；非全天单日日程才有值 */
  startTime?: string;
  endTime?: string;
  /** 截止语义（与时间块语义相互独立保留） */
  dueDate?: string;
  dueTime?: string;
  /** 专注时间块语义；关闭时间块显示时不输出 */
  timeblock?: TaskTimeblock;
  /** 跨天 / 全天日程在本区段中的位置（1-based） */
  spanDayIndex?: number;
  spanDays?: number;
  continuesBefore?: boolean;
  continuesAfter?: boolean;
  /** 专注时间块在当前注入时刻是否正在进行 */
  live?: boolean;
  stepsTotal: number;
  stepsDone: number;
}

export interface WidgetCalendarOverlap {
  startTime: string;
  endTime: string;
  minutes: number;
  maxConcurrent: number;
  /** 参与该重叠区段的展示项 key */
  itemKeys: string[];
}

export interface WidgetCalendarDay {
  date: string;
  /** 过滤、排序后按可见上限裁剪的条目 */
  items: WidgetCalendarItem[];
  /** 当日裁剪前的条目总数 */
  totalCount: number;
  /** 超出可见上限的数量 */
  overflowCount: number;
  /** 当日定时日程 / 时间块的重叠区段 */
  overlaps: WidgetCalendarOverlap[];
}

export interface WidgetCalendarListEntry {
  taskId: string;
  occurrenceId: string;
  title: string;
  listId: string;
  listName: string;
  color: string;
  important: boolean;
  checkable: true;
  completed: boolean;
  overdue: boolean;
  status: "open" | "completed" | "overdue";
  dueDate?: string;
  dueTime?: string;
  /** 同一待办的时间块；关闭时间块显示时省略，截止信息仍保留 */
  timeblock?: TaskTimeblock;
  stepsTotal: number;
  stepsDone: number;
}

export interface WidgetCalendarListSnapshot {
  /** 按源待办去重后的清单条目 */
  entries: WidgetCalendarListEntry[];
  totalCount: number;
  overflowCount: number;
  /** 未完成待办数（用于标题角标） */
  openCount: number;
}

export type WidgetCalendarEmptyReason = "none" | "noSource" | "noItems";

export interface WidgetCalendarSnapshot {
  /** 第六版日历快照版本，区分于旧版 version: 1 的 MyDay 快照 */
  version: 2;
  /** 快照已生成标记；原生端缺少快照文件时表示「未加载」 */
  loaded: true;
  rangeStart: string;
  rangeEnd: string;
  today: string;
  weekStartsOn: WeekStartDay;
  theme: WidgetCalendarTheme;
  locale: Locale;
  updatedAt: number;
  /** 所有可选来源（启用中的清单）及其主题色 */
  sources: WidgetCalendarSource[];
  /** 实际生效的来源 ID（已剔除删除 / 不存在项） */
  selectedSourceIds: string[];
  hasValidSource: boolean;
  emptyReason: WidgetCalendarEmptyReason;
  days: WidgetCalendarDay[];
  list: WidgetCalendarListSnapshot;
}

export interface WidgetCalendarSnapshotOptions {
  today?: string;
  /** 注入时钟时间戳（epoch ms），用于 updatedAt 与默认 nowTime */
  now?: number;
  /** 注入当前本地时刻 HH:mm，用于逾期与「专注中」判断 */
  nowTime?: string;
  locale?: Locale;
  theme?: WidgetCalendarTheme;
  rangeStart?: string;
  rangeEnd?: string;
  /**
   * 选中的来源（清单）ID。`undefined` = 全部启用清单；`[]` 或仅包含已删除 ID
   * 视为无有效来源并返回空状态，绝不自动回退到其他清单。
   */
  sourceIds?: readonly string[];
  /** 是否显示已完成待办（默认 false，与设计稿设置开关一致） */
  includeCompleted?: boolean;
  /** 是否显示待办时间块（默认 true） */
  includeTimeblocks?: boolean;
  /**
   * 每日可见条数上限。传 `"month"` 应用月视图规则：总数 > 3 时显示 2 条，否则显示 3 条。
   * 未传时不做裁剪。
   */
  maxItemsPerDay?: number | "month";
  /** 清单条目可见上限（未传时不裁剪） */
  listLimit?: number;
}

function formatLocalHHmm(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export interface WidgetTaskListViewOption {
  key: DesktopWidgetListViewKey;
  label: string;
  kind: "smart" | "list";
  color?: string;
}

const WIDGET_SMART_OPTIONS: readonly {
  key: DesktopWidgetListViewKey;
  labelKey: MessageKey;
}[] = [
  { key: "smart:myday", labelKey: "view.myday" },
  { key: "smart:tomorrow", labelKey: "view.tomorrow" },
  { key: "smart:important", labelKey: "view.important" },
  { key: "smart:planned", labelKey: "view.planned" },
  { key: "smart:all", labelKey: "view.all" },
  { key: "smart:completed", labelKey: "view.completed" },
];

/** 清单组件下拉选项：核心智能列表，后接启用中的自建清单。 */
export function desktopWidgetListViewOptions(
  db: DB,
  locale = resolveLocale(db.settings.language),
): WidgetTaskListViewOption[] {
  return [
    ...WIDGET_SMART_OPTIONS.map((option) => ({
      key: option.key,
      label: t(option.labelKey, undefined, locale),
      kind: "smart" as const,
    })),
    ...activeLists(db).map((list) => ({
      key: `list:${list.id}` as const,
      label: displayListName(list, locale),
      kind: "list" as const,
      color: listAccentColor(list.theme, true),
    })),
  ];
}

export interface WidgetTaskListSnapshot {
  viewKey: DesktopWidgetListViewKey;
  title: string;
  entries: WidgetCalendarListEntry[];
  events: WidgetCalendarItem[];
  todoCount: number;
  eventCount: number;
  totalCount: number;
  openCount: number;
  hasValidView: boolean;
  defaultListId: string;
}

export interface WidgetTaskListSnapshotOptions {
  viewKey?: string;
  today?: string;
  now?: number;
  nowTime?: string;
  locale?: Locale;
  includeCompleted?: boolean;
  includeTimeblocks?: boolean;
}

/** 清单组件快照：与主应用共享智能清单筛选和排序，保留独立实例的视图选择。 */
export function buildDesktopWidgetTaskListSnapshot(
  db: DB,
  options: WidgetTaskListSnapshotOptions = {},
): WidgetTaskListSnapshot {
  const now = options.now ?? Date.now();
  const today = options.today ?? todayISO();
  const nowTime = options.nowTime ?? formatLocalHHmm(new Date(now));
  const locale = options.locale ?? resolveLocale(db.settings.language);
  const key = isDesktopWidgetListViewKey(options.viewKey)
    ? options.viewKey
    : "smart:myday";
  const lists = activeLists(db);
  const listById = new Map(lists.map((list) => [list.id, list]));
  let view: View;
  let title: string;
  let hasValidView = true;
  if (key.startsWith("list:")) {
    const list = listById.get(key.slice(5));
    view = { type: "list", id: key.slice(5) };
    title = list ? displayListName(list, locale) : t("widget.listUnavailable", undefined, locale);
    hasValidView = Boolean(list);
  } else {
    const id = key.slice(6) as (typeof DESKTOP_WIDGET_SMART_VIEWS)[number];
    view = { type: "smart", id };
    const option = WIDGET_SMART_OPTIONS.find((item) => item.key === key);
    title = option ? t(option.labelKey, undefined, locale) : t("view.myday", undefined, locale);
  }
  if (!hasValidView) {
    return { viewKey: key, title, entries: [], events: [], todoCount: 0, eventCount: 0, totalCount: 0, openCount: 0, hasValidView, defaultListId: DEFAULT_LIST_ID };
  }

  const isCompletedView = view.type === "smart" && view.id === "completed";
  const sort = db.settings.sortBy?.[key] ?? "manual";
  const openTasks = sortTasks(
    tasksForView(db, view, today).filter((task) => !isEventTask(task)),
    sort,
    locale,
  );
  const completed = !isCompletedView && options.includeCompleted
    ? completedTasksForView(db, view, today)
    : [];
  const ordered = isCompletedView ? openTasks : [...openTasks, ...completed];
  const includeTimeblocks = options.includeTimeblocks ?? true;
  const entries: WidgetCalendarListEntry[] = ordered.map((task) => {
    const list = listById.get(task.listId);
    const steps = task.steps.filter((step) => !step.deletedAt);
    const validDueDate = isValidISODate(task.dueDate) ? task.dueDate : undefined;
    const dueTime = validDueDate && isValidHHmm(task.dueTime) ? task.dueTime : undefined;
    const overdue = !task.completed && isTaskOverdueOnDate(task, today, nowTime);
    const timeblock = includeTimeblocks ? sanitizeTaskTimeblock(task.timeblock) : undefined;
    return {
      taskId: task.id,
      occurrenceId: task.occurrenceKey ?? task.id,
      title: task.title,
      listId: task.listId,
      listName: displayListName(list, locale),
      color: listAccentColor(list?.theme, true),
      important: task.importance === "high",
      checkable: true,
      completed: task.completed,
      overdue,
      status: task.completed ? "completed" : overdue ? "overdue" : "open",
      dueDate: validDueDate,
      dueTime,
      timeblock,
      stepsTotal: steps.length,
      stepsDone: steps.filter((step) => step.completed).length,
    };
  });
  const focusDate = view.type === "smart" && view.id === "myday"
    ? today
    : view.type === "smart" && view.id === "tomorrow"
      ? addDaysISO(today, 1)
      : undefined;
  const allEvents = eventsForView(db, { type: "smart", id: "all" }, today);
  const eventTasks = focusDate
    ? allEvents.filter((task) => isTaskActiveOnDate(task, focusDate))
    : eventsForView(db, view, today);
  const events: WidgetCalendarItem[] = [];
  for (const task of eventTasks) {
    const list = listById.get(task.listId);
    const range = taskCalendarRange(task);
    if (!range) continue;
    const steps = task.steps.filter((step) => !step.deletedAt);
    const validDueDate = isValidISODate(task.dueDate) ? task.dueDate : undefined;
    const totalSpan = Math.max(0, daysBetweenISO(range.start, range.end));
    const allDay = isTaskAllDay(task) || totalSpan > 0;
    const startTime = !allDay && isValidHHmm(task.startTime) ? task.startTime : undefined;
    const endTime = !allDay && isValidHHmm(task.dueTime)
      ? task.dueTime
      : startTime
        ? formatEndMinutes(Math.min(1440, hhmmToMinutes(startTime) + 60))
        : undefined;
    const ended = isCalendarItemEnded(task, today);
    const date = focusDate ?? range.start;
    events.push({
      key: `event:${task.occurrenceKey ?? task.id}:${date}`,
      taskId: task.id,
      occurrenceId: task.occurrenceKey ?? task.id,
      date,
      kind: "event",
      display: allDay ? "allDayEvent" : "event",
      status: ended ? "ended" : "open",
      checkable: false,
      title: task.title,
      listId: task.listId,
      listName: displayListName(list, locale),
      color: listAccentColor(list?.theme, true),
      important: task.importance === "high",
      completed: false,
      overdue: false,
      ended,
      allDay,
      startDate: range.start,
      endDate: range.end,
      startTime,
      endTime,
      dueDate: validDueDate,
      dueTime: validDueDate && isValidHHmm(task.dueTime) ? task.dueTime : undefined,
      spanDayIndex: Math.max(1, daysBetweenISO(range.start, date) + 1),
      spanDays: totalSpan + 1,
      continuesBefore: date > range.start,
      continuesAfter: date < range.end,
      stepsTotal: steps.length,
      stepsDone: steps.filter((step) => step.completed).length,
    });
  }
  return {
    viewKey: key,
    title,
    entries,
    events,
    todoCount: entries.length,
    eventCount: events.length,
    totalCount: entries.length + events.length,
    openCount: entries.filter((entry) => !entry.completed).length,
    hasValidView,
    defaultListId: view.type === "list" ? view.id : DEFAULT_LIST_ID,
  };
}

/** 解析含 `24:00` 结束时间的分钟数 */
function displayTimeToMinutes(time: string): number {
  if (time === "24:00") return 1440;
  return hhmmToMinutes(time);
}

function formatEndMinutes(totalMinutes: number): string {
  return totalMinutes >= 1440 ? "24:00" : minutesToHHmm(totalMinutes);
}

function compareWidgetCalendarItems(
  a: WidgetCalendarItem,
  b: WidgetCalendarItem,
  orderByTaskId: Map<string, number>,
): number {
  if (a.completed !== b.completed) return a.completed ? 1 : -1;
  const aAllDay = a.display === "allDayEvent";
  const bAllDay = b.display === "allDayEvent";
  if (aAllDay !== bAllDay) return aAllDay ? -1 : 1;
  const aTime = a.startTime ?? a.dueTime;
  const bTime = b.startTime ?? b.dueTime;
  if (aTime && bTime && aTime !== bTime) return aTime.localeCompare(bTime);
  if (aTime && !bTime) return -1;
  if (!aTime && bTime) return 1;
  const aRank = a.display === "event" ? 0 : a.display === "timeblock" ? 1 : 2;
  const bRank = b.display === "event" ? 0 : b.display === "timeblock" ? 1 : 2;
  if (aRank !== bRank) return aRank - bRank;
  if (a.important !== b.important) return a.important ? -1 : 1;
  const aOrder = orderByTaskId.get(a.taskId) ?? 0;
  const bOrder = orderByTaskId.get(b.taskId) ?? 0;
  if (aOrder !== bOrder) return aOrder - bOrder;
  return a.key.localeCompare(b.key);
}

function computeDayOverlaps(
  items: readonly WidgetCalendarItem[],
): WidgetCalendarOverlap[] {
  const intervals: { key: string; start: number; end: number }[] = [];
  for (const item of items) {
    if (item.display !== "event" && item.display !== "timeblock") continue;
    if (!item.startTime || !item.endTime) continue;
    const start = displayTimeToMinutes(item.startTime);
    const end = displayTimeToMinutes(item.endTime);
    if (end <= start) continue;
    intervals.push({ key: item.key, start, end });
  }
  if (intervals.length < 2) return [];

  const boundaries = Array.from(
    new Set(intervals.flatMap((iv) => [iv.start, iv.end])),
  ).sort((a, b) => a - b);

  const overlaps: WidgetCalendarOverlap[] = [];
  let current:
    | {
        start: number;
        end: number;
        keys: Set<string>;
        maxConcurrent: number;
      }
    | null = null;

  const flush = () => {
    if (!current) return;
    overlaps.push({
      startTime: minutesToHHmm(current.start),
      endTime: formatEndMinutes(current.end),
      minutes: current.end - current.start,
      maxConcurrent: current.maxConcurrent,
      itemKeys: Array.from(current.keys).sort(),
    });
    current = null;
  };

  for (let i = 0; i < boundaries.length - 1; i += 1) {
    const segStart = boundaries[i];
    const segEnd = boundaries[i + 1];
    if (segEnd <= segStart) continue;
    const active = intervals.filter(
      (iv) => iv.start <= segStart && iv.end >= segEnd,
    );
    if (active.length >= 2) {
      if (current && current.end === segStart) {
        current.end = segEnd;
        current.maxConcurrent = Math.max(current.maxConcurrent, active.length);
        for (const iv of active) current.keys.add(iv.key);
      } else {
        flush();
        current = {
          start: segStart,
          end: segEnd,
          keys: new Set(active.map((iv) => iv.key)),
          maxConcurrent: active.length,
        };
      }
    } else {
      flush();
    }
  }
  flush();
  return overlaps;
}

/** 月历只裁剪格内预览，选中日的议程仍可使用完整数据。 */
export function widgetDayVisibleLimit(
  rule: WidgetCalendarSnapshotOptions["maxItemsPerDay"],
  total: number,
): number | undefined {
  if (rule === "month") return total > 3 ? 2 : 3;
  if (typeof rule === "number" && Number.isFinite(rule)) {
    return Math.max(1, Math.floor(rule));
  }
  return undefined;
}

/**
 * 避免重复代码：构造事件 / 待办条目的公共字段。
 */
function baseItemFields(task: Task, list: { id: string; name: string; color: string }) {
  const steps = task.steps.filter((s) => !s.deletedAt);
  return {
    taskId: task.id,
    occurrenceId: task.occurrenceKey ?? task.id,
    listId: list.id,
    listName: list.name,
    color: list.color,
    title: task.title,
    important: task.importance === "high",
    stepsTotal: steps.length,
    stepsDone: steps.filter((s) => s.completed).length,
  };
}

/**
 * 生成第六版日 / 周 / 月 / 清单小组件共享快照。
 *
 * - 复用主日历的跨天、全天、重复实例与结束判断（`isCalendarItemEnded`、`taskCalendarRange`），
 *   并注入本地日期 / 时刻，结果与运行环境时钟无关。
 * - 同一待办的专注时间块与截止日期分别输出为 `timeblock` 与 `due` 条目，保留两个时间含义；
 *   清单按源任务去重，并仅暴露 `taskId` 供完成 / 恢复使用。
 * - 日程永不标记 `checkable`，不产生完成动作。
 * - 先按来源与显示开关过滤，再按上限裁剪，并返回 `totalCount` / `overflowCount`。
 */
export function buildWidgetCalendarSnapshot(
  db: DB,
  options?: WidgetCalendarSnapshotOptions,
): WidgetCalendarSnapshot {
  const now = options?.now ?? Date.now();
  const today = options?.today ?? todayISO();
  const nowTime = options?.nowTime ?? formatLocalHHmm(new Date(now));
  const locale = options?.locale ?? resolveLocale(db.settings.language);
  const theme: WidgetCalendarTheme = options?.theme ?? "light";
  const dark = theme === "dark";
  const includeCompleted = options?.includeCompleted ?? false;
  const includeTimeblocks = options?.includeTimeblocks ?? true;
  const weekStartsOn = resolveWeekStartsOn(db.settings.weekStartsOn);

  let rangeStart = isValidISODate(options?.rangeStart) ? options!.rangeStart! : today;
  let rangeEnd = isValidISODate(options?.rangeEnd) ? options!.rangeEnd! : rangeStart;
  if (rangeEnd < rangeStart) rangeEnd = rangeStart;
  const maxSpan = MAX_WIDGET_CALENDAR_RANGE_DAYS - 1;
  if (daysBetweenISO(rangeStart, rangeEnd) > maxSpan) {
    rangeEnd = addDaysISO(rangeStart, maxSpan);
  }

  const lists = activeLists(db);
  const listById = new Map(lists.map((l) => [l.id, l]));
  const sources: WidgetCalendarSource[] = lists.map((list) => {
    const colorLight = listAccentColor(list.theme, false);
    const colorDark = listAccentColor(list.theme, true);
    return {
      id: list.id,
      name: displayListName(list, locale),
      color: dark ? colorDark : colorLight,
      colorLight,
      colorDark,
    };
  });
  const sourceById = new Map(sources.map((s) => [s.id, s]));

  const selectedSourceIds =
    options?.sourceIds === undefined
      ? sources.map((s) => s.id)
      : Array.from(new Set(options.sourceIds)).filter((id) => sourceById.has(id));
  const selectedSet = new Set(selectedSourceIds);
  const hasValidSource = selectedSet.size > 0;

  const dayMap = new Map<string, WidgetCalendarItem[]>();
  const allDates: string[] = [];
  const rangeDays = Math.min(
    maxSpan,
    Math.max(0, daysBetweenISO(rangeStart, rangeEnd)),
  );
  for (let offset = 0; offset <= rangeDays; offset += 1) {
    const iso = offset === 0 ? rangeStart : addDaysISO(rangeStart, offset);
    allDates.push(iso);
    dayMap.set(iso, []);
  }
  const inRange = (iso: string) => dayMap.has(iso);

  const orderByTaskId = new Map<string, number>();
  const listEntriesRaw: WidgetCalendarListEntry[] = [];
  const openListTaskIds = new Set<string>();

  const pushDayItem = (item: WidgetCalendarItem) => {
    const bucket = dayMap.get(item.date);
    if (bucket) bucket.push(item);
  };

  if (hasValidSource) {
    for (const task of activeTasks(db)) {
      if (!selectedSet.has(task.listId)) continue;
      const list = sourceById.get(task.listId);
      if (!list) continue;
      if (!listById.has(task.listId)) continue;
      orderByTaskId.set(task.id, task.order);
      const base = baseItemFields(task, list);

      if (isEventTask(task)) {
        const range = taskCalendarRange(task);
        if (!range) continue;
        const totalSpan = Math.min(
          MAX_WIDGET_CALENDAR_RANGE_DAYS - 1,
          Math.max(0, daysBetweenISO(range.start, range.end)),
        );
        const ended = isCalendarItemEnded(task, today);
        const allDay = isTaskAllDay(task) || totalSpan > 0;
        const status: WidgetCalendarItemStatus = ended ? "ended" : "open";

        let startTime: string | undefined;
        let endTime: string | undefined;
        if (!allDay) {
          const startMin = isValidHHmm(task.startTime)
            ? hhmmToMinutes(task.startTime)
            : 540;
          const endMin = isValidHHmm(task.dueTime)
            ? hhmmToMinutes(task.dueTime)
            : Math.min(1440, startMin + 60);
          startTime = minutesToHHmm(startMin);
          endTime = formatEndMinutes(endMin);
        }

        for (let offset = 0; offset <= totalSpan; offset += 1) {
          const date = offset === 0 ? range.start : addDaysISO(range.start, offset);
          if (!inRange(date)) continue;
          pushDayItem({
            key: `event:${base.occurrenceId}:${date}`,
            ...base,
            date,
            kind: "event",
            display: allDay ? "allDayEvent" : "event",
            status,
            checkable: false,
            completed: false,
            overdue: false,
            ended,
            allDay,
            startDate: range.start,
            endDate: range.end,
            startTime,
            endTime,
            spanDayIndex: offset + 1,
            spanDays: totalSpan + 1,
            continuesBefore: offset > 0,
            continuesAfter: offset < totalSpan,
          });
        }
        continue;
      }

      // ---- 待办 ----
      if (task.completed && !includeCompleted) continue;
      const tb = sanitizeTaskTimeblock(task.timeblock);
      const validDueDate = isValidISODate(task.dueDate) ? task.dueDate : undefined;
      const dueTime =
        validDueDate && isValidHHmm(task.dueTime) ? task.dueTime : undefined;
      const overdue = !task.completed && isTaskOverdueOnDate(task, today, nowTime);
      const status: WidgetCalendarItemStatus = task.completed
        ? "completed"
        : overdue
          ? "overdue"
          : "open";
      const effectiveTb = includeTimeblocks ? tb : undefined;

      if (effectiveTb && inRange(effectiveTb.date)) {
        const live =
          !task.completed &&
          effectiveTb.date === today &&
          nowTime >= effectiveTb.startTime &&
          nowTime < effectiveTb.endTime;
        pushDayItem({
          key: `todo:${base.occurrenceId}:timeblock:${effectiveTb.date}`,
          ...base,
          date: effectiveTb.date,
          kind: "todo",
          display: "timeblock",
          status,
          checkable: true,
          completed: task.completed,
          overdue,
          ended: false,
          allDay: false,
          startDate: effectiveTb.date,
          endDate: effectiveTb.date,
          startTime: effectiveTb.startTime,
          endTime: effectiveTb.endTime,
          dueDate: validDueDate,
          dueTime,
          timeblock: effectiveTb,
          live,
        });
      }

      const dueAnchor =
        validDueDate ??
        (task.reminderAt != null ? dateToISO(new Date(task.reminderAt)) : undefined);
      if (dueAnchor && inRange(dueAnchor)) {
        pushDayItem({
          key: `todo:${base.occurrenceId}:due:${dueAnchor}`,
          ...base,
          date: dueAnchor,
          kind: "todo",
          display: "due",
          status,
          checkable: true,
          completed: task.completed,
          overdue,
          ended: false,
          allDay: !dueTime,
          startDate: dueAnchor,
          endDate: dueAnchor,
          dueDate: validDueDate,
          dueTime,
          timeblock: effectiveTb,
        });
      }

      // ---- 清单：按源待办去重，每个任务只出现一次 ----
      listEntriesRaw.push({
        taskId: task.id,
        occurrenceId: base.occurrenceId,
        title: task.title,
        listId: base.listId,
        listName: base.listName,
        color: base.color,
        important: base.important,
        checkable: true,
        completed: task.completed,
        overdue,
        status: task.completed ? "completed" : overdue ? "overdue" : "open",
        dueDate: validDueDate,
        dueTime,
        timeblock: effectiveTb,
        stepsTotal: base.stepsTotal,
        stepsDone: base.stepsDone,
      });
      if (!task.completed) openListTaskIds.add(task.id);
    }
  }

  const days: WidgetCalendarDay[] = allDates.map((date) => {
    const items = dayMap.get(date) ?? [];
    items.sort((a, b) => compareWidgetCalendarItems(a, b, orderByTaskId));
    const overlaps = computeDayOverlaps(items);
    const totalCount = items.length;
    const limit = widgetDayVisibleLimit(options?.maxItemsPerDay, totalCount);
    const visible = limit === undefined ? items : items.slice(0, limit);
    return {
      date,
      items: visible,
      totalCount,
      overflowCount: totalCount - visible.length,
      overlaps,
    };
  });

  listEntriesRaw.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    const aDue = a.dueDate ?? "￿";
    const bDue = b.dueDate ?? "￿";
    if (aDue !== bDue) return aDue.localeCompare(bDue);
    const aTime = a.dueTime ?? "￿";
    const bTime = b.dueTime ?? "￿";
    if (aTime !== bTime) return aTime.localeCompare(bTime);
    const aOrder = orderByTaskId.get(a.taskId) ?? 0;
    const bOrder = orderByTaskId.get(b.taskId) ?? 0;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return a.taskId.localeCompare(b.taskId);
  });

  const listTotal = listEntriesRaw.length;
  const listLimit =
    typeof options?.listLimit === "number" && Number.isFinite(options.listLimit)
      ? Math.max(1, Math.floor(options.listLimit))
      : undefined;
  const listEntries =
    listLimit === undefined ? listEntriesRaw : listEntriesRaw.slice(0, listLimit);

  // 日历范围没有可见条目即视为空日历；清单组件另以 `list.totalCount` 判断自身空态
  const totalDayItems = days.reduce((sum, day) => sum + day.totalCount, 0);
  const emptyReason: WidgetCalendarEmptyReason = !hasValidSource
    ? "noSource"
    : totalDayItems === 0
      ? "noItems"
      : "none";

  return {
    version: 2,
    loaded: true,
    rangeStart,
    rangeEnd,
    today,
    weekStartsOn,
    theme,
    locale,
    updatedAt: now,
    sources,
    selectedSourceIds,
    hasValidSource,
    emptyReason,
    days,
    list: {
      entries: listEntries,
      totalCount: listTotal,
      overflowCount: listTotal - listEntries.length,
      openCount: openListTaskIds.size,
    },
  };
}

export interface WidgetCompletionTarget {
  taskId: string;
  /** true = 完成，false = 恢复 */
  complete: boolean;
}

/**
 * 小组件交互目标解析：日程（不可勾选）返回 null；
 * 同一待办的时间块、截止项与清单条目都指向同一个 `taskId`，
 * 完成 / 恢复由应用已有写入路径基于该 ID 执行一次。
 */
export function widgetCompletionTarget(
  item: Pick<WidgetCalendarItem | WidgetCalendarListEntry, "checkable" | "taskId" | "completed">,
): WidgetCompletionTarget | null {
  if (!item.checkable) return null;
  return { taskId: item.taskId, complete: !item.completed };
}
