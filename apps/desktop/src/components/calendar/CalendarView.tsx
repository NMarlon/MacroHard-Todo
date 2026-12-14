import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  DEFAULT_TIMEBLOCK_MINUTES,
  activeLists,
  activeTasks,
  addDaysISO,
  addMinutesToDateTime,
  buildCalendarAgendaSections,
  buildDayTimeBlocks,
  buildTaskTimeblock,
  buildWeekSpanLanes,
  calendarMonthGrid,
  calendarWeekDays,
  dateToISO,
  diffDateTimeMinutes,
  displayListName,
  dueDateLabel,
  formatCalendarWeekRange,
  formatShortMonthDayWeekday,
  formatSpanProgressLabel,
  formatTaskScheduleLabel,
  formatYearMonth,
  getChineseDayBadge,
  getChineseDaySubLabel,
  getTaskSpanDays,
  groupTasksByCalendarDate,
  hasTaskTimeblock,
  isEventTask,
  isRecurringOverdueOnDate,
  isSpanTask,
  isTaskAllDay,
  isTaskInMyDay,
  isTaskOverdueOnDate,
  isoToDate,
  listAccentColor,
  minutesToHHmm,
  myDayOptionsFromSettings,
  normalizeTaskSchedule,
  partitionWeekCalendarTasks,
  resizeTaskTimeblock,
  resolveTaskReminderTimestamps,
  resolveWeekStartsOn,
  sanitizeTaskTimeblock,
  taskCalendarDate,
  taskToScheduleFields,
  timeblockDurationMinutes,
  todayISO,
  type CalendarAgendaSection,
  type CalendarDayCell,
  type CalendarSpanSegment,
  type CalendarTimeBlock,
  type ChineseDaySubLabel,
  type MessageKey,
  type Task,
} from "@macrohard-todo/core";
import { useI18n } from "../../hooks/useI18n";
import { useStore } from "../../store/useStore";
import {
  AttachIcon,
  BellIcon,
  CalendarIcon,
  CheckSmallIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseSmallIcon,
  FilterIcon,
  HourglassIcon,
  ListIcon,
  NoteIcon,
  RepeatIcon,
  StarFilledIcon,
  StarOutlineIcon,
} from "../ui/icons";

const EN_MONTH_SHORT = [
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
] as const;

type CalendarMode = "month" | "week" | "agenda";

interface CalendarViewProps {
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  onSelectTask: (taskId: string) => void;
  onContextMenuTask: (task: Task, event: ReactMouseEvent<HTMLElement>) => void;
  listNames: Map<string, string>;
}

const MONTH_MAX_PILLS = 10;
const HOUR_HEIGHT = 48;
const SLOT_MINUTES = 30;
const SLOT_HEIGHT = HOUR_HEIGHT / (60 / SLOT_MINUTES);
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const HALF_HOUR_SLOTS = Array.from({ length: 48 }, (_, i) => i * SLOT_MINUTES);

type BacklogTab = "myday" | "important" | "unscheduled" | "all";

function isMultiDaySpan(task: Task): boolean {
  return isSpanTask(task) && Boolean(task.dueDate && task.dueDate > task.startDate!);
}

