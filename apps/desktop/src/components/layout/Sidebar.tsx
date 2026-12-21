import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  DEFAULT_LIST_ID,
  activeGroups,
  activeLists,
  displayListName,
  listAccentColor,
  profileDisplay,
  type MessageKey,
  type TaskGroup,
  type TaskList,
  type ToggleableSmartViewId,
} from "@macrohard-todo/core";
import {
  isSmartViewVisible,
  listCounts,
  moveSidebarItem,
  sidebarItems,
  smartCounts,
  UNGROUPED_SECTION_KEY,
} from "@macrohard-todo/core";
import { splitLeadingEmoji } from "@macrohard-todo/core";
import { useI18n } from "../../hooks/useI18n";
import { useStore } from "../../store/useStore";
import { useAvatar } from "../../hooks/useAvatar";
import { assetUrl } from "../../theme/themes";
import {
  AllIcon,
  CalendarDaysIcon,
  CalendarIcon,
  CheckSmallIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  ClockIcon,
  CloseIcon,
  CloudIcon,
  CompletedIcon,
  EditIcon,
  FolderIcon,
  GroupIcon,
  HomeIcon,
  ListLinesIcon,
  NewGroupIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  StarOutlineIcon,
  SunIcon,
  SunriseIcon,
  TrashIcon,
  UngroupIcon,
} from "../ui/icons";
import { GroupRow } from "./GroupRow";

const SMART_ITEMS: readonly {
  id: ToggleableSmartViewId;
  labelKey: MessageKey;
  Icon: typeof StarOutlineIcon;
  color: string;
}[] = [
  {
    id: "tomorrow",
    labelKey: "view.tomorrow",
    Icon: SunriseIcon,
    color: "var(--accent)",
  },
  {
    id: "important",
    labelKey: "view.important",
    Icon: StarOutlineIcon,
    color: "var(--text-secondary)",
  },
  {
    id: "planned",
    labelKey: "view.planned",
    Icon: CalendarIcon,
    color: "var(--text-secondary)",
  },
  {
    id: "calendar",
    labelKey: "view.calendar",
    Icon: CalendarDaysIcon,
    color: "var(--accent)",
  },
  { id: "all", labelKey: "view.all", Icon: AllIcon, color: "var(--smart-red)" },
  {
    id: "completed",
    labelKey: "view.completed",
    Icon: CompletedIcon,
    color: "var(--smart-red)",
  },
];

const UNGROUPED_KEY = UNGROUPED_SECTION_KEY;
const UNGROUPED_START_ID = `group:${UNGROUPED_KEY}`;
const UNGROUPED_END_ID = `group:${UNGROUPED_KEY}_end`;

