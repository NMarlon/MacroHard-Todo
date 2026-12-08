import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { emitTo, listen } from "@tauri-apps/api/event";
import {
  DEFAULT_LIST_ID,
  activeLists,
  calendarMonthGrid,
  dateToISO,
  displayListName,
  dueDateLabel,
  formatYearMonth,
  getChineseDayBadge,
  getChineseDaySubLabel,
  groupTasksByCalendarDate,
  isoToDate,
  normalizeDb,
  normalizeDesktopWidgetSettings,
  resolveLocale,
  resolveWeekStartsOn,
  setActiveLocale,
  sortTasks,
  t,
  tasksForView,
  todayISO,
  tomorrowISO,
  type DB,
  type DesktopWidgetPinMode,
  type Locale,
  type MessageKey,
  type Task,
} from "@macrohard-todo/core";
import { api } from "../../adapter/api";
import {
  CalendarDaysIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  ListLinesIcon,
  LockIcon,
  OpenIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
  SlidersIcon,
  StarFilledIcon,
  StarOutlineIcon,
  UnlockIcon,
} from "../ui/icons";
import {
  WIDGET_EVENT_ACTION,
  WIDGET_EVENT_REQUEST_STATE,
  WIDGET_EVENT_STATE,
  parseWidgetViewKey,
  type WidgetActionPayload,
  type WidgetStatePayload,
} from "./widgetProtocol";

const PIN_CYCLE: DesktopWidgetPinMode[] = ["normal", "top", "bottom"];

function sendAction(action: WidgetActionPayload) {
  void emitTo("main", WIDGET_EVENT_ACTION, action).catch(() => {});
}

