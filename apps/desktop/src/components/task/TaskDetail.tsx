import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { open } from "@tauri-apps/plugin-dialog";
import { api } from "../../adapter/api";
import { useI18n } from "../../hooks/useI18n";
import { useStore } from "../../store/useStore";
import {
  t as coreT,
  type Locale,
  type MessageKey,
  type RecurrenceRule,
  type Step,
  type Task,
} from "@macrohard-todo/core";
import { smartTheme, themeAccent } from "../../theme/themes";
import { DateTimePicker } from "../ui/DateTimePicker";
import { RepeatDialog } from "../dialogs/RepeatDialog";
import {
  dateToISO,
  dayLabel,
  daysBetweenISO,
  isOverdue,
  isTaskInMyDay,
  isTaskInTomorrow,
  myDayOptionsFromSettings,
  todayISO,
  tomorrowISO,
} from "@macrohard-todo/core";
import {
  describeRecurrence,
  nextOccurrenceOnOrAfter,
} from "@macrohard-todo/core";
import {
  AttachIcon,
  BellIcon,
  CalendarArrowUpIcon,
  CalendarCheckIcon,
  CalendarDaysIcon,
  CalendarIcon,
  CalendarRangeIcon,
  CheckIcon,
  CheckSmallIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ChevronsRightIcon,
  CircleIcon,
  ClockIcon,
  CloseIcon,
  CompletedIcon,
  ArrowRightIcon,
  GripVerticalIcon,
  MoreVerticalIcon,
  PlusIcon,
  RepeatIcon,
  SparklesIcon,
  StarFilledIcon,
  StarOutlineIcon,
  SunIcon,
  SunriseIcon,
  TrashIcon,
} from "../ui/icons";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function createdAtLabel(ts: number, locale: Locale): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return coreT("date.justNow", undefined, locale);
  if (diff < 3_600_000) {
    return coreT("date.minutesAgo", { n: Math.floor(diff / 60_000) }, locale);
  }
  const date = new Date(ts);
  const today = new Date();
  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(today) - startOfDay(date)) / 86400000);
  if (days === 0 && diff < 86_400_000) {
    return coreT("date.hoursAgo", { n: Math.floor(diff / 3_600_000) }, locale);
  }
  if (days === 1) return coreT("date.yesterday", undefined, locale);
  return date.toLocaleDateString(locale);
}

/** 日期的口语标签：今天 / 明天 / 昨天 / 11月29日, 周日 */

function tomorrowDate(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d;
}

function nextMondayDate(): Date {
  const d = new Date();
  const delta = ((8 - d.getDay()) % 7) || 7;
  d.setDate(d.getDate() + delta);
  return d;
}

function weekdayLabel(d: Date, locale: Locale): string {
  return coreT(`weekday.full.${d.getDay()}` as MessageKey, undefined, locale);
}

