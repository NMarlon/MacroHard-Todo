import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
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
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  activeTasks,
  addDaysISO,
  addMinutesToDateTime,
  buildCalendarAgendaSections,
  buildDayTimeBlocks,
  buildWeekSpanLanes,
  calendarMonthGrid,
  calendarWeekDays,
  partitionWeekCalendarTasks,
  dateToISO,
  diffDateTimeMinutes,
  formatCalendarWeekRange,
  formatShortMonthDayWeekday,
  formatSpanProgressLabel,
  formatTaskScheduleLabel,
  formatYearMonth,
  getChineseDayBadge,
  getChineseDaySubLabel,
  getTaskSpanDays,
  groupTasksByCalendarDate,
  isEventTask,
  isSpanTask,
  isTaskAllDay,
  isRecurringOverdueOnDate,
  isTaskOverdueOnDate,
  isoToDate,
  minutesToHHmm,
  normalizeTaskSchedule,
  resolveTaskReminderTimestamps,
  resolveWeekStartsOn,
  taskCalendarDate,
  taskToScheduleFields,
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
  FilterIcon,
  HourglassIcon,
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
const HOURS = Array.from({ length: 24 }, (_, i) => i);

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

  const today = todayISO();
  const isZh = locale === "zh-CN";
  const [mode, setMode] = useState<CalendarMode>("month");
  const [cursorISO, setCursorISO] = useState<string>(today);
  const [showTodos, setShowTodos] = useState(false);
  const [showCompleted, setShowCompleted] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [draggingTask, setDraggingTask] = useState<Task | null>(null);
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
      if (!showTodos && !isEventTask(item)) return false;
      if (!showCompleted && !isEventTask(item) && item.completed) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.notes?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [db, showTodos, showCompleted, query]);

  const tasksByDate = useMemo(() => {
    const grouped = groupTasksByCalendarDate(db, {
      includeCompleted: showCompleted,
      includeTodos: showTodos,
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
  }, [db, showTodos, showCompleted, query]);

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

  const handleDragStart = (event: DragStartEvent) => {
    const task = event.active.data.current?.task as Task | undefined;
    if (task) setDraggingTask(task);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingTask(null);
    const overId = event.over ? String(event.over.id) : "";
    const task = event.active.data.current?.task as Task | undefined;
    if (!task) return;

    if (overId.startsWith("day:")) {
      const targetISO = overId.slice(4);
      if (taskCalendarDate(task) === targetISO) return;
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

    if (overId.startsWith("hour:")) {
      const [, targetISO, hourStr] = overId.split(":");
      const targetHour = Number(hourStr);
      if (!targetISO || !Number.isFinite(targetHour)) return;
      const newStartTime = minutesToHHmm(targetHour * 60);
      const base = taskToScheduleFields(task);
      if (isSpanTask(task)) {
        const prevDuration =
          task.startDate && task.dueDate && task.startTime && task.dueTime
            ? Math.max(
                30,
                diffDateTimeMinutes(
                  task.startDate,
                  task.startTime,
                  task.dueDate,
                  task.dueTime,
                ),
              )
            : 60;
        const end = addMinutesToDateTime(targetISO, newStartTime, prevDuration);
        const next = normalizeTaskSchedule({
          ...base,
          startDate: targetISO,
          startTime: newStartTime,
          dueDate: end.iso,
          dueTime: end.time,
          isAllDay: false,
        });
        updateTask(task.id, next);
      } else {
        const next = normalizeTaskSchedule({
          ...base,
          dueDate: targetISO,
          dueTime: newStartTime,
          isAllDay: false,
        });
        updateTask(task.id, next);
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
          <div className="cal-filter-wrap" ref={filterRef}>
            <button
              type="button"
              className={`cal-tool-btn cal-filter-btn ${showTodos ? "active" : ""} ${filterOpen ? "open" : ""}`}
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
        onDragEnd={handleDragEnd}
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
                    return (
                      <div
                        key={cell.iso}
                        className={`cal-week-day-track ${isWeekend ? "weekend" : ""} ${
                          selectedDate === cell.iso ? "selected" : ""
                        }`}
                        onClick={() => onSelectDate(cell.iso)}
                      >
                        {HOURS.map((h) => (
                          <WeekHourDropSlot
                            key={h}
                            iso={cell.iso}
                            hour={h}
                          />
                        ))}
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
                            selected={selectedTaskId === block.task.id}
                            onSelect={() => onSelectTask(block.task.id)}
                            onToggleComplete={() => toggleComplete(block.task.id)}
                            onContextMenu={(ev) => onContextMenuTask(block.task, ev)}
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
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
  selected,
  onSelect,
  onToggleComplete,
  onContextMenu,
}: {
  segment: CalendarSpanSegment;
  today: string;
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
      }}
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

function WeekHourDropSlot({ iso, hour }: { iso: string; hour: number }) {
  const { isOver, setNodeRef } = useDroppable({
    id: `hour:${iso}:${hour}`,
    data: { iso, hour },
  });
  return (
    <div
      ref={setNodeRef}
      className={`cal-week-hour-slot ${isOver ? "drop-over" : ""}`}
      style={{ height: `${HOUR_HEIGHT}px` }}
    />
  );
}

function CalendarTimeBlockCard({
  block,
  today,
  listName,
  selected,
  onSelect,
  onToggleComplete,
  onContextMenu,
}: {
  block: CalendarTimeBlock;
  today: string;
  listName?: string;
  selected: boolean;
  onSelect: () => void;
  onToggleComplete: () => void;
  onContextMenu: (event: ReactMouseEvent<HTMLElement>) => void;
}) {
  const { t } = useI18n();
  const { task } = block;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `block:${task.id}:${block.startMinutes}`,
    data: { task },
  });
  const overdue = !task.completed && isTaskOverdueOnDate(task, today);
  const recurringOverdue = isRecurringOverdueOnDate(task, today);
  const isEvent = isEventTask(task);
  const eventPast = isEvent && Boolean(task.dueDate && task.dueDate < today);
  const top = (block.startMinutes / 60) * HOUR_HEIGHT;
  const height = Math.max(22, ((block.endMinutes - block.startMinutes) / 60) * HOUR_HEIGHT);
  const widthPct = 100 / block.totalColumns;
  const leftPct = block.column * widthPct;
  const timeRange =
    task.startTime && task.dueTime
      ? `${task.startTime}–${task.dueTime}`
      : (task.startTime ?? task.dueTime ?? "");

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`cal-time-block ${selected ? "selected" : ""} ${
        !isEvent && task.completed ? "done" : ""
      } ${overdue ? "overdue" : ""} ${
        recurringOverdue ? "recurring-overdue" : ""
      } ${isEvent ? "event" : ""} ${eventPast ? "event-past" : ""} ${
        isDragging ? "dragging" : ""
      }`}
      style={{
        top: `${top}px`,
        height: `${height}px`,
        left: `calc(${leftPct}% + 2px)`,
        width: `calc(${widthPct}% - 4px)`,
      }}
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
      </div>
      {height >= 36 ? (
        <div className="cal-time-block-meta">
          <span>{timeRange}</span>
          {listName ? <span> · {listName}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

function CalendarTaskPill({
  task,
  today,
  selected,
  listName,
  showListName,
  onSelect,
  onToggleComplete,
  onContextMenu,
}: {
  task: Task;
  today: string;
  selected: boolean;
  listName?: string;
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
  const eventPast = isEvent && Boolean(task.dueDate && task.dueDate < today);
  const timeText = isTaskAllDay(task)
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
      } ${overdue ? "overdue" : ""} ${
        recurringOverdue ? "recurring-overdue" : ""
      } ${isEvent ? "event" : ""} ${eventPast ? "event-past" : ""} ${
        !isEvent && task.importance === "high" ? "important" : ""
      } ${isDragging ? "dragging" : ""}`}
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
          const timeSlot = isEvent
            ? allDay
              ? t("calendar.allDay")
              : task.startTime && task.dueTime
                ? `${task.startTime}–${task.dueTime}`
                : task.startTime ?? task.dueTime ?? t("calendar.allDay")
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
                <span className="cal-agenda-accent-bar" aria-hidden="true" />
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
