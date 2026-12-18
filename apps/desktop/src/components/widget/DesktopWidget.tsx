import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { emitTo, listen } from "@tauri-apps/api/event";
import {
  DEFAULT_LIST_ID,
  activeLists,
  addDaysISO,
  buildDesktopWidgetTaskListSnapshot,
  buildWidgetCalendarSnapshot,
  calendarMonthGrid,
  calendarWeekDays,
  dateToISO,
  daysBetweenISO,
  displayListName,
  dueDateLabel,
  desktopWidgetListViewOptions,
  formatYearMonth,
  isoToDate,
  normalizeDb,
  normalizeDesktopWidgetInstance,
  normalizeDesktopWidgetInstances,
  resolveLocale,
  resolveWeekStartsOn,
  setActiveLocale,
  t,
  todayISO,
  widgetDayVisibleLimit,
  type DB,
  type DesktopWidgetInstance,
  type DesktopWidgetType,
  type Locale,
  type WidgetCalendarDay,
  type WidgetCalendarItem,
  type WidgetCalendarListEntry,
  type WidgetCalendarSnapshot,
} from "@macrohard-todo/core";
import { api } from "../../adapter/api";
import { WidgetResizeHandles, WidgetWindowButtons } from "./WidgetWindowControls";
import { WidgetListViewPicker } from "./WidgetListViewPicker";
import {
  CalendarCheckIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  ClockIcon,
  CloseIcon,
  HourglassIcon,
  ListLinesIcon,
  MoreVerticalIcon,
  OpenIcon,
  PlusIcon,
  StarFilledIcon,
  StarOutlineIcon,
  SunIcon,
} from "../ui/icons";
import {
  WIDGET_EVENT_ACTION,
  WIDGET_EVENT_REQUEST_STATE,
  WIDGET_EVENT_STATE,
  parseWidgetInstanceParam,
  resolveWidgetInstance,
  widgetListAddDefaults,
  type WidgetActionPayload,
  type WidgetStatePayload,
} from "./widgetProtocol";

