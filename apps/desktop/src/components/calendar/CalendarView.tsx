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
  addDaysISO,
  calendarMonthGrid,
  calendarWeekDays,
  dateToISO,
  formatYearMonth,
  getChineseDayBadge,
  getChineseDaySubLabel,
  groupTasksByCalendarDate,
  isoToDate,
  plannedRangeTitle,
  resolveWeekStartsOn,
  taskCalendarDate,
  todayISO,
  type CalendarDayCell,
  type ChineseDaySubLabel,
  type MessageKey,
  type Task,
} from "@macrohard-todo/core";
import { useI18n } from "../../hooks/useI18n";
import { useStore } from "../../store/useStore";
import {
  CheckSmallIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  StarFilledIcon,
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

type CalendarMode = "month" | "week";

interface CalendarViewProps {
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  onSelectTask: (taskId: string) => void;
  onContextMenuTask: (task: Task, event: ReactMouseEvent<HTMLElement>) => void;
  listNames: Map<string, string>;
}

const MONTH_MAX_PILLS = 4;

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
  const updateTask = useStore((s) => s.updateTask);

  const today = todayISO();
  const isZh = locale === "zh-CN";
  const [mode, setMode] = useState<CalendarMode>("month");
  const [cursorISO, setCursorISO] = useState<string>(today);
  const [showCompleted, setShowCompleted] = useState(true);
  const [draggingTask, setDraggingTask] = useState<Task | null>(null);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => isoToDate(today).getFullYear());
  const monthPickerRef = useRef<HTMLDivElement>(null);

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

  const weekStartsOn = useMemo(
    () => resolveWeekStartsOn(db.settings.weekStartsOn),
    [db.settings.weekStartsOn],
  );

  const weekdayLabels = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        t(`weekday.full.${(weekStartsOn + i) % 7}` as MessageKey),
      ),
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

  const weekCells = useMemo(
    () => calendarWeekDays(cursorISO, weekStartsOn),
    [cursorISO, weekStartsOn],
  );

  const tasksByDate = useMemo(() => {
    const grouped = groupTasksByCalendarDate(db, {
      includeCompleted: showCompleted,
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
  }, [db, showCompleted, query]);

  const periodTitle = useMemo(() => {
    if (mode === "month") {
      return formatYearMonth(
        cursorDate.getFullYear(),
        cursorDate.getMonth(),
        locale,
      );
    }
    const first = isoToDate(weekCells[0].iso);
    const last = isoToDate(weekCells[6].iso);
    return plannedRangeTitle(first, last, locale);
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
      setCursorISO(addDaysISO(cursorISO, delta * 7));
    }
  };

  const jumpToday = () => {
    setCursorISO(today);
    onSelectDate(today);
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
    if (!overId.startsWith("day:")) return;
    const targetISO = overId.slice(4);
    const task = event.active.data.current?.task as Task | undefined;
    if (!task) return;
    if (taskCalendarDate(task) === targetISO) return;
    updateTask(task.id, { dueDate: targetISO });
    onSelectDate(targetISO);
  };

  return (
    <div className="calendar-root">
      <div className="calendar-toolbar">
        <div className="calendar-nav">
          <button
            type="button"
            className="cal-tool-btn"
            aria-label={t("calendar.prev")}
            onClick={() => stepPeriod(-1)}
          >
            <ChevronLeftIcon size={16} />
          </button>
          <button
            type="button"
            className="cal-tool-btn cal-today-btn"
            onClick={jumpToday}
          >
            {t("calendar.today")}
          </button>
          <button
            type="button"
            className="cal-tool-btn"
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
        </div>

        <div className="calendar-controls">
          <button
            type="button"
            className={`cal-tool-btn ${showCompleted ? "active" : ""}`}
            aria-pressed={showCompleted}
            onClick={() => setShowCompleted((v) => !v)}
          >
            {t("calendar.showCompleted")}
          </button>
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
          </div>
        </div>
      </div>

      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        {mode === "month" ? (
          <div className="cal-month-wrap">
            <div className="cal-weekday-row">
              {weekdayLabels.map((label) => (
                <div key={label} className="cal-weekday-head">
                  {label}
                </div>
              ))}
            </div>
            <div
              className="cal-month-grid"
              style={{
                gridTemplateRows: `repeat(${monthCells.length / 7}, minmax(98px, 1fr))`,
              }}
            >
              {monthCells.map((cell) => {
                const items = tasksByDate.get(cell.iso) ?? [];
                const badge = isZh ? getChineseDayBadge(cell.iso) : null;
                const subLabel = isZh ? getChineseDaySubLabel(cell.iso) : null;
                return (
                  <CalendarDayCellBox
                    key={cell.iso}
                    cell={cell}
                    today={today}
                    selected={selectedDate === cell.iso}
                    badge={badge}
                    subLabel={subLabel}
                    items={items}
                    maxVisible={MONTH_MAX_PILLS}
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
          </div>
        ) : (
          <div className="cal-week-grid">
            {weekCells.map((cell, idx) => {
              const items = tasksByDate.get(cell.iso) ?? [];
              const badge = isZh ? getChineseDayBadge(cell.iso) : null;
              const subLabel = isZh ? getChineseDaySubLabel(cell.iso) : null;
              return (
                <CalendarWeekColumn
                  key={cell.iso}
                  cell={cell}
                  weekdayLabel={weekdayLabels[idx]}
                  today={today}
                  selected={selectedDate === cell.iso}
                  badge={badge}
                  subLabel={subLabel}
                  items={items}
                  listNames={listNames}
                  selectedTaskId={selectedTaskId}
                  onSelectDay={() => onSelectDate(cell.iso)}
                  onSelectTask={onSelectTask}
                  onToggleComplete={toggleComplete}
                  onContextMenuTask={onContextMenuTask}
                />
              );
            })}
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
  const overdue = !task.completed && Boolean(task.dueDate && task.dueDate < today);

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`cal-pill ${selected ? "selected" : ""} ${
        task.completed ? "done" : ""
      } ${overdue ? "overdue" : ""} ${
        task.importance === "high" ? "important" : ""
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
      <div className="cal-pill-body">
        <span className="cal-pill-title">
          {task.dueTime ? (
            <span className="cal-pill-time">{task.dueTime}</span>
          ) : null}
          {task.title}
        </span>
        {showListName && listName ? (
          <span className="cal-pill-sub">{listName}</span>
        ) : null}
      </div>
      {task.importance === "high" && !task.completed ? (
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
  badge,
  subLabel,
  items,
  maxVisible,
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
  badge: "holiday" | "makeup" | null;
  subLabel: ChineseDaySubLabel | null;
  items: Task[];
  maxVisible: number;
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
  const shown = items.slice(0, maxVisible);
  const overflow = items.length - shown.length;

  return (
    <div
      ref={setNodeRef}
      className={`cal-cell ${cell.inMonth ? "" : "outside"} ${
        isToday ? "today" : ""
      } ${selected ? "selected" : ""} ${isOver ? "drop-over" : ""}`}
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

      <div className="cal-cell-items">
        {shown.map((task) => (
          <CalendarTaskPill
            key={task.id}
            task={task}
            today={today}
            selected={selectedTaskId === task.id}
            onSelect={() => onSelectTask(task.id)}
            onToggleComplete={() => onToggleComplete(task.id)}
            onContextMenu={(ev) => onContextMenuTask(task, ev)}
          />
        ))}
        {overflow > 0 ? (
          <button
            type="button"
            className="cal-more-btn"
            onClick={(e) => {
              e.stopPropagation();
              onExpandDay();
            }}
          >
            {t("calendar.moreCount", { count: overflow })}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function CalendarWeekColumn({
  cell,
  weekdayLabel,
  today,
  selected,
  badge,
  subLabel,
  items,
  listNames,
  selectedTaskId,
  onSelectDay,
  onSelectTask,
  onToggleComplete,
  onContextMenuTask,
}: {
  cell: CalendarDayCell;
  weekdayLabel: string;
  today: string;
  selected: boolean;
  badge: "holiday" | "makeup" | null;
  subLabel: ChineseDaySubLabel | null;
  items: Task[];
  listNames: Map<string, string>;
  selectedTaskId: string | null;
  onSelectDay: () => void;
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

  return (
    <div
      ref={setNodeRef}
      className={`cal-week-col ${isToday ? "today" : ""} ${
        selected ? "selected" : ""
      } ${isOver ? "drop-over" : ""}`}
      onClick={onSelectDay}
    >
      <div className="cal-week-head">
        <div className="cal-week-head-left">
          <span className="cal-week-wd">{weekdayLabel}</span>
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
        </div>
        {subLabel ? (
          <span className={`cal-lunar-label ${subLabel.kind}`}>
            {subLabel.text}
          </span>
        ) : null}
      </div>

      <div className="cal-week-body">
        {items.map((task) => (
          <CalendarTaskPill
            key={task.id}
            task={task}
            today={today}
            selected={selectedTaskId === task.id}
            listName={listNames.get(task.listId)}
            showListName
            onSelect={() => onSelectTask(task.id)}
            onToggleComplete={() => onToggleComplete(task.id)}
            onContextMenu={(ev) => onContextMenuTask(task, ev)}
          />
        ))}
      </div>
    </div>
  );
}
