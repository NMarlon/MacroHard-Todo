import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_LIST_ID,
  activeTasks,
  searchTasksGrouped,
  todayISO,
  type MessageKey,
  type SearchFilter,
  type SearchHit,
  type Task,
  type View,
} from "@macrohard-todo/core";
import { useI18n } from "../../hooks/useI18n";
import { useStore } from "../../store/useStore";
import {
  CalendarPlusIcon,
  MenuIcon,
  PlusIcon,
  SearchIcon,
} from "../ui/icons";
import { SectionHeader } from "./SectionHeader";
import { TaskRow, type TaskRowProps } from "../task/TaskRow";

const FILTER_OPTIONS: ReadonlyArray<{ id: SearchFilter; labelKey: MessageKey }> = [
  { id: "all", labelKey: "search.filterAll" },
  { id: "todo", labelKey: "search.filterTodo" },
  { id: "event", labelKey: "search.filterEvent" },
  { id: "important", labelKey: "search.filterImportant" },
  { id: "attachment", labelKey: "search.filterAttachment" },
  { id: "overdue", labelKey: "search.filterOverdue" },
  { id: "completed", labelKey: "search.filterCompleted" },
];

interface SearchResultsPaneProps {
  query: string;
  view: View;
  currentViewLabel: string;
  currentScopeTasks: Task[];
  canScopeCurrent: boolean;
  listNames: ReadonlyMap<string, string>;
  buildRowProps: (task: Task) => TaskRowProps;
  onOpenSidebar?: () => void;
  onAfterSelect?: () => void;
}