export function Sidebar({
  collapsed = false,
  onExpand,
}: {
  collapsed?: boolean;
  onExpand?: () => void;
}) {
  const { locale, t } = useI18n();
  const db = useStore((s) => s.db);
  const view = useStore((s) => s.view);
  const query = useStore((s) => s.query);
  const setQuery = useStore((s) => s.setQuery);
  const searchNonce = useStore((s) => s.searchNonce);
  const focusSearch = useStore((s) => s.focusSearch);
  const recentSearches = useStore((s) => s.recentSearches);
  const addRecentSearch = useStore((s) => s.addRecentSearch);
  const removeRecentSearch = useStore((s) => s.removeRecentSearch);
  const clearRecentSearches = useStore((s) => s.clearRecentSearches);
  const setView = useStore((s) => s.setView);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);

  useEffect(() => {
    if (collapsed || searchNonce === 0) return;
    const frame = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [collapsed, searchNonce]);
  const openSettings = useStore((s) => s.openSettings);
  const updateSettings = useStore((s) => s.updateSettings);
  const openDialog = useStore((s) => s.openDialog);
  const confirmDelete = useStore((s) => s.confirmDelete);
  const sync = useStore((s) => s.sync);
  const syncNow = useStore((s) => s.syncNow);
  const addList = useStore((s) => s.addList);
  const renameList = useStore((s) => s.renameList);
  const deleteList = useStore((s) => s.deleteList);
  const addGroup = useStore((s) => s.addGroup);
  const renameGroup = useStore((s) => s.renameGroup);
  const deleteGroup = useStore((s) => s.deleteGroup);
  const toggleGroupCollapsed = useStore((s) => s.toggleGroupCollapsed);
  const reorganizeSidebar = useStore((s) => s.reorganizeSidebar);
  const { avatarUrl, pickAvatar: pickAvatarFile, onAvatarError } = useAvatar();
  const profile = profileDisplay(db);

  const allLists = useMemo(() => activeLists(db), [db]);
  const lists = useMemo(
    () => allLists.filter((l) => l.id !== DEFAULT_LIST_ID),
    [allLists],
  );
  const defaultList = useMemo(
    () => allLists.find((l) => l.id === DEFAULT_LIST_ID),
    [allLists],
  );
  const isDark =
    db.settings.theme === "dark" ||
    (db.settings.theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  const defaultListAccent =
    defaultList?.theme?.accent ||
    defaultList?.theme?.color ||
    defaultList?.theme?.preset
      ? listAccentColor(defaultList.theme, isDark)
      : undefined;
  const groups = useMemo(() => activeGroups(db), [db]);
  const collapsedGroups = db.settings.collapsedGroups ?? [];
  const counts = useMemo(() => smartCounts(db), [db]);
  const perList = useMemo(() => listCounts(db), [db]);

  const listMap = useMemo(
    () => new Map(lists.map((list) => [list.id, list])),
    [lists],
  );
  const groupMap = useMemo(
    () => new Map(groups.map((group) => [group.id, group])),
    [groups],
  );
  const topItems = useMemo(
    () => sidebarItems(lists, groups),
    [lists, groups],
  );
  const topSortableIds = useMemo(
    () =>
      topItems.map((item) =>
        item.kind === "group" ? `group:${item.id}` : item.id,
      ),
    [topItems],
  );
  const firstTopIsGroup = topItems[0]?.kind === "group";
  const lastTopIsGroup = topItems[topItems.length - 1]?.kind === "group";

  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [autoRenameId, setAutoRenameId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [draggingGroup, setDraggingGroup] = useState<string | null>(null);
  /** 正在拖动的列表是否已属于某个分组（只有它需要「拖出分组」落点） */
  const [draggingNested, setDraggingNested] = useState(false);
  const [dragOverGroup, setDragOverGroup] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const addRowRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (adding) addRowRef.current?.scrollIntoView({ block: "nearest" });
  }, [adding]);

  useEffect(() => {
    if (!accountOpen) return;
    const onDown = (event: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
        setAccountOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAccountOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [accountOpen]);

  const pickAvatar = async () => {
    setAccountOpen(false);
    await pickAvatarFile();
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const groupKeyFor = (id: string): string | null => {
    if (id.startsWith("group:")) return id.slice("group:".length);
    const list = lists.find((l) => l.id === id);
    if (!list) return null;
    return list.groupId && groups.some((g) => g.id === list.groupId)
      ? list.groupId
      : UNGROUPED_KEY;
  };

  const onDragStart = (event: DragStartEvent) => {
    const activeId = String(event.active.id);
    const isGroup = activeId.startsWith("group:");
    setDragging(true);
    setDraggingGroup(
      isGroup ? activeId.slice("group:".length) : null,
    );
    const activeList = isGroup
      ? undefined
      : lists.find((list) => list.id === activeId);
    setDraggingNested(
      Boolean(
        activeList?.groupId &&
          groups.some((group) => group.id === activeList.groupId),
      ),
    );
  };

  const onDragOver = (event: DragOverEvent) => {
    const overId = event.over ? String(event.over.id) : null;
    if (!overId || draggingGroup) {
      setDragOverGroup(null);
      setDragOverId(null);
      return;
    }
    setDragOverId(overId);
    if (overId === UNGROUPED_START_ID || overId === UNGROUPED_END_ID) {
      setDragOverGroup(null);
      return;
    }
    const key = groupKeyFor(overId);
    setDragOverGroup(key === UNGROUPED_KEY ? null : key);
  };

  const onDragCancel = () => {
    setDragging(false);
    setDraggingGroup(null);
    setDraggingNested(false);
    setDragOverGroup(null);
    setDragOverId(null);
  };

  const onDragEnd = (event: DragEndEvent) => {
    setDragging(false);
    setDraggingGroup(null);
    setDraggingNested(false);
    setDragOverGroup(null);
    setDragOverId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    const moved =
      overId === UNGROUPED_END_ID
        ? moveSidebarItem(topItems, activeId, UNGROUPED_START_ID, {
            ungroupPosition: "end",
          })
        : moveSidebarItem(topItems, activeId, overId, {
            ungroupPosition: "start",
          });
    if (moved) reorganizeSidebar(moved);
  };

  const createGroup = () => {
    const id = addGroup();
    setAutoRenameId(id);
  };

  const syncStatusText = sync.running
    ? t("sync.statusRunning")
    : sync.error
      ? t("sync.statusError")
      : db.settings.webdavUrl
        ? db.settings.lastSyncAt
          ? new Date(db.settings.lastSyncAt).toLocaleTimeString(locale, {
              hour: "2-digit",
              minute: "2-digit",
            })
          : t("sync.statusNotSynced")
        : t("settings.notConfigured");

  const addListToGroup = (groupId: string) => {
    if (collapsedGroups.includes(groupId)) toggleGroupCollapsed(groupId);
    const id = addList(t("list.untitled"), groupId);
    if (id) setView({ type: "list", id });
  };

  // Enter 与失焦都提交；空白名称视为取消
  const commitNewList = () => {
    const name = newName.trim();
    setAdding(false);
    setNewName("");
    if (!name) return;
    const id = addList(name);
    if (id) setView({ type: "list", id });
  };

  const moveListToGroup = (listId: string, groupId?: string) => {
    if (groupId && collapsedGroups.includes(groupId)) {
      toggleGroupCollapsed(groupId);
    }
    const moved = moveSidebarItem(
      topItems,
      listId,
      `group:${groupId ?? UNGROUPED_SECTION_KEY}`,
      { ungroupPosition: "after-source-group" },
    );
    if (moved) reorganizeSidebar(moved);
  };

  const listRow = (list: TaskList) => (
    <SortableListRow
      key={list.id}
      list={list}
      count={perList[list.id] ?? 0}
      active={view.type === "list" && view.id === list.id}
      showAccentDot={
        db.settings.showListAccentDots !== false && Boolean(list.theme?.accent)
      }
      groups={groups}
      onRename={(name) => renameList(list.id, name)}
      onDelete={() =>
        confirmDelete({
          title: t("list.deleteTitle"),
          message: t("list.deleteMessage", { name: list.name }),
          confirmLabel: t("common.delete"),
          danger: true,
          onConfirm: () => deleteList(list.id),
        })
      }
      onMoveToGroup={(groupId) => moveListToGroup(list.id, groupId)}
      onSelect={() => setView({ type: "list", id: list.id })}
    />
  );

  if (collapsed) {
    const defaultListName = defaultList
      ? displayListName(defaultList, locale)
      : t("list.defaultName");
    return (
      <aside
        className="sidebar sidebar-rail"
        aria-label={t("desktop.sidebarExpand")}
      >
        <button
          type="button"
          className="sidebar-rail-btn"
          onClick={onExpand}
          title={t("desktop.sidebarExpand")}
          aria-label={t("desktop.sidebarExpand")}
          aria-expanded={false}
        >
          <PanelLeftOpenIcon size={16} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          className="sidebar-rail-logo"
          onClick={onExpand}
          title={t("desktop.sidebarToggleShortcut")}
          aria-label={t("desktop.sidebarExpand")}
        >
          <img
            src={avatarUrl ?? assetUrl("logo.png")}
            alt=""
            onError={avatarUrl ? onAvatarError : undefined}
          />
        </button>
        <div className="sidebar-divider" />
        <button
          type="button"
          className="sidebar-rail-btn"
          onClick={() => {
            onExpand?.();
            focusSearch();
          }}
          title={t("search.shortcutHint")}
          aria-label={t("common.search")}
        >
          <SearchIcon size={16} strokeWidth={1.5} />
        </button>
        <div className="sidebar-rail-nav">
          <button
            type="button"
            className={`sidebar-rail-btn ${
              view.type === "smart" && view.id === "myday" ? "active" : ""
            }`}
            onClick={() => setView({ type: "smart", id: "myday" })}
            title={t("view.myday")}
            aria-label={t("view.myday")}
            aria-current={
              view.type === "smart" && view.id === "myday" ? "page" : undefined
            }
          >
            <SunIcon
              size={16}
              strokeWidth={1.5}
              style={{ color: "var(--accent)" }}
            />
          </button>
          <button
            type="button"
            className={`sidebar-rail-btn ${
              view.type === "list" && view.id === DEFAULT_LIST_ID ? "active" : ""
            }`}
            onClick={() => setView({ type: "list", id: DEFAULT_LIST_ID })}
            title={defaultListName}
            aria-label={defaultListName}
            aria-current={
              view.type === "list" && view.id === DEFAULT_LIST_ID
                ? "page"
                : undefined
            }
          >
            <HomeIcon size={16} strokeWidth={1.5} />
          </button>
          {SMART_ITEMS.filter(({ id }) =>
            isSmartViewVisible(db, id, counts, view),
          ).map(({ id, labelKey, Icon, color }) => {
            const active = view.type === "smart" && view.id === id;
            const count = counts[id];
            return (
              <button
                key={id}
                type="button"
                className={`sidebar-rail-btn ${active ? "active" : ""}`}
                onClick={() => setView({ type: "smart", id })}
                title={t(labelKey)}
                aria-label={t(labelKey)}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={16} strokeWidth={1.5} style={{ color }} />
                {id !== "completed" && id !== "calendar" && count > 0 ? (
                  <span className="sidebar-rail-badge">
                    {count > 99 ? "99+" : count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <div className="sidebar-rail-spacer" />
        <button
          type="button"
          className="sidebar-rail-btn"
          onClick={() => openSettings()}
          title={t("settings.title")}
          aria-label={t("settings.title")}
        >
          <SettingsIcon size={16} strokeWidth={1.5} />
        </button>
      </aside>
    );
  }

  return (
    <aside className={`sidebar ${dragging ? "drag-active" : ""}`}>
      <div className="brand-wrap" ref={accountRef}>
        <div
          className="brand"
          role="button"
          tabIndex={0}
          onClick={() => setAccountOpen((open) => !open)}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return;
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setAccountOpen((open) => !open);
            }
          }}
          aria-haspopup="menu"
          aria-expanded={accountOpen}
        >
          <button
            type="button"
            className={`brand-logo brand-avatar ${
              avatarUrl ? "has-photo" : "has-logo"
            }`}
            title={t("settings.changeAvatar")}
            onClick={(event) => {
              event.stopPropagation();
              void pickAvatar();
            }}
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt="" onError={onAvatarError} />
            ) : (
              <img src={assetUrl("logo.png")} alt="" />
            )}
          </button>
          <div className="brand-text">
            {profile.subtitle ? (
              <>
                <div className="brand-name">{profile.name}</div>
                <div className="brand-sub-row">
                  <span className="brand-sub">{profile.subtitle}</span>
                  <ChevronsUpDownIcon
                    size={12}
                    strokeWidth={1.75}
                    className="brand-dropdown-chevron"
                    aria-hidden="true"
                  />
                </div>
              </>
            ) : (
              <div className="brand-name-row">
                <span className="brand-name">{profile.name}</span>
                <ChevronsUpDownIcon
                  size={13}
                  strokeWidth={1.75}
                  className="brand-dropdown-chevron"
                  aria-hidden="true"
                />
              </div>
            )}
          </div>
        </div>
        <button
          type="button"
          className="sidebar-collapse-btn"
          onClick={(event) => {
            event.stopPropagation();
            updateSettings({ sidebarCollapsed: true });
          }}
          title={t("desktop.sidebarToggleShortcut")}
          aria-label={t("desktop.sidebarCollapse")}
          aria-expanded={!collapsed}
        >
          <PanelLeftCloseIcon size={16} strokeWidth={1.5} />
        </button>
        {accountOpen ? (
          <div className="menu account-menu" role="menu">
            <div className="account-head">
              <div className="account-title">{profile.name}</div>
              {profile.subtitle ? (
                <div className="account-sub">{profile.subtitle}</div>
              ) : null}
            </div>
            <div className="sep" />
            <button
              role="menuitem"
              onClick={() => {
                const configured = Boolean(
                  db.settings.webdavUrl && db.settings.webdavUser,
                );
                if (!configured || sync.error) {
                  setAccountOpen(false);
                  openDialog("sync");
                } else if (!sync.running) {
                  void syncNow();
                }
              }}
              onContextMenu={(event) => {
                event.preventDefault();
                setAccountOpen(false);
                openDialog("sync");
              }}
            >
              <CloudIcon />
              <span>{t("sync.short")}</span>
              <span className="account-status">{syncStatusText}</span>
            </button>
            <button
              role="menuitem"
              onClick={() => {
                setAccountOpen(false);
                openSettings();
              }}
            >
              <SettingsIcon />
              <span>{t("settings.title")}</span>
            </button>
          </div>
        ) : null}
      </div>

      <div className="sidebar-search">
        <div className="search-box">
          <input
            ref={searchInputRef}
            value={query}
            placeholder={t("common.search")}
            aria-label={t("common.search")}
            title={t("search.shortcutHint")}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setQuery("");
                setSearchFocused(false);
                e.currentTarget.blur();
              } else if (e.key === "Enter" && query.trim()) {
                addRecentSearch(query);
              }
            }}
          />
          {query ? (
            <button
              type="button"
              className="search-clear-btn"
              aria-label={t("search.clear")}
              title={t("search.clear")}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setQuery("");
                searchInputRef.current?.focus();
              }}
            >
              <CloseIcon size={14} strokeWidth={2} />
            </button>
          ) : (
            <>
              {!searchFocused ? (
                <kbd className="search-kbd" aria-hidden="true">
                  Ctrl F
                </kbd>
              ) : null}
              <SearchIcon />
            </>
          )}
        </div>
        {searchFocused && !query.trim() && recentSearches.length > 0 ? (
          <div
            className="search-recent-popover"
            role="listbox"
            aria-label={t("search.recent")}
            onMouseDown={(e) => e.preventDefault()}
          >
            <div className="search-recent-head">
              <span>{t("search.recent")}</span>
              <button
                type="button"
                className="search-recent-clear"
                onClick={() => clearRecentSearches()}
              >
                {t("search.clearRecent")}
              </button>
            </div>
            {recentSearches.map((item) => (
              <div key={item} className="search-recent-row">
                <button
                  type="button"
                  className="search-recent-item"
                  onClick={() => {
                    setQuery(item);
                    addRecentSearch(item);
                    setSearchFocused(false);
                  }}
                >
                  <ClockIcon size={13} strokeWidth={1.6} />
                  <span>{item}</span>
                </button>
                <button
                  type="button"
                  className="search-recent-remove"
                  aria-label={t("search.removeRecent")}
                  onClick={() => removeRecentSearch(item)}
                >
                  <CloseIcon size={12} strokeWidth={1.9} />
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <div className="sidebar-scroll">
        <div
          className={`nav-item ${
            view.type === "smart" && view.id === "myday" ? "active" : ""
          }`}
          onClick={() => setView({ type: "smart", id: "myday" })}
        >
          <span className="nav-icon" style={{ color: "var(--accent)" }}>
            <SunIcon size={16} strokeWidth={1.5} />
          </span>
          <span className="nav-label">{t("view.myday")}</span>
        </div>

        <div
          className={`nav-item ${
            view.type === "list" && view.id === DEFAULT_LIST_ID ? "active" : ""
          }`}
          onClick={() => setView({ type: "list", id: DEFAULT_LIST_ID })}
        >
          <span
            className="nav-icon"
            style={defaultListAccent ? { color: defaultListAccent } : undefined}
          >
            <HomeIcon size={16} strokeWidth={1.5} />
          </span>
          <span className="nav-label">
            {defaultList ? displayListName(defaultList, locale) : t("list.defaultName")}
          </span>
          {(perList[DEFAULT_LIST_ID] ?? 0) > 0 ? (
            <span className="nav-count">{perList[DEFAULT_LIST_ID]}</span>
          ) : null}
        </div>

        {SMART_ITEMS.filter(({ id }) =>
          isSmartViewVisible(db, id, counts, view),
        ).map(({ id, labelKey, Icon, color }) => {
          const active = view.type === "smart" && view.id === id;
          const count = counts[id];
          return (
            <div
              key={id}
              className={`nav-item ${active ? "active" : ""}`}
              onClick={() => setView({ type: "smart", id })}
            >
              <span className="nav-icon" style={{ color }}>
                <Icon size={16} strokeWidth={1.5} />
              </span>
              <span className="nav-label">{t(labelKey)}</span>
              {id !== "completed" && id !== "calendar" && count > 0 ? (
                <span className="nav-count">{count}</span>
              ) : null}
            </div>
          );
        })}

        <div className="sidebar-divider" />

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
          onDragCancel={onDragCancel}
        >
          <SectionDropZone
            id={UNGROUPED_START_ID}
            // 仅在顶层首位为分组或拖动嵌套列表需置顶时提供顶部边缘落点，仅悬停其自身时高亮
            visible={
              dragging && !draggingGroup && (draggingNested || firstTopIsGroup)
            }
            active={
              !draggingGroup &&
              (draggingNested || firstTopIsGroup) &&
              dragOverId === UNGROUPED_START_ID
            }
          />

          <SortableContext
            items={topSortableIds}
            strategy={verticalListSortingStrategy}
          >
            {topItems.map((item) => {
              if (item.kind === "list") {
                const list = listMap.get(item.id);
                return list ? listRow(list) : null;
              }
              const group = groupMap.get(item.id);
              if (!group) return null;
              const groupLists = item.listIds
                .map((id) => listMap.get(id))
                .filter((l): l is TaskList => Boolean(l));
              return (
                <GroupRow
                  key={group.id}
                  group={group}
                  collapsed={collapsedGroups.includes(group.id)}
                  empty={groupLists.length === 0}
                  dropTarget={dragOverGroup === group.id}
                  autoRename={autoRenameId === group.id}
                  onRenameHandled={() => setAutoRenameId(null)}
                  onToggle={() => toggleGroupCollapsed(group.id)}
                  onRename={(name) => renameGroup(group.id, name)}
                  onDelete={() => {
                    if (groupLists.length === 0) {
                      confirmDelete({
                        title: t("group.deleteTitle"),
                        message: t("group.deleteMessage", { name: group.name }),
                        confirmLabel: t("common.delete"),
                        danger: true,
                        onConfirm: () => deleteGroup(group.id),
                      });
                    } else {
                      deleteGroup(group.id);
                    }
                  }}
                  onAddList={() => addListToGroup(group.id)}
                >
                  <SortableContext
                    items={groupLists.map((l) => l.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {groupLists.map(listRow)}
                  </SortableContext>
                </GroupRow>
              );
            })}
          </SortableContext>

          <SectionDropZone
            id={UNGROUPED_END_ID}
            // 底部落点：支持从分组直接往下拖出到最下方，或在底部分组下方置底普通清单
            visible={
              dragging && !draggingGroup && (draggingNested || lastTopIsGroup)
            }
            active={
              !draggingGroup &&
              (draggingNested || lastTopIsGroup) &&
              dragOverId === UNGROUPED_END_ID
            }
          />

          {adding ? (
            <div ref={addRowRef} className="nav-item" style={{ background: "var(--hover)" }}>
              <span className="nav-icon">
                <span
                  className="nav-list-glyph"
                  style={{ color: "var(--accent)" }}
                >
                  <ListLinesIcon size={16} strokeWidth={1.5} />
                </span>
              </span>
              <input
                autoFocus
                className="step-input"
                placeholder={t("list.nameLabel")}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitNewList();
                  } else if (e.key === "Escape") {
                    setAdding(false);
                    setNewName("");
                  }
                }}
                onBlur={commitNewList}
              />
            </div>
          ) : null}
        </DndContext>
      </div>

      <div className="sidebar-footer">
        <div className="sidebar-new-row">
          <button
            className="sidebar-action"
            onClick={() => {
              setNewName("");
              setAdding(true);
            }}
          >
            <PlusIcon />
            <span>{t("list.new")}</span>
          </button>
          <button
            className="sidebar-action icon-only"
            title={t("group.createNew")}
            aria-label={t("group.createNew")}
            onClick={createGroup}
          >
            <NewGroupIcon strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </aside>
  );
}

function SectionDropZone({
  id,
  visible,
  active,
}: {
  id: string;
  visible: boolean;
  active: boolean;
}) {
  const { setNodeRef } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`group-drop-zone ${visible ? "can-drop" : ""} ${active ? "over" : ""}`}
      aria-hidden
    />
  );
}

function SortableListRow({
  list,
  count,
  active,
  showAccentDot,
  groups,
  onSelect,
  onRename,
  onDelete,
  onMoveToGroup,
}: {
  list: TaskList;
  count: number;
  active: boolean;
  showAccentDot: boolean;
  groups: TaskGroup[];
  onSelect: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  onMoveToGroup: (groupId?: string) => void;
}) {
  const { t } = useI18n();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: list.id });
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);
  const [submenuTop, setSubmenuTop] = useState(-4);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(list.name);
  const menuRef = useRef<HTMLDivElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!moveOpen || !flyoutRef.current || !submenuRef.current) return;
    const flyRect = flyoutRef.current.getBoundingClientRect();
    const subHeight = submenuRef.current.offsetHeight;
    const margin = 8;
    const desiredTop = flyRect.top - 4;
    const clampedTop = Math.max(
      margin,
      Math.min(desiredTop, window.innerHeight - subHeight - margin),
    );
    setSubmenuTop(clampedTop - flyRect.top);
  }, [moveOpen, groups.length, list.groupId]);
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1,
  };

  useEffect(() => {
    if (!menuPos) return;
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuPos(null);
        setMoveOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuPos(null);
        setMoveOpen(false);
      } else if (event.key === "Delete") {
        setMenuPos(null);
        setMoveOpen(false);
        onDelete();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuPos, onDelete]);

  const closeMenu = () => {
    setMenuPos(null);
    setMoveOpen(false);
  };

  const startRename = () => {
    setDraft(list.name);
    setEditing(true);
    closeMenu();
  };

  const finishRename = (commit: boolean) => {
    setEditing(false);
    if (!commit) return;
    const value = draft.trim();
    if (value && value !== list.name) onRename(value);
  };

  const display = splitLeadingEmoji(list.name);
  const iconEmoji = display.emoji ?? list.theme?.emoji;
  const label = display.emoji ? display.text || display.emoji : list.name;

  return (
    <>
      <div
        ref={setNodeRef}
        style={style}
        className={`nav-item ${active ? "active" : ""}`}
        onClick={onSelect}
        onContextMenu={(event) => {
          event.preventDefault();
          const width = 240;
          const height = 200;
          setMoveOpen(false);
          setMenuPos({
            x: Math.min(event.clientX, window.innerWidth - width),
            y: Math.min(event.clientY, window.innerHeight - height),
          });
        }}
        {...attributes}
        {...listeners}
      >
        <span className="nav-icon">
          {iconEmoji ? (
            <span className="nav-emoji">{iconEmoji}</span>
          ) : (
            <span
              className="nav-list-glyph"
              style={{
                color: listAccentColor(
                  list.theme,
                  document.documentElement.dataset.theme === "dark",
                ),
              }}
            >
              <ListLinesIcon size={16} strokeWidth={1.5} />
            </span>
          )}
        </span>
        {editing ? (
          <input
            className="nav-rename-input"
            autoFocus
            value={draft}
            aria-label={t("list.nameLabel")}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => finishRename(true)}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                finishRename(true);
              } else if (e.key === "Escape") {
                e.stopPropagation();
                finishRename(false);
              }
            }}
          />
        ) : (
          <span className="nav-label">{label}</span>
        )}
        <span className="nav-trailing">
          {showAccentDot ? (
            <span
              className="nav-accent-dot"
              style={{
                backgroundColor: listAccentColor(
                  list.theme,
                  document.documentElement.dataset.theme === "dark",
                ),
              }}
              aria-hidden="true"
            />
          ) : null}
          <span className="nav-count-slot">
            {count > 0 ? <span className="nav-count">{count}</span> : null}
          </span>
        </span>
      </div>

      {menuPos
        ? createPortal(
            <div
              ref={menuRef}
              className="menu list-menu"
              role="menu"
              aria-label={t("list.menuAria", { name: list.name })}
              style={{ position: "fixed", left: menuPos.x, top: menuPos.y }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            >
              <button role="menuitem" onClick={startRename}>
                <EditIcon /> {t("list.rename")}
              </button>
              {groups.length > 0 ? (
                <div
                  ref={flyoutRef}
                  className="list-menu-flyout"
                  onMouseEnter={() => setMoveOpen(true)}
                  onMouseLeave={() => setMoveOpen(false)}
                >
                  <button
                    role="menuitem"
                    aria-haspopup="menu"
                    aria-expanded={moveOpen}
                    onClick={() => setMoveOpen((open) => !open)}
                  >
                    <FolderIcon /> {t("list.moveToEllipsis")}
                    <span className="menu-caret">
                      <ChevronRightIcon size={16} strokeWidth={1.5} />
                    </span>
                  </button>
                  {moveOpen ? (
                    <div
                      ref={submenuRef}
                      className="menu list-submenu"
                      style={{ top: submenuTop }}
                      role="menu"
                      aria-label={t("list.moveToGroup")}
                    >
                      {groups.map((group) => {
                        const current = list.groupId === group.id;
                        return (
                          <button
                            key={group.id}
                            role="menuitemradio"
                            aria-checked={current}
                            onClick={() => {
                              closeMenu();
                              if (!current) onMoveToGroup(group.id);
                            }}
                          >
                            <GroupIcon />
                            <span>{group.name}</span>
                            {current ? (
                              <span className="menu-check">
                                <CheckSmallIcon size={14} strokeWidth={2} />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                      {list.groupId ? (
                        <button
                          role="menuitem"
                          onClick={() => {
                            closeMenu();
                            onMoveToGroup(undefined);
                          }}
                        >
                          <UngroupIcon /> {t("list.removeFromGroup")}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div className="sep" />
              <button
                role="menuitem"
                className="danger"
                onClick={() => {
                  closeMenu();
                  onDelete();
                }}
              >
                <TrashIcon /> {t("list.delete")}
                <span className="menu-hint">Delete</span>
              </button>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