export function CalendarView({
  selectedDate,
  onSelectDate,
  onSelectTask,
  onContextMenuTask,
  listNames,
}: CalendarViewProps) {
  const { locale, t } = useI18n();
  const db = useStore((s) => s.db);
  const selectedTaskId = useStore((s) => s.selectedTaskId);
  const query = useStore((s) => s.query);
  const toggleComplete = useStore((s) => s.toggleComplete);
  const toggleImportance = useStore((s) => s.toggleImportance);
  const updateTask = useStore((s) => s.updateTask);
  const setTaskTimeblock = useStore((s) => s.setTaskTimeblock);

  const today = todayISO();
  const isZh = locale === "zh-CN";
  const [mode, setMode] = useState<CalendarMode>("month");
  const [cursorISO, setCursorISO] = useState<string>(today);
  const [showTodos, setShowTodos] = useState(true);
  const [showCompleted, setShowCompleted] = useState(true);
  const [hiddenListIds, setHiddenListIds] = useState<Set<string>>(() => new Set());
  const [filterOpen, setFilterOpen] = useState(false);
  const [backlogOpen, setBacklogOpen] = useState(true);
  const [backlogTab, setBacklogTab] = useState<BacklogTab>("myday");
  const [draggingTask, setDraggingTask] = useState<Task | null>(null);
  const [dropPreview, setDropPreview] = useState<{
    iso: string;
    startMinutes: number;
    durationMinutes: number;
  } | null>(null);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => isoToDate(today).getFullYear());
  const [showPastAgenda, setShowPastAgenda] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const monthPickerRef = useRef<HTMLDivElement>(null);
  const monthGridRef = useRef<HTMLDivElement>(null);
  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const agendaScrollRef = useRef<HTMLDivElement>(null);
  const [cellRowHeight, setCellRowHeight] = useState(110);
  const [nowMinutes, setNowMinutes] = useState(() => {
    const n = new Date();
    return n.getHours() * 60 + n.getMinutes();
  });

  const isDark =
    db.settings.theme === "dark" ||
    (db.settings.theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);

  const allLists = useMemo(() => activeLists(db), [db]);
  const listColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const list of allLists) {
      map.set(list.id, listAccentColor(list.theme, isDark));
    }
    return map;
  }, [allLists, isDark]);

  const visibleListIds = useMemo(() => {
    if (hiddenListIds.size === 0) return undefined;
    return allLists
      .filter((l) => !hiddenListIds.has(l.id))
      .map((l) => l.id);
  }, [allLists, hiddenListIds]);

  const toggleListFilter = (listId: string) => {
    setHiddenListIds((prev) => {
      const next = new Set(prev);
      if (next.has(listId)) next.delete(listId);
      else next.add(listId);
      return next;
    });
  };

  useEffect(() => {
    if (mode !== "week") return;
    const el = timelineScrollRef.current;
    if (el) {
      el.scrollTop = Math.max(0, 8 * HOUR_HEIGHT - 24);
    }
    const timer = setInterval(() => {
      const n = new Date();
      setNowMinutes(n.getHours() * 60 + n.getMinutes());
    }, 60_000);
    return () => clearInterval(timer);
  }, [mode]);

  useEffect(() => {
    if (!monthPickerOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        monthPickerRef.current &&
        !monthPickerRef.current.contains(e.target as Node)
      ) {
        setMonthPickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMonthPickerOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [monthPickerOpen]);

  useEffect(() => {
    if (!filterOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFilterOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [filterOpen]);

  const weekStartsOn = useMemo(
    () => resolveWeekStartsOn(db.settings.weekStartsOn),
    [db.settings.weekStartsOn],
  );

  const weekdayEntries = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const dow = (weekStartsOn + i) % 7;
        return {
          dow,
          isWeekend: dow === 0 || dow === 6,
          label: t(`weekday.full.${dow}` as MessageKey),
        };
      }),
    [weekStartsOn, t],
  );

  const cursorDate = useMemo(() => isoToDate(cursorISO), [cursorISO]);

  const monthCells = useMemo(
    () =>
      calendarMonthGrid(
        cursorDate.getFullYear(),
        cursorDate.getMonth(),
        weekStartsOn,
      ),
    [cursorDate, weekStartsOn],
  );

  const monthWeekRows = useMemo(() => {
    const rows: CalendarDayCell[][] = [];
    for (let i = 0; i < monthCells.length; i += 7) {
      rows.push(monthCells.slice(i, i + 7));
    }
    return rows;
  }, [monthCells]);

  const weekRowCount = Math.max(1, monthWeekRows.length);

  useEffect(() => {
    if (mode !== "month") return;
    const el = monthGridRef.current;
    if (!el) return;
    const recompute = () => {
      const rowH = el.clientHeight / weekRowCount;
      if (rowH > 0) setCellRowHeight(rowH);
    };
    recompute();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(recompute);
    observer.observe(el);
    return () => observer.disconnect();
  }, [mode, weekRowCount]);

  const weekCells = useMemo(
    () => calendarWeekDays(cursorISO, weekStartsOn),
    [cursorISO, weekStartsOn],
  );

  const visibleTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeTasks(db).filter((item) => {
      if (hiddenListIds.size > 0 && hiddenListIds.has(item.listId)) return false;
      if (!showTodos && !isEventTask(item)) return false;
      if (!showCompleted && !isEventTask(item) && item.completed) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.notes?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [db, hiddenListIds, showTodos, showCompleted, query]);

  const tasksByDate = useMemo(() => {
    const grouped = groupTasksByCalendarDate(db, {
      includeCompleted: showCompleted,
      includeTodos: showTodos,
      listIds: visibleListIds,
    });
    const q = query.trim().toLowerCase();
    if (!q) return grouped;
    const filtered = new Map<string, Task[]>();
    for (const [iso, list] of grouped.entries()) {
      const hits = list.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          (item.notes?.toLowerCase().includes(q) ?? false),
      );
      if (hits.length > 0) filtered.set(iso, hits);
    }
    return filtered;
  }, [db, showTodos, showCompleted, visibleListIds, query]);

  const myDayOpts = useMemo(
    () => myDayOptionsFromSettings(db.settings),
    [db.settings],
  );

  const backlogTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeTasks(db)
      .filter((item) => {
        if (isEventTask(item) || item.completed || hasTaskTimeblock(item)) {
          return false;
        }
        if (hiddenListIds.size > 0 && hiddenListIds.has(item.listId)) {
          return false;
        }
        if (q) {
          const hit =
            item.title.toLowerCase().includes(q) ||
            (item.notes?.toLowerCase().includes(q) ?? false);
          if (!hit) return false;
        }
        switch (backlogTab) {
          case "myday":
            return isTaskInMyDay(item, today, myDayOpts);
          case "important":
            return item.importance === "high";
          case "unscheduled":
            return !item.dueDate;
          case "all":
            return true;
        }
      })
      .sort((a, b) => {
        if (a.importance !== b.importance) {
          return a.importance === "high" ? -1 : 1;
        }
        return a.order - b.order;
      });
  }, [db, hiddenListIds, query, backlogTab, today, myDayOpts]);

  const multiDayTasks = useMemo(
    () => visibleTasks.filter(isMultiDaySpan),
    [visibleTasks],
  );

  const { allDayOrMulti: weekBannerTasks, singleDayTimed: weekTimedTasks } =
    useMemo(() => partitionWeekCalendarTasks(visibleTasks), [visibleTasks]);

  const weekAllDayLanes = useMemo(() => {
    const weekDates = weekCells.map((c) => c.iso);
    return buildWeekSpanLanes(weekBannerTasks, weekDates);
  }, [weekBannerTasks, weekCells]);

  const weekAllDayLaneCount = useMemo(
    () =>
      weekAllDayLanes.reduce((max, seg) => Math.max(max, seg.lane + 1), 0),
    [weekAllDayLanes],
  );

  const agendaData = useMemo(
    () => buildCalendarAgendaSections(visibleTasks, today),
    [visibleTasks, today],
  );

  const periodTitle = useMemo(() => {
    if (mode === "agenda") {
      return t("calendar.agendaTitle");
    }
    if (mode === "month") {
      return formatYearMonth(
        cursorDate.getFullYear(),
        cursorDate.getMonth(),
        locale,
      );
    }
    const first = isoToDate(weekCells[0].iso);
    const last = isoToDate(weekCells[6].iso);
    return formatCalendarWeekRange(first, last, locale);
  }, [mode, cursorDate, weekCells, locale]);

  const stepPeriod = (delta: number) => {
    if (mode === "month") {
      const next = new Date(
        cursorDate.getFullYear(),
        cursorDate.getMonth() + delta,
        1,
      );
      setCursorISO(dateToISO(next));
    } else {
      const next = addDaysISO(cursorISO, delta * 7);
      setCursorISO(next);
      onSelectDate(next);
    }
  };

  const jumpToday = () => {
    setCursorISO(today);
    onSelectDate(today);
    if (mode === "agenda" && agendaScrollRef.current) {
      agendaScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const resolveDraggedDuration = (task: Task): number => {
    if (!isEventTask(task)) {
      const tb = sanitizeTaskTimeblock(task.timeblock);
      return tb ? timeblockDurationMinutes(tb) : DEFAULT_TIMEBLOCK_MINUTES;
    }
    if (task.startDate && task.dueDate && task.startTime && task.dueTime) {
      return Math.max(
        30,
        diffDateTimeMinutes(
          task.startDate,
          task.startTime,
          task.dueDate,
          task.dueTime,
        ),
      );
    }
    return DEFAULT_TIMEBLOCK_MINUTES;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const task = event.active.data.current?.task as Task | undefined;
    if (task) setDraggingTask(task);
    setDropPreview(null);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const task = event.active.data.current?.task as Task | undefined;
    const overId = event.over ? String(event.over.id) : "";
    if (!task || !overId.startsWith("slot:")) {
      setDropPreview((prev) => (prev ? null : prev));
      return;
    }
    const [, targetISO, minStr] = overId.split(":");
    const startMinutes = Number(minStr);
    if (!targetISO || !Number.isFinite(startMinutes)) {
      setDropPreview(null);
      return;
    }
    const durationMinutes = resolveDraggedDuration(task);
    setDropPreview((prev) =>
      prev &&
      prev.iso === targetISO &&
      prev.startMinutes === startMinutes &&
      prev.durationMinutes === durationMinutes
        ? prev
        : { iso: targetISO, startMinutes, durationMinutes },
    );
  };

  const handleDragCancel = () => {
    setDraggingTask(null);
    setDropPreview(null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingTask(null);
    setDropPreview(null);
    const overId = event.over ? String(event.over.id) : "";
    const task = event.active.data.current?.task as Task | undefined;
    if (!task) return;

    if (overId === "backlog:drop") {
      if (hasTaskTimeblock(task)) {
        setTaskTimeblock(task.id, null);
      }
      return;
    }

    if (overId.startsWith("day:")) {
      const targetISO = overId.slice(4);
      if (taskCalendarDate(task) === targetISO) return;
      if (hasTaskTimeblock(task) && task.timeblock) {
        setTaskTimeblock(task.id, {
          ...task.timeblock,
          date: targetISO,
        });
        onSelectDate(targetISO);
        return;
      }
      const base = taskToScheduleFields(task);
      if (isSpanTask(task)) {
        const spanDays = getTaskSpanDays(task);
        const next = normalizeTaskSchedule({
          ...base,
          startDate: targetISO,
          dueDate: addDaysISO(targetISO, spanDays),
        });
        updateTask(task.id, next);
      } else {
        const next = normalizeTaskSchedule({
          ...base,
          dueDate: targetISO,
        });
        updateTask(task.id, next);
      }
      onSelectDate(targetISO);
      return;
    }

    if (overId.startsWith("slot:")) {
      const [, targetISO, minStr] = overId.split(":");
      const startMinutes = Number(minStr);
      if (!targetISO || !Number.isFinite(startMinutes)) return;
      if (isEventTask(task)) {
        const newStartTime = minutesToHHmm(startMinutes);
        const base = taskToScheduleFields(task);
        const prevDuration = resolveDraggedDuration(task);
        const end = addMinutesToDateTime(targetISO, newStartTime, prevDuration);
        const next = normalizeTaskSchedule(
          {
            ...base,
            startDate: targetISO,
            startTime: newStartTime,
            dueDate: end.iso,
            dueTime: end.time,
            isAllDay: false,
          },
          base,
          { kind: "event" },
        );
        updateTask(task.id, next);
      } else {
        const duration = resolveDraggedDuration(task);
        setTaskTimeblock(
          task.id,
          buildTaskTimeblock(targetISO, startMinutes, duration),
        );
        if (!showTodos) setShowTodos(true);
      }
      onSelectDate(targetISO);
    }
  };

  return (
    <div className="calendar-root">
      <div className="calendar-surface">
        <div className="calendar-toolbar">
          <div className="calendar-nav">
            <button
              type="button"
              className="cal-tool-btn cal-today-btn"
              onClick={jumpToday}
            >
              {t("calendar.today")}
            </button>
            {mode !== "agenda" ? (
              <>
                <button
                  type="button"
                  className="cal-tool-btn cal-nav-arrow"
                  aria-label={t("calendar.prev")}
                  onClick={() => stepPeriod(-1)}
                >
                  <ChevronLeftIcon size={16} />
                </button>
                <button
                  type="button"
                  className="cal-tool-btn cal-nav-arrow"
                  aria-label={t("calendar.next")}
                  onClick={() => stepPeriod(1)}
                >
                  <ChevronRightIcon size={16} />
                </button>
                <div className="cal-period-wrap" ref={monthPickerRef}>
                  <button
                    type="button"
                    className={`calendar-period-btn ${monthPickerOpen ? "open" : ""}`}
                    aria-expanded={monthPickerOpen}
                    onClick={() => {
                      if (!monthPickerOpen) {
                        setPickerYear(cursorDate.getFullYear());
                      }
                      setMonthPickerOpen((v) => !v);
                    }}
                  >
                    <span className="calendar-period-title">{periodTitle}</span>
                    <ChevronDownIcon size={14} className="cal-period-chevron" />
                  </button>
                  {monthPickerOpen ? (
                    <div className="cal-month-picker" role="dialog">
                      <div className="cal-mp-head">
                        <button
                          type="button"
                          className="cal-mp-nav"
                          aria-label={t("calendar.prev")}
                          onClick={() => setPickerYear((y) => y - 1)}
                        >
                          <ChevronLeftIcon size={14} />
                        </button>
                        <span className="cal-mp-year">
                          {isZh ? `${pickerYear}年` : String(pickerYear)}
                        </span>
                        <button
                          type="button"
                          className="cal-mp-nav"
                          aria-label={t("calendar.next")}
                          onClick={() => setPickerYear((y) => y + 1)}
                        >
                          <ChevronRightIcon size={14} />
                        </button>
                      </div>
                      <div className="cal-mp-grid">
                        {Array.from({ length: 12 }, (_, m) => {
                          const todayDate = isoToDate(today);
                          const isCurrentMonth =
                            pickerYear === todayDate.getFullYear() &&
                            m === todayDate.getMonth();
                          const isActive =
                            pickerYear === cursorDate.getFullYear() &&
                            m === cursorDate.getMonth();
                          return (
                            <button
                              key={m}
                              type="button"
                              className={`cal-mp-item ${isActive ? "active" : ""} ${
                                isCurrentMonth ? "today" : ""
                              }`}
                              onClick={() => {
                                const target = dateToISO(new Date(pickerYear, m, 1));
                                setCursorISO(target);
                                if (mode === "week") {
                                  onSelectDate(target);
                                }
                                setMonthPickerOpen(false);
                              }}
                            >
                              {isZh ? `${m + 1}月` : EN_MONTH_SHORT[m]}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              </>
            ) : (
              <span className="calendar-period-title cal-agenda-heading">
                {periodTitle}
              </span>
            )}
        </div>

        <div className="calendar-controls">
          {mode === "week" ? (
            <button
              type="button"
              className={`cal-tool-btn cal-backlog-btn ${backlogOpen ? "active" : ""}`}
              aria-pressed={backlogOpen}
              onClick={() => setBacklogOpen((v) => !v)}
            >
              <ListIcon size={14} strokeWidth={1.7} />
              <span>{t("calendar.backlog")}</span>
              {backlogTasks.length > 0 ? (
                <span className="cal-backlog-btn-count">
                  {backlogTasks.length > 99 ? "99+" : backlogTasks.length}
                </span>
              ) : null}
            </button>
          ) : null}
          <div className="cal-filter-wrap" ref={filterRef}>
            <button
              type="button"
              className={`cal-tool-btn cal-filter-btn ${
                hiddenListIds.size > 0 || !showTodos || !showCompleted
                  ? "active"
                  : ""
              } ${filterOpen ? "open" : ""}`}
              aria-expanded={filterOpen}
              aria-haspopup="menu"
              onClick={() => setFilterOpen((v) => !v)}
            >
              <FilterIcon size={14} strokeWidth={1.7} />
              <span>{t("calendar.filter")}</span>
              <ChevronDownIcon size={12} className="cal-period-chevron" />
            </button>
            {filterOpen ? (
              <div className="cal-filter-menu" role="menu">
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={showTodos}
                  className="cal-filter-item"
                  onClick={() => setShowTodos((v) => !v)}
                >
                  <span className={`cal-toggle-box ${showTodos ? "checked" : ""}`}>
                    {showTodos ? <CheckSmallIcon size={10} strokeWidth={3} /> : null}
                  </span>
                  <span>{t("calendar.showTodos")}</span>
                </button>
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={showTodos && showCompleted}
                  disabled={!showTodos}
                  className="cal-filter-item"
                  onClick={() => setShowCompleted((v) => !v)}
                >
                  <span
                    className={`cal-toggle-box ${showTodos && showCompleted ? "checked" : ""}`}
                  >
                    {showTodos && showCompleted ? (
                      <CheckSmallIcon size={10} strokeWidth={3} />
                    ) : null}
                  </span>
                  <span>{t("calendar.showCompleted")}</span>
                </button>
                <div className="cal-filter-sep" />
                <div className="cal-filter-section-head">
                  <span>{t("calendar.filterLists")}</span>
                  <button
                    type="button"
                    className="cal-filter-all-btn"
                    onClick={() =>
                      setHiddenListIds(
                        hiddenListIds.size === 0
                          ? new Set(allLists.map((l) => l.id))
                          : new Set(),
                      )
                    }
                  >
                    {t("calendar.filterAllLists")}
                  </button>
                </div>
                <div className="cal-filter-lists">
                  {allLists.map((list) => {
                    const checked = !hiddenListIds.has(list.id);
                    const accent = listColorMap.get(list.id);
                    return (
                      <button
                        key={list.id}
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={checked}
                        className="cal-filter-item"
                        onClick={() => toggleListFilter(list.id)}
                      >
                        <span
                          className={`cal-toggle-box ${checked ? "checked" : ""}`}
                          style={
                            checked && accent
                              ? { backgroundColor: accent, borderColor: accent }
                              : undefined
                          }
                        >
                          {checked ? (
                            <CheckSmallIcon size={10} strokeWidth={3} />
                          ) : null}
                        </span>
                        <span
                          className="cal-filter-swatch"
                          style={{ backgroundColor: accent }}
                          aria-hidden="true"
                        />
                        <span className="cal-filter-list-label">
                          {displayListName(list, locale)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
          <div className="cal-mode-switch" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "month"}
              className={`cal-mode-tab ${mode === "month" ? "active" : ""}`}
              onClick={() => setMode("month")}
            >
              {t("calendar.month")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "week"}
              className={`cal-mode-tab ${mode === "week" ? "active" : ""}`}
              onClick={() => {
                setCursorISO(selectedDate);
                setMode("week");
              }}
            >
              {t("calendar.week")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "agenda"}
              className={`cal-mode-tab ${mode === "agenda" ? "active" : ""}`}
              onClick={() => {
                setMonthPickerOpen(false);
                setMode("agenda");
              }}
            >
              {t("calendar.agenda")}
            </button>
          </div>
        </div>
      </div>

      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        {mode === "agenda" ? (
          <div className="cal-agenda-scroll" ref={agendaScrollRef}>
            {agendaData.upcomingCount === 0 && agendaData.pastCount === 0 ? (
              <div className="cal-agenda-empty">
                <CalendarIcon size={36} strokeWidth={1.4} className="cal-agenda-empty-icon" />
                <div className="cal-agenda-empty-title">
                  {t(showTodos ? "calendar.noUpcomingTasks" : "calendar.noUpcomingEvents")}
                </div>
              </div>
            ) : (
              <>
                {agendaData.upcoming.map((section) => (
                  <DesktopAgendaSection
                    key={section.date}
                    section={section}
                    today={today}
                    isZh={isZh}
                    locale={locale}
                    listNames={listNames}
                    listColorMap={listColorMap}
                    selectedTaskId={selectedTaskId}
                    onSelectDate={onSelectDate}
                    onSelectTask={onSelectTask}
                    onToggleComplete={toggleComplete}
                    onToggleStar={toggleImportance}
                    onContextMenuTask={onContextMenuTask}
                  />
                ))}
                {agendaData.pastCount > 0 ? (
                  <div className="cal-agenda-past-wrap">
                    <button
                      type="button"
                      className="cal-agenda-past-toggle"
                      aria-expanded={showPastAgenda || agendaData.upcomingCount === 0}
                      onClick={() => setShowPastAgenda((v) => !v)}
                    >
                      {showPastAgenda || agendaData.upcomingCount === 0 ? (
                        <ChevronDownIcon size={14} />
                      ) : (
                        <ChevronRightIcon size={14} />
                      )}
                      <span>{t("calendar.pastSection")}</span>
                      <span className="cal-agenda-past-count">{agendaData.pastCount}</span>
                    </button>
                    {showPastAgenda || agendaData.upcomingCount === 0
                      ? agendaData.past.map((section) => (
                          <DesktopAgendaSection
                            key={section.date}
                            section={section}
                            today={today}
                            isZh={isZh}
                            locale={locale}
                            listNames={listNames}
                            listColorMap={listColorMap}
                            selectedTaskId={selectedTaskId}
                            onSelectDate={onSelectDate}
                            onSelectTask={onSelectTask}
                            onToggleComplete={toggleComplete}
                            onToggleStar={toggleImportance}
                            onContextMenuTask={onContextMenuTask}
                          />
                        ))
                      : null}
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : mode === "month" ? (
          <div className="cal-month-wrap">
            <div className="cal-weekday-row">
              {weekdayEntries.map((entry) => (
                <div
                  key={entry.dow}
                  className={`cal-weekday-head ${entry.isWeekend ? "weekend" : ""}`}
                >
                  {entry.label}
                </div>
              ))}
            </div>
            <div
              ref={monthGridRef}
              className="cal-month-rows"
              style={{
                gridTemplateRows: `repeat(${weekRowCount}, minmax(0, 1fr))`,
              }}
            >
              {monthWeekRows.map((rowCells) => {
                const rowDates = rowCells.map((c) => c.iso);
                const spanLanes = buildWeekSpanLanes(multiDayTasks, rowDates);
                const maxSpanLanes = Math.min(
                  3,
                  spanLanes.reduce((m, s) => Math.max(m, s.lane + 1), 0),
                );
                const visibleSpans = spanLanes.filter((s) => s.lane < maxSpanLanes);
                const spanTaskIds = new Set(visibleSpans.map((s) => s.task.id));
                return (
                  <div key={rowDates[0]} className="cal-month-week-row">
                    <div className="cal-month-week-cells">
                      {rowCells.map((cell, idx) => {
                        const allItems = tasksByDate.get(cell.iso) ?? [];
                        const singleDayItems = allItems.filter(
                          (item) => !spanTaskIds.has(item.id),
                        );
                        const badge = isZh ? getChineseDayBadge(cell.iso) : null;
                        const subLabel = isZh ? getChineseDaySubLabel(cell.iso) : null;
                        const isWeekend = weekdayEntries[idx]?.isWeekend ?? false;
                        return (
                          <CalendarDayCellBox
                            key={cell.iso}
                            cell={cell}
                            today={today}
                            selected={selectedDate === cell.iso}
                            isWeekend={isWeekend}
                            badge={badge}
                            subLabel={subLabel}
                            items={singleDayItems}
                            spanTopReserve={maxSpanLanes * 21}
                            rowHeight={cellRowHeight}
                            selectedTaskId={selectedTaskId}
                            onSelectDay={() => onSelectDate(cell.iso)}
                            onExpandDay={() => {
                              onSelectDate(cell.iso);
                              setCursorISO(cell.iso);
                              setMode("week");
                            }}
                            onSelectTask={onSelectTask}
                            listColorMap={listColorMap}
                            onToggleComplete={toggleComplete}
                            onContextMenuTask={onContextMenuTask}
                          />
                        );
                      })}
                    </div>
                    {visibleSpans.length > 0 ? (
                      <div className="cal-month-span-layer">
                        {visibleSpans.map((seg) => (
                          <CalendarSpanBar
                            key={`${seg.task.id}:${rowDates[0]}`}
                            segment={seg}
                            today={today}
                            listAccent={listColorMap.get(seg.task.listId)}
                            selected={selectedTaskId === seg.task.id}
                            onSelect={() => onSelectTask(seg.task.id)}
                            onToggleComplete={() => toggleComplete(seg.task.id)}
                            onContextMenu={(ev) => onContextMenuTask(seg.task, ev)}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="cal-week-workspace">
            <div className="cal-week-shell">
              <div className="cal-week-top-header">
                <div className="cal-week-gutter" />
                {weekCells.map((cell, idx) => {
                  const badge = isZh ? getChineseDayBadge(cell.iso) : null;
                  const subLabel = isZh ? getChineseDaySubLabel(cell.iso) : null;
                  const entry = weekdayEntries[idx];
                  const isToday = cell.iso === today;
                  const dayText =
                    cell.day === 1
                      ? isZh
                        ? `${cell.month + 1}月1日`
                        : `${EN_MONTH_SHORT[cell.month]} 1`
                      : String(cell.day);
                  return (
                    <div
                      key={cell.iso}
                      className={`cal-week-head ${entry?.isWeekend ? "weekend" : ""} ${
                        isToday ? "today" : ""
                      } ${selectedDate === cell.iso ? "selected" : ""}`}
                      onClick={() => onSelectDate(cell.iso)}
                    >
                      <div className="cal-week-head-top">
                        <span className="cal-week-wd">{entry?.label ?? ""}</span>
                        {subLabel ? (
                          <span className={`cal-lunar-label ${subLabel.kind}`}>
                            {subLabel.text}
                          </span>
                        ) : null}
                      </div>
                      <div className="cal-week-head-bottom">
                        <span
                          className={`cal-day-num ${isToday ? "today" : ""} ${
                            cell.day === 1 ? "month-start" : ""
                          }`}
                        >
                          {dayText}
                        </span>
                        {badge ? (
                          <span className={`cal-cn-badge ${badge}`}>
                            {badge === "holiday"
                              ? t("calendar.holidayBadge")
                              : t("calendar.makeupBadge")}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="cal-week-allday-row">
                <div className="cal-week-gutter cal-week-allday-label">
                  {t("calendar.allDay")}
                </div>
                <div className="cal-week-allday-grid">
                  <div className="cal-week-allday-drop-cols">
                    {weekCells.map((cell) => (
                      <WeekAllDayDropCol
                        key={cell.iso}
                        iso={cell.iso}
                        selected={selectedDate === cell.iso}
                        onSelect={() => onSelectDate(cell.iso)}
                      />
                    ))}
                  </div>
                  <div
                    className="cal-week-allday-lanes"
                    style={{
                      minHeight: `${Math.max(30, weekAllDayLaneCount * 24 + 6)}px`,
                    }}
                  >
                    {weekAllDayLanes.map((seg) => (
                      <CalendarSpanBar
                        key={`wd:${seg.task.id}`}
                        segment={seg}
                        today={today}
                        listAccent={listColorMap.get(seg.task.listId)}
                        selected={selectedTaskId === seg.task.id}
                        onSelect={() => onSelectTask(seg.task.id)}
                        onToggleComplete={() => toggleComplete(seg.task.id)}
                        onContextMenu={(ev) => onContextMenuTask(seg.task, ev)}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="cal-week-timeline-scroll" ref={timelineScrollRef}>
                <div
                  className="cal-week-timeline-inner"
                  style={{ height: `${24 * HOUR_HEIGHT}px` }}
                >
                  <div className="cal-week-time-axis">
                    {HOURS.map((h) => (
                      <div
                        key={h}
                        className="cal-week-axis-hour"
                        style={{ height: `${HOUR_HEIGHT}px` }}
                      >
                        {h > 0 ? `${String(h).padStart(2, "0")}:00` : ""}
                      </div>
                    ))}
                  </div>
                  <div className="cal-week-time-cols">
                    {weekCells.map((cell, idx) => {
                      const blocks = buildDayTimeBlocks(weekTimedTasks, cell.iso);
                      const isWeekend = weekdayEntries[idx]?.isWeekend ?? false;
                      const isToday = cell.iso === today;
                      const colPreview =
                        dropPreview && dropPreview.iso === cell.iso
                          ? dropPreview
                          : null;
                      return (
                        <div
                          key={cell.iso}
                          className={`cal-week-day-track ${isWeekend ? "weekend" : ""} ${
                            selectedDate === cell.iso ? "selected" : ""
                          }`}
                          onClick={() => onSelectDate(cell.iso)}
                        >
                          {HALF_HOUR_SLOTS.map((startMin) => (
                            <WeekHalfHourDropSlot
                              key={startMin}
                              iso={cell.iso}
                              startMinutes={startMin}
                            />
                          ))}
                          {colPreview ? (
                            <div
                              className="cal-week-drop-preview"
                              style={{
                                top: `${(colPreview.startMinutes / 60) * HOUR_HEIGHT}px`,
                                height: `${Math.max(
                                  22,
                                  (colPreview.durationMinutes / 60) * HOUR_HEIGHT,
                                )}px`,
                              }}
                            >
                              <span>
                                {minutesToHHmm(colPreview.startMinutes)}–
                                {minutesToHHmm(
                                  Math.min(
                                    1439,
                                    colPreview.startMinutes +
                                      colPreview.durationMinutes,
                                  ),
                                )}
                              </span>
                            </div>
                          ) : null}
                          {isToday ? (
                            <div
                              className="cal-week-now-line"
                              style={{ top: `${(nowMinutes / 60) * HOUR_HEIGHT}px` }}
                            />
                          ) : null}
                          {blocks.map((block) => (
                            <CalendarTimeBlockCard
                              key={`${block.task.id}:${cell.iso}`}
                              block={block}
                              today={today}
                              listName={listNames.get(block.task.listId)}
                              listAccent={listColorMap.get(block.task.listId)}
                              selected={selectedTaskId === block.task.id}
                              onSelect={() => onSelectTask(block.task.id)}
                              onToggleComplete={() => toggleComplete(block.task.id)}
                              onContextMenu={(ev) => onContextMenuTask(block.task, ev)}
                              onResizeEnd={(nextEndMin) => {
                                if (block.isTimeblock && block.task.timeblock) {
                                  setTaskTimeblock(
                                    block.task.id,
                                    resizeTaskTimeblock(
                                      block.task.timeblock,
                                      nextEndMin,
                                    ),
                                  );
                                } else if (isEventTask(block.task)) {
                                  updateTask(block.task.id, {
                                    dueTime: minutesToHHmm(
                                      Math.min(1439, nextEndMin),
                                    ),
                                  });
                                }
                              }}
                              onClearTimeblock={
                                block.isTimeblock
                                  ? () => setTaskTimeblock(block.task.id, null)
                                  : undefined
                              }
                            />
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {backlogOpen ? (
              <WeekBacklogDrawer
                tasks={backlogTasks}
                tab={backlogTab}
                onChangeTab={setBacklogTab}
                onClose={() => setBacklogOpen(false)}
                selectedTaskId={selectedTaskId}
                listNames={listNames}
                listColorMap={listColorMap}
                locale={locale}
                draggingTimeblock={Boolean(
                  draggingTask && hasTaskTimeblock(draggingTask),
                )}
                onSelectTask={onSelectTask}
              />
            ) : null}
          </div>
        )}

        <DragOverlay dropAnimation={null}>
          {draggingTask ? (
            <div className="cal-pill cal-pill-overlay">
              <span className="cal-pill-title">{draggingTask.title}</span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      </div>
    </div>
  );
}

function CalendarSpanBar({
  segment,
  today,
  listAccent,
  selected,
  onSelect,
  onToggleComplete,
  onContextMenu,
}: {
  segment: CalendarSpanSegment;
  today: string;
  listAccent?: string;
  selected: boolean;
  onSelect: () => void;
  onToggleComplete: () => void;
  onContextMenu: (event: ReactMouseEvent<HTMLElement>) => void;
}) {
  const { t } = useI18n();
  const { task } = segment;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `span:${task.id}:${segment.startCol}:${segment.lane}`,
    data: { task },
  });
  const overdue = !task.completed && isTaskOverdueOnDate(task, today);
  const recurringOverdue = isRecurringOverdueOnDate(task, today);
  const isEvent = isEventTask(task);
  const eventPast = isEvent && Boolean(task.dueDate && task.dueDate < today);

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`cal-span-bar ${selected ? "selected" : ""} ${
        !isEvent && task.completed ? "done" : ""
      } ${overdue ? "overdue" : ""} ${
        recurringOverdue ? "recurring-overdue" : ""
      } ${isEvent ? "event" : ""} ${eventPast ? "event-past" : ""} ${
        segment.continuesBefore ? "cont-left" : ""
      } ${segment.continuesAfter ? "cont-right" : ""
      } ${isDragging ? "dragging" : ""}`}
      style={{
        gridColumn: `${segment.startCol + 1} / span ${segment.spanCols}`,
        gridRow: segment.lane + 1,
        ...(listAccent ? { ["--cal-item-accent" as string]: listAccent } : {}),
      } as CSSProperties}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(e);
      }}
    >
      {!isEvent ? (
        <button
          type="button"
          className={`cal-pill-check ${task.completed ? "checked" : ""}`}
          aria-label={task.completed ? t("task.uncomplete") : t("task.complete")}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleComplete();
          }}
        >
          {task.completed ? <CheckSmallIcon size={10} strokeWidth={3} /> : null}
        </button>
      ) : null}
      <span className="cal-span-title">{task.title}</span>
      {task.recurrence && !isEvent ? (
        <span
          className="cal-pill-repeat"
          role="img"
          title={t("task.repeating")}
          aria-label={t("task.repeating")}
        >
          <RepeatIcon size={11} strokeWidth={2.2} />
        </span>
      ) : null}
      {!isEvent && task.importance === "high" && !task.completed ? (
        <span className="cal-pill-star" aria-hidden>
          <StarFilledIcon size={10} />
        </span>
      ) : null}
    </div>
  );
}

function WeekAllDayDropCol({
  iso,
  selected,
  onSelect,
}: {
  iso: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `day:${iso}`,
    data: { iso },
  });
  return (
    <div
      ref={setNodeRef}
      className={`cal-week-allday-col ${selected ? "selected" : ""} ${
        isOver ? "drop-over" : ""
      }`}
      onClick={onSelect}
    />
  );
}

function WeekHalfHourDropSlot({
  iso,
  startMinutes,
}: {
  iso: string;
  startMinutes: number;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `slot:${iso}:${startMinutes}`,
    data: { iso, startMinutes },
  });
  const isHourBoundary = startMinutes % 60 === 0;
  return (
    <div
      ref={setNodeRef}
      className={`cal-week-half-slot ${isHourBoundary ? "hour-start" : "half-hour"} ${
        isOver ? "drop-over" : ""
      }`}
      style={{ height: `${SLOT_HEIGHT}px` }}
    />
  );
}

function BacklogDraggableCard({
  task,
  listName,
  listAccent,
  locale,
  selected,
  onSelect,
}: {
  task: Task;
  listName?: string;
  listAccent?: string;
  locale: "zh-CN" | "en";
  selected: boolean;
  onSelect: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `backlog:${task.id}`,
    data: { task, source: "backlog" },
  });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`cal-backlog-card ${selected ? "selected" : ""} ${
        isDragging ? "dragging" : ""
      }`}
      onClick={onSelect}
    >
      <span
        className="cal-backlog-dot"
        style={{ backgroundColor: listAccent ?? "var(--accent)" }}
        aria-hidden="true"
      />
      <div className="cal-backlog-card-body">
        <div className="cal-backlog-card-title">{task.title}</div>
        <div className="cal-backlog-card-meta">
          {listName ? <span className="cal-backlog-list">{listName}</span> : null}
          {task.dueDate ? (
            <span>{dueDateLabel(task.dueDate, locale)}</span>
          ) : null}
        </div>
      </div>
      {task.importance === "high" ? (
        <span className="cal-backlog-star" aria-hidden="true">
          <StarFilledIcon size={12} />
        </span>
      ) : null}
    </div>
  );
}

function WeekBacklogDrawer({
  tasks,
  tab,
  onChangeTab,
  onClose,
  selectedTaskId,
  listNames,
  listColorMap,
  locale,
  draggingTimeblock,
  onSelectTask,
}: {
  tasks: Task[];
  tab: BacklogTab;
  onChangeTab: (tab: BacklogTab) => void;
  onClose: () => void;
  selectedTaskId: string | null;
  listNames: Map<string, string>;
  listColorMap: Map<string, string>;
  locale: "zh-CN" | "en";
  draggingTimeblock: boolean;
  onSelectTask: (taskId: string) => void;
}) {
  const { t } = useI18n();
  const { isOver, setNodeRef } = useDroppable({
    id: "backlog:drop",
  });
  const tabs: { id: BacklogTab; labelKey: MessageKey }[] = [
    { id: "myday", labelKey: "calendar.backlogMyDay" },
    { id: "important", labelKey: "calendar.backlogImportant" },
    { id: "unscheduled", labelKey: "calendar.backlogUnscheduled" },
    { id: "all", labelKey: "calendar.backlogAll" },
  ];

  return (
    <aside
      ref={setNodeRef}
      className={`cal-backlog-drawer ${
        draggingTimeblock && isOver ? "drop-remove-over" : ""
      }`}
      aria-label={t("calendar.backlogTitle")}
    >
      <div className="cal-backlog-head">
        <span className="cal-backlog-title">{t("calendar.backlogTitle")}</span>
        <button
          type="button"
          className="icon-btn cal-backlog-close"
          aria-label={t("common.close")}
          onClick={onClose}
        >
          <CloseSmallIcon size={15} />
        </button>
      </div>
      <div className="cal-backlog-tabs" role="tablist">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`cal-backlog-tab ${tab === item.id ? "active" : ""}`}
            onClick={() => onChangeTab(item.id)}
          >
            {t(item.labelKey)}
          </button>
        ))}
      </div>
      <div className="cal-backlog-hint">
        {draggingTimeblock
          ? t("calendar.timeblockClear")
          : t("calendar.backlogHint")}
      </div>
      <div className="cal-backlog-list-scroll">
        {tasks.length === 0 ? (
          <div className="cal-backlog-empty">{t("calendar.backlogEmpty")}</div>
        ) : (
          tasks.map((task) => (
            <BacklogDraggableCard
              key={task.id}
              task={task}
              listName={listNames.get(task.listId)}
              listAccent={listColorMap.get(task.listId)}
              locale={locale}
              selected={selectedTaskId === task.id}
              onSelect={() => onSelectTask(task.id)}
            />
          ))
        )}
      </div>
    </aside>
  );
}

function CalendarTimeBlockCard({
  block,
  today,
  listName,
  listAccent,
  selected,
  onSelect,
  onToggleComplete,
  onContextMenu,
  onResizeEnd,
  onClearTimeblock,
}: {
  block: CalendarTimeBlock;
  today: string;
  listName?: string;
  listAccent?: string;
  selected: boolean;
  onSelect: () => void;
  onToggleComplete: () => void;
  onContextMenu: (event: ReactMouseEvent<HTMLElement>) => void;
  onResizeEnd?: (nextEndMinutes: number) => void;
  onClearTimeblock?: () => void;
}) {
  const { t } = useI18n();
  const { task } = block;
  const [resizingEndMin, setResizingEndMin] = useState<number | null>(null);
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `block:${task.id}:${block.startMinutes}`,
    data: { task },
    disabled: resizingEndMin !== null,
  });
  const overdue = !task.completed && isTaskOverdueOnDate(task, today);
  const recurringOverdue = isRecurringOverdueOnDate(task, today);
  const isEvent = isEventTask(task);
  const eventPast = isEvent && Boolean(task.dueDate && task.dueDate < today);
  const canResize =
    Boolean(onResizeEnd) &&
    (block.isTimeblock || (isEvent && !isMultiDaySpan(task)));
  const effectiveEnd = resizingEndMin ?? block.endMinutes;
  const top = (block.startMinutes / 60) * HOUR_HEIGHT;
  const height = Math.max(
    22,
    ((effectiveEnd - block.startMinutes) / 60) * HOUR_HEIGHT,
  );
  const widthPct = 100 / block.totalColumns;
  const leftPct = block.column * widthPct;
  const timeRange =
    resizingEndMin !== null
      ? `${minutesToHHmm(block.startMinutes)}–${minutesToHHmm(Math.min(1439, resizingEndMin))}`
      : block.isTimeblock && task.timeblock
        ? `${task.timeblock.startTime}–${task.timeblock.endTime}`
        : task.startTime && task.dueTime
          ? `${task.startTime}–${task.dueTime}`
          : (task.startTime ?? task.dueTime ?? "");

  const handleResizePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canResize || !onResizeEnd) return;
    e.stopPropagation();
    e.preventDefault();
    const startY = e.clientY;
    const baseEnd = block.endMinutes;
    let latestEnd = baseEnd;
    setResizingEndMin(baseEnd);

    const onMove = (ev: PointerEvent) => {
      const deltaMinutes = ((ev.clientY - startY) / HOUR_HEIGHT) * 60;
      const snapped = Math.round((baseEnd + deltaMinutes) / 15) * 15;
      latestEnd = Math.max(block.startMinutes + 15, Math.min(1439, snapped));
      setResizingEndMin(latestEnd);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setResizingEndMin(null);
      if (latestEnd !== baseEnd) {
        onResizeEnd(latestEnd);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`cal-time-block ${selected ? "selected" : ""} ${
        !isEvent && task.completed ? "done" : ""
      } ${overdue && !block.isTimeblock ? "overdue" : ""} ${
        recurringOverdue ? "recurring-overdue" : ""
      } ${isEvent ? "event" : ""} ${block.isTimeblock ? "is-timeblock" : ""} ${
        eventPast ? "event-past" : ""
      } ${isDragging ? "dragging" : ""} ${resizingEndMin !== null ? "resizing" : ""}`}
      style={{
        top: `${top}px`,
        height: `${height}px`,
        left: `calc(${leftPct}% + 2px)`,
        width: `calc(${widthPct}% - 4px)`,
        ...(listAccent ? { ["--cal-item-accent" as string]: listAccent } : {}),
      } as CSSProperties}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(e);
      }}
    >
      <div className="cal-time-block-head">
        {!isEvent ? (
          <button
            type="button"
            className={`cal-pill-check ${task.completed ? "checked" : ""}`}
            aria-label={task.completed ? t("task.uncomplete") : t("task.complete")}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onToggleComplete();
            }}
          >
            {task.completed ? <CheckSmallIcon size={10} strokeWidth={3} /> : null}
          </button>
        ) : null}
        <span className="cal-time-block-title">{task.title}</span>
        {task.recurrence && !isEvent ? (
          <span
            className="cal-time-block-repeat"
            role="img"
            title={t("task.repeating")}
            aria-label={t("task.repeating")}
          >
            <RepeatIcon size={11} strokeWidth={2.2} />
          </span>
        ) : null}
        {onClearTimeblock ? (
          <button
            type="button"
            className="cal-time-block-clear"
            title={t("calendar.timeblockClear")}
            aria-label={t("calendar.timeblockClear")}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onClearTimeblock();
            }}
          >
            <CloseSmallIcon size={11} strokeWidth={2.2} />
          </button>
        ) : null}
      </div>
      {height >= 36 ? (
        <div className="cal-time-block-meta">
          <span>{timeRange}</span>
          {listName ? <span> · {listName}</span> : null}
        </div>
      ) : null}
      {canResize ? (
        <div
          className="cal-time-resize-handle"
          role="separator"
          aria-orientation="horizontal"
          aria-label={t("calendar.timeblockResizeAria")}
          onPointerDown={handleResizePointerDown}
          onClick={(e) => e.stopPropagation()}
        />
      ) : null}
    </div>
  );
}

function CalendarTaskPill({
  task,
  today,
  selected,
  listName,
  listAccent,
  showListName,
  onSelect,
  onToggleComplete,
  onContextMenu,
}: {
  task: Task;
  today: string;
  selected: boolean;
  listName?: string;
  listAccent?: string;
  showListName?: boolean;
  onSelect: () => void;
  onToggleComplete: () => void;
  onContextMenu: (event: ReactMouseEvent<HTMLElement>) => void;
}) {
  const { t } = useI18n();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: task.id,
    data: { task },
  });
  const overdue = !task.completed && isTaskOverdueOnDate(task, today);
  const recurringOverdue = isRecurringOverdueOnDate(task, today);
  const isEvent = isEventTask(task);
  const tb = !isEvent ? sanitizeTaskTimeblock(task.timeblock) : undefined;
  const eventPast = isEvent && Boolean(task.dueDate && task.dueDate < today);
  const timeText = tb
    ? tb.startTime
    : isTaskAllDay(task)
      ? undefined
      : task.startTime && task.dueTime
        ? `${task.startTime}`
        : (task.startTime ?? task.dueTime);

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`cal-pill ${selected ? "selected" : ""} ${
        !isEvent && task.completed ? "done" : ""
      } ${overdue && !tb ? "overdue" : ""} ${
        recurringOverdue ? "recurring-overdue" : ""
      } ${isEvent ? "event" : ""} ${tb ? "is-timeblock" : ""} ${
        eventPast ? "event-past" : ""
      } ${!isEvent && task.importance === "high" ? "important" : ""} ${
        isDragging ? "dragging" : ""
      }`}
      style={
        listAccent
          ? ({ ["--cal-item-accent" as string]: listAccent } as CSSProperties)
          : undefined
      }
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(e);
      }}
    >
      {!isEvent ? (
        <button
          type="button"
          className={`cal-pill-check ${task.completed ? "checked" : ""}`}
          aria-label={task.completed ? t("task.uncomplete") : t("task.complete")}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleComplete();
          }}
        >
          {task.completed ? <CheckSmallIcon size={10} strokeWidth={3} /> : null}
        </button>
      ) : null}
      <div className="cal-pill-body">
        <span className="cal-pill-title">
          {timeText ? <span className="cal-pill-time">{timeText}</span> : null}
          {task.title}
        </span>
        {showListName && listName ? (
          <span className="cal-pill-sub">{listName}</span>
        ) : null}
      </div>
      {task.recurrence && !isEvent ? (
        <span
          className="cal-pill-repeat"
          role="img"
          title={t("task.repeating")}
          aria-label={t("task.repeating")}
        >
          <RepeatIcon size={11} strokeWidth={2.2} />
        </span>
      ) : null}
      {!isEvent && task.importance === "high" && !task.completed ? (
        <span className="cal-pill-star" aria-hidden>
          <StarFilledIcon size={11} />
        </span>
      ) : null}
    </div>
  );
}

function CalendarDayCellBox({
  cell,
  today,
  selected,
  isWeekend,
  badge,
  subLabel,
  items,
  spanTopReserve,
  rowHeight,
  selectedTaskId,
  listColorMap,
  onSelectDay,
  onExpandDay,
  onSelectTask,
  onToggleComplete,
  onContextMenuTask,
}: {
  cell: CalendarDayCell;
  today: string;
  selected: boolean;
  isWeekend: boolean;
  badge: "holiday" | "makeup" | null;
  subLabel: ChineseDaySubLabel | null;
  items: Task[];
  spanTopReserve: number;
  rowHeight: number;
  selectedTaskId: string | null;
  listColorMap: Map<string, string>;
  onSelectDay: () => void;
  onExpandDay: () => void;
  onSelectTask: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onContextMenuTask: (task: Task, event: ReactMouseEvent<HTMLElement>) => void;
}) {
  const { t } = useI18n();
  const { isOver, setNodeRef } = useDroppable({
    id: `day:${cell.iso}`,
    data: { iso: cell.iso },
  });
  const isToday = cell.iso === today;
  const visibleLimit = Math.max(
    1,
    Math.min(
      MONTH_MAX_PILLS,
      Math.floor((rowHeight - 33 - spanTopReserve) / 22),
    ),
  );
  const shown = items.slice(0, visibleLimit);
  const overflow = items.length - shown.length;

  return (
    <div
      ref={setNodeRef}
      className={`cal-cell ${cell.inMonth ? "" : "outside"} ${
        isWeekend ? "weekend" : ""
      } ${isToday ? "today" : ""} ${selected ? "selected" : ""} ${
        isOver ? "drop-over" : ""
      }`}
      onClick={onSelectDay}
    >
      <div className="cal-cell-head">
        <span className={`cal-day-num ${isToday ? "today" : ""}`}>
          {cell.day}
        </span>
        {badge ? (
          <span className={`cal-cn-badge ${badge}`}>
            {badge === "holiday"
              ? t("calendar.holidayBadge")
              : t("calendar.makeupBadge")}
          </span>
        ) : null}
        {subLabel ? (
          <span className={`cal-lunar-label ${subLabel.kind}`}>
            {subLabel.text}
          </span>
        ) : null}
      </div>

      <div
        className="cal-cell-items"
        style={spanTopReserve > 0 ? { paddingTop: `${spanTopReserve}px` } : undefined}
      >
        {shown.map((task, idx) => {
          const isLastWithMore = overflow > 0 && idx === shown.length - 1;
          const pill = (
            <CalendarTaskPill
              key={task.id}
              task={task}
              today={today}
              listAccent={listColorMap.get(task.listId)}
              selected={selectedTaskId === task.id}
              onSelect={() => onSelectTask(task.id)}
              onToggleComplete={() => onToggleComplete(task.id)}
              onContextMenu={(ev) => onContextMenuTask(task, ev)}
            />
          );
          if (!isLastWithMore) return pill;
          return (
            <div key={task.id} className="cal-pill-last-row">
              {pill}
              <button
                type="button"
                className="cal-more-chip"
                title={t("calendar.moreCount", { count: overflow })}
                aria-label={t("calendar.moreCount", { count: overflow })}
                onClick={(e) => {
                  e.stopPropagation();
                  onExpandDay();
                }}
              >
                +{overflow}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DesktopAgendaSection({
  section,
  today,
  isZh,
  locale,
  listNames,
  listColorMap,
  selectedTaskId,
  onSelectDate,
  onSelectTask,
  onToggleComplete,
  onToggleStar,
  onContextMenuTask,
}: {
  section: CalendarAgendaSection;
  today: string;
  isZh: boolean;
  locale: "zh-CN" | "en";
  listNames: Map<string, string>;
  listColorMap: Map<string, string>;
  selectedTaskId: string | null;
  onSelectDate: (iso: string) => void;
  onSelectTask: (taskId: string) => void;
  onToggleComplete: (taskId: string) => void;
  onToggleStar: (taskId: string) => void;
  onContextMenuTask: (task: Task, event: ReactMouseEvent<HTMLElement>) => void;
}) {
  const { t } = useI18n();
  const dateObj = isoToDate(section.date);
  const todayYear = isoToDate(today).getFullYear();
  const baseDateText = formatShortMonthDayWeekday(dateObj.getTime(), locale);
  const fullDateText =
    dateObj.getFullYear() !== todayYear
      ? isZh
        ? `${dateObj.getFullYear()}年${baseDateText}`
        : `${baseDateText}, ${dateObj.getFullYear()}`
      : baseDateText;
  const prefix = section.isToday
    ? t("calendar.today")
    : section.isTomorrow
      ? t("date.tomorrow")
      : null;
  const cnBadge = isZh ? getChineseDayBadge(section.date) : null;
  const cnSub = isZh ? getChineseDaySubLabel(section.date) : null;

  return (
    <section
      className={`cal-agenda-group ${section.isToday ? "today" : ""} ${
        section.isPast ? "past" : ""
      }`}
    >
      <div
        className="cal-agenda-date-head"
        onClick={() => onSelectDate(section.date)}
      >
        {prefix ? (
          <span
            className={`cal-agenda-day-pill ${section.isToday ? "today" : ""}`}
          >
            {prefix}
          </span>
        ) : null}
        <span className="cal-agenda-date-label">{fullDateText}</span>
        {cnSub ? (
          <span
            className={`cal-agenda-lunar ${cnSub.kind === "festival" ? "festival" : ""}`}
          >
            {cnSub.text}
          </span>
        ) : null}
        {cnBadge ? (
          <span
            className={`cal-cn-badge ${cnBadge === "holiday" ? "holiday" : "makeup"}`}
          >
            {t(
              cnBadge === "holiday"
                ? "calendar.holidayBadge"
                : "calendar.makeupBadge",
            )}
          </span>
        ) : null}
        <span className="cal-agenda-date-count">{section.tasks.length}</span>
      </div>

      <div className="cal-agenda-rows">
        {section.tasks.map((task) => {
          const isEvent = isEventTask(task);
          const allDay = isTaskAllDay(task);
          const overdue =
            !isEvent && !task.completed && isTaskOverdueOnDate(task, today);
          const spanProgress =
            isEvent || !task.completed
              ? formatSpanProgressLabel(task, today, locale)
              : null;
          const scheduleLabel = formatTaskScheduleLabel(task, locale);
          const listName = listNames.get(task.listId);
          const listAccent = listColorMap.get(task.listId);
          const tb = !isEvent ? sanitizeTaskTimeblock(task.timeblock) : undefined;
          const timeSlot = isEvent
            ? allDay
              ? t("calendar.allDay")
              : task.startTime && task.dueTime
                ? `${task.startTime}–${task.dueTime}`
                : task.startTime ?? task.dueTime ?? t("calendar.allDay")
            : tb
              ? `${tb.startTime}–${tb.endTime}`
              : task.dueTime ?? t("task.kind.todo");
          const reminderCount = resolveTaskReminderTimestamps(task).length;
          const attachments = (task.attachments ?? []).filter(
            (a) => !a.deletedAt,
          ).length;
          const hasNotes = Boolean(task.notes && task.notes.trim().length > 0);

          return (
            <div
              key={task.id}
              className={`cal-agenda-row ${isEvent ? "is-event" : "is-todo"} ${
                !isEvent && task.completed ? "done" : ""
              } ${overdue ? "overdue" : ""} ${
                selectedTaskId === task.id ? "selected" : ""
              }`}
              onClick={() => {
                onSelectDate(section.date);
                onSelectTask(task.id);
              }}
              onContextMenu={(ev) => onContextMenuTask(task, ev)}
            >
              {isEvent ? (
                <span
                  className="cal-agenda-accent-bar"
                  style={
                    listAccent ? { backgroundColor: listAccent } : undefined
                  }
                  aria-hidden="true"
                />
              ) : (
                <button
                  type="button"
                  className={`cal-pill-check ${task.completed ? "checked" : ""}`}
                  aria-label={
                    task.completed ? t("task.uncomplete") : t("task.complete")
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleComplete(task.id);
                  }}
                >
                  {task.completed ? (
                    <CheckSmallIcon size={10} strokeWidth={3} />
                  ) : null}
                </button>
              )}

              <div className="cal-agenda-time-col">{timeSlot}</div>

              <div className="cal-agenda-body">
                <div className="cal-agenda-title">{task.title}</div>
                <div className="cal-agenda-meta">
                  {listName ? (
                    <span className="cal-agenda-list" title={listName}>
                      {listName}
                    </span>
                  ) : null}
                  {scheduleLabel ? (
                    <span className="cal-agenda-chip">
                      <span>{scheduleLabel}</span>
                      {task.recurrence && !isEvent ? (
                        <RepeatIcon size={12} className="cal-agenda-meta-icon" />
                      ) : null}
                    </span>
                  ) : task.recurrence && !isEvent ? (
                    <span className="cal-agenda-chip">
                      <RepeatIcon size={12} className="cal-agenda-meta-icon" />
                    </span>
                  ) : null}
                  {spanProgress ? (
                    <span className="cal-agenda-chip">
                      <HourglassIcon size={12} className="cal-agenda-meta-icon" />
                      <span>{spanProgress}</span>
                    </span>
                  ) : null}
                  {reminderCount > 0 ? (
                    <span className="cal-agenda-chip">
                      <BellIcon size={12} className="cal-agenda-meta-icon" />
                      {reminderCount > 1 ? <span>{reminderCount}</span> : null}
                    </span>
                  ) : null}
                  {attachments > 0 ? (
                    <span className="cal-agenda-chip">
                      <AttachIcon size={12} className="cal-agenda-meta-icon" />
                      {attachments > 1 ? <span>{attachments}</span> : null}
                    </span>
                  ) : null}
                  {hasNotes ? (
                    <span className="cal-agenda-chip">
                      <NoteIcon size={12} className="cal-agenda-meta-icon" />
                    </span>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                className={`icon-btn row-star ${task.importance === "high" ? "on" : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStar(task.id);
                }}
                aria-label={
                  task.importance === "high"
                    ? t("task.unmarkImportant")
                    : t("task.markImportant")
                }
              >
                {task.importance === "high" ? (
                  <StarFilledIcon size={16} />
                ) : (
                  <StarOutlineIcon size={16} strokeWidth={1.5} />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