export function SearchResultsPane({
  query,
  view,
  currentViewLabel,
  currentScopeTasks,
  canScopeCurrent,
  listNames,
  buildRowProps,
  onOpenSidebar,
  onAfterSelect,
}: SearchResultsPaneProps) {
  const { t } = useI18n();
  const db = useStore((s) => s.db);
  const addRecentSearch = useStore((s) => s.addRecentSearch);
  const addTask = useStore((s) => s.addTask);
  const selectTask = useStore((s) => s.selectTask);

  const [scope, setScope] = useState<"all" | "current">("all");
  const [filter, setFilter] = useState<SearchFilter>("all");
  const [eventsCollapsed, setEventsCollapsed] = useState(false);
  const [todosCollapsed, setTodosCollapsed] = useState(false);
  const [completedToggle, setCompletedToggle] = useState<boolean | null>(null);

  useEffect(() => {
    if (!canScopeCurrent && scope === "current") {
      setScope("all");
    }
  }, [canScopeCurrent, scope]);

  useEffect(() => {
    setCompletedToggle(null);
    setEventsCollapsed(false);
    setTodosCollapsed(false);
  }, [query, scope, filter]);

  const trimmed = query.trim();
  const today = todayISO();

  const pool = useMemo(
    () => (scope === "current" && canScopeCurrent ? currentScopeTasks : activeTasks(db)),
    [scope, canScopeCurrent, currentScopeTasks, db],
  );

  const filterCounts = useMemo(() => {
    const map = new Map<SearchFilter, number>();
    for (const opt of FILTER_OPTIONS) {
      map.set(
        opt.id,
        searchTasksGrouped(pool, trimmed, { listNames, filter: opt.id, today }).total,
      );
    }
    return map;
  }, [pool, trimmed, listNames, today]);

  const rawTotal = filterCounts.get("all") ?? 0;

  const grouped = useMemo(
    () => searchTasksGrouped(pool, trimmed, { listNames, filter, today }),
    [pool, trimmed, listNames, filter, today],
  );

  const visibleFilters = useMemo(
    () =>
      FILTER_OPTIONS.filter(
        (opt) =>
          opt.id === "all" ||
          opt.id === filter ||
          (filterCounts.get(opt.id) ?? 0) > 0,
      ),
    [filter, filterCounts],
  );

  const onlyCompletedMatched =
    grouped.completed.length > 0 &&
    grouped.events.length === 0 &&
    grouped.todos.length === 0;
  const completedCollapsed =
    completedToggle !== null
      ? completedToggle
      : !(onlyCompletedMatched || filter === "completed");

  const renderHit = (hit: SearchHit) => {
    const base = buildRowProps(hit.task);
    return (
      <TaskRow
        key={hit.task.id}
        {...base}
        listName={listNames.get(hit.task.listId)}
        hideMyDay={false}
        highlightQuery={trimmed}
        matchSnippet={hit.snippet}
        onSelect={() => {
          addRecentSearch(trimmed);
          base.onSelect();
          onAfterSelect?.();
        }}
      />
    );
  };

  const quickCreate = (kind: "todo" | "event") => {
    if (!trimmed) return;
    const targetListId =
      view.type === "list" &&
      db.lists.some((l) => l.id === view.id && !l.deletedAt)
        ? view.id
        : DEFAULT_LIST_ID;
    const createdId = addTask({
      listId: targetListId,
      title: trimmed,
      kind,
      startDate: kind === "event" ? today : undefined,
      dueDate: kind === "event" ? today : undefined,
      isAllDay: kind === "event" ? true : undefined,
    });
    if (createdId) {
      addRecentSearch(trimmed);
      setFilter("all");
      setScope("all");
      selectTask(createdId);
    }
  };

  return (
    <main className="main search-results-pane">
      <div className="main-header search-results-header">
        {onOpenSidebar ? (
          <button
            type="button"
            className="mobile-sidebar-toggle"
            aria-label={t("desktop.openSidebar")}
            onClick={onOpenSidebar}
          >
            <MenuIcon size={20} strokeWidth={1.5} />
          </button>
        ) : null}
        <div className="header-text">
          <div className="main-title">
            <span className="header-title-icon">
              <SearchIcon size={22} strokeWidth={1.7} />
            </span>
            <span>{t("common.search")}</span>
          </div>
          {grouped.total > 0 ? (
            <div className="main-subtitle">
              {t("search.resultsCount", { count: grouped.total })}
            </div>
          ) : null}
        </div>
        {canScopeCurrent ? (
          <div className="header-actions search-header-actions">
            <div className="myday-day-switch" role="tablist" aria-label={t("common.search")}>
              <button
                type="button"
                role="tab"
                aria-selected={scope === "all"}
                className={`myday-day-tab ${scope === "all" ? "active" : ""}`}
                onClick={() => setScope("all")}
              >
                {t("search.scopeAll")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scope === "current"}
                className={`myday-day-tab ${scope === "current" ? "active" : ""}`}
                onClick={() => setScope("current")}
              >
                {t("search.scopeCurrent", { name: currentViewLabel })}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {rawTotal > 0 || filter !== "all" ? (
        <div className="search-filters" role="tablist" aria-label={t("common.search")}>
          {visibleFilters.map((opt) => {
            const count = filterCounts.get(opt.id) ?? 0;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={filter === opt.id}
                className={`search-chip ${filter === opt.id ? "active" : ""}`}
                onClick={() => setFilter(opt.id)}
              >
                <span>{t(opt.labelKey)}</span>
                {opt.id !== "all" && count > 0 ? (
                  <span className="search-chip-count">{count}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="task-scroll">
        {grouped.total === 0 ? (
          <div className="empty-state search-empty">
            <div className="empty-inner">
              <div className="empty-art" aria-hidden="true">
                <div className="empty-illustration">
                  <div className="empty-paper">
                    <div className="empty-paper-bar" style={{ background: "var(--accent)" }} />
                    <div className="empty-paper-line" />
                    <div className="empty-paper-line short" />
                  </div>
                  <div className="empty-badge" style={{ color: "var(--accent)" }}>
                    <SearchIcon size={20} strokeWidth={1.7} />
                  </div>
                  <span className="empty-spark spark-a" style={{ background: "var(--accent)" }} />
                  <span className="empty-spark spark-b" style={{ background: "var(--accent)" }} />
                </div>
              </div>
              <div className="big search-empty-title">
                {t("search.emptyTitle", { query: trimmed })}
              </div>
              <div className="search-empty-hint">
                {scope === "current"
                  ? t("search.emptyCurrentHint")
                  : t("search.emptyHint")}
              </div>
              <div className="search-empty-actions">
                {scope === "current" ? (
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => setScope("all")}
                  >
                    {t("search.switchToAll")}
                  </button>
                ) : filter !== "all" ? (
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => setFilter("all")}
                  >
                    {t("search.filterAll")}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => quickCreate("todo")}
                    >
                      <PlusIcon size={15} strokeWidth={2.1} />
                      <span>{t("search.addAsTodo", { query: trimmed })}</span>
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => quickCreate("event")}
                    >
                      <CalendarPlusIcon size={15} strokeWidth={1.8} />
                      <span>{t("search.addAsEvent", { query: trimmed })}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          <>
            {grouped.events.length > 0 ? (
              <div className="section-block">
                <SectionHeader
                  title={t("task.kind.event")}
                  count={grouped.events.length}
                  collapsed={eventsCollapsed}
                  onToggle={() => setEventsCollapsed((v) => !v)}
                />
                {!eventsCollapsed ? grouped.events.map(renderHit) : null}
              </div>
            ) : null}

            {grouped.todos.length > 0 ? (
              <div className="section-block">
                <SectionHeader
                  title={t("task.kind.todo")}
                  count={grouped.todos.length}
                  collapsed={todosCollapsed}
                  onToggle={() => setTodosCollapsed((v) => !v)}
                />
                {!todosCollapsed ? grouped.todos.map(renderHit) : null}
              </div>
            ) : null}

            {grouped.completed.length > 0 ? (
              <div className="section-block">
                <SectionHeader
                  title={t("section.completed")}
                  count={grouped.completed.length}
                  collapsed={completedCollapsed}
                  onToggle={() => setCompletedToggle(!completedCollapsed)}
                />
                {!completedCollapsed ? grouped.completed.map(renderHit) : null}
              </div>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