function timeLabel(hours: number, minutes = 0): string {
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function clockLabel(ts: number): string {
  const d = new Date(ts);
  return timeLabel(d.getHours(), d.getMinutes());
}

export function TaskDetail() {
  const { locale, t } = useI18n();
  const db = useStore((s) => s.db);
  const view = useStore((s) => s.view);
  const selectedId = useStore((s) => s.selectedTaskId);
  const selectTask = useStore((s) => s.selectTask);
  const updateTask = useStore((s) => s.updateTask);
  const toggleComplete = useStore((s) => s.toggleComplete);
  const deleteTask = useStore((s) => s.deleteTask);
  const confirmDelete = useStore((s) => s.confirmDelete);
  const addTask = useStore((s) => s.addTask);
  const toggleImportance = useStore((s) => s.toggleImportance);
  const setMyDay = useStore((s) => s.setMyDay);
  const addStep = useStore((s) => s.addStep);
  const updateStep = useStore((s) => s.updateStep);
  const toggleStep = useStore((s) => s.toggleStep);
  const deleteStep = useStore((s) => s.deleteStep);
  const reorderSteps = useStore((s) => s.reorderSteps);
  const addAttachment = useStore((s) => s.addAttachment);
  const removeAttachment = useStore((s) => s.removeAttachment);
  const ensureAttachment = useStore((s) => s.ensureAttachment);

  const task = db.tasks.find((t) => t.id === selectedId && !t.deletedAt);

  const [menu, setMenu] = useState<"due" | "reminder" | "repeat" | null>(null);
  const [picker, setPicker] = useState<"due" | "reminder" | null>(null);
  const [repeatDialogOpen, setRepeatDialogOpen] = useState(false);
  const [stepTitle, setStepTitle] = useState("");
  const [stepInputFocused, setStepInputFocused] = useState(false);
  const [stepMenu, setStepMenu] = useState<{
    stepId: string;
    x: number;
    y: number;
  } | null>(null);
  const [tagInput, setTagInput] = useState("");
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const stepInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const stepMenuRef = useRef<HTMLDivElement>(null);
  const stepSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  useEffect(() => {
    setMenu(null);
    setPicker(null);
    setRepeatDialogOpen(false);
    setStepTitle("");
    setStepInputFocused(false);
    setStepMenu(null);
    setTagInput("");
  }, [selectedId]);

  useEffect(() => {
    if (!stepMenu) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        stepMenuRef.current &&
        !stepMenuRef.current.contains(event.target as Node)
      ) {
        setStepMenu(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setStepMenu(null);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [stepMenu]);

  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target)) return;
      if ((target as HTMLElement).closest?.(".detail-row-wrap")) return;
      setMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menu]);

  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [task?.title, selectedId]);

  if (!task) return null;

  const viewTheme =
    view.type === "list"
      ? db.lists.find((l) => l.id === view.id && !l.deletedAt)?.theme
      : smartTheme(db, view.id);
  const accent = themeAccent(viewTheme);
  const accentStyle = accent
    ? ({
        "--theme-accent-light": accent.base,
        "--theme-accent-hover-light": accent.hover,
        "--theme-accent-dark": accent.darkBase,
        "--theme-accent-hover-dark": accent.darkHover,
      } as CSSProperties)
    : undefined;

  const steps = task.steps.filter((s) => !s.deletedAt).sort((a, b) => a.order - b.order);
  const attachments = (task.attachments ?? []).filter((a) => !a.deletedAt);
  const today = todayISO();
  const tomorrow = tomorrowISO(today);
  const manuallyInMyDay = task.myDay === today;
  const inMyDay = isTaskInMyDay(
    task,
    today,
    myDayOptionsFromSettings(db.settings),
  );
  const manuallyInTomorrow = task.myDay === tomorrow;
  const inTomorrow = isTaskInTomorrow(
    task,
    tomorrow,
    db.settings.showDueTodayInMyDay ?? true,
  );
  const reminderUpcoming = Boolean(
    task.reminderAt && task.reminderAt > Date.now(),
  );
  const stepEditing = stepInputFocused || stepTitle.length > 0;

  const setRecurrence = (rule: RecurrenceRule | undefined) => {
    updateTask(task.id, {
      recurrence: rule
        ? { ...rule, occurrenceIndex: rule.occurrenceIndex ?? 1 }
        : undefined,
      // 没有截止日期时设置重复：默认用今天作为锚点
      ...(rule && !task.dueDate ? { dueDate: todayISO() } : {}),
    });
  };

  /** 每月/每年把原始日号（和月份）记进规则，避免遇到短月后日期漂移 */
  const withRecurrenceAnchor = (rule: RecurrenceRule): RecurrenceRule => {
    if (rule.freq !== "monthly" && rule.freq !== "yearly") return rule;
    const base = task.dueDate
      ? new Date(`${task.dueDate}T00:00:00`)
      : new Date();
    return {
      ...rule,
      anchorDay: base.getDate(),
      anchorMonth: rule.freq === "yearly" ? base.getMonth() : undefined,
    };
  };

  const applyDue = (d: Date) => {
    updateTask(task.id, { dueDate: dateToISO(d), dueTime: undefined });
    setMenu(null);
  };

  const applyReminder = (d: Date) => {
    updateTask(task.id, { reminderAt: d.getTime() });
    setMenu(null);
  };

  const applyRepeat = (rule: RecurrenceRule) => {
    setRecurrence(withRecurrenceAnchor(rule));
    setMenu(null);
  };

  const overdueRecurring = Boolean(
    !task.completed &&
      task.recurrence &&
      task.dueDate &&
      task.dueDate < todayISO(),
  );

  const jumpToCurrent = () => {
    if (!task.recurrence || !task.dueDate) return;
    const next = nextOccurrenceOnOrAfter(
      task.dueDate,
      task.recurrence,
      todayISO(),
    );
    if (!next) return;
    const patch: Partial<Task> = {
      dueDate: next,
      occurrenceKey: `${task.seriesId ?? task.id}:${next}`,
    };
    if (task.reminderAt) {
      const reminder = new Date(task.reminderAt);
      const offset = daysBetweenISO(task.dueDate, dateToISO(reminder));
      const shifted = new Date(`${next}T00:00:00`);
      shifted.setDate(shifted.getDate() + offset);
      shifted.setHours(reminder.getHours(), reminder.getMinutes(), 0, 0);
      patch.reminderAt = shifted.getTime();
    }
    updateTask(task.id, patch);
  };

  const openPicker = (which: "due" | "reminder") => {
    setMenu(null);
    setPicker(which);
  };

  const addTag = () => {
    const trimmed = tagInput.trim();
    if (!trimmed) return;
    const tags = Array.from(new Set([...(task.tags ?? []), trimmed]));
    updateTask(task.id, { tags });
    setTagInput("");
  };

  return (
    <>
    <section className="detail-panel" style={accentStyle}>
      <div className="detail-topbar">
        <button
          type="button"
          className="icon-btn detail-close-btn"
          onClick={() => selectTask(null)}
          title={t("common.close")}
          aria-label={t("common.close")}
        >
          <CloseIcon size={16} strokeWidth={1.5} />
        </button>
      </div>
      <div className="detail-scroll">
        <div className="detail-card detail-title-card">
          <div className="detail-title-row">
            <button
              className={`detail-checkbox ${task.completed ? "checked" : ""}`}
              onClick={() => toggleComplete(task.id)}
              aria-label={task.completed ? t("task.uncomplete") : t("task.complete")}
            >
              <CheckIcon />
            </button>
            <textarea
              ref={titleRef}
              className={`detail-title ${task.completed ? "completed" : ""}`}
              rows={1}
              value={task.title}
              onChange={(e) => updateTask(task.id, { title: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
            />
            <button
              className={`icon-btn detail-star ${
                task.importance === "high" ? "on" : ""
              }`}
              onClick={() => toggleImportance(task.id)}
              title={task.importance === "high" ? t("task.unmarkImportant") : t("task.markImportant")}
              aria-label={task.importance === "high" ? t("task.unmarkImportant") : t("task.markImportant")}
            >
              {task.importance === "high" ? (
                <StarFilledIcon />
              ) : (
                <StarOutlineIcon />
              )}
            </button>
          </div>

          <div className="steps-list">
            <DndContext
              sensors={stepSensors}
              collisionDetection={closestCenter}
              onDragEnd={(event: DragEndEvent) => {
                const { active, over } = event;
                if (!over || active.id === over.id) return;
                const oldIndex = steps.findIndex((s) => s.id === active.id);
                const newIndex = steps.findIndex((s) => s.id === over.id);
                if (oldIndex < 0 || newIndex < 0) return;
                const nextIds = arrayMove(
                  steps.map((s) => s.id),
                  oldIndex,
                  newIndex,
                );
                reorderSteps(task.id, nextIds);
              }}
            >
              <SortableContext
                items={steps.map((s) => s.id)}
                strategy={verticalListSortingStrategy}
              >
                {steps.map((step) => (
                  <SortableStepRow
                    key={step.id}
                    step={step}
                    canReorder={steps.length > 1}
                    menuOpen={stepMenu?.stepId === step.id}
                    onToggle={() => toggleStep(task.id, step.id)}
                    onRename={(title) => updateStep(task.id, step.id, { title })}
                    onOpenMenu={(rect) =>
                      setStepMenu(
                        stepMenu?.stepId === step.id
                          ? null
                          : {
                              stepId: step.id,
                              x: Math.max(8, Math.min(rect.right - 204, window.innerWidth - 212)),
                              y: Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - 240)),
                            },
                      )
                    }
                  />
                ))}
              </SortableContext>
            </DndContext>
            {(() => {
              const addStepLabel = steps.length === 0 ? t("task.addStep") : t("task.nextStep");
              return (
                <div
                  className={`add-step-row ${stepEditing ? "editing" : ""}`}
                  onClick={() => stepInputRef.current?.focus()}
                >
                  {stepEditing ? (
                    <span className="step-check step-check-placeholder" aria-hidden />
                  ) : (
                    <PlusIcon size={16} strokeWidth={1.6} />
                  )}
                  <input
                    ref={stepInputRef}
                    value={stepTitle}
                    placeholder={stepInputFocused ? "" : addStepLabel}
                    title={addStepLabel}
                    aria-label={addStepLabel}
                    onFocus={() => setStepInputFocused(true)}
                    onBlur={() => setStepInputFocused(false)}
                    onChange={(e) => setStepTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addStep(task.id, stepTitle);
                        setStepTitle("");
                      } else if (e.key === "Escape") {
                        e.stopPropagation();
                        setStepTitle("");
                        e.currentTarget.blur();
                      }
                    }}
                  />
                </div>
              );
            })()}
          </div>
        </div>

        <div className="detail-block">
          <button
            className="detail-row"
            onClick={() => {
              if (!manuallyInMyDay) setMyDay(task.id, today);
              else setMyDay(task.id, null);
            }}
          >
            <span className={`row-icon ${inMyDay ? "accent" : ""}`}>
              <SunIcon />
            </span>
            <span className={`row-value ${inMyDay ? "accent" : "muted"}`}>
              {inMyDay ? t("task.addedToMyDay") : t("task.addToMyDay")}
            </span>
            {manuallyInMyDay ? (
              <span
                className="clear-btn"
                role="button"
                aria-label={t("task.removeFromMyDayShort")}
                onClick={(e) => {
                  e.stopPropagation();
                  setMyDay(task.id, null);
                }}
              >
                <CloseIcon />
              </span>
            ) : null}
          </button>
          <button
            className="detail-row"
            onClick={() => {
              if (!manuallyInTomorrow) setMyDay(task.id, tomorrow);
              else setMyDay(task.id, null);
            }}
          >
            <span className={`row-icon ${inTomorrow ? "accent" : ""}`}>
              <SunriseIcon />
            </span>
            <span className={`row-value ${inTomorrow ? "accent" : "muted"}`}>
              {inTomorrow ? t("task.addedToTomorrow") : t("task.addToTomorrow")}
            </span>
            {manuallyInTomorrow ? (
              <span
                className="clear-btn"
                role="button"
                aria-label={t("task.removeFromTomorrow")}
                onClick={(e) => {
                  e.stopPropagation();
                  setMyDay(task.id, null);
                }}
              >
                <CloseIcon />
              </span>
            ) : null}
          </button>
        </div>

        <div className="detail-block">
          <div className="detail-row-wrap">
            <button
              className="detail-row"
              onClick={() => {
                setMenu(menu === "reminder" ? null : "reminder");
              }}
            >
              <span
                className={`row-icon ${
                  task.reminderAt ? (reminderUpcoming ? "accent" : "past") : ""
                }`}
              >
                <BellIcon />
              </span>
              <span className={`row-value ${task.reminderAt ? "stacked" : "muted"}`}>
                {task.reminderAt ? (
                  <>
                    <span
                      className={`row-main ${
                        reminderUpcoming ? "accent" : "past"
                      }`}
                    >
                      {t("date.remindAt", { time: clockLabel(task.reminderAt) })}
                    </span>
                    <span className="row-sub">
                      {dayLabel(dateToISO(new Date(task.reminderAt)), locale)}
                    </span>
                  </>
                ) : (
                  t("date.remindMe")
                )}
              </span>
              {task.reminderAt ? (
                <span
                  className="clear-btn"
                  role="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateTask(task.id, { reminderAt: undefined });
                  }}
                >
                  <CloseIcon />
                </span>
              ) : null}
            </button>
            {menu === "reminder" ? (
              <div
                className="detail-menu"
                ref={menuRef}
                role="menu"
                aria-label={t("date.reminder")}
              >
                <button
                  role="menuitem"
                  onClick={() => {
                    const d = new Date();
                    d.setHours(19, 0, 0, 0);
                    applyReminder(d);
                  }}
                >
                  <span className="menu-icon"><ClockIcon /></span>
                  <span>{t("date.laterToday")}</span>
                  <span className="menu-value">{timeLabel(19)}</span>
                </button>
                <button
                  role="menuitem"
                  onClick={() => {
                    const d = tomorrowDate();
                    d.setHours(9, 0, 0, 0);
                    applyReminder(d);
                  }}
                >
                  <span className="menu-icon"><ArrowRightIcon /></span>
                  <span>{t("date.tomorrow")}</span>
                  <span className="menu-value">
                    {weekdayLabel(tomorrowDate(), locale)}, {timeLabel(9)}
                  </span>
                </button>
                <button
                  role="menuitem"
                  onClick={() => {
                    const d = nextMondayDate();
                    d.setHours(9, 0, 0, 0);
                    applyReminder(d);
                  }}
                >
                  <span className="menu-icon"><ChevronsRightIcon /></span>
                  <span>{t("date.nextWeek")}</span>
                  <span className="menu-value">
                    {t("weekday.full.1")}, {timeLabel(9)}
                  </span>
                </button>
                <button role="menuitem" onClick={() => openPicker("reminder")}>
                  <span className="menu-icon"><CalendarIcon /></span>
                  <span>{t("date.pickDateTime")}</span>
                </button>
              </div>
            ) : null}
            {picker === "reminder" ? (
              <DateTimePicker
                initialDate={
                  task.reminderAt
                    ? dateToISO(new Date(task.reminderAt))
                    : undefined
                }
                initialTime={
                  task.reminderAt ? clockLabel(task.reminderAt) : "09:00"
                }
                onCancel={() => setPicker(null)}
                onSave={(date, time) => {
                  updateTask(task.id, {
                    reminderAt: new Date(`${date}T${time}:00`).getTime(),
                  });
                  setPicker(null);
                }}
              />
            ) : null}
          </div>

          <div className="detail-row-wrap">
            <button
              className="detail-row"
              onClick={() => {
                setMenu(menu === "due" ? null : "due");
              }}
            >
              <span
                className={`row-icon ${
                  task.dueDate
                    ? isOverdue(task.dueDate, task.dueTime)
                      ? "danger"
                      : "accent"
                    : ""
                }`}
              >
                <CalendarIcon />
              </span>
              <span
                className={`row-value ${
                  task.dueDate
                    ? isOverdue(task.dueDate, task.dueTime)
                      ? "danger"
                      : "accent"
                    : "muted"
                }`}
              >
                {task.dueDate
                  ? t("date.dueSuffix", {
                      date: `${dayLabel(task.dueDate, locale)}${
                        task.dueTime ? ` ${task.dueTime}` : ""
                      }`,
                    })
                  : t("date.addDueDate")}
              </span>
              {task.dueDate ? (
                <span
                  className="clear-btn"
                  role="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateTask(task.id, { dueDate: undefined, dueTime: undefined });
                  }}
                >
                  <CloseIcon />
                </span>
              ) : null}
            </button>
            {menu === "due" ? (
              <div
                className="detail-menu"
                ref={menuRef}
                role="menu"
                aria-label={t("date.dueDate")}
              >
                <button role="menuitem" onClick={() => applyDue(new Date())}>
                  <span className="menu-icon"><CalendarDaysIcon /></span>
                  <span>{t("date.today")}</span>
                  <span className="menu-value">{weekdayLabel(new Date(), locale)}</span>
                </button>
                <button role="menuitem" onClick={() => applyDue(tomorrowDate())}>
                  <span className="menu-icon"><CalendarArrowUpIcon /></span>
                  <span>{t("date.tomorrow")}</span>
                  <span className="menu-value">{weekdayLabel(tomorrowDate(), locale)}</span>
                </button>
                <button role="menuitem" onClick={() => applyDue(nextMondayDate())}>
                  <span className="menu-icon"><CalendarRangeIcon /></span>
                  <span>{t("date.nextWeek")}</span>
                  <span className="menu-value">{t("weekday.full.1")}</span>
                </button>
                <button role="menuitem" onClick={() => openPicker("due")}>
                  <span className="menu-icon"><CalendarIcon /></span>
                  <span>{t("date.pickDate")}</span>
                </button>
              </div>
            ) : null}
            {picker === "due" ? (
              <DateTimePicker
                initialDate={task.dueDate}
                withTime={false}
                onCancel={() => setPicker(null)}
                onSave={(date) => {
                  updateTask(task.id, { dueDate: date, dueTime: undefined });
                  setPicker(null);
                }}
              />
            ) : null}
          </div>

          <div className="detail-row-wrap">
            <button
              className="detail-row"
              onClick={() => {
                setMenu(menu === "repeat" ? null : "repeat");
              }}
            >
              <span className={`row-icon ${task.recurrence ? "accent" : ""}`}>
                <RepeatIcon />
              </span>
              <span className={`row-value ${task.recurrence ? "accent" : "muted"}`}>
                {task.recurrence ? describeRecurrence(task.recurrence, locale) : t("repeat.label")}
              </span>
              {task.recurrence ? (
                <span
                  className="clear-btn"
                  role="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setRecurrence(undefined);
                  }}
                >
                  <CloseIcon />
                </span>
              ) : null}
            </button>
            {menu === "repeat" ? (
              <div
                className="detail-menu"
                ref={menuRef}
                role="menu"
                aria-label={t("repeat.label")}
              >
                <button
                  role="menuitem"
                  onClick={() => applyRepeat({ freq: "daily", interval: 1 })}
                >
                  <span className="menu-icon"><CalendarDaysIcon /></span>
                  <span>{t("repeat.daily")}</span>
                </button>
                <button
                  role="menuitem"
                  onClick={() =>
                    applyRepeat({
                      freq: "weekly",
                      interval: 1,
                      byWeekday: [1, 2, 3, 4, 5],
                    })
                  }
                >
                  <span className="menu-icon"><CalendarCheckIcon /></span>
                  <span>{t("repeat.workdays")}</span>
                </button>
                <button
                  role="menuitem"
                  onClick={() => applyRepeat({ freq: "cn_workday", interval: 1 })}
                >
                  <span className="menu-icon"><CalendarCheckIcon /></span>
                  <span>{t("repeat.cnWorkdays")}</span>
                </button>
                <button
                  role="menuitem"
                  onClick={() => {
                    const day = task.dueDate
                      ? new Date(`${task.dueDate}T00:00:00`).getDay()
                      : new Date().getDay();
                    applyRepeat({
                      freq: "weekly",
                      interval: 1,
                      byWeekday: [day],
                    });
                  }}
                >
                  <span className="menu-icon"><CalendarRangeIcon /></span>
                  <span>{t("repeat.weekly")}</span>
                </button>
                <button
                  role="menuitem"
                  onClick={() => applyRepeat({ freq: "monthly", interval: 1 })}
                >
                  <span className="menu-icon"><CalendarIcon /></span>
                  <span>{t("repeat.monthly")}</span>
                </button>
                <button
                  role="menuitem"
                  onClick={() => applyRepeat({ freq: "yearly", interval: 1 })}
                >
                  <span className="menu-icon"><SparklesIcon /></span>
                  <span>{t("repeat.yearly")}</span>
                </button>
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenu(null);
                    setRepeatDialogOpen(true);
                  }}
                >
                  <span className="menu-icon"><RepeatIcon /></span>
                  <span>{t("repeat.custom")}</span>
                </button>
              </div>
            ) : null}
          </div>

        </div>

        {overdueRecurring ? (
          <div className="detail-cleanup">
            <div className="detail-cleanup-title">{t("repeat.overdueTitle")}</div>
            <div className="detail-cleanup-text">{t("repeat.overduePrompt")}</div>
            <button
              type="button"
              className="detail-cleanup-action"
              onClick={jumpToCurrent}
            >
              {t("repeat.jumpToCurrent")}
            </button>
          </div>
        ) : null}

        <div className="detail-block">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="attachment-row"
              onClick={async () => {
                const ok = await ensureAttachment(att.relPath);
                if (!ok) return;
                await api.attachmentReveal(att.relPath);
              }}
            >
              <AttachIcon />
              <span className="att-name">{att.name}</span>
              <span className="att-size">{formatSize(att.size)}</span>
              <button
                className="icon-btn"
                style={{ width: 24, height: 24 }}
                onClick={(e) => {
                  e.stopPropagation();
                  removeAttachment(task.id, att.id);
                }}
                aria-label={t("task.removeAttachment")}
              >
                <CloseIcon />
              </button>
            </div>
          ))}
          <button
            className="detail-row"
            onClick={async () => {
              try {
                const path = await open({ multiple: false, directory: false });
                if (typeof path === "string") await addAttachment(task.id, path);
              } catch {
                /* 用户取消或环境不支持 */
              }
            }}
          >
            <span className="row-icon">
              <AttachIcon />
            </span>
            <span className="row-value muted">{t("task.addFile")}</span>
          </button>
        </div>

        <div className="detail-block">
          <textarea
            className="notes-area"
            placeholder={t("task.addNotes")}
            value={task.notes ?? ""}
            onChange={(e) =>
              updateTask(task.id, { notes: e.target.value || undefined })
            }
          />
        </div>

        <div className="detail-block detail-tags">
          <span className="field-label">{t("task.tags")}</span>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
            {(task.tags ?? []).map((tag) => (
              <span key={tag} className="badge" style={{ gap: 4, height: 22 }}>
                {tag}
                <button
                  onClick={() =>
                    updateTask(task.id, {
                      tags: (task.tags ?? []).filter((t) => t !== tag),
                    })
                  }
                  aria-label={t("task.deleteTagAria", { tag })}
                  style={{ display: "flex", alignItems: "center" }}
                >
                  <CloseIcon />
                </button>
              </span>
            ))}
          </div>
          <input
            className="text-input"
            placeholder={t("task.addTagEnterHint")}
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") addTag();
            }}
          />
        </div>
      </div>

      <div className="detail-footer">
        <span className="detail-footer-spacer" aria-hidden />
        <span className="detail-footer-meta">
          {task.completedAt
            ? t("date.completedAt", { date: createdAtLabel(task.completedAt, locale) })
            : t("date.createdOn", { date: createdAtLabel(task.createdAt, locale) })}
        </span>
        <button
          type="button"
          className="icon-btn detail-delete-btn"
          onClick={() =>
            confirmDelete({
              title: t("task.deleteConfirmTitle"),
              message: t("task.deleteConfirmMessage", { title: task.title }),
              confirmLabel: t("common.delete"),
              danger: true,
              onConfirm: () => deleteTask(task.id),
            })
          }
          title={t("task.delete")}
          aria-label={t("task.delete")}
        >
          <TrashIcon size={16} strokeWidth={1.5} />
        </button>
      </div>
    </section>
    {(() => {
      if (!stepMenu) return null;
      const targetIndex = steps.findIndex((s) => s.id === stepMenu.stepId);
      if (targetIndex < 0) return null;
      const targetStep = steps[targetIndex];
      const canMoveUp = targetIndex > 0;
      const canMoveDown = targetIndex < steps.length - 1;
      const moveStepBy = (delta: -1 | 1) => {
        const nextIds = arrayMove(
          steps.map((s) => s.id),
          targetIndex,
          targetIndex + delta,
        );
        reorderSteps(task.id, nextIds);
        setStepMenu(null);
      };
      return createPortal(
        <div
          ref={stepMenuRef}
          className="menu step-menu"
          role="menu"
          aria-label={t("task.stepActions")}
          style={{ position: "fixed", left: stepMenu.x, top: stepMenu.y }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <button
            role="menuitem"
            onClick={() => {
              toggleStep(task.id, targetStep.id);
              setStepMenu(null);
            }}
          >
            {targetStep.completed ? (
              <CircleIcon size={18} strokeWidth={1.4} />
            ) : (
              <CompletedIcon size={18} strokeWidth={1.4} />
            )}
            <span>{targetStep.completed ? t("task.uncomplete") : t("task.complete")}</span>
          </button>
          {steps.length > 1 ? (
            <>
              <button
                role="menuitem"
                disabled={!canMoveUp}
                onClick={() => canMoveUp && moveStepBy(-1)}
              >
                <ChevronUpIcon size={18} strokeWidth={1.4} />
                <span>{t("task.moveStepUp")}</span>
              </button>
              <button
                role="menuitem"
                disabled={!canMoveDown}
                onClick={() => canMoveDown && moveStepBy(1)}
              >
                <ChevronDownIcon size={18} strokeWidth={1.4} />
                <span>{t("task.moveStepDown")}</span>
              </button>
            </>
          ) : null}
          <button
            role="menuitem"
            onClick={() => {
              const title = targetStep.title.trim();
              if (title) {
                addTask({ listId: task.listId, title });
                deleteStep(task.id, targetStep.id);
              }
              setStepMenu(null);
            }}
          >
            <PlusIcon size={18} strokeWidth={1.4} />
            <span>{t("task.promoteStep")}</span>
          </button>
          <div className="sep" />
          <button
            role="menuitem"
            className="danger"
            onClick={() => {
              deleteStep(task.id, targetStep.id);
              setStepMenu(null);
            }}
          >
            <TrashIcon size={18} strokeWidth={1.4} />
            <span>{t("task.deleteStep")}</span>
          </button>
        </div>,
        document.body,
      );
    })()}
    {repeatDialogOpen ? (
      <RepeatDialog
        rule={task.recurrence}
        dueDate={task.dueDate}
        onCancel={() => setRepeatDialogOpen(false)}
        onSave={(rule) => {
          applyRepeat(rule);
          setRepeatDialogOpen(false);
        }}
      />
    ) : null}
    </>
  );
}

