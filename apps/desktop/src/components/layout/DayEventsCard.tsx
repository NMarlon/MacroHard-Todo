import type { MouseEvent as ReactMouseEvent } from "react";
import {
  formatSpanProgressLabel,
  isTaskAllDay,
  type Task,
} from "@macrohard-todo/core";
import { useI18n } from "../../hooks/useI18n";
import {
  CalendarDaysIcon,
  ChevronDownIcon,
  ChevronRightIcon,
} from "../ui/icons";

export interface DayEventsCardProps {
  title: string;
  events: Task[];
  anchorDate: string;
  collapsed: boolean;
  selectedTaskId: string | null;
  onToggleCollapse: () => void;
  onSelect: (task: Task) => void;
  onContextMenu: (
    task: Task,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void;
}

function sortEventsChronologically(events: Task[]): Task[] {
  return [...events].sort((a, b) => {
    const aAll = isTaskAllDay(a) ? 0 : 1;
    const bAll = isTaskAllDay(b) ? 0 : 1;
    if (aAll !== bAll) return aAll - bAll;
    const aTime = a.startTime ?? a.dueTime ?? "";
    const bTime = b.startTime ?? b.dueTime ?? "";
    if (aTime !== bTime) return aTime.localeCompare(bTime);
    return a.order - b.order;
  });
}

export function DayEventsCard({
  title,
  events,
  anchorDate,
  collapsed,
  selectedTaskId,
  onToggleCollapse,
  onSelect,
  onContextMenu,
}: DayEventsCardProps) {
  const { locale, t } = useI18n();
  const sorted = sortEventsChronologically(events);
  const hasTimed = sorted.some((item) => !isTaskAllDay(item));

  return (
    <section
      className={`day-events-card${hasTimed ? "" : " all-day-only"}`}
      aria-label={title}
    >
      <button
        type="button"
        className="day-events-header"
        aria-expanded={!collapsed}
        onClick={onToggleCollapse}
      >
        <span className="day-events-header-left">
          <CalendarDaysIcon size={13} />
          <span className="day-events-header-title">{title}</span>
          <span className="day-events-header-count">· {sorted.length}</span>
        </span>
        <span className="day-events-header-chevron">
          {collapsed ? (
            <ChevronRightIcon size={14} />
          ) : (
            <ChevronDownIcon size={14} />
          )}
        </span>
      </button>

      {!collapsed ? (
        <div className="day-events-list">
          {sorted.map((task) => {
            const allDay = isTaskAllDay(task);
            const timeText = allDay
              ? t("calendar.allDay")
              : task.startTime && task.dueTime
                ? `${task.startTime}–${task.dueTime}`
                : (task.startTime ?? task.dueTime ?? t("calendar.allDay"));
            const spanProgress = formatSpanProgressLabel(
              task,
              anchorDate,
              locale,
            );
            const selected = task.id === selectedTaskId;
            return (
              <button
                key={task.id}
                type="button"
                className={`day-events-row${selected ? " selected" : ""}`}
                onClick={() => onSelect(task)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onContextMenu(task, event);
                }}
              >
                <span className="day-events-time">{timeText}</span>
                <span className="day-events-title">{task.title}</span>
                {spanProgress ? (
                  <span className="day-events-meta">{spanProgress}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
