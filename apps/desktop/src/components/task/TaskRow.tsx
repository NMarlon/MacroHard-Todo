import {
  Fragment,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import type { MessageKey, SearchMatchField, SearchMatchSnippet, Task } from "@macrohard-todo/core";
import {
  dateToISO,
  dueDateLabel,
  formatSpanProgressLabel,
  formatTaskScheduleLabel,
  isEventTask,
  isTaskActiveOnDate,
  isTaskOverdueOnDate,
  primaryReminderAt,
  resolveTaskReminderTimestamps,
  splitHighlightSegments,
  stepProgress,
  todayISO,
  tomorrowISO,
} from "@macrohard-todo/core";
import { useI18n } from "../../hooks/useI18n";
import {
  AttachIcon,
  BellIcon,
  CalendarCheckIcon,
  CalendarIcon,
  CheckIcon,
  CheckSmallIcon,
  HourglassIcon,
  NoteIcon,
  RepeatIcon,
  StarFilledIcon,
  StarOutlineIcon,
  SunIcon,
  SunriseIcon,
} from "../ui/icons";

export interface TaskRowProps {
  task: Task;
  selected: boolean;
  listName?: string;
  hideMyDay?: boolean;
  highlightQuery?: string;
  matchSnippet?: SearchMatchSnippet | null;
  onSelect: () => void;
  onToggle: () => void;
  onToggleStar: () => void;
  onContextMenu?: (event: ReactMouseEvent<HTMLDivElement>) => void;
  setNodeRef?: (el: HTMLElement | null) => void;
  style?: CSSProperties;
  isDragging?: boolean;
  dragHandleProps?: Record<string, unknown>;
  rowDragProps?: Record<string, unknown>;
}

const SNIPPET_LABEL_KEY: Record<SearchMatchField, MessageKey> = {
  title: "common.search",
  note: "search.matchNote",
  step: "search.matchStep",
  tag: "search.matchTag",
  attachment: "search.matchAttachment",
  list: "search.matchList",
};

function renderHighlighted(text: string, query?: string): ReactNode {
  if (!query?.trim()) return text;
  const segments = splitHighlightSegments(text, query);
  if (segments.length === 1 && !segments[0].match) return text;
  return segments.map((seg, idx) =>
    seg.match ? (
      <mark key={idx} className="search-mark">
        {seg.text}
      </mark>
    ) : (
      <Fragment key={idx}>{seg.text}</Fragment>
    ),
  );
}

export function TaskRow({
  task,
  selected,
  listName,
  hideMyDay,
  highlightQuery,
  matchSnippet,
  onSelect,
  onToggle,
  onToggleStar,
  onContextMenu,
  setNodeRef,
  style,
  isDragging,
  dragHandleProps,
  rowDragProps,
}: TaskRowProps) {
  const { locale, t } = useI18n();
  const today = todayISO();
  const tomorrow = tomorrowISO(today);
  const { done, total } = stepProgress(task);
  const isEvent = isEventTask(task);
  const eventEnd = task.dueDate ?? task.startDate;
  const isPastEvent = isEvent && Boolean(eventEnd && eventEnd < today);
  const overdue = !task.completed && isTaskOverdueOnDate(task, today);
  const dueToday =
    !isEvent && !task.completed && !overdue && isTaskActiveOnDate(task, today);
  const scheduleLabel = formatTaskScheduleLabel(task, locale, today);
  const spanProgress =
    isEvent || !task.completed
      ? formatSpanProgressLabel(task, today, locale)
      : null;
  const overdueRecurring = overdue && Boolean(task.recurrence);
  const attachments = (task.attachments ?? []).filter((a) => !a.deletedAt).length;
  const reminderTimestamps = resolveTaskReminderTimestamps(task);
  const reminderCount = reminderTimestamps.length;
  const primaryReminderTs =
    reminderCount > 0 ? (primaryReminderAt(task) ?? reminderTimestamps[0]) : undefined;
  const hasNotes = Boolean(task.notes?.trim());

  const meta: { key: string; node: ReactNode }[] = [];
  if (!hideMyDay && task.myDay === today) {
    meta.push({
      key: "myday",
      node: (
        <span className="meta" title={t("view.myday")}>
          <SunIcon strokeWidth={1.6} />
          {t("view.myday")}
        </span>
      ),
    });
  } else if (!hideMyDay && task.myDay === tomorrow) {
    meta.push({
      key: "tomorrow",
      node: (
        <span className="meta" title={t("view.tomorrow")}>
          <SunriseIcon strokeWidth={1.6} />
          {t("view.tomorrow")}
        </span>
      ),
    });
  }
  if (listName) {
    meta.push({
      key: "list",
      node: (
        <span className="meta meta-list" title={listName}>
          {listName}
        </span>
      ),
    });
  }
  if (!isEvent && total > 0) {
    meta.push({
      key: "steps",
      node: (
        <span className="meta" title={t("task.stepProgress", { done, total })}>
          {done === total ? <CheckSmallIcon strokeWidth={2.4} /> : null}
          <span>
            {done}/{total}
          </span>
        </span>
      ),
    });
  }
  if (scheduleLabel) {
    meta.push({
      key: "due",
      node: (
        <span
          className={`meta ${overdue ? "overdue" : dueToday ? "due-today" : ""}`}
        >
          <CalendarIcon strokeWidth={1.6} />
          <span>{scheduleLabel}</span>
          {task.recurrence && !isEvent ? (
            <RepeatIcon
              className="meta-repeat"
              strokeWidth={1.6}
              aria-label={t("task.repeating")}
            />
          ) : null}
        </span>
      ),
    });
  } else if (task.recurrence && !isEvent) {
    meta.push({
      key: "rep",
      node: (
        <span className="meta" title={t("task.repeating")}>
          <RepeatIcon strokeWidth={1.6} />
        </span>
      ),
    });
  }
  if (spanProgress) {
    meta.push({
      key: "spanProgress",
      node: (
        <span className="meta">
          <HourglassIcon strokeWidth={1.6} />
          <span>{spanProgress}</span>
        </span>
      ),
    });
  }
  if (reminderCount > 0) {
    const reminderDate =
      !scheduleLabel && primaryReminderTs != null
        ? dueDateLabel(dateToISO(new Date(primaryReminderTs)), locale)
        : null;
    meta.push({
      key: "reminder",
      node: (
        <span
          className="meta"
          title={
            primaryReminderTs != null
              ? `${t("date.reminder")}: ${dueDateLabel(dateToISO(new Date(primaryReminderTs)), locale)}`
              : t("date.reminder")
          }
        >
          <BellIcon strokeWidth={1.6} />
          {reminderDate ? (
            <span>{reminderDate}</span>
          ) : reminderCount > 1 ? (
            <span>{reminderCount}</span>
          ) : null}
        </span>
      ),
    });
  }
  if (attachments > 0) {
    meta.push({
      key: "att",
      node: (
        <span className="meta" title={t("task.attachmentsTooltip", { count: attachments })}>
          <AttachIcon strokeWidth={1.6} />
          {attachments > 1 ? attachments : null}
        </span>
      ),
    });
  }
  if (hasNotes) {
    const notesOnly = meta.length === 0;
    meta.push({
      key: "notes",
      node: (
        <span className="meta" title={t("task.hasNotes")}>
          <NoteIcon strokeWidth={1.6} />
          {notesOnly ? t("task.notes") : null}
        </span>
      ),
    });
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(rowDragProps ?? {})}
      className={`task-row ${selected ? "selected" : ""} ${
        isDragging ? "dragging" : ""
      } ${rowDragProps ? "planner-draggable" : ""} ${
        overdueRecurring ? "overdue-recurring" : ""
      }`}
      onClick={onSelect}
      onContextMenu={onContextMenu}
    >
      <div
        className="drag-handle"
        title={t("task.dragReorder")}
        {...(dragHandleProps ?? {})}
        onClick={(e) => e.stopPropagation()}
      >
        <span style={{ letterSpacing: -3, fontSize: 13 }}>⋮⋮</span>
      </div>
      {isEvent ? (
        <span className="task-event-icon" aria-hidden>
          {isPastEvent ? (
            <CalendarCheckIcon strokeWidth={1.6} />
          ) : (
            <CalendarIcon strokeWidth={1.6} />
          )}
        </span>
      ) : (
        <button
          className={`checkbox ${task.completed ? "checked" : ""}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          aria-label={task.completed ? t("task.uncomplete") : t("task.complete")}
        >
          <CheckIcon />
        </button>
      )}
      <div className="task-main">
        <div
          className={`task-title ${
            (!isEvent && task.completed) || isPastEvent ? "completed" : ""
          }`}
        >
          {renderHighlighted(task.title, highlightQuery)}
        </div>
        {meta.length > 0 ? (
          <div className="task-meta">
            {meta.map((item) => (
              <Fragment key={item.key}>{item.node}</Fragment>
            ))}
          </div>
        ) : null}
        {matchSnippet ? (
          <div className="task-match-snippet">
            <span className="task-match-label">
              {t(SNIPPET_LABEL_KEY[matchSnippet.field])}
            </span>
            <span className="task-match-text">
              {renderHighlighted(matchSnippet.text, highlightQuery)}
            </span>
          </div>
        ) : null}
      </div>
      <button
        className={`icon-btn row-star ${task.importance === "high" ? "on" : ""}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onToggleStar();
        }}
        aria-label={task.importance === "high" ? t("task.unmarkImportant") : t("task.markImportant")}
      >
        {task.importance === "high" ? (
          <StarFilledIcon size={18} />
        ) : (
          <StarOutlineIcon size={18} strokeWidth={1.5} />
        )}
      </button>
    </div>
  );
}