function SortableStepRow({
  step,
  canReorder,
  menuOpen,
  onToggle,
  onRename,
  onOpenMenu,
}: {
  step: Step;
  canReorder: boolean;
  menuOpen: boolean;
  onToggle: () => void;
  onRename: (title: string) => void;
  onOpenMenu: (rect: DOMRect) => void;
}) {
  const { t } = useI18n();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: step.id, disabled: !canReorder });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`step-row ${isDragging ? "dragging" : ""}`}
    >
      <button
        className={`step-check ${step.completed ? "checked" : ""}`}
        onClick={onToggle}
        aria-label={step.completed ? t("task.uncompleteStep") : t("task.completeStep")}
      >
        <CheckSmallIcon />
      </button>
      <div className="step-body">
        <input
          className={`step-input ${step.completed ? "done" : ""}`}
          value={step.title}
          onChange={(e) => onRename(e.target.value)}
        />
        {canReorder ? (
          <button
            type="button"
            className="step-drag-handle"
            aria-label={t("task.reorderStepAria")}
            title={t("task.dragReorder")}
            {...attributes}
            {...listeners}
          >
            <GripVerticalIcon size={14} strokeWidth={1.6} />
          </button>
        ) : null}
        <button
          type="button"
          className="step-more"
          aria-label={t("task.stepActions")}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={(e) => onOpenMenu(e.currentTarget.getBoundingClientRect())}
        >
          <MoreVerticalIcon size={15} strokeWidth={1.6} />
        </button>
      </div>
    </div>
  );
}