export function DesktopWidget() {
  const [payload, setPayload] = useState<WidgetStatePayload | null>(null);
  const [draft, setDraft] = useState("");
  const [opacityOpen, setOpacityOpen] = useState(false);
  const [calCursorISO, setCalCursorISO] = useState<string>(() => todayISO());
  const [selectedCalDate, setSelectedCalDate] = useState<string>(() =>
    todayISO(),
  );

  useEffect(() => {
    document.documentElement.dataset.window = "widget";
    const sysDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = sysDark ? "dark" : "light";

    let unlisten: (() => void) | undefined;
    let active = true;

    const applyPayload = (data: WidgetStatePayload) => {
      if (!active) return;
      setActiveLocale(data.locale);
      document.documentElement.dataset.theme = data.resolvedTheme;
      document.documentElement.lang = data.locale;
      setPayload(data);
    };

    // 首帧只读兜底加载（不落盘），保证即使在事件到达前也能立刻渲染任务列表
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
          document.documentElement.dataset.theme = dark ? "dark" : "light";
          document.documentElement.lang = loc;
          return {
            db: dbNorm,
            resolvedTheme: dark ? "dark" : "light",
            locale: loc,
          };
        });
      })
      .catch(() => {});

    void listen<WidgetStatePayload>(WIDGET_EVENT_STATE, (event) => {
      applyPayload(event.payload);
    })
      .then((fn) => {
        unlisten = fn;
        void emitTo("main", WIDGET_EVENT_REQUEST_STATE, {}).catch(() => {});
      })
      .catch(() => {});

    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  const db: DB | null = payload?.db ?? null;
  const locale: Locale = payload?.locale ?? "zh-CN";
  const isZh = locale === "zh-CN";
  const prefs = useMemo(
    () => normalizeDesktopWidgetSettings(db?.settings.desktopWidget),
    [db?.settings.desktopWidget],
  );
  const isCalendarMode = prefs.displayMode === "calendar";

  const lists = useMemo(() => (db ? activeLists(db) : []), [db]);
  const effectiveViewKey = useMemo(() => {
    if (!db) return "smart:myday";
    if (prefs.viewKey.startsWith("list:")) {
      const id = prefs.viewKey.slice(5);
      if (!lists.some((l) => l.id === id)) return "smart:myday";
    }
    return prefs.viewKey;
  }, [db, prefs.viewKey, lists]);

  const view = useMemo(
    () => parseWidgetViewKey(effectiveViewKey),
    [effectiveViewKey],
  );

  const listTasks = useMemo(() => {
    if (!db) return [];
    const sort = db.settings.sortBy?.[effectiveViewKey] ?? "manual";
    return sortTasks(tasksForView(db, view), sort);
  }, [db, effectiveViewKey, view]);

  const weekStartsOn = useMemo(
    () => resolveWeekStartsOn(db?.settings.weekStartsOn),
    [db?.settings.weekStartsOn],
  );

  const weekdayLabels = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        t(`weekday.short.${(weekStartsOn + i) % 7}` as MessageKey, undefined, locale),
      ),
    [weekStartsOn, locale],
  );

  const calCursorDate = useMemo(() => isoToDate(calCursorISO), [calCursorISO]);

  const monthCells = useMemo(
    () =>
      calendarMonthGrid(
        calCursorDate.getFullYear(),
        calCursorDate.getMonth(),
        weekStartsOn,
      ),
    [calCursorDate, weekStartsOn],
  );

  const tasksByDate = useMemo(() => {
    if (!db || !isCalendarMode) return new Map<string, Task[]>();
    return groupTasksByCalendarDate(db, { includeCompleted: false });
  }, [db, isCalendarMode]);

  const selectedDayTasks = useMemo(
    () => tasksByDate.get(selectedCalDate) ?? [],
    [tasksByDate, selectedCalDate],
  );

  const today = todayISO();
  const tomorrow = tomorrowISO();

  const shiftMonth = (delta: number) => {
    const next = new Date(
      calCursorDate.getFullYear(),
      calCursorDate.getMonth() + delta,
      1,
    );
    setCalCursorISO(dateToISO(next));
  };

  const jumpToToday = () => {
    setCalCursorISO(today);
    setSelectedCalDate(today);
  };

  const toggleDisplayMode = () => {
    sendAction({
      type: "updatePrefs",
      patch: { displayMode: isCalendarMode ? "list" : "calendar" },
    });
  };

  const cyclePinMode = () => {
    const idx = PIN_CYCLE.indexOf(prefs.pinMode);
    const nextMode = PIN_CYCLE[(idx + 1) % PIN_CYCLE.length];
    sendAction({ type: "updatePrefs", patch: { pinMode: nextMode } });
  };

  const toggleLocked = () => {
    sendAction({ type: "updatePrefs", patch: { locked: !prefs.locked } });
  };

  const handleSubmit = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (isCalendarMode) {
      sendAction({
        type: "addTask",
        listId: DEFAULT_LIST_ID,
        title: trimmed,
        myDay:
          selectedCalDate === today
            ? true
            : selectedCalDate === tomorrow
              ? tomorrow
              : false,
        dueDate: selectedCalDate,
      });
      setDraft("");
      return;
    }
    const targetListId = view.type === "list" ? view.id : DEFAULT_LIST_ID;
    sendAction({
      type: "addTask",
      listId: targetListId,
      title: trimmed,
      myDay:
        view.type === "smart" && view.id === "tomorrow"
          ? tomorrow
          : view.type === "smart" && view.id === "myday",
      important: view.type === "smart" && view.id === "important",
      dueDate: view.type === "smart" && view.id === "planned" ? today : undefined,
    });
    setDraft("");
  };

  const pinTitle =
    prefs.pinMode === "top"
      ? t("widget.pinTop", undefined, locale)
      : prefs.pinMode === "bottom"
        ? t("widget.pinBottom", undefined, locale)
        : t("widget.pinNormal", undefined, locale);

  const modeTitle = isCalendarMode
    ? t("widget.modeList", undefined, locale)
    : t("widget.modeCalendar", undefined, locale);

  const ultraTransparent = prefs.opacity < 0.35;
  const fullyTransparent = prefs.opacity <= 0.05;

  const shellClasses = [
    "widget-shell",
    prefs.locked ? "locked" : "",
    opacityOpen ? "controls-pinned" : "",
    ultraTransparent ? "ultra-transparent" : "",
    fullyTransparent ? "fully-transparent" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const cardStyle = {
    "--widget-opacity": String(prefs.opacity),
  } as CSSProperties;

  const activeOpenViewKey = isCalendarMode ? "smart:calendar" : effectiveViewKey;
  const visibleTasks = isCalendarMode ? selectedDayTasks : listTasks;

  const renderTaskRow = (task: Task) => {
    const overdue = Boolean(task.dueDate && task.dueDate < today);
    return (
      <div
        key={task.id}
        className="widget-task-row"
        onClick={() => {
          sendAction({
            type: "openMain",
            viewKey: activeOpenViewKey,
            taskId: task.id,
          });
          void api.showMainWindow().catch(() => {});
        }}
      >
        <button
          type="button"
          className="widget-check-btn"
          aria-label={t("task.complete", undefined, locale)}
          onClick={(e) => {
            e.stopPropagation();
            sendAction({ type: "toggleComplete", id: task.id });
          }}
        >
          <CheckIcon size={11} strokeWidth={2.5} />
        </button>
        <div className="widget-task-main">
          <div className="widget-task-title">{task.title}</div>
          {!isCalendarMode && task.dueDate ? (
            <div className={`widget-task-due ${overdue ? "overdue" : ""}`}>
              {dueDateLabel(task.dueDate, locale)}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className={`widget-star-btn ${
            task.importance === "high" ? "active" : ""
          }`}
          aria-label={
            task.importance === "high"
              ? t("task.unmarkImportant", undefined, locale)
              : t("task.markImportant", undefined, locale)
          }
          onClick={(e) => {
            e.stopPropagation();
            sendAction({ type: "toggleImportance", id: task.id });
          }}
        >
          {task.importance === "high" ? (
            <StarFilledIcon size={14} />
          ) : (
            <StarOutlineIcon size={14} />
          )}
        </button>
      </div>
    );
  };

  return (
    <div className={shellClasses} style={cardStyle}>
      <header
        className="widget-header"
        data-tauri-drag-region={prefs.locked ? undefined : ""}
      >
        {isCalendarMode ? (
          <div
            className="widget-cal-title"
            data-tauri-drag-region={prefs.locked ? undefined : ""}
          >
            {formatYearMonth(
              calCursorDate.getFullYear(),
              calCursorDate.getMonth(),
              locale,
            )}
          </div>
        ) : (
          <select
            className="widget-view-select"
            aria-label={t("widget.selectList", undefined, locale)}
            value={effectiveViewKey}
            onChange={(e) =>
              sendAction({
                type: "updatePrefs",
                patch: { viewKey: e.target.value },
              })
            }
          >
            <option value="smart:myday">
              {t("view.myday", undefined, locale)}
            </option>
            <option value="smart:tomorrow">
              {t("view.tomorrow", undefined, locale)}
            </option>
            <option value="smart:important">
              {t("view.important", undefined, locale)}
            </option>
            <option value="smart:planned">
              {t("view.planned", undefined, locale)}
            </option>
            {lists.map((list) => (
              <option key={list.id} value={`list:${list.id}`}>
                {displayListName(list, locale)}
              </option>
            ))}
          </select>
        )}

        <div className="widget-actions">
          <button
            type="button"
            className={`widget-icon-btn ${isCalendarMode ? "active" : ""}`}
            title={modeTitle}
            aria-label={modeTitle}
            onClick={toggleDisplayMode}
          >
            {isCalendarMode ? (
              <ListLinesIcon size={14} />
            ) : (
              <CalendarDaysIcon size={14} />
            )}
          </button>
          <button
            type="button"
            className={`widget-icon-btn ${prefs.pinMode !== "normal" ? "active" : ""}`}
            title={pinTitle}
            aria-label={pinTitle}
            onClick={cyclePinMode}
          >
            {prefs.pinMode === "bottom" ? (
              <PinOffIcon size={14} />
            ) : (
              <PinIcon size={14} />
            )}
          </button>
          <button
            type="button"
            className={`widget-icon-btn ${prefs.locked ? "active" : ""}`}
            title={
              prefs.locked
                ? t("widget.unlock", undefined, locale)
                : t("widget.lock", undefined, locale)
            }
            aria-label={
              prefs.locked
                ? t("widget.unlock", undefined, locale)
                : t("widget.lock", undefined, locale)
            }
            onClick={toggleLocked}
          >
            {prefs.locked ? <LockIcon size={14} /> : <UnlockIcon size={14} />}
          </button>
          <button
            type="button"
            className={`widget-icon-btn ${opacityOpen ? "active" : ""}`}
            title={t("widget.opacity", undefined, locale)}
            aria-label={t("widget.opacity", undefined, locale)}
            onClick={() => setOpacityOpen((v) => !v)}
          >
            <SlidersIcon size={14} />
          </button>
          <button
            type="button"
            className="widget-icon-btn"
            title={t("widget.openMain", undefined, locale)}
            aria-label={t("widget.openMain", undefined, locale)}
            onClick={() => {
              sendAction({ type: "openMain", viewKey: activeOpenViewKey });
              void api.showMainWindow().catch(() => {});
            }}
          >
            <OpenIcon size={14} />
          </button>
          <button
            type="button"
            className="widget-icon-btn"
            title={t("widget.close", undefined, locale)}
            aria-label={t("widget.close", undefined, locale)}
            onClick={() => sendAction({ type: "closeWidget" })}
          >
            <CloseIcon size={14} />
          </button>
        </div>
      </header>

      {opacityOpen ? (
        <div className="widget-opacity-bar">
          <span className="widget-opacity-label">
            {t("widget.opacity", undefined, locale)}{" "}
            {Math.round(prefs.opacity * 100)}%
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(prefs.opacity * 100)}
            onChange={(e) =>
              sendAction({
                type: "updatePrefs",
                patch: { opacity: Number(e.target.value) / 100 },
              })
            }
          />
        </div>
      ) : null}

      {isCalendarMode ? (
        <div className="widget-cal-section">
          <div className="widget-cal-nav">
            <button
              type="button"
              className="widget-cal-nav-btn"
              title={t("calendar.prev", undefined, locale)}
              aria-label={t("calendar.prev", undefined, locale)}
              onClick={() => shiftMonth(-1)}
            >
              <ChevronLeftIcon size={13} />
            </button>
            <button
              type="button"
              className="widget-cal-today-btn"
              onClick={jumpToToday}
            >
              {t("calendar.today", undefined, locale)}
            </button>
            <button
              type="button"
              className="widget-cal-nav-btn"
              title={t("calendar.next", undefined, locale)}
              aria-label={t("calendar.next", undefined, locale)}
              onClick={() => shiftMonth(1)}
            >
              <ChevronRightIcon size={13} />
            </button>
          </div>

          <div className="widget-cal-weekdays">
            {weekdayLabels.map((lbl, idx) => (
              <span key={idx} className="widget-cal-wd">
                {lbl}
              </span>
            ))}
          </div>

          <div className="widget-cal-grid">
            {monthCells.map((cell) => {
              const dayTasks = tasksByDate.get(cell.iso) ?? [];
              const hasTasks = dayTasks.length > 0;
              const hasOverdue = hasTasks && cell.iso < today;
              const isToday = cell.iso === today;
              const isSelected = cell.iso === selectedCalDate;
              const badge = isZh ? getChineseDayBadge(cell.iso) : null;
              const subLabel = isZh ? getChineseDaySubLabel(cell.iso) : null;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  title={subLabel ? `${cell.iso} · ${subLabel.text}` : cell.iso}
                  className={[
                    "widget-cal-cell",
                    cell.inMonth ? "" : "outside",
                    isToday ? "today" : "",
                    isSelected ? "selected" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => {
                    setSelectedCalDate(cell.iso);
                    if (!cell.inMonth) {
                      setCalCursorISO(cell.iso);
                    }
                  }}
                >
                  <span className="widget-cal-day-num">{cell.day}</span>
                  {badge ? (
                    <span
                      className={`widget-cal-cn-dot ${badge}`}
                      aria-hidden="true"
                    >
                      {badge === "holiday"
                        ? t("calendar.holidayBadge", undefined, locale)
                        : t("calendar.makeupBadge", undefined, locale)}
                    </span>
                  ) : null}
                  {hasTasks ? (
                    <span
                      className={`widget-cal-task-dot ${hasOverdue ? "overdue" : ""}`}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="widget-cal-day-bar">
            <span>
              {dueDateLabel(selectedCalDate, locale)}
              {isZh && getChineseDaySubLabel(selectedCalDate)
                ? ` · ${getChineseDaySubLabel(selectedCalDate)!.text}`
                : ""}
            </span>
            {selectedDayTasks.length > 0 ? (
              <span className="widget-cal-day-count">
                {selectedDayTasks.length}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="widget-list">
        {visibleTasks.length === 0 ? (
          <div className="widget-empty">
            {isCalendarMode
              ? t("calendar.noTasksOnDay", undefined, locale)
              : t("widget.empty", undefined, locale)}
          </div>
        ) : (
          visibleTasks.map(renderTaskRow)
        )}
      </div>

      <div className="widget-add-bar">
        <PlusIcon size={15} className="widget-add-icon" />
        <input
          className="widget-add-input"
          value={draft}
          placeholder={
            isCalendarMode
              ? t("calendar.addForDay", undefined, locale)
              : t("task.addPlaceholder", undefined, locale)
          }
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSubmit();
            } else if (e.key === "Escape") {
              setDraft("");
              e.currentTarget.blur();
            }
          }}
        />
      </div>
    </div>
  );
}