const EN_MONTHS = [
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
const ZH_WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
const EN_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOUR_HEIGHT = 48;

function instanceIdFromUrl(): string | null {
  return parseWidgetInstanceParam(window.location.search);
}

function widgetTypeLabel(type: DesktopWidgetType, locale: Locale): string {
  switch (type) {
    case "day":
      return t("widget.typeDay", undefined, locale);
    case "week":
      return t("widget.typeWeek", undefined, locale);
    case "month":
      return t("widget.typeMonth", undefined, locale);
    case "list":
    default:
      return t("widget.typeList", undefined, locale);
  }
}

function widgetTypeShortLabel(type: DesktopWidgetType, locale: Locale): string {
  switch (type) {
    case "day":
      return t("widget.typeDayShort", undefined, locale);
    case "week":
      return t("widget.typeWeekShort", undefined, locale);
    case "month":
      return t("widget.typeMonthShort", undefined, locale);
    case "list":
    default:
      return t("widget.typeListShort", undefined, locale);
  }
}

function shiftDateForType(
  iso: string,
  type: DesktopWidgetType,
  delta: number,
): string {
  if (type === "day") return addDaysISO(iso, delta);
  if (type === "week") return addDaysISO(iso, delta * 7);
  const d = isoToDate(iso);
  return dateToISO(new Date(d.getFullYear(), d.getMonth() + delta, 1));
}

export const WIDGET_HEADER_HIDE_WEEKDAY_WIDTH = 310;
export const WEEK_TIMELINE_MIN_WIDTH = 735;
export const DAY_TIMELINE_MIN_WIDTH = 340;

export function isWidgetTimelineCompact(
  type: DesktopWidgetInstance["type"],
  width: number,
): boolean {
  if (type === "day") return width < DAY_TIMELINE_MIN_WIDTH;
  return width < WEEK_TIMELINE_MIN_WIDTH;
}

export function formatDayDateOnly(iso: string, locale: Locale): string {
  const d = isoToDate(iso);
  if (locale === "zh-CN") {
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  }
  return `${EN_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function formatDayHeaderTitle(
  iso: string,
  locale: Locale,
  width: number,
): string {
  return width < WIDGET_HEADER_HIDE_WEEKDAY_WIDTH
    ? formatDayDateOnly(iso, locale)
    : formatDayTitle(iso, locale);
}

function formatDayTitle(iso: string, locale: Locale): string {
  const d = isoToDate(iso);
  if (locale === "zh-CN") {
    return `${d.getMonth() + 1}月${d.getDate()}日 周${ZH_WEEKDAYS[d.getDay()]}`;
  }
  return `${EN_WEEKDAYS[d.getDay()]} ${EN_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function formatDayShort(iso: string, locale: Locale): string {
  const d = isoToDate(iso);
  if (locale === "zh-CN") {
    return `${d.getMonth() + 1}月${d.getDate()}日 周${ZH_WEEKDAYS[d.getDay()]}`;
  }
  return `${EN_WEEKDAYS[d.getDay()]} ${EN_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function shortDueLabel(
  dueDate: string | undefined,
  dueTime: string | undefined,
  today: string,
  locale: Locale,
): string {
  if (!dueDate) return "";
  let day: string;
  const diff = daysBetweenISO(today, dueDate);
  if (diff === 0) day = locale === "zh-CN" ? "今天" : "Today";
  else if (diff === 1) day = locale === "zh-CN" ? "明天" : "Tomorrow";
  else if (diff === -1) day = locale === "zh-CN" ? "昨天" : "Yesterday";
  else day = dueDateLabel(dueDate, locale);
  return dueTime ? `${day} ${dueTime}` : day;
}

function itemRightLabel(item: WidgetCalendarItem, locale: Locale): string {
  if (item.completed) return t("common.done", undefined, locale);
  if (item.display === "event" || item.display === "timeblock") {
    return item.startTime && item.endTime
      ? `${item.startTime}–${item.endTime}`
      : t("widget.allDay", undefined, locale);
  }
  if (item.overdue) {
    return item.dueTime
      ? `${item.dueTime} ${t("widget.overdue", undefined, locale)}`
      : t("widget.overdue", undefined, locale);
  }
  return item.dueTime
    ? `${item.dueTime} ${t("widget.due", undefined, locale)}`
    : t("widget.allDay", undefined, locale);
}

function itemMetaLabel(
  item: WidgetCalendarItem,
  today: string,
  locale: Locale,
): string {
  const parts: string[] = [item.listName];
  if (item.display === "timeblock") {
    if (item.live) parts.push(t("widget.focusNow", undefined, locale));
    const due = shortDueLabel(item.dueDate, item.dueTime, today, locale);
    if (due) parts.push(due);
  } else if (item.display === "due" && !item.dueTime) {
    parts.push(t("widget.due", undefined, locale));
  } else if (
    item.display === "allDayEvent" &&
    item.spanDays &&
    item.spanDays > 1
  ) {
    parts.push(
      t(
        "widget.spanDay",
        { index: item.spanDayIndex ?? 1, total: item.spanDays },
        locale,
      ),
    );
  }
  return parts.join(" · ");
}

function itemAriaState(
  item: WidgetCalendarItem,
  locale: Locale,
): string {
  if (item.kind === "event") {
    return item.ended
      ? t("widget.eventEnded", undefined, locale)
      : t("widget.event", undefined, locale);
  }
  return item.completed
    ? t("widget.clickRestore", undefined, locale)
    : t("widget.clickComplete", undefined, locale);
}

function sendAction(action: WidgetActionPayload) {
  void emitTo("main", WIDGET_EVENT_ACTION, action).catch(() => {});
}

function ItemLead({
  item,
  locale,
  onToggle,
  interactive = true,
}: {
  item: WidgetCalendarItem;
  locale: Locale;
  onToggle?: (item: WidgetCalendarItem) => void;
  interactive?: boolean;
}) {
  if (item.kind === "event") {
    return (
      <span
        className={`w6-lead w6-event-mark ${item.ended ? "ended" : ""}`}
        title={
          item.ended
            ? t("widget.eventEnded", undefined, locale)
            : t("widget.event", undefined, locale)
        }
        aria-hidden="true"
      >
        {item.ended ? (
          <CalendarCheckIcon size={15} strokeWidth={1.7} />
        ) : (
          <CalendarDaysIcon size={15} strokeWidth={1.7} />
        )}
      </span>
    );
  }
  if (!interactive) {
    return (
      <span
        className={`w6-lead w6-check ${item.completed ? "checked" : ""}`}
        aria-hidden="true"
      >
        {item.completed ? <CheckIcon size={11} strokeWidth={2.6} /> : null}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={`w6-lead w6-check ${item.completed ? "checked" : ""}`}
      aria-label={itemAriaState(item, locale)}
      aria-checked={item.completed}
      role="checkbox"
      onClick={(e) => {
        e.stopPropagation();
        onToggle?.(item);
      }}
    >
      {item.completed ? <CheckIcon size={11} strokeWidth={2.6} /> : null}
    </button>
  );
}

function AgendaEntry({
  item,
  locale,
  today,
  onOpen,
  onToggle,
}: {
  item: WidgetCalendarItem;
  locale: Locale;
  today: string;
  onOpen: (item: WidgetCalendarItem) => void;
  onToggle: (item: WidgetCalendarItem) => void;
}) {
  const classes = [
    "w6-row",
    item.completed ? "past" : "",
    item.overdue ? "overdue" : "",
    item.live ? "live" : "",
    item.ended ? "ended" : "",
    item.kind === "event" ? "is-event" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      className={classes}
      style={{ "--w6-color": item.color } as CSSProperties}
      role="button"
      tabIndex={0}
      onClick={() => onOpen(item)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(item);
        }
      }}
    >
      <ItemLead item={item} locale={locale} onToggle={onToggle} />
      <div className="w6-row-main">
        <div className="w6-row-title">{item.title}</div>
        <div className="w6-row-meta">{itemMetaLabel(item, today, locale)}</div>
      </div>
      <span className="w6-row-time">{itemRightLabel(item, locale)}</span>
    </div>
  );
}

export function DayAgenda({
  day,
  locale,
  today,
  emptyText,
  onOpen,
  onToggle,
}: {
  day: WidgetCalendarDay | undefined;
  locale: Locale;
  today: string;
  emptyText: string;
  onOpen: (item: WidgetCalendarItem) => void;
  onToggle: (item: WidgetCalendarItem) => void;
}) {
  const [collapsedSections, setCollapsedSections] = useState<{
    event: boolean;
    todo: boolean;
  }>({ event: false, todo: false });
  useEffect(() => {
    setCollapsedSections({ event: false, todo: false });
  }, [day?.date]);

  const items = day?.items ?? [];
  if (items.length === 0) {
    return <div className="w6-empty">{emptyText}</div>;
  }
  const events = items.filter((item) => item.kind === "event");
  const todos = items.filter((item) => item.kind === "todo");
  const showSectionHeaders = events.length > 0 && todos.length > 0;
  return (
    <div className="w6-agenda">
      {showSectionHeaders ? (
        <button
          type="button"
          className="w6-divider w6-list-section-toggle"
          aria-expanded={!collapsedSections.event}
          onClick={() =>
            setCollapsedSections((current) => ({
              ...current,
              event: !current.event,
            }))
          }
        >
          <span>{t("task.kind.event", undefined, locale)}</span>
          <span className="w6-list-section-meta">
            {events.length}
            {collapsedSections.event ? (
              <ChevronDownIcon size={13} strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <ChevronUpIcon size={13} strokeWidth={1.8} aria-hidden="true" />
            )}
          </span>
        </button>
      ) : null}
      {(!showSectionHeaders || !collapsedSections.event) &&
        events.map((item) => (
          <AgendaEntry
            key={item.key}
            item={item}
            locale={locale}
            today={today}
            onOpen={onOpen}
            onToggle={onToggle}
          />
        ))}
      {showSectionHeaders ? (
        <button
          type="button"
          className="w6-divider w6-list-section-toggle"
          aria-expanded={!collapsedSections.todo}
          onClick={() =>
            setCollapsedSections((current) => ({
              ...current,
              todo: !current.todo,
            }))
          }
        >
          <span>{t("task.kind.todo", undefined, locale)}</span>
          <span className="w6-list-section-meta">
            {todos.length}
            {collapsedSections.todo ? (
              <ChevronDownIcon size={13} strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <ChevronUpIcon size={13} strokeWidth={1.8} aria-hidden="true" />
            )}
          </span>
        </button>
      ) : null}
      {(!showSectionHeaders || !collapsedSections.todo) &&
        todos.map((item) => (
          <AgendaEntry
            key={item.key}
            item={item}
            locale={locale}
            today={today}
            onOpen={onOpen}
            onToggle={onToggle}
          />
        ))}
      {day && day.overflowCount > 0 ? (
        <div className="w6-overflow-note">
          {t("widget.overflow", { count: day.overflowCount }, locale)}
        </div>
      ) : null}
    </div>
  );
}

function overlapColumns(day: WidgetCalendarDay | undefined): Map<string, { index: number; count: number }> {
  const map = new Map<string, { index: number; count: number }>();
  if (!day) return map;
  for (const overlap of day.overlaps) {
    overlap.itemKeys.forEach((key, index) => {
      map.set(key, { index, count: overlap.itemKeys.length });
    });
  }
  return map;
}

function timeToMinutes(time: string): number {
  if (time === "24:00") return 1440;
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function TimelineGrid({
  days,
  locale,
  today,
  selectedDate,
  onPickDate,
  onOpenDay,
  onOpen,
  onToggle,
}: {
  days: WidgetCalendarDay[];
  locale: Locale;
  today: string;
  selectedDate: string;
  onPickDate: (iso: string) => void;
  onOpenDay: (date: string) => void;
  onOpen: (item: WidgetCalendarItem) => void;
  onToggle: (item: WidgetCalendarItem) => void;
}) {
  const hours = Array.from({ length: 24 }, (_, i) => i);
  return (
    <div
      className={`w6-timeline ${days.length === 1 ? "single" : "week"}`}
      style={{ "--w6-cols": days.length } as CSSProperties}
    >
      {days.length > 1 ? (
        <div className="w6-timeline-head">
          <span className="w6-gutter" />
          {days.map((day) => {
            const d = isoToDate(day.date);
            return (
              <button
                key={day.date}
                type="button"
                className={`w6-timeline-day ${day.date === selectedDate ? "selected" : ""} ${day.date === today ? "today" : ""}`}
                onClick={() => onPickDate(day.date)}
              >
                <span>
                  {locale === "zh-CN"
                    ? `周${ZH_WEEKDAYS[d.getDay()]}`
                    : EN_WEEKDAYS[d.getDay()]}
                </span>
                <b>{d.getDate()}</b>
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="w6-due-row">
        <span className="w6-gutter">{t("widget.due", undefined, locale)}</span>
        {days.map((day) => {
          const todos = selectTimelineDayDueTodos(day);
          const overlap = day.overlaps[0];
          return (
            <div key={day.date} className="w6-due-cell">
              {todos.slice(0, 2).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`w6-mini-task ${item.completed ? "past" : ""} ${item.overdue ? "overdue" : ""}`}
                  style={{ "--w6-color": item.color } as CSSProperties}
                  title={`${item.title} · ${item.listName} · ${itemRightLabel(item, locale)}`}
                  onClick={() => onOpen(item)}
                >
                  <ItemLead
                    item={item}
                    locale={locale}
                    onToggle={onToggle}
                    interactive={false}
                  />
                  <span>{item.title}</span>
                </button>
              ))}
              {todos.length > 2 ? (
                <button
                  type="button"
                  className="w6-link-btn w6-due-more"
                  onClick={() => onOpenDay(day.date)}
                >
                  {t("widget.overflow", { count: todos.length - 2 }, locale)}
                </button>
              ) : null}
              {overlap ? (
                <button
                  type="button"
                  className="w6-overlap-warn"
                  onClick={() => onOpenDay(day.date)}
                >
                  {t(
                    "widget.overlap",
                    { start: overlap.startTime, minutes: overlap.minutes },
                    locale,
                  )}{" "}
                  ›
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="w6-allday-row">
        <span className="w6-gutter">{t("widget.allDay", undefined, locale)}</span>
        {days.map((day) => (
          <div key={day.date} className="w6-allday-cell">
            {day.items
              .filter((item) => item.display === "allDayEvent")
              .map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`w6-ribbon ${item.ended ? "ended" : ""}`}
                  style={{ "--w6-color": item.color } as CSSProperties}
                  title={`${item.title} · ${item.listName} · ${itemRightLabel(item, locale)}`}
                  onClick={() => onOpen(item)}
                >
                  <ItemLead
                    item={item}
                    locale={locale}
                    onToggle={onToggle}
                    interactive={false}
                  />
                  <span>{item.title}</span>
                  {item.spanDays && item.spanDays > 1 ? (
                    <small>
                      {t(
                        "widget.spanDay",
                        { index: item.spanDayIndex ?? 1, total: item.spanDays },
                        locale,
                      )}
                    </small>
                  ) : null}
                </button>
              ))}
          </div>
        ))}
      </div>
      <div className="w6-timeline-scroll">
        <div className="w6-timeline-inner">
          <div className="w6-hours">
            {hours.map((hour) => (
              <span key={hour} style={{ top: hour * HOUR_HEIGHT }}>
                {String(hour).padStart(2, "0")}:00
              </span>
            ))}
          </div>
          <div className="w6-lanes">
            {days.map((day) => {
              const cols = overlapColumns(day);
              const timed = day.items.filter(
                (item) =>
                  (item.display === "event" || item.display === "timeblock") &&
                  item.startTime &&
                  item.endTime ||
                  (item.display === "due" && Boolean(item.dueTime)),
              );
              return (
                <div
                  key={day.date}
                  className={`w6-lane ${day.date === selectedDate ? "selected" : ""}`}
                >
                  {timed.map((item) => {
                    const start = timeToMinutes(item.startTime ?? item.dueTime!);
                    const end = item.endTime
                      ? Math.max(start + 15, timeToMinutes(item.endTime))
                      : start + 30;
                    const top = (start / 60) * HOUR_HEIGHT;
                    const height = Math.max(
                      20,
                      ((end - start) / 60) * HOUR_HEIGHT - 2,
                    );
                    const col = cols.get(item.key);
                    const widthPct = col ? 100 / col.count : 100;
                    const leftPct = col ? col.index * widthPct : 0;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        className={`w6-slot ${item.kind === "event" ? "is-event" : ""} ${item.completed ? "past" : ""} ${item.overdue ? "overdue" : ""} ${item.display === "timeblock" ? "timeblock" : ""} ${item.display === "due" ? "deadline" : ""}`}
                        style={
                          {
                            "--w6-color": item.color,
                            top,
                            height,
                            left: `${leftPct}%`,
                            width: `calc(${widthPct}% - 2px)`,
                          } as CSSProperties
                        }
                        title={`${item.title} · ${itemRightLabel(item, locale)}`}
                        onClick={() => onOpen(item)}
                      >
                        <span className="w6-slot-title">
                          <ItemLead
                            item={item}
                            locale={locale}
                            onToggle={onToggle}
                            interactive={false}
                          />
                          {item.title}
                        </span>
                        {height > 34 ? (
                          <small>{itemRightLabel(item, locale)}</small>
                        ) : null}
                      </button>
                    );
                  })}
                  {day.date === today ? (
                    <div
                      className="w6-now-line"
                      style={{
                        top:
                          ((new Date().getHours() * 60 + new Date().getMinutes()) /
                            60) *
                          HOUR_HEIGHT,
                      }}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 时间轴顶部“截止”行按天展示无具体时间的截止待办；带时分的截止项已在时间轴对应位置展示。 */
export function selectTimelineDayDueTodos(day: WidgetCalendarDay | undefined) {
  if (!day) return [];
  return day.items.filter(
    (item) =>
      item.kind === "todo" &&
      item.display === "due" &&
      item.dueDate === day.date &&
      !item.dueTime,
  );
}

type MonthViewProps = {
  cells: ReturnType<typeof calendarMonthGrid>;
  dayMap: Map<string, WidgetCalendarDay>;
  locale: Locale;
  today: string;
  selectedDate: string;
  onPickDay: (iso: string) => void;
  onOpen: (item: WidgetCalendarItem) => void;
  onToggle: (item: WidgetCalendarItem) => void;
};

// 专注时间块的副标题已显示截止信息。同一天只展示一次，跨日则保留各自的条目。
function monthDay(day: WidgetCalendarDay | undefined) {
  if (!day) return undefined;
  const items = day.items.filter(
    (item) => item.display !== "due" || item.timeblock?.date !== day.date,
  );
  return { ...day, items, totalCount: items.length };
}

function MonthGrid({
  cells,
  dayMap,
  locale,
  today,
  selectedDate,
  onPickDay,
  onOpen,
  onToggle,
}: MonthViewProps) {
  const weekDays = Array.from({ length: 7 }, (_, i) =>
    locale === "zh-CN"
      ? ZH_WEEKDAYS[i]
      : EN_WEEKDAYS[i],
  );
  // 按 weekStartsOn 对齐表头：cells 首日在网格里的星期决定起点
  const firstDay = isoToDate(cells[0]?.iso ?? today).getDay();
  const headers = Array.from({ length: 7 }, (_, i) => weekDays[(firstDay + i) % 7]);
  return (
    <div className="w6-month">
      <div className="w6-month-weekdays">
        {headers.map((label, idx) => (
          <span key={idx}>{label}</span>
        ))}
      </div>
      <div
        className="w6-month-grid"
        style={{ "--w6-weeks": cells.length / 7 } as CSSProperties}
      >
        {cells.map((cell) => {
          const items = monthDay(dayMap.get(cell.iso))?.items ?? [];
          const preview = items.slice(0, widgetDayVisibleLimit("month", items.length));
          const more = items.length - preview.length;
          return (
            <div
              key={cell.iso}
              className={`w6-month-cell ${cell.inMonth ? "" : "outside"} ${cell.iso === selectedDate ? "selected" : ""}`}
            >
              <button
                type="button"
                className="w6-month-date"
                aria-label={`${formatDayTitle(cell.iso, locale)} · ${t("widget.taskCount", { count: items.length }, locale)}`}
                aria-current={cell.iso === today ? "date" : undefined}
                aria-pressed={cell.iso === selectedDate}
                onClick={() => onPickDay(cell.iso)}
              >
                <span className={`w6-month-num ${cell.iso === today ? "today" : ""}`}>
                  {cell.day}
                </span>
                <span className="w6-month-dots" aria-hidden="true">
                  {items.slice(0, 3).map((item) => (
                    <i
                      key={item.key}
                      style={{
                        background: item.overdue ? "var(--w6-alert)" : item.color,
                        opacity: item.completed || item.ended ? 0.45 : 1,
                      }}
                    />
                  ))}
                </span>
              </button>
              <div className="w6-month-chips">
                {preview.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`w6-chip ${item.kind === "event" ? "is-event" : ""} ${item.completed ? "past" : ""} ${item.overdue ? "overdue" : ""}`}
                    style={{ "--w6-color": item.color } as CSSProperties}
                    title={`${item.title} · ${itemRightLabel(item, locale)}`}
                    onClick={() => onOpen(item)}
                  >
                    <ItemLead
                      item={item}
                      locale={locale}
                      onToggle={onToggle}
                      interactive={false}
                    />
                    <span>{item.title}</span>
                  </button>
                ))}
                {more > 0 ? (
                  <button
                    type="button"
                    className="w6-chip-more"
                    onClick={() => onPickDay(cell.iso)}
                  >
                    {t("widget.overflow", { count: more }, locale)}
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MonthView(props: MonthViewProps) {
  const { selectedDate, locale, today, onOpen, onToggle } = props;
  const [collapsed, setCollapsed] = useState(false);
  const selectedDay = monthDay(props.dayMap.get(selectedDate));
  return (
    <div className={`w6-month-layout${collapsed ? " collapsed" : ""}`}>
      <MonthGrid
        {...props}
        onPickDay={(date) => {
          props.onPickDay(date);
          setCollapsed(false);
        }}
      />
      <div className="w6-month-panel">
        <button
          type="button"
          className="w6-month-toggle"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((value) => !value)}
        >
          <span>
            {formatDayTitle(selectedDate, locale)}
            {selectedDate === today ? ` · ${t("widget.today", undefined, locale)}` : ""}
          </span>
          <span className="w6-month-count">
            {t("widget.taskCount", { count: selectedDay?.totalCount ?? 0 }, locale)}
          </span>
          {collapsed ? <ChevronDownIcon size={16} /> : <ChevronUpIcon size={16} />}
        </button>
        {!collapsed ? (
          <div key={selectedDate} className="w6-month-scroll">
            <DayAgenda
              day={selectedDay}
              locale={locale}
              today={today}
              emptyText={t("widget.emptyDay", undefined, locale)}
              onOpen={onOpen}
              onToggle={onToggle}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ListEntryRow({
  entry,
  locale,
  today,
  onOpen,
  onToggle,
}: {
  entry: WidgetCalendarListEntry;
  locale: Locale;
  today: string;
  onOpen: (entry: WidgetCalendarListEntry) => void;
  onToggle: (taskId: string) => void;
}) {
  const classes = [
    "w6-row",
    entry.completed ? "past" : "",
    entry.overdue ? "overdue" : "",
  ]
    .filter(Boolean)
    .join(" ");
  // 未完成时右侧已展示时间或日期，副标题只补充缺少的部分。
  const dueText = entry.completed
    ? shortDueLabel(entry.dueDate, entry.dueTime, today, locale)
    : entry.dueTime
      ? shortDueLabel(entry.dueDate, undefined, today, locale)
      : "";
  const metaParts = [entry.listName];
  if (entry.timeblock) {
    metaParts.push(
      `${t("widget.timeblock", undefined, locale)} ${entry.timeblock.startTime}–${entry.timeblock.endTime}`,
    );
  }
  if (dueText) metaParts.push(dueText);
  return (
    <div
      className={classes}
      style={{ "--w6-color": entry.color } as CSSProperties}
      role="button"
      tabIndex={0}
      onClick={() => onOpen(entry)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(entry);
        }
      }}
    >
      <button
        type="button"
        className={`w6-lead w6-check ${entry.completed ? "checked" : ""}`}
        aria-label={
          entry.completed
            ? t("widget.clickRestore", undefined, locale)
            : t("widget.clickComplete", undefined, locale)
        }
        aria-checked={entry.completed}
        role="checkbox"
        onClick={(e) => {
          e.stopPropagation();
          onToggle(entry.taskId);
        }}
      >
        {entry.completed ? <CheckIcon size={11} strokeWidth={2.6} /> : null}
      </button>
      <div className="w6-row-main">
        <div className="w6-row-title">{entry.title}</div>
        <div className="w6-row-meta">{metaParts.join(" · ")}</div>
      </div>
      <span className="w6-row-time">
        {entry.completed
          ? t("common.done", undefined, locale)
          : entry.dueTime
            ? entry.dueTime
            : entry.dueDate
              ? shortDueLabel(entry.dueDate, undefined, today, locale)
              : t("widget.noDate", undefined, locale)}
      </span>
    </div>
  );
}

export function DesktopWidget() {
  const [payload, setPayload] = useState<WidgetStatePayload | null>(null);
  const [nativeGlass, setNativeGlass] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [width, setWidth] = useState(() => window.innerWidth);
  const [addOpen, setAddOpen] = useState(false);
  // 未手动浏览时跟随本地日期，包括跨天和重启。
  const [monthDate, setMonthDate] = useState<string>();
  const [collapsedListSections, setCollapsedListSections] = useState({
    event: false,
    todo: false,
  });
  const [draftTitle, setDraftTitle] = useState("");
  const [draftListId, setDraftListId] = useState(DEFAULT_LIST_ID);
  const [draftKind, setDraftKind] = useState<"todo" | "event">("todo");
  const [draftDueDate, setDraftDueDate] = useState("");
  const [draftMyDay, setDraftMyDay] = useState(false);
  const [draftImportant, setDraftImportant] = useState(false);
  const [draftAllDay, setDraftAllDay] = useState(true);
  const [draftStartTime, setDraftStartTime] = useState("09:00");
  const [draftEndTime, setDraftEndTime] = useState("10:00");
  const [draftTimeOpen, setDraftTimeOpen] = useState(false);
  const [detail, setDetail] = useState<
    | { kind: "item"; item: WidgetCalendarItem }
    | { kind: "entry"; entry: WidgetCalendarListEntry }
    | { kind: "day"; date: string }
    | null
  >(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const urlInstanceId = useMemo(() => instanceIdFromUrl(), []);

  useEffect(() => {
    document.documentElement.dataset.window = "widget";
    const sysDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = sysDark ? "dark" : "light";

    let unlisten: (() => void) | undefined;
    let active = true;

    const applyPayload = (data: WidgetStatePayload) => {
      if (!active) return;
      setActiveLocale(data.locale);
      document.documentElement.lang = data.locale;
      setPayload(data);
    };

    // 首帧只读兜底加载（不落盘）
    void api
      .loadDb()
      .then((res) => {
        if (!active || !res.db) return;
        const dbNorm = normalizeDb(res.db);
        const loc = resolveLocale(dbNorm.settings.language);
        const dark =
          dbNorm.settings.theme === "dark" ||
          (dbNorm.settings.theme === "system" && sysDark);
        setPayload((prev) => {
          if (prev) return prev;
          setActiveLocale(loc);
          document.documentElement.lang = loc;
          return {
            db: dbNorm,
            resolvedTheme: dark ? "dark" : "light",
            locale: loc,
            instanceId: urlInstanceId ?? undefined,
          };
        });
      })
      .catch(() => {});

    void api
      .widgetGlassActive()
      .then((active) => {
        if (active) setNativeGlass(true);
      })
      .catch(() => {});

    void listen<WidgetStatePayload>(WIDGET_EVENT_STATE, (event) => {
      applyPayload(event.payload);
    })
      .then((fn) => {
        unlisten = fn;
        void emitTo("main", WIDGET_EVENT_REQUEST_STATE, {
          instanceId: urlInstanceId ?? undefined,
        }).catch(() => {});
      })
      .catch(() => {});

    return () => {
      active = false;
      unlisten?.();
    };
  }, [urlInstanceId]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!shellRef.current) return;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? window.innerWidth;
      setWidth(w);
    });
    observer.observe(shellRef.current);
    return () => observer.disconnect();
  }, []);

  const db: DB | null = payload?.db ?? null;
  const locale: Locale = payload?.locale ?? "zh-CN";
  const resolvedInstanceId =
    urlInstanceId ?? payload?.instanceId ?? null;

  const instances = useMemo<DesktopWidgetInstance[]>(
    () =>
      db
        ? normalizeDesktopWidgetInstances(
            db.settings.desktopWidgets,
            db.settings.desktopWidget,
          )
        : [],
    [db],
  );
  const instance = useMemo(() => {
    const found = resolveWidgetInstance(instances, resolvedInstanceId);
    return found ? normalizeDesktopWidgetInstance(found) : null;
  }, [instances, resolvedInstanceId]);

  // 第六版桌面小组件统一使用深色毛玻璃质感，不再跟随浅色/深色主题
  const resolvedTheme = "dark" as const;

  useEffect(() => {
    document.documentElement.dataset.theme = "dark";
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const today = dateToISO(now);
  const nowTime = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes(),
  ).padStart(2, "0")}`;
  const weekStartsOn = useMemo(
    () => resolveWeekStartsOn(db?.settings.weekStartsOn),
    [db?.settings.weekStartsOn],
  );

  const type = instance?.type ?? "list";
  const selectedDate = type === "month" ? monthDate ?? today : instance?.dateISO ?? today;

  const weekDays = useMemo(
    () => calendarWeekDays(selectedDate, weekStartsOn),
    [selectedDate, weekStartsOn],
  );
  const monthCells = useMemo(() => {
    const d = isoToDate(selectedDate);
    return calendarMonthGrid(d.getFullYear(), d.getMonth(), weekStartsOn);
  }, [selectedDate, weekStartsOn]);

  const range = useMemo(() => {
    if (type === "day") return { start: selectedDate, end: selectedDate };
    if (type === "week") {
      return { start: weekDays[0].iso, end: weekDays[weekDays.length - 1].iso };
    }
    if (type === "month") {
      return {
        start: monthCells[0].iso,
        end: monthCells[monthCells.length - 1].iso,
      };
    }
    return { start: today, end: today };
  }, [type, selectedDate, weekDays, monthCells, today]);

  const snapshot = useMemo<WidgetCalendarSnapshot | null>(() => {
    if (!db || !instance) return null;
    return buildWidgetCalendarSnapshot(db, {
      today,
      now: now.getTime(),
      nowTime,
      locale,
      theme: resolvedTheme,
      rangeStart: range.start,
      rangeEnd: range.end,
      sourceIds: instance.sourceIds,
      includeCompleted: instance.includeCompleted,
      includeTimeblocks: instance.includeTimeblocks,
    });
  }, [
    db,
    instance,
    today,
    now,
    nowTime,
    locale,
    resolvedTheme,
    range,
  ]);

  const listSnapshot = useMemo(
    () =>
      db && instance && type === "list"
        ? buildDesktopWidgetTaskListSnapshot(db, {
            viewKey: instance.viewKey,
            today,
            now: now.getTime(),
            nowTime,
            locale,
            includeCompleted: instance.includeCompleted,
            includeTimeblocks: instance.includeTimeblocks,
          })
        : null,
    [db, instance, type, today, now, nowTime, locale],
  );
  const listViewOptions = useMemo(
    () => (db ? desktopWidgetListViewOptions(db, locale) : []),
    [db, locale],
  );
  const listViewKey = listSnapshot?.viewKey;
  useEffect(() => {
    setCollapsedListSections({ event: false, todo: false });
  }, [listViewKey]);

  const dayMap = useMemo(() => {
    const map = new Map<string, WidgetCalendarDay>();
    for (const day of snapshot?.days ?? []) map.set(day.date, day);
    return map;
  }, [snapshot]);

  const selectedDay = dayMap.get(selectedDate);
  const lists = useMemo(() => (db ? activeLists(db) : []), [db]);
  const effectiveLists = useMemo(() => {
    if (type === "list") {
      return lists.map((list) => ({
        id: list.id,
        name: displayListName(list, locale),
      }));
    }
    if (!snapshot) return [];
    const ids = new Set(snapshot.selectedSourceIds);
    return snapshot.sources
      .filter((source) => ids.has(source.id))
      .map((source) => ({
        id: source.id,
        name: source.name,
      }));
  }, [snapshot, type, lists, locale]);

  const compact = isWidgetTimelineCompact(type, width);
  const instanceId = instance?.id ?? null;

  const updatePrefs = (patch: Partial<DesktopWidgetInstance>) => {
    if (!instanceId) return;
    sendAction({ type: "updatePrefs", instanceId, patch });
  };

  const toggleTask = (taskId: string) => {
    if (!instanceId) return;
    sendAction({ type: "toggleComplete", instanceId, id: taskId });
  };

  const openSettingsInMain = () => {
    if (!instanceId) return;
    setAddOpen(false);
    sendAction({ type: "openMain", instanceId, openSettings: true });
    void api.showMainWindow().catch(() => {});
  };

  const openAdd = () => {
    const preferredList = type === "list" ? listSnapshot?.defaultListId : undefined;
    const defaultList =
      (preferredList && effectiveLists.some((list) => list.id === preferredList)
        ? preferredList
        : effectiveLists[0]?.id) ??
      snapshot?.sources[0]?.id ??
      DEFAULT_LIST_ID;
    const defaults =
      type === "list" && listSnapshot
        ? widgetListAddDefaults(listSnapshot.viewKey, today)
        : { dueDate: selectedDate };
    setDraftListId(defaultList);
    setDraftTitle("");
    setDraftKind("todo");
    setDraftDueDate(defaults.dueDate ?? "");
    setDraftMyDay(Boolean(defaults.myDay));
    setDraftImportant(Boolean(defaults.important));
    setDraftAllDay(true);
    setDraftStartTime("09:00");
    setDraftEndTime("10:00");
    setDraftTimeOpen(false);
    setAddOpen(true);
  };

  const toggleDraftKind = (nextKind: "todo" | "event") => {
    setDraftKind(nextKind);
    if (nextKind === "event") {
      if (!draftDueDate) setDraftDueDate(type === "list" ? today : selectedDate);
    } else {
      setDraftTimeOpen(false);
    }
  };

  const submitAdd = () => {
    const title = draftTitle.trim();
    if (!title || !instanceId) return;
    if (draftKind === "event") {
      const eventDate = draftDueDate || (type === "list" ? today : selectedDate);
      const useTime = !draftAllDay && Boolean(draftStartTime) && Boolean(draftEndTime);
      sendAction({
        type: "addTask",
        instanceId,
        listId: draftListId || DEFAULT_LIST_ID,
        title,
        kind: "event",
        startDate: eventDate,
        dueDate: eventDate,
        isAllDay: !useTime,
        startTime: useTime ? draftStartTime : undefined,
        dueTime: useTime ? draftEndTime : undefined,
      });
    } else {
      sendAction({
        type: "addTask",
        instanceId,
        listId: draftListId || DEFAULT_LIST_ID,
        title,
        kind: "todo",
        dueDate: draftDueDate || undefined,
        myDay: draftMyDay ? today : undefined,
        important: draftImportant ? true : undefined,
      });
    }
    setDraftTitle("");
    setDraftTimeOpen(false);
    setAddOpen(false);
  };

  const openMain = (viewKey?: string, taskId?: string) => {
    if (!instanceId) return;
    sendAction({ type: "openMain", instanceId, viewKey, taskId });
    void api.showMainWindow().catch(() => {});
  };

  const openItem = (item: WidgetCalendarItem) => {
    setDetail({ kind: "item", item });
  };

  const openListEntry = (entry: WidgetCalendarListEntry) => {
    setDetail({ kind: "entry", entry });
  };

  if (!instance) {
    return (
      <div className="w6-shell w6-missing" ref={shellRef}>
        <div className="w6-empty">
          {t("widget.removedOrMissing", undefined, locale)}
        </div>
      </div>
    );
  }

  const updateInstanceDate = (nextDate: string) => {
    if (type === "month") {
      setMonthDate(nextDate === today ? undefined : nextDate);
      return;
    }
    updatePrefs({ dateISO: nextDate });
  };

  const fullHeaderTitle = (() => {
    if (type === "month") {
      const d = isoToDate(selectedDate);
      return formatYearMonth(d.getFullYear(), d.getMonth(), locale);
    }
    if (type === "week") {
      return formatYearMonth(
        isoToDate(weekDays[0].iso).getFullYear(),
        isoToDate(weekDays[0].iso).getMonth(),
        locale,
      );
    }
    if (type === "day") {
      return formatDayTitle(selectedDate, locale);
    }
    if (type === "list") {
      return listSnapshot?.title ?? t("widget.myTodos", undefined, locale);
    }
    const selected = snapshot?.sources.filter((s) =>
      snapshot.selectedSourceIds.includes(s.id),
    );
    if (selected && selected.length === 1) return selected[0].name;
    return t("widget.myTodos", undefined, locale);
  })();
  const headerTitle =
    type === "day"
      ? formatDayHeaderTitle(selectedDate, locale, width)
      : fullHeaderTitle;

  const listEntries = listSnapshot?.entries ?? [];
  const listEvents = listSnapshot?.events ?? [];
  const showListSectionHeaders = listEvents.length > 0 && listEntries.length > 0;
  const noSource = type !== "list" && snapshot !== null && !snapshot.hasValidSource;
  const canAdd =
    type !== "list" ||
    Boolean(
      listSnapshot?.hasValidView &&
      listSnapshot.viewKey !== "smart:completed",
    );
  const emptyForType = (() => {
    if (!snapshot) return true;
    if (noSource) return false;
    if (type === "list") return !listSnapshot?.hasValidView || listSnapshot.totalCount === 0;
    return snapshot.days.every((day) => day.totalCount === 0);
  })();
  const listEmptyText = !listSnapshot?.hasValidView
    ? t("widget.listUnavailable", undefined, locale)
    : listViewKey === "smart:completed"
      ? t("widget.emptyCompleted", undefined, locale)
      : t("widget.emptyAgenda", undefined, locale);

  const dialogTitle = (() => {
    if (!detail) return "";
    if (detail.kind === "day") return formatDayTitle(detail.date, locale);
    if (detail.kind === "item") return detail.item.title;
    return detail.entry.title;
  })();

  return (
    <div
      className={`w6-shell w6-type-${type} ${compact ? "compact" : "wide"} ${
        instance.locked ? "locked" : ""
      } ${nativeGlass ? "w6-material" : ""}`}
      data-theme={resolvedTheme}
      style={{ "--w6-opacity": String(instance.opacity) } as CSSProperties}
      ref={shellRef}
      onContextMenu={(e) => {
        e.preventDefault();
        openSettingsInMain();
      }}
    >
      <header
        className="w6-header"
        data-tauri-drag-region={instance.locked ? undefined : ""}
      >
        <div
          className="w6-header-title"
          data-tauri-drag-region={type !== "list" && !instance.locked ? "" : undefined}
        >
          {type !== "list" ? (
            <>
              <button
                type="button"
                className="w6-nav-btn"
                title={t("widget.prev", undefined, locale)}
                aria-label={t("widget.prev", undefined, locale)}
                onClick={() =>
                  updateInstanceDate(
                    shiftDateForType(selectedDate, type, -1),
                  )
                }
              >
                <ChevronLeftIcon size={14} />
              </button>
              <button
                type="button"
                className="w6-nav-btn"
                title={t("widget.next", undefined, locale)}
                aria-label={t("widget.next", undefined, locale)}
                onClick={() =>
                  updateInstanceDate(shiftDateForType(selectedDate, type, 1))
                }
              >
                <ChevronRightIcon size={14} />
              </button>
              <button
                type="button"
                className="w6-today-btn"
                onClick={() => updateInstanceDate(today)}
              >
                {t("widget.today", undefined, locale)}
              </button>
            </>
          ) : null}
          {type === "list" ? (
            <WidgetListViewPicker
              options={listViewOptions}
              value={listSnapshot?.viewKey ?? instance.viewKey ?? "smart:myday"}
              locale={locale}
              onSelect={(viewKey) => {
                updatePrefs({ viewKey });
                setAddOpen(false);
                setDetail(null);
              }}
            />
          ) : (
            <b
              className="w6-title"
              title={fullHeaderTitle}
              data-tauri-drag-region={instance.locked ? undefined : ""}
            >
              {headerTitle}
            </b>
          )}
        </div>
        <div className="w6-header-actions">
          {canAdd ? (
            <button
              type="button"
              className="w6-icon-btn"
              title={t("widget.addTodo", undefined, locale)}
              aria-label={t("widget.addTodo", undefined, locale)}
              onClick={() => (addOpen ? setAddOpen(false) : openAdd())}
            >
              <PlusIcon size={15} />
            </button>
          ) : null}
          <WidgetWindowButtons instance={instance} locale={locale} onChange={updatePrefs} />
          <button
            type="button"
            className="w6-icon-btn"
            title={t("widget.settings", undefined, locale)}
            aria-label={t("widget.settings", undefined, locale)}
            onClick={openSettingsInMain}
          >
            <MoreVerticalIcon size={16} />
          </button>
        </div>
      </header>

      {addOpen ? (() => {
        const isEvent = draftKind === "event";
        const tomorrow = addDaysISO(today, 1);
        const effectiveDate = isEvent
          ? draftDueDate || (type === "list" ? today : selectedDate)
          : draftDueDate;
        const dateChipLabel = !effectiveDate
          ? t("date.dueDate", undefined, locale)
          : effectiveDate === today
            ? t("date.today", undefined, locale)
            : effectiveDate === tomorrow
              ? t("date.tomorrow", undefined, locale)
              : locale === "zh-CN"
                ? formatDayShort(effectiveDate, locale).split(" ")[0]
                : formatDayShort(effectiveDate, locale).replace(/^\S+\s+/, "");
        const selectedSource = snapshot?.sources.find((s) => s.id === draftListId);
        const draftColor = selectedSource?.colorDark || selectedSource?.colorLight || "var(--w6-accent)";
        const selectedListLabel =
          effectiveLists.find((l) => l.id === draftListId)?.name ??
          displayListName(lists.find((l) => l.id === draftListId), locale);
        const canSubmit = draftTitle.trim().length > 0;
        const timeChipLabel = draftAllDay
          ? t("schedule.allDay", undefined, locale)
          : `${draftStartTime}–${draftEndTime}`;
        return (
          <form
            className="w6-add-card"
            style={{ "--w6-add-accent": draftColor } as CSSProperties}
            onSubmit={(e) => {
              e.preventDefault();
              submitAdd();
            }}
          >
            <div className="w6-add-input-row">
              <div className="w6-add-field">
                <span
                  className={`w6-add-lead ${isEvent ? "is-event" : "is-todo"} ${canSubmit ? "is-active" : ""}`}
                  aria-hidden="true"
                >
                  {isEvent ? <CalendarDaysIcon size={15} strokeWidth={1.9} /> : null}
                </span>
                <input
                  className="w6-add-input"
                  autoFocus
                  maxLength={80}
                  placeholder={
                    isEvent
                      ? t("task.addEventPlaceholder", undefined, locale)
                      : t("widget.addTodoPlaceholder", undefined, locale)
                  }
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.stopPropagation();
                      setAddOpen(false);
                    }
                  }}
                />
              </div>
              <div
                className="w6-add-seg"
                role="tablist"
                aria-label={t("task.kind", undefined, locale)}
                onMouseDown={(e) => e.preventDefault()}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isEvent}
                  className={`w6-add-seg-btn ${!isEvent ? "is-active" : ""}`}
                  onClick={() => toggleDraftKind("todo")}
                >
                  {t("task.kind.todo", undefined, locale)}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isEvent}
                  className={`w6-add-seg-btn ${isEvent ? "is-active" : ""}`}
                  onClick={() => toggleDraftKind("event")}
                >
                  {t("task.kind.event", undefined, locale)}
                </button>
              </div>
            </div>

            <div className="w6-add-chips">
              {!isEvent ? (
                <button
                  type="button"
                  className={`w6-add-chip ${draftMyDay ? "is-active" : ""}`}
                  title={t("view.myday", undefined, locale)}
                  aria-label={t("view.myday", undefined, locale)}
                  aria-pressed={draftMyDay}
                  onClick={() => setDraftMyDay((v) => !v)}
                >
                  <SunIcon size={13} strokeWidth={1.9} />
                  <span className="w6-add-chip-label">{t("view.myday", undefined, locale)}</span>
                </button>
              ) : null}

              <span
                className={`w6-add-chip w6-add-date-chip ${effectiveDate ? "is-active" : ""}`}
                title={`${t(isEvent ? "schedule.modeDate" : "date.dueDate", undefined, locale)}${effectiveDate ? `: ${dateChipLabel}` : ""}`}
              >
                <CalendarDaysIcon size={13} strokeWidth={1.9} />
                <span className="w6-add-chip-label">{dateChipLabel}</span>
                <input
                  type="date"
                  className="w6-add-date-native"
                  aria-label={t(isEvent ? "schedule.modeDate" : "date.dueDate", undefined, locale)}
                  value={effectiveDate}
                  onChange={(e) => setDraftDueDate(e.target.value)}
                  onClick={(e) => {
                    const el = e.currentTarget as HTMLInputElement & { showPicker?: () => void };
                    try {
                      el.showPicker?.();
                    } catch {
                      // 忽略部分 WebView 不支持 showPicker 的情况
                    }
                  }}
                />
                {!isEvent && draftDueDate ? (
                  <button
                    type="button"
                    className="w6-add-chip-clear"
                    aria-label={t("common.close", undefined, locale)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setDraftDueDate("");
                    }}
                  >
                    <CloseIcon size={10} strokeWidth={2.4} />
                  </button>
                ) : null}
              </span>

              {isEvent ? (
                <button
                  type="button"
                  className={`w6-add-chip ${!draftAllDay ? "is-active" : ""}`}
                  title={`${t("schedule.time", undefined, locale)}: ${timeChipLabel}`}
                  aria-label={`${t("schedule.time", undefined, locale)}: ${timeChipLabel}`}
                  aria-pressed={!draftAllDay}
                  onClick={() => {
                    if (draftAllDay) {
                      const nextHour = (new Date().getHours() + 1) % 24;
                      const endHour = Math.min(nextHour + 1, 23);
                      setDraftStartTime(`${String(nextHour).padStart(2, "0")}:00`);
                      setDraftEndTime(`${String(endHour).padStart(2, "0")}:${nextHour === 23 ? "59" : "00"}`);
                      setDraftAllDay(false);
                      setDraftTimeOpen(true);
                    } else {
                      setDraftTimeOpen((v) => !v);
                    }
                  }}
                >
                  <ClockIcon size={13} strokeWidth={1.9} />
                  <span className="w6-add-chip-label">{timeChipLabel}</span>
                </button>
              ) : null}

              {!isEvent ? (
                <button
                  type="button"
                  className={`w6-add-chip ${draftImportant ? "is-active" : ""}`}
                  title={t("view.important", undefined, locale)}
                  aria-label={t("view.important", undefined, locale)}
                  aria-pressed={draftImportant}
                  onClick={() => setDraftImportant((v) => !v)}
                >
                  {draftImportant ? (
                    <StarFilledIcon size={13} />
                  ) : (
                    <StarOutlineIcon size={13} strokeWidth={1.9} />
                  )}
                  <span className="w6-add-chip-label">{t("view.important", undefined, locale)}</span>
                </button>
              ) : null}

              <label
                className={`w6-add-chip w6-add-list-chip ${draftListId !== DEFAULT_LIST_ID ? "is-active" : ""}`}
                title={selectedListLabel}
              >
                <ListLinesIcon size={13} strokeWidth={1.9} />
                <select
                  className="w6-add-list-select"
                  value={draftListId}
                  onChange={(e) => setDraftListId(e.target.value)}
                  aria-label={t("widget.sources", undefined, locale)}
                >
                  {effectiveLists.map((list) => (
                    <option key={list.id} value={list.id}>
                      {list.name}
                    </option>
                  ))}
                  {effectiveLists.length === 0 ? (
                    <option value={DEFAULT_LIST_ID}>
                      {displayListName(
                        lists.find((l) => l.id === DEFAULT_LIST_ID),
                        locale,
                      )}
                    </option>
                  ) : null}
                </select>
                <ChevronDownIcon size={11} strokeWidth={2} className="w6-add-list-caret" />
              </label>

              <div className="w6-add-actions">
                <button
                  type="button"
                  className="w6-icon-btn w6-add-close"
                  aria-label={t("common.close", undefined, locale)}
                  onClick={() => setAddOpen(false)}
                >
                  <CloseIcon size={13} />
                </button>
                <button
                  type="submit"
                  className="w6-add-submit"
                  disabled={!canSubmit}
                >
                  {t("widget.add", undefined, locale)}
                </button>
              </div>
            </div>

            {isEvent && draftTimeOpen ? (
              <div className="w6-add-time-row">
                <input
                  type="time"
                  className="w6-add-time-input"
                  value={draftStartTime}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setDraftStartTime(nextStart);
                    setDraftAllDay(false);
                    if (nextStart && draftEndTime && draftEndTime <= nextStart) {
                      const [h, m] = nextStart.split(":").map(Number);
                      if (Number.isFinite(h) && Number.isFinite(m)) {
                        const endTotal = Math.min(h * 60 + m + 60, 23 * 60 + 59);
                        setDraftEndTime(
                          `${String(Math.floor(endTotal / 60)).padStart(2, "0")}:${String(endTotal % 60).padStart(2, "0")}`,
                        );
                      }
                    }
                  }}
                />
                <span className="w6-add-time-sep">–</span>
                <input
                  type="time"
                  className="w6-add-time-input"
                  value={draftEndTime}
                  onChange={(e) => {
                    setDraftEndTime(e.target.value);
                    setDraftAllDay(false);
                  }}
                />
                <button
                  type="button"
                  className="w6-add-chip"
                  onClick={() => {
                    setDraftAllDay(true);
                    setDraftTimeOpen(false);
                  }}
                >
                  {t("schedule.allDay", undefined, locale)}
                </button>
              </div>
            ) : null}
          </form>
        );
      })() : null}

      <div className="w6-content">
        {noSource ? (
          <div className="w6-empty">
            <span>{t("widget.noSource", undefined, locale)}</span>
            <button
              type="button"
              className="w6-secondary-btn"
              onClick={openSettingsInMain}
            >
              {t("widget.reconfigure", undefined, locale)}
            </button>
          </div>
        ) : emptyForType && type === "list" ? (
          <div className="w6-empty">{listEmptyText}</div>
        ) : type === "month" ? (
          <MonthView
            cells={monthCells}
            dayMap={dayMap}
            locale={locale}
            today={today}
            selectedDate={selectedDate}
            onPickDay={updateInstanceDate}
            onOpen={openItem}
            onToggle={(item) => toggleTask(item.taskId)}
          />
        ) : type === "week" && !compact ? (
          <TimelineGrid
            days={weekDays.map(
              (cell) =>
                dayMap.get(cell.iso) ?? {
                  date: cell.iso,
                  items: [],
                  totalCount: 0,
                  overflowCount: 0,
                  overlaps: [],
                },
            )}
            locale={locale}
            today={today}
            selectedDate={selectedDate}
            onPickDate={(iso) => updateInstanceDate(iso)}
            onOpenDay={(date) => setDetail({ kind: "day", date })}
            onOpen={openItem}
            onToggle={(item) => toggleTask(item.taskId)}
          />
        ) : type === "week" ? (
          <div className="w6-week-compact">
            <div className="w6-week-strip">
              {weekDays.map((cell) => {
                const day = dayMap.get(cell.iso);
                const swatches = (day?.items ?? []).slice(0, 3);
                const d = isoToDate(cell.iso);
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    className={`w6-week-day ${cell.iso === selectedDate ? "selected" : ""} ${cell.iso === today ? "today" : ""}`}
                    aria-pressed={cell.iso === selectedDate}
                    onClick={() => updateInstanceDate(cell.iso)}
                  >
                    <span className="w6-week-day-name">
                      {locale === "zh-CN"
                        ? `周${ZH_WEEKDAYS[d.getDay()]}`
                        : EN_WEEKDAYS[d.getDay()]}
                    </span>
                    <b>{d.getDate()}</b>
                    <span className="w6-swatches">
                      {swatches.map((item) => (
                        <i
                          key={item.key}
                          style={{
                            background: item.overdue
                              ? "var(--w6-alert)"
                              : item.color,
                            opacity: item.completed || item.ended ? 0.45 : 1,
                          }}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
            <DayAgenda
              day={selectedDay}
              locale={locale}
              today={today}
              emptyText={t("widget.emptyDay", undefined, locale)}
              onOpen={openItem}
              onToggle={(item) => toggleTask(item.taskId)}
            />
          </div>
        ) : type === "day" && !compact ? (
          <TimelineGrid
            days={[
              selectedDay ?? {
                date: selectedDate,
                items: [],
                totalCount: 0,
                overflowCount: 0,
                overlaps: [],
              },
            ]}
            locale={locale}
            today={today}
            selectedDate={selectedDate}
            onPickDate={(iso) => updateInstanceDate(iso)}
            onOpenDay={(date) => setDetail({ kind: "day", date })}
            onOpen={openItem}
            onToggle={(item) => toggleTask(item.taskId)}
          />
        ) : type === "day" ? (
          <DayAgenda
            day={selectedDay}
            locale={locale}
            today={today}
            emptyText={t("widget.emptyDay", undefined, locale)}
            onOpen={openItem}
            onToggle={(item) => toggleTask(item.taskId)}
          />
        ) : (
          <div className="w6-list">
            {showListSectionHeaders ? (
              <button
                type="button"
                className="w6-divider w6-list-section-toggle"
                aria-expanded={!collapsedListSections.event}
                onClick={() => setCollapsedListSections((current) => ({ ...current, event: !current.event }))}
              >
                <span>{t("task.kind.event", undefined, locale)}</span>
                <span className="w6-list-section-meta">
                  {listEvents.length}
                  {collapsedListSections.event
                    ? <ChevronDownIcon size={13} strokeWidth={1.8} aria-hidden="true" />
                    : <ChevronUpIcon size={13} strokeWidth={1.8} aria-hidden="true" />}
                </span>
              </button>
            ) : null}
            {(!showListSectionHeaders || !collapsedListSections.event) && listEvents.map((item) => (
              <AgendaEntry
                key={item.key}
                item={item}
                locale={locale}
                today={today}
                onOpen={openItem}
                onToggle={(entry) => toggleTask(entry.taskId)}
              />
            ))}
            {showListSectionHeaders ? (
              <button
                type="button"
                className="w6-divider w6-list-section-toggle"
                aria-expanded={!collapsedListSections.todo}
                onClick={() => setCollapsedListSections((current) => ({ ...current, todo: !current.todo }))}
              >
                <span>{t("task.kind.todo", undefined, locale)}</span>
                <span className="w6-list-section-meta">
                  {listEntries.length}
                  {collapsedListSections.todo
                    ? <ChevronDownIcon size={13} strokeWidth={1.8} aria-hidden="true" />
                    : <ChevronUpIcon size={13} strokeWidth={1.8} aria-hidden="true" />}
                </span>
              </button>
            ) : null}
            {(!showListSectionHeaders || !collapsedListSections.todo) && listEntries.map((entry) => (
              <ListEntryRow
                key={entry.taskId}
                entry={entry}
                locale={locale}
                today={today}
                onOpen={openListEntry}
                onToggle={toggleTask}
              />
            ))}
            {listEntries.length === 0 && listEvents.length === 0 ? (
              <div className="w6-empty">{listEmptyText}</div>
            ) : null}
          </div>
        )}
      </div>

      <WidgetResizeHandles instance={instance} />
      {detail ? (() => {
        const sheetColor =
          detail.kind === "item"
            ? detail.item.overdue
              ? "var(--w6-alert)"
              : detail.item.color
            : detail.kind === "entry"
              ? detail.entry.overdue
                ? "var(--w6-alert)"
                : detail.entry.color
              : "var(--w6-accent)";
        const isEventDetail = detail.kind === "item" && detail.item.kind === "event";
        const isDoneDetail =
          detail.kind === "item"
            ? detail.item.completed || detail.item.ended
            : detail.kind === "entry"
              ? detail.entry.completed
              : false;
        const itemTimeValue =
          detail.kind === "item"
            ? detail.item.display === "allDayEvent"
              ? t("widget.allDayEvent", undefined, locale)
              : detail.item.display === "due"
                ? detail.item.dueTime ?? t("widget.allDay", undefined, locale)
                : itemRightLabel(detail.item, locale)
            : "";
        return (
          <div className="w6-sheet-backdrop" onClick={() => setDetail(null)}>
            <div
              className={`w6-sheet ${detail.kind === "day" ? "is-day" : ""}`}
              style={{ "--w6-sheet-accent": sheetColor } as CSSProperties}
              role="dialog"
              aria-modal="true"
              aria-label={dialogTitle}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w6-sheet-accent-bar" aria-hidden="true" />
              <div className="w6-sheet-head">
                <div className="w6-sheet-head-main">
                  <span
                    className={`w6-sheet-lead ${detail.kind === "day" || isEventDetail ? "is-icon" : "is-check"} ${isDoneDetail ? "is-done" : ""}`}
                    aria-hidden="true"
                  >
                    {detail.kind === "day" ? (
                      <CalendarDaysIcon size={17} strokeWidth={1.85} />
                    ) : isEventDetail ? (
                      detail.kind === "item" && detail.item.ended ? (
                        <CalendarCheckIcon size={17} strokeWidth={1.85} />
                      ) : (
                        <CalendarDaysIcon size={17} strokeWidth={1.85} />
                      )
                    ) : isDoneDetail ? (
                      <CheckIcon size={11} strokeWidth={2.8} />
                    ) : null}
                  </span>
                  <div className="w6-sheet-title-wrap">
                    <b className={`w6-sheet-title ${isDoneDetail ? "is-done" : ""}`}>
                      {dialogTitle}
                    </b>
                    {detail.kind === "item" ? (
                      <div className="w6-sheet-sub">
                        {detail.item.listName ? (
                          <span className="w6-sheet-meta-text">{detail.item.listName}</span>
                        ) : null}
                        {detail.item.listName ? (
                          <span className="w6-sheet-sep" aria-hidden="true">·</span>
                        ) : null}
                        <span className="w6-sheet-meta-text">
                          {detail.item.kind === "event"
                            ? detail.item.ended
                              ? t("widget.eventEnded", undefined, locale)
                              : t("widget.event", undefined, locale)
                            : detail.item.display === "timeblock"
                              ? t("widget.timeblock", undefined, locale)
                              : t("task.kind.todo", undefined, locale)}
                        </span>
                        {detail.item.overdue ? (
                          <span className="w6-sheet-tag is-alert">
                            {t("widget.overdue", undefined, locale)}
                          </span>
                        ) : null}
                      </div>
                    ) : detail.kind === "entry" ? (
                      <div className="w6-sheet-sub">
                        {detail.entry.listName ? (
                          <span className="w6-sheet-meta-text">{detail.entry.listName}</span>
                        ) : null}
                        {detail.entry.listName ? (
                          <span className="w6-sheet-sep" aria-hidden="true">·</span>
                        ) : null}
                        <span className="w6-sheet-meta-text">
                          {t("task.kind.todo", undefined, locale)}
                        </span>
                        {detail.entry.overdue ? (
                          <span className="w6-sheet-tag is-alert">
                            {t("widget.overdue", undefined, locale)}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  className="w6-icon-btn w6-sheet-close"
                  aria-label={t("common.close", undefined, locale)}
                  onClick={() => setDetail(null)}
                >
                  <CloseIcon size={14} />
                </button>
              </div>
              <div className="w6-sheet-body">
                {detail.kind === "item" ? (
                  <>
                    <div className="w6-detail-card">
                      <div className="w6-detail-row">
                        <span className="w6-detail-label">
                          <CalendarDaysIcon size={13} strokeWidth={1.8} />
                          {detail.item.display === "due"
                            ? t("date.dueDate", undefined, locale)
                            : t("schedule.modeDate", undefined, locale)}
                        </span>
                        <span className={`w6-detail-value ${detail.item.overdue && detail.item.display === "due" ? "is-alert" : ""}`}>
                          {formatDayShort(detail.item.date, locale)}
                        </span>
                      </div>
                      <div className="w6-detail-row">
                        <span className="w6-detail-label">
                          <ClockIcon size={13} strokeWidth={1.8} />
                          {t("schedule.time", undefined, locale)}
                        </span>
                        <span className={`w6-detail-value ${detail.item.overdue && detail.item.dueTime ? "is-alert" : ""}`}>
                          {itemTimeValue}
                        </span>
                      </div>
                      {detail.item.dueDate && detail.item.display === "timeblock" ? (
                        <div className="w6-detail-row">
                          <span className="w6-detail-label">
                            <CalendarCheckIcon size={13} strokeWidth={1.8} />
                            {t("widget.due", undefined, locale)}
                          </span>
                          <span className={`w6-detail-value ${detail.item.overdue ? "is-alert" : ""}`}>
                            {shortDueLabel(
                              detail.item.dueDate,
                              detail.item.dueTime,
                              today,
                              locale,
                            )}
                          </span>
                        </div>
                      ) : null}
                      {detail.item.spanDays && detail.item.spanDays > 1 ? (
                        <div className="w6-detail-row">
                          <span className="w6-detail-label">
                            <HourglassIcon size={13} strokeWidth={1.8} />
                            {t("widget.event", undefined, locale)}
                          </span>
                          <span className="w6-detail-value">
                            {t(
                              "widget.spanDay",
                              {
                                index: detail.item.spanDayIndex ?? 1,
                                total: detail.item.spanDays,
                              },
                              locale,
                            )}
                          </span>
                        </div>
                      ) : null}
                    </div>
                    <div className="w6-detail-actions">
                      {detail.item.checkable ? (
                        <button
                          type="button"
                          className="w6-primary-btn w6-detail-btn"
                          onClick={() => {
                            toggleTask(detail.item.taskId);
                            setDetail(null);
                          }}
                        >
                          <CheckIcon size={13} strokeWidth={2.3} />
                          {detail.item.completed
                            ? t("widget.clickRestore", undefined, locale)
                            : t("widget.clickComplete", undefined, locale)}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className={`${detail.item.checkable ? "w6-secondary-btn" : "w6-primary-btn"} w6-detail-btn`}
                        onClick={() =>
                          openMain(
                            type === "list" ? listSnapshot?.viewKey : undefined,
                            detail.item.taskId,
                          )
                        }
                      >
                        <OpenIcon size={13} strokeWidth={1.9} />
                        {t("widget.openMain", undefined, locale)}
                      </button>
                    </div>
                  </>
                ) : null}
                {detail.kind === "entry" ? (
                  <>
                    {detail.entry.dueDate || detail.entry.timeblock ? (
                      <div className="w6-detail-card">
                        {detail.entry.dueDate ? (
                          <div className="w6-detail-row">
                            <span className="w6-detail-label">
                              <CalendarDaysIcon size={13} strokeWidth={1.8} />
                              {t("date.dueDate", undefined, locale)}
                            </span>
                            <span className={`w6-detail-value ${detail.entry.overdue ? "is-alert" : ""}`}>
                              {shortDueLabel(
                                detail.entry.dueDate,
                                detail.entry.dueTime,
                                today,
                                locale,
                              )}
                            </span>
                          </div>
                        ) : null}
                        {detail.entry.timeblock ? (
                          <div className="w6-detail-row">
                            <span className="w6-detail-label">
                              <ClockIcon size={13} strokeWidth={1.8} />
                              {t("widget.timeblock", undefined, locale)}
                            </span>
                            <span className="w6-detail-value">
                              {detail.entry.timeblock.startTime}–{detail.entry.timeblock.endTime}
                            </span>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                    <div className="w6-detail-actions">
                      <button
                        type="button"
                        className="w6-primary-btn w6-detail-btn"
                        onClick={() => {
                          toggleTask(detail.entry.taskId);
                          setDetail(null);
                        }}
                      >
                        <CheckIcon size={13} strokeWidth={2.3} />
                        {detail.entry.completed
                          ? t("widget.clickRestore", undefined, locale)
                          : t("widget.clickComplete", undefined, locale)}
                      </button>
                      <button
                        type="button"
                        className="w6-secondary-btn w6-detail-btn"
                        onClick={() =>
                          openMain(
                            type === "list" ? listSnapshot?.viewKey : undefined,
                            detail.entry.taskId,
                          )
                        }
                      >
                        <OpenIcon size={13} strokeWidth={1.9} />
                        {t("widget.openMain", undefined, locale)}
                      </button>
                    </div>
                  </>
                ) : null}
                {detail.kind === "day" ? (
                  <DayAgenda
                    day={dayMap.get(detail.date)}
                    locale={locale}
                    today={today}
                    emptyText={t("widget.emptyDay", undefined, locale)}
                    onOpen={(item) => setDetail({ kind: "item", item })}
                    onToggle={(item) => toggleTask(item.taskId)}
                  />
                ) : null}
              </div>
            </div>
          </div>
        );
      })() : null}
    </div>
  );
}
