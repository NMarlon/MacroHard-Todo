import { create } from "zustand";
import Papa from "papaparse";
import type { PlatformAdapter } from "./adapter";
import {
  isValidLanguageSetting,
  resolveLocale,
  setActiveLocale,
  t,
} from "../i18n";
import { createLogger, formatLogError } from "../logging/logger";
import {
  RECENT_SEARCHES_KEY,
  pushRecentSearch,
  removeRecentSearch as removeRecentSearchEntry,
} from "../domain/search";
import {
  DEFAULT_LIST_ID,
  DEFAULT_SETTINGS,
  SHARED_PROFILE_KEY,
  activeGroups,
  activeLists,
  activeTasks,
  createDB,
  createGroup,
  createStep,
  createTask,
  displayListName,
  ensureDefaultList,
  isValidAppBadgeMode,
  isValidMyDayRolloverMode,
  isValidWeekStartsOn,
  newDeviceId,
  normalizeDesktopWidgetInstances,
  normalizeDesktopWidgetSettings,
  nowMs,
  resolveProfile,
  uid,
  type DB,
  type ListTheme,
  type RecurrenceRule,
  type Settings,
  type SharedProfile,
  type SortKey,
  type Step,
  type Task,
  type TaskKind,
  type TaskReminder,
  type TaskTimeblock,
} from "../domain/model";
import { buildNextTask, nextDateForTask } from "../domain/recurrence";
import {
  isEventTask,
  isValidHHmm,
  isValidISODate,
  normalizeTaskSchedule,
  resolveTaskKind,
  sanitizeTaskReminders,
  sanitizeTaskTimeblock,
} from "../domain/schedule";
import { mergeDB } from "../sync/merge";
import { doSyncWith, resolveDataUrl, type SyncConfig } from "../sync/syncClient";
import {
  defaultCollapsedSections,
  eligibleMyDayRolloverTasks,
  sidebarItems,
  type SidebarItem,
  type View,
} from "../domain/views";
import { dateToISO, todayISO, yesterdayISO } from "../domain/dates";

const LS_KEY = "macrohard-todo-db";
const DEVICE_KEY = "mht-device-id";
const UPLOADED_KEY = "mht-uploaded-attachments";
/** 开启「操作后自动同步」后的防抖延迟（ms），合并连续编辑请求并避免 WebDAV 限流 */
export const REALTIME_SYNC_DEBOUNCE_MS = 1500;

export type DialogKind = "sync" | "migration" | "agent" | null;

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface SyncStatus {
  running: boolean;
  message: string | null;
  error: string | null;
}

export interface StoreState {
  db: DB;
  ready: boolean;
  view: View;
  selectedTaskId: string | null;
  query: string;
  saving: "idle" | "saving" | "saved" | "error";
  saveError: string | null;
  sync: SyncStatus;
  settingsOpen: boolean;
  dialog: DialogKind;
  confirm: ConfirmRequest | null;
  quickAddNonce: number;
  searchNonce: number;
  recentSearches: string[];
  loadWarning: string | null;
  pendingRolloverTaskIds: string[];

  init: () => Promise<void>;
  checkMyDayRollover: (today?: string) => void;
  acceptMyDayRollover: (today?: string) => void;
  dismissMyDayRollover: (today?: string) => void;
  setView: (view: View) => void;
  selectTask: (id: string | null) => void;
  setQuery: (q: string) => void;
  openSettings: () => void;
  closeSettings: () => void;
  openDialog: (dialog: DialogKind) => void;
  confirmDelete: (req: ConfirmRequest) => void;
  closeConfirm: () => void;
  focusQuickAdd: () => void;
  focusSearch: () => void;
  addRecentSearch: (q: string) => void;
  removeRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;

  addList: (name: string, groupId?: string) => string | null;
  renameList: (id: string, name: string) => void;
  setListTheme: (id: string, theme: ListTheme | undefined) => void;
  setShared: (key: string, value: unknown) => void;
  deleteList: (id: string) => void;
  reorganizeLists: (entries: { id: string; groupId?: string }[]) => void;
  reorganizeSidebar: (items: SidebarItem[]) => void;

  addGroup: (name?: string) => string;
  renameGroup: (id: string, name: string) => void;
  reorderGroups: (orderedIds: string[]) => void;
  deleteGroup: (id: string) => void;
  toggleGroupCollapsed: (id: string) => void;
  toggleSection: (viewKey: string, sectionKey: string) => void;

  addTask: (input: {
    listId: string;
    title: string;
    kind?: TaskKind;
    startDate?: string;
    startTime?: string;
    dueDate?: string;
    dueTime?: string;
    isAllDay?: boolean;
    reminders?: TaskReminder[];
    reminderAt?: number;
    recurrence?: RecurrenceRule;
    myDay?: boolean | string;
    importance?: "normal" | "high";
  }) => string | null;
  updateTask: (id: string, patch: Partial<Task>) => void;
  toggleComplete: (id: string) => void;
  deleteTask: (id: string) => void;
  restoreTask: (id: string) => void;
  reorderTasks: (listId: string, ids: string[]) => void;
  reorderTaskIds: (ids: string[]) => void;
  moveTask: (id: string, listId: string) => void;
  duplicateTask: (id: string) => void;
  toggleImportance: (id: string) => void;
  setMyDay: (id: string, date: string | null) => void;
  setTaskTimeblock: (id: string, timeblock: TaskTimeblock | null) => void;

  addStep: (taskId: string, title: string) => void;
  updateStep: (taskId: string, stepId: string, patch: Partial<Step>) => void;
  toggleStep: (taskId: string, stepId: string) => void;
  deleteStep: (taskId: string, stepId: string) => void;
  reorderSteps: (taskId: string, ids: string[]) => void;

  addAttachment: (taskId: string, srcPath: string) => Promise<void>;
  removeAttachment: (taskId: string, attachmentId: string) => void;
  ensureAttachment: (relPath: string) => Promise<boolean>;

  updateSettings: (patch: Partial<Settings>, options?: { debounceSave?: boolean }) => void;
  updateProfile: (patch: Partial<SharedProfile>) => void;
  setSort: (key: string, sort: SortKey) => void;

  exportJson: (path: string) => Promise<void>;
  importJson: (path: string) => Promise<void>;
  exportCsv: (path: string) => Promise<void>;
  importCsv: (path: string) => Promise<void>;

  syncNow: (mode?: "poll") => Promise<void>;
  checkRemote: () => Promise<void>;
  replaceDb: (db: DB) => void;
}

export function normalizeDb(raw: Partial<DB>): DB {
  const deviceId = raw.deviceId || newDeviceId();
  const normalizedWidgetInstances = normalizeDesktopWidgetInstances(
    raw.settings?.desktopWidgets,
    raw.settings?.desktopWidget,
  );
  const mergedSettings: Settings = {
    ...DEFAULT_SETTINGS,
    ...(raw.settings ?? {}),
    language: isValidLanguageSetting(raw.settings?.language)
      ? raw.settings.language
      : DEFAULT_SETTINGS.language,
    appBadgeMode: isValidAppBadgeMode(raw.settings?.appBadgeMode)
      ? raw.settings.appBadgeMode
      : DEFAULT_SETTINGS.appBadgeMode,
    weekStartsOn: isValidWeekStartsOn(raw.settings?.weekStartsOn)
      ? raw.settings.weekStartsOn
      : DEFAULT_SETTINGS.weekStartsOn,
    showOverdueInMyDay:
      typeof raw.settings?.showOverdueInMyDay === "boolean"
        ? raw.settings.showOverdueInMyDay
        : DEFAULT_SETTINGS.showOverdueInMyDay,
    myDayRollover: isValidMyDayRolloverMode(raw.settings?.myDayRollover)
      ? raw.settings.myDayRollover
      : DEFAULT_SETTINGS.myDayRollover,
    myDayRolloverWatermark:
      typeof raw.settings?.myDayRolloverWatermark === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(raw.settings.myDayRolloverWatermark)
        ? raw.settings.myDayRolloverWatermark
        : undefined,
    desktopWidget: raw.settings?.desktopWidget
      ? normalizeDesktopWidgetSettings(raw.settings.desktopWidget)
      : undefined,
    // 旧库未配置小组件时不新增字段，避免影响未迁移数据的设置深比较；
    // 显式 [] 或迁移出的实例列表才写入 desktopWidgets。
    desktopWidgets:
      Array.isArray(raw.settings?.desktopWidgets) ||
      normalizedWidgetInstances.length > 0
        ? normalizedWidgetInstances
        : undefined,
    autoCheckUpdates:
      typeof raw.settings?.autoCheckUpdates === "boolean"
        ? raw.settings.autoCheckUpdates
        : DEFAULT_SETTINGS.autoCheckUpdates,
    includePrereleaseUpdates:
      typeof raw.settings?.includePrereleaseUpdates === "boolean"
        ? raw.settings.includePrereleaseUpdates
        : undefined,
    lastUpdateCheckAt:
      typeof raw.settings?.lastUpdateCheckAt === "number" &&
      Number.isFinite(raw.settings.lastUpdateCheckAt)
        ? raw.settings.lastUpdateCheckAt
        : undefined,
    skippedUpdateVersion:
      typeof raw.settings?.skippedUpdateVersion === "string" &&
      raw.settings.skippedUpdateVersion.trim()
        ? raw.settings.skippedUpdateVersion.trim()
        : undefined,
    sidebarCollapsed:
      typeof raw.settings?.sidebarCollapsed === "boolean"
        ? raw.settings.sidebarCollapsed
        : DEFAULT_SETTINGS.sidebarCollapsed,
    hapticsEnabled:
      typeof raw.settings?.hapticsEnabled === "boolean"
        ? raw.settings.hapticsEnabled
        : DEFAULT_SETTINGS.hapticsEnabled,
    eventsEnabled:
      typeof raw.settings?.eventsEnabled === "boolean"
        ? raw.settings.eventsEnabled
        : DEFAULT_SETTINGS.eventsEnabled,
    timeblocksEnabled:
      typeof raw.settings?.timeblocksEnabled === "boolean"
        ? raw.settings.timeblocksEnabled
        : DEFAULT_SETTINGS.timeblocksEnabled,
    showListAccentDots:
      typeof raw.settings?.showListAccentDots === "boolean"
        ? raw.settings.showListAccentDots
        : DEFAULT_SETTINGS.showListAccentDots,
    webdavAutoSyncOnChange:
      typeof raw.settings?.webdavAutoSyncOnChange === "boolean"
        ? raw.settings.webdavAutoSyncOnChange
        : DEFAULT_SETTINGS.webdavAutoSyncOnChange,
    smartListVisibility: {
      ...DEFAULT_SETTINGS.smartListVisibility,
      ...(raw.settings?.smartListVisibility ?? {}),
    },
  };
  return ensureDefaultList({
    schemaVersion: 1,
    deviceId,
    lists: Array.isArray(raw.lists) ? raw.lists : [],
    groups: Array.isArray(raw.groups) ? raw.groups : [],
    tasks: Array.isArray(raw.tasks)
      ? raw.tasks.map((t) => {
          const startDate = isValidISODate(t.startDate) ? t.startDate : undefined;
          const kind = startDate ? "event" : "todo";
          const isEvent = kind === "event";
          return {
            ...t,
            kind,
            completed: isEvent ? false : Boolean(t.completed),
            completedAt: isEvent ? undefined : t.completedAt,
            startDate,
            startTime:
              isEvent && isValidHHmm(t.startTime)
                ? t.startTime
                : undefined,
            isAllDay: typeof t.isAllDay === "boolean" ? t.isAllDay : undefined,
            timeblock: isEvent ? undefined : sanitizeTaskTimeblock(t.timeblock),
            reminders: sanitizeTaskReminders(t.reminders),
            recurrence: isEvent ? undefined : t.recurrence,
            steps: Array.isArray(t.steps) ? t.steps : [],
            attachments: Array.isArray(t.attachments) ? t.attachments : [],
          };
        })
      : [],
    shared: raw.shared && typeof raw.shared === "object" ? raw.shared : {},
    settings: mergedSettings,
  });
}

async function remoteBase(settings: Settings): Promise<string> {
  return resolveDataUrl(settings.webdavUrl ?? "").replace(/data\.json$/, "");
}

function normalizeRemoteScope(base: string): string {
  const trimmed = base.trim().replace(/\/+$/, "");
  try {
    const u = new URL(trimmed);
    u.username = "";
    u.password = "";
    return u.toString().replace(/\/+$/, "");
  } catch {
    return trimmed;
  }
}

function uploadedAttachmentKey(
  base: string,
  user: string,
  relPath: string,
): string {
  return `${normalizeRemoteScope(base)}|${user.trim()}|${relPath}`;
}

function parseUploadedAttachments(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    // 仅保留带远端作用域的新格式 `<base>|<user>|<relPath>`；
    // 旧版裸 `relPath` 条目自动丢弃，促使首次升级后按当前 WebDAV 远端补传本地已有头像/附件。
    return new Set(
      parsed.filter(
        (item): item is string =>
          typeof item === "string" && item.includes("|"),
      ),
    );
  } catch {
    return new Set();
  }
}

function nextMixedSidebarOrder(db: DB): number | undefined {
  const groups = activeGroups(db);
  const knownGroups = new Set(groups.map((g) => g.id));
  const topLists = activeLists(db).filter(
    (l) => l.id !== DEFAULT_LIST_ID && (!l.groupId || !knownGroups.has(l.groupId)),
  );
  const orders: number[] = [];
  for (const list of topLists) {
    if (typeof list.sidebarOrder === "number") orders.push(list.sidebarOrder);
  }
  for (const group of groups) {
    if (typeof group.sidebarOrder === "number") orders.push(group.sidebarOrder);
  }
  if (orders.length === 0) return undefined;
  return Math.max(-1, ...orders) + 1;
}

export function createTodoStore(adapter: PlatformAdapter) {
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let realtimeSyncTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingRealtimeSync = false;
  let initializing = false;

  const kvGetSafe = async (key: string): Promise<string | null> => {
    try {
      return await adapter.kvGet(key);
    } catch {
      return null;
    }
  };

  const log = createLogger("core.store");

  const kvSetSafe = async (key: string, value: string): Promise<void> => {
    try {
      await adapter.kvSet(key, value);
    } catch (err) {
      log.debug("kvSet failed", { key, error: formatLogError(err) });
    }
  };

  return create<StoreState>((set, get) => {
    // A validator is valid only for the exact immutable snapshot applied locally.
    let checked: { db: DB; etag?: string; nextCheck: number } | undefined;
    let cooldown: { url: string; user: string; until: number } | undefined;
    const persist = async (db: DB) => {
      set({ saving: "saving" });
      try {
        await adapter.saveDb(db);
        set({ saving: "saved", saveError: null });
        try {
          await adapter.onDbSaved?.(db);
        } catch (err) {
          /* 小组件/通知刷新失败不影响主保存状态 */
          log.warn("onDbSaved hook failed", { error: formatLogError(err) });
        }
      } catch (err) {
        log.error("saveDb failed, falling back to kv cache", {
          error: formatLogError(err),
        });
        await kvSetSafe(LS_KEY, JSON.stringify(db));
        set({ saving: "error", saveError: String(err) });
      }
    };

    const schedule = (db: DB, immediate = false) => {
      if (!get().ready) {
        log.warn("skip persist before store init completes");
        return;
      }
      if (saveTimer) clearTimeout(saveTimer);
      if (immediate) {
        void persist(db);
        return;
      }
      saveTimer = setTimeout(() => void persist(db), 300);
    };

    const cancelRealtimeSync = () => {
      if (realtimeSyncTimer) {
        clearTimeout(realtimeSyncTimer);
        realtimeSyncTimer = null;
      }
      pendingRealtimeSync = false;
    };

    const scheduleRealtimeSync = () => {
      if (!get().ready) return;
      const s = get().db.settings;
      if (!s.webdavAutoSyncOnChange || !s.webdavUrl || !s.webdavUser) return;
      if (get().sync.running) {
        pendingRealtimeSync = true;
        return;
      }
      if (realtimeSyncTimer) clearTimeout(realtimeSyncTimer);
      realtimeSyncTimer = setTimeout(() => {
        realtimeSyncTimer = null;
        const latest = get();
        const cfg = latest.db.settings;
        if (
          !latest.ready ||
          !cfg.webdavAutoSyncOnChange ||
          !cfg.webdavUrl ||
          !cfg.webdavUser
        ) {
          return;
        }
        if (latest.sync.running) {
          pendingRealtimeSync = true;
          return;
        }
        void latest.syncNow();
      }, REALTIME_SYNC_DEBOUNCE_MS);
    };

    const commit = (fn: (db: DB) => DB, immediate = false) => {
      const prev = get().db;
      const next = fn(prev);
      set({ db: next });
      schedule(next, immediate);
      const syncedDataChanged =
        next.lists !== prev.lists ||
        next.groups !== prev.groups ||
        next.tasks !== prev.tasks ||
        next.shared !== prev.shared;
      if (syncedDataChanged) {
        scheduleRealtimeSync();
      }
    };

    const touch = (deviceId: string) => ({
      updatedAt: nowMs(),
      updatedBy: deviceId,
    });

    const updateTaskWith = (id: string, fn: (t: Task, deviceId: string) => Task) => {
      commit((db) => ({
        ...db,
        tasks: db.tasks.map((t) => (t.id === id ? fn(t, db.deviceId) : t)),
      }));
    };

    const initialDeviceId = (() => {
      try {
        return adapter.kvGetSync?.(DEVICE_KEY) || newDeviceId();
      } catch {
        return newDeviceId();
      }
    })();

    return {
      db: createDB(initialDeviceId),
      ready: false,
      view: { type: "smart", id: "myday" },
      selectedTaskId: null,
      query: "",
      saving: "idle",
      saveError: null,
      sync: { running: false, message: null, error: null },
      settingsOpen: false,
      dialog: null,
      confirm: null,
      quickAddNonce: 0,
      searchNonce: 0,
      recentSearches: [],
      loadWarning: null,
      pendingRolloverTaskIds: [],

      init: async () => {
        if (get().ready || initializing) return;
        initializing = true;
        let raw: Partial<DB> | null = null;
        let warning: string | null = null;
        try {
          const res = await adapter.loadDb();
          raw = res.db;
          warning = res.warning ?? null;
        } catch {
          try {
            const text = await kvGetSafe(LS_KEY);
            if (text) raw = JSON.parse(text) as DB;
          } catch {
            raw = null;
          }
        }
        if (!raw) {
          const stored = (await kvGetSafe(DEVICE_KEY)) || newDeviceId();
          await kvSetSafe(DEVICE_KEY, stored);
          raw = createDB(stored);
        }
        const db = normalizeDb(raw);
        setActiveLocale(resolveLocale(db.settings.language));
        await kvSetSafe(DEVICE_KEY, db.deviceId);
        let recentSearches: string[] = [];
        try {
          const rawRecent = await kvGetSafe(RECENT_SEARCHES_KEY);
          if (rawRecent) {
            const parsed = JSON.parse(rawRecent) as unknown;
            if (Array.isArray(parsed)) {
              recentSearches = parsed
                .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
                .slice(0, 8);
            }
          }
        } catch {
          recentSearches = [];
        }
        set({ db, ready: true, loadWarning: warning, recentSearches });
        void persist(db);

        // 自动清理过期已完成任务（软删除，保证多端一致）
        const days = db.settings.autoPurgeCompletedDays;
        if (days > 0) {
          const cutoff = nowMs() - days * 86400000;
          const stale = db.tasks.filter(
            (t) => t.completed && !t.deletedAt && t.completedAt && t.completedAt < cutoff,
          );
          if (stale.length > 0) {
            const ids = new Set(stale.map((t) => t.id));
            commit(
              (d) => ({
                ...d,
                tasks: d.tasks.map((t) =>
                  ids.has(t.id)
                    ? { ...t, deletedAt: nowMs(), ...touch(d.deviceId) }
                    : t,
                ),
              }),
              true,
            );
          }
        }
        initializing = false;
        get().checkMyDayRollover();
      },

      checkMyDayRollover: (today = todayISO()) => {
        const db = get().db;
        const mode = db.settings.myDayRollover ?? "off";
        if (mode === "off") {
          if (get().pendingRolloverTaskIds.length > 0) {
            set({ pendingRolloverTaskIds: [] });
          }
          return;
        }
        const eligible = eligibleMyDayRolloverTasks(db, today);
        if (mode === "auto") {
          if (eligible.length > 0) {
            const ids = new Set(eligible.map((item) => item.id));
            commit(
              (d) => ({
                ...d,
                tasks: d.tasks.map((item) =>
                  ids.has(item.id)
                    ? { ...item, myDay: today, ...touch(d.deviceId) }
                    : item,
                ),
                settings: {
                  ...d.settings,
                  myDayRolloverWatermark: today,
                },
              }),
              true,
            );
          } else if (db.settings.myDayRolloverWatermark !== today) {
            commit(
              (d) => ({
                ...d,
                settings: {
                  ...d.settings,
                  myDayRolloverWatermark: today,
                },
              }),
              true,
            );
          }
          if (get().pendingRolloverTaskIds.length > 0) {
            set({ pendingRolloverTaskIds: [] });
          }
          return;
        }
        // mode === "prompt"
        const nextIds = eligible.map((item) => item.id);
        const prevIds = get().pendingRolloverTaskIds;
        if (
          nextIds.length !== prevIds.length ||
          nextIds.some((id, idx) => id !== prevIds[idx])
        ) {
          set({ pendingRolloverTaskIds: nextIds });
        }
      },

      acceptMyDayRollover: (today = todayISO()) => {
        const pending = new Set(get().pendingRolloverTaskIds);
        commit(
          (d) => ({
            ...d,
            tasks:
              pending.size > 0
                ? d.tasks.map((item) =>
                    pending.has(item.id) && !item.deletedAt && !item.completed
                      ? { ...item, myDay: today, ...touch(d.deviceId) }
                      : item,
                  )
                : d.tasks,
            settings: {
              ...d.settings,
              myDayRolloverWatermark: today,
            },
          }),
          true,
        );
        set({ pendingRolloverTaskIds: [] });
      },

      dismissMyDayRollover: (today = todayISO()) => {
        commit(
          (d) => ({
            ...d,
            settings: {
              ...d.settings,
              myDayRolloverWatermark: today,
            },
          }),
          true,
        );
        set({ pendingRolloverTaskIds: [] });
      },

      setView: (view) => set({ view, selectedTaskId: null, query: "" }),
      selectTask: (id) => set({ selectedTaskId: id }),
      setQuery: (q) =>
        set((s) => ({
          query: q,
          settingsOpen: q.trim() ? false : s.settingsOpen,
        })),
      openSettings: () => set({ settingsOpen: true, selectedTaskId: null }),
      closeSettings: () => set({ settingsOpen: false }),
      openDialog: (dialog) => set({ dialog }),
      confirmDelete: (req) => {
        if (!get().db.settings.confirmBeforeDelete) {
          req.onConfirm();
          return;
        }
        set({ confirm: req });
      },
      closeConfirm: () => set({ confirm: null }),
      focusQuickAdd: () =>
        set((s) => ({ settingsOpen: false, quickAddNonce: s.quickAddNonce + 1 })),

      focusSearch: () =>
        set((s) => ({ settingsOpen: false, searchNonce: s.searchNonce + 1 })),

      addRecentSearch: (q) => {
        const next = pushRecentSearch(get().recentSearches, q);
        set({ recentSearches: next });
        void kvSetSafe(RECENT_SEARCHES_KEY, JSON.stringify(next));
      },

      removeRecentSearch: (q) => {
        const next = removeRecentSearchEntry(get().recentSearches, q);
        set({ recentSearches: next });
        void kvSetSafe(RECENT_SEARCHES_KEY, JSON.stringify(next));
      },

      clearRecentSearches: () => {
        set({ recentSearches: [] });
        void kvSetSafe(RECENT_SEARCHES_KEY, "[]");
      },

      addList: (name, groupId) => {
        const trimmed = name.trim();
        if (!trimmed) return null;
        const db = get().db;
        const order = Math.max(-1, ...activeLists(db).map((l) => l.order)) + 1;
        const sidebarOrder = groupId ? undefined : nextMixedSidebarOrder(db);
        const now = nowMs();
        const id = uid("list");
        commit((d) => ({
          ...d,
          lists: [
            ...d.lists,
            {
              id,
              name: trimmed,
              order,
              ...(sidebarOrder !== undefined ? { sidebarOrder } : {}),
              groupId,
              createdAt: now,
              updatedAt: now,
              updatedBy: d.deviceId,
            },
          ],
        }));
        return id;
      },

      renameList: (id, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        commit((db) => ({
          ...db,
          lists: db.lists.map((l) =>
            l.id === id ? { ...l, name: trimmed, ...touch(db.deviceId) } : l,
          ),
        }));
      },

      setListTheme: (id, theme) => {
        commit((db) => ({
          ...db,
          lists: db.lists.map((l) =>
            l.id === id ? { ...l, theme, ...touch(db.deviceId) } : l,
          ),
        }));
      },

      setShared: (key, value) => {
        commit((db) => ({
          ...db,
          shared: {
            ...db.shared,
            [key]: { value, updatedAt: nowMs(), updatedBy: db.deviceId },
          },
        }));
      },

      deleteList: (id) => {
        if (id === DEFAULT_LIST_ID) return;
        const now = nowMs();
        commit((d) => {
          const moving = d.tasks
            .filter((t) => t.listId === id && !t.deletedAt)
            .sort((a, b) => a.order - b.order);
          let nextOrder =
            Math.max(
              -1,
              ...d.tasks
                .filter((t) => t.listId === DEFAULT_LIST_ID && !t.deletedAt)
                .map((t) => t.order),
            ) + 1;
          const movedOrders = new Map<string, number>();
          for (const task of moving) movedOrders.set(task.id, nextOrder++);

          return {
            ...d,
            lists: d.lists.map((l) =>
              l.id === id ? { ...l, deletedAt: now, ...touch(d.deviceId) } : l,
            ),
            tasks: d.tasks.map((t) =>
              movedOrders.has(t.id)
                ? {
                    ...t,
                    listId: DEFAULT_LIST_ID,
                    order: movedOrders.get(t.id)!,
                    ...touch(d.deviceId),
                  }
                : t,
            ),
          };
        });
        if (get().view.type === "list" && (get().view as { id: string }).id === id) {
          const first = activeLists(get().db)[0];
          set({
            view: first
              ? { type: "list", id: first.id }
              : { type: "smart", id: "myday" },
            selectedTaskId: null,
          });
        }
      },

      reorganizeLists: (entries) => {
        const orderMap = new Map(entries.map((entry, index) => [entry.id, index]));
        const groupMap = new Map(entries.map((entry) => [entry.id, entry.groupId]));
        commit((db) => ({
          ...db,
          lists: db.lists.map((l) =>
            orderMap.has(l.id)
              ? {
                  ...l,
                  order: orderMap.get(l.id)!,
                  groupId: groupMap.get(l.id),
                  ...touch(db.deviceId),
                }
              : l,
          ),
        }));
      },

      reorganizeSidebar: (items) => {
        const listUpdates = new Map<
          string,
          { order: number; groupId?: string; sidebarOrder?: number }
        >();
        const groupUpdates = new Map<
          string,
          { order: number; sidebarOrder: number }
        >();
        let nextListOrder = 0;
        let nextGroupOrder = 0;
        items.forEach((item, topIndex) => {
          if (item.kind === "list") {
            listUpdates.set(item.id, {
              order: nextListOrder++,
              groupId: undefined,
              sidebarOrder: topIndex,
            });
          } else {
            groupUpdates.set(item.id, {
              order: nextGroupOrder++,
              sidebarOrder: topIndex,
            });
            for (const listId of item.listIds) {
              listUpdates.set(listId, {
                order: nextListOrder++,
                groupId: item.id,
                sidebarOrder: undefined,
              });
            }
          }
        });

        commit((db) => ({
          ...db,
          lists: db.lists.map((l) => {
            const patch = listUpdates.get(l.id);
            if (!patch) return l;
            if (
              l.order === patch.order &&
              l.groupId === patch.groupId &&
              l.sidebarOrder === patch.sidebarOrder
            ) {
              return l;
            }
            return {
              ...l,
              order: patch.order,
              groupId: patch.groupId,
              sidebarOrder: patch.sidebarOrder,
              ...touch(db.deviceId),
            };
          }),
          groups: db.groups.map((g) => {
            const patch = groupUpdates.get(g.id);
            if (!patch) return g;
            if (
              g.order === patch.order &&
              g.sidebarOrder === patch.sidebarOrder
            ) {
              return g;
            }
            return {
              ...g,
              order: patch.order,
              sidebarOrder: patch.sidebarOrder,
              ...touch(db.deviceId),
            };
          }),
        }));
      },

      addGroup: (name) => {
        const db = get().db;
        const trimmed = name?.trim() || t("group.untitled");
        const order = Math.max(-1, ...activeGroups(db).map((g) => g.order)) + 1;
        const sidebarOrder = nextMixedSidebarOrder(db);
        const group = {
          ...createGroup(db.deviceId, trimmed, order),
          ...(sidebarOrder !== undefined ? { sidebarOrder } : {}),
        };
        commit((d) => ({
          ...d,
          groups: [...d.groups, group],
          settings: {
            ...d.settings,
            collapsedGroups: (d.settings.collapsedGroups ?? []).filter(
              (id) => id !== group.id,
            ),
          },
        }));
        return group.id;
      },

      renameGroup: (id, name) => {
        const trimmed = name.trim() || t("group.untitled");
        commit((db) => ({
          ...db,
          groups: db.groups.map((g) =>
            g.id === id ? { ...g, name: trimmed, ...touch(db.deviceId) } : g,
          ),
        }));
      },

      reorderGroups: (orderedIds) => {
        const orderMap = new Map(orderedIds.map((id, index) => [id, index]));
        commit((db) => ({
          ...db,
          groups: db.groups.map((g) =>
            orderMap.has(g.id)
              ? { ...g, order: orderMap.get(g.id)!, ...touch(db.deviceId) }
              : g,
          ),
        }));
      },

      deleteGroup: (id) => {
        const now = nowMs();
        commit((d) => {
          const hasMixed = nextMixedSidebarOrder(d) !== undefined;
          if (hasMixed) {
            const customLists = activeLists(d).filter(
              (l) => l.id !== DEFAULT_LIST_ID,
            );
            const currentItems = sidebarItems(customLists, activeGroups(d));
            const nextItems: SidebarItem[] = [];
            for (const item of currentItems) {
              if (item.kind === "group" && item.id === id) {
                for (const childId of item.listIds) {
                  nextItems.push({ kind: "list", id: childId });
                }
              } else {
                nextItems.push(item);
              }
            }
            const listUpdates = new Map<
              string,
              { order: number; groupId?: string; sidebarOrder?: number }
            >();
            const groupUpdates = new Map<
              string,
              { order: number; sidebarOrder: number }
            >();
            let nextListOrder = 0;
            let nextGroupOrder = 0;
            nextItems.forEach((item, topIndex) => {
              if (item.kind === "list") {
                listUpdates.set(item.id, {
                  order: nextListOrder++,
                  groupId: undefined,
                  sidebarOrder: topIndex,
                });
              } else {
                groupUpdates.set(item.id, {
                  order: nextGroupOrder++,
                  sidebarOrder: topIndex,
                });
                for (const childId of item.listIds) {
                  listUpdates.set(childId, {
                    order: nextListOrder++,
                    groupId: item.id,
                    sidebarOrder: undefined,
                  });
                }
              }
            });
            return {
              ...d,
              groups: d.groups.map((g) => {
                if (g.id === id) {
                  return { ...g, deletedAt: now, ...touch(d.deviceId) };
                }
                const patch = groupUpdates.get(g.id);
                if (
                  !patch ||
                  (g.order === patch.order &&
                    g.sidebarOrder === patch.sidebarOrder)
                ) {
                  return g;
                }
                return {
                  ...g,
                  order: patch.order,
                  sidebarOrder: patch.sidebarOrder,
                  ...touch(d.deviceId),
                };
              }),
              lists: d.lists.map((l) => {
                const patch = listUpdates.get(l.id);
                if (
                  !patch ||
                  (l.order === patch.order &&
                    l.groupId === patch.groupId &&
                    l.sidebarOrder === patch.sidebarOrder)
                ) {
                  return l;
                }
                return {
                  ...l,
                  order: patch.order,
                  groupId: patch.groupId,
                  sidebarOrder: patch.sidebarOrder,
                  ...touch(d.deviceId),
                };
              }),
              settings: {
                ...d.settings,
                collapsedGroups: (d.settings.collapsedGroups ?? []).filter(
                  (gid) => gid !== id,
                ),
              },
            };
          }

          const moving = d.lists
            .filter((l) => l.groupId === id && !l.deletedAt)
            .sort((a, b) => a.order - b.order);
          let nextOrder =
            Math.max(
              -1,
              ...d.lists
                .filter((l) => !l.deletedAt && !l.groupId)
                .map((l) => l.order),
            ) + 1;
          const movedOrders = new Map<string, number>();
          for (const list of moving) movedOrders.set(list.id, nextOrder++);

          return {
            ...d,
            groups: d.groups.map((g) =>
              g.id === id ? { ...g, deletedAt: now, ...touch(d.deviceId) } : g,
            ),
            lists: d.lists.map((l) =>
              movedOrders.has(l.id)
                ? {
                    ...l,
                    groupId: undefined,
                    order: movedOrders.get(l.id)!,
                    ...touch(d.deviceId),
                  }
                : l,
            ),
            settings: {
              ...d.settings,
              collapsedGroups: (d.settings.collapsedGroups ?? []).filter(
                (gid) => gid !== id,
              ),
            },
          };
        });
      },

      toggleGroupCollapsed: (id) => {
        commit((db) => {
          const current = db.settings.collapsedGroups ?? [];
          const collapsedGroups = current.includes(id)
            ? current.filter((gid) => gid !== id)
            : [...current, id];
          return { ...db, settings: { ...db.settings, collapsedGroups } };
        });
      },

      toggleSection: (viewKey, sectionKey) => {
        const current = get().db.settings.collapsedSections ?? {};
        const list = current[viewKey] ?? defaultCollapsedSections(viewKey);
        const next = list.includes(sectionKey)
          ? list.filter((key) => key !== sectionKey)
          : [...list, sectionKey];
        get().updateSettings({
          collapsedSections: { ...current, [viewKey]: next },
        });
      },

      addTask: ({
        listId,
        title,
        kind,
        startDate,
        startTime,
        dueDate,
        dueTime,
        isAllDay,
        reminders,
        reminderAt,
        recurrence,
        myDay,
        importance,
      }) => {
        const trimmed = title.trim();
        if (!trimmed) return null;
        const db = get().db;
        if (!db.lists.some((l) => l.id === listId && !l.deletedAt)) return null;
        const existingOrders = activeTasks(db)
          .filter((t) => t.listId === listId)
          .map((t) => t.order);
        const order =
          existingOrders.length === 0
            ? 0
            : db.settings.addTasksOnTop
              ? Math.min(...existingOrders) - 1
              : Math.max(...existingOrders) + 1;
        const resolvedMyDay =
          typeof myDay === "string" ? myDay : myDay ? todayISO() : null;
        const resolvedKind = resolveTaskKind({ kind, startDate });
        const schedule = normalizeTaskSchedule(
          {
            startDate,
            startTime,
            dueDate,
            dueTime,
            isAllDay,
            reminders,
            reminderAt,
            recurrence,
          },
          undefined,
          { kind: resolvedKind },
        );
        const task = createTask(db.deviceId, {
          listId,
          title: trimmed,
          kind: resolvedKind,
          ...schedule,
          myDay: resolvedKind === "event" ? null : resolvedMyDay,
          importance: importance ?? "normal",
          order,
        });
        commit((d) => ({ ...d, tasks: [...d.tasks, task] }));
        return task.id;
      },

      updateTask: (id, patch) => {
        updateTaskWith(id, (t, deviceId) => {
          // 类型创建后不可变：调度形态始终由任务现有 kind 决定；日程永不标记完成且不带时间块
          const kind: TaskKind = isEventTask(t) ? "event" : "todo";
          const merged =
            kind === "event"
              ? {
                  ...t,
                  ...patch,
                  kind,
                  completed: false,
                  completedAt: undefined,
                  timeblock: undefined,
                }
              : {
                  ...t,
                  ...patch,
                  kind,
                  timeblock:
                    "timeblock" in patch
                      ? sanitizeTaskTimeblock(patch.timeblock)
                      : sanitizeTaskTimeblock(t.timeblock),
                };
          const touchesSchedule = (
            [
              "startDate",
              "startTime",
              "dueDate",
              "dueTime",
              "isAllDay",
              "reminders",
              "reminderAt",
              "recurrence",
            ] as const
          ).some((key) => key in patch);
          const next = touchesSchedule
            ? { ...merged, ...normalizeTaskSchedule(merged, t, { kind }) }
            : merged;
          return { ...next, ...touch(deviceId) };
        });
      },

      toggleComplete: (id) => {
        const db = get().db;
        const task = db.tasks.find((t) => t.id === id && !t.deletedAt);
        if (!task) return;
        // 日程没有完成语义，忽略完成切换
        if (isEventTask(task)) return;
        const now = nowMs();
        if (!task.completed) {
          let nextTask: Task | null = null;
          const nextDate = nextDateForTask(task, dateToISO(new Date(now)));
          if (nextDate) {
            const key = `${task.seriesId ?? task.id}:${nextDate}`;
            const exists = db.tasks.some(
              (t) => !t.deletedAt && t.occurrenceKey === key,
            );
            if (!exists) nextTask = buildNextTask(db.deviceId, task, nextDate);
          }
          commit((d) => ({
            ...d,
            tasks: [
              ...d.tasks.map((t) =>
                t.id === id
                  ? {
                      ...t,
                      completed: true,
                      completedAt: now,
                      ...touch(d.deviceId),
                    }
                  : t,
              ),
              ...(nextTask ? [nextTask] : []),
            ],
          }));
          adapter.onFeedback?.("task-complete", db.settings);
          if (db.settings.playCompletionSound) {
            adapter.playCompletionSound?.();
          }
        } else {
          commit((d) => ({
            ...d,
            tasks: d.tasks.map((t) =>
              t.id === id
                ? {
                    ...t,
                    completed: false,
                    completedAt: undefined,
                    ...touch(d.deviceId),
                  }
                : t,
            ),
          }));
          adapter.onFeedback?.("task-uncomplete", db.settings);
        }
      },

      deleteTask: (id) => {
        const now = nowMs();
        updateTaskWith(id, (t, deviceId) => ({
          ...t,
          deletedAt: now,
          ...touch(deviceId),
        }));
        if (get().selectedTaskId === id) set({ selectedTaskId: null });
      },

      restoreTask: (id) => {
        updateTaskWith(id, (t, deviceId) => ({
          ...t,
          deletedAt: undefined,
          completed: false,
          completedAt: undefined,
          ...touch(deviceId),
        }));
      },

      reorderTasks: (listId, ids) => {
        commit((db) => {
          const orderMap = new Map(ids.map((id, index) => [id, index]));
          return {
            ...db,
            tasks: db.tasks.map((t) =>
              t.listId === listId && orderMap.has(t.id)
                ? { ...t, order: orderMap.get(t.id)!, ...touch(db.deviceId) }
                : t,
            ),
          };
        });
      },

      reorderTaskIds: (ids) => {
        commit((db) => {
          const orderMap = new Map(ids.map((id, index) => [id, index]));
          return {
            ...db,
            tasks: db.tasks.map((t) =>
              orderMap.has(t.id)
                ? { ...t, order: orderMap.get(t.id)!, ...touch(db.deviceId) }
                : t,
            ),
          };
        });
      },

      moveTask: (id, listId) => {
        const db = get().db;
        const order =
          Math.max(
            -1,
            ...activeTasks(db).filter((t) => t.listId === listId).map((t) => t.order),
          ) + 1;
        updateTaskWith(id, (t, deviceId) => ({
          ...t,
          listId,
          order,
          ...touch(deviceId),
        }));
      },

      duplicateTask: (id) => {
        const db = get().db;
        const src = db.tasks.find((t) => t.id === id && !t.deletedAt);
        if (!src) return;
        const now = nowMs();
        const copy: Task = {
          ...src,
          id: uid("task"),
          title: src.title,
          completed: false,
          completedAt: undefined,
          createdAt: now,
          updatedAt: now,
          updatedBy: db.deviceId,
          myDay: null,
          timeblock: undefined,
          steps: src.steps
            .filter((s) => !s.deletedAt)
            .map((s, i) => ({
              ...s,
              id: uid("step"),
              completed: false,
              order: i,
              updatedAt: now,
              updatedBy: db.deviceId,
              deletedAt: undefined,
            })),
          attachments: (src.attachments ?? []).filter((a) => !a.deletedAt),
          seriesId: undefined,
          occurrenceKey: undefined,
          sourceId: undefined,
          order: src.order + 0.5,
        };
        commit((d) => ({ ...d, tasks: [...d.tasks, copy] }));
      },

      toggleImportance: (id) => {
        const beforeDb = get().db;
        const before = beforeDb.tasks.find((t) => t.id === id && !t.deletedAt);
        if (!before) return;
        const nextImportance = before.importance === "high" ? "normal" : "high";
        commit((db) => {
          const target = db.tasks.find((t) => t.id === id && !t.deletedAt);
          if (!target) return db;
          let nextOrder = target.order;
          if (nextImportance === "high" && db.settings.moveStarredToTop) {
            const siblingOrders = activeTasks(db)
              .filter((t) => t.listId === target.listId && t.id !== target.id)
              .map((t) => t.order);
            if (siblingOrders.length > 0) {
              const minOrder = Math.min(...siblingOrders);
              if (nextOrder >= minOrder) nextOrder = minOrder - 1;
            }
          }
          return {
            ...db,
            tasks: db.tasks.map((t) =>
              t.id === id
                ? {
                    ...t,
                    importance: nextImportance,
                    order: nextOrder,
                    ...touch(db.deviceId),
                  }
                : t,
            ),
          };
        });
        adapter.onFeedback?.(
          nextImportance === "high" ? "task-star" : "task-unstar",
          beforeDb.settings,
        );
      },

      setMyDay: (id, date) => {
        const beforeDb = get().db;
        const before = beforeDb.tasks.find((t) => t.id === id && !t.deletedAt);
        if (!before || isEventTask(before)) return;
        const changed = (before.myDay ?? null) !== date;
        updateTaskWith(id, (t, deviceId) =>
          isEventTask(t)
            ? t
            : {
                ...t,
                myDay: date,
                ...touch(deviceId),
              },
        );
        if (changed) {
          adapter.onFeedback?.(
            date ? "task-myday-add" : "task-myday-remove",
            beforeDb.settings,
          );
        }
      },

      setTaskTimeblock: (id, timeblock) => {
        updateTaskWith(id, (t, deviceId) =>
          isEventTask(t)
            ? t
            : {
                ...t,
                timeblock: timeblock
                  ? sanitizeTaskTimeblock(timeblock)
                  : undefined,
                ...touch(deviceId),
              },
        );
      },

      addStep: (taskId, title) => {
        const trimmed = title.trim();
        if (!trimmed) return;
        const deviceId = get().db.deviceId;
        updateTaskWith(taskId, (t) => {
          const order =
            Math.max(-1, ...t.steps.filter((s) => !s.deletedAt).map((s) => s.order)) + 1;
          return {
            ...t,
            steps: [...t.steps, createStep(deviceId, trimmed, order)],
            ...touch(deviceId),
          };
        });
      },

      updateStep: (taskId, stepId, patch) => {
        updateTaskWith(taskId, (t, deviceId) => ({
          ...t,
          steps: t.steps.map((s) =>
            s.id === stepId ? { ...s, ...patch, ...touch(deviceId) } : s,
          ),
          ...touch(deviceId),
        }));
      },

      toggleStep: (taskId, stepId) => {
        const beforeDb = get().db;
        const task = beforeDb.tasks.find((t) => t.id === taskId && !t.deletedAt);
        const step = task?.steps.find((s) => s.id === stepId && !s.deletedAt);
        if (!task || !step) return;
        const completing = !step.completed;
        updateTaskWith(taskId, (t, deviceId) => ({
          ...t,
          steps: t.steps.map((s) =>
            s.id === stepId
              ? { ...s, completed: completing, ...touch(deviceId) }
              : s,
          ),
          ...touch(deviceId),
        }));
        adapter.onFeedback?.(
          completing ? "step-complete" : "step-uncomplete",
          beforeDb.settings,
        );
        if (completing && beforeDb.settings.playCompletionSound) {
          adapter.playStepCompletionSound?.();
        }
      },

      deleteStep: (taskId, stepId) => {
        updateTaskWith(taskId, (t, deviceId) => ({
          ...t,
          steps: t.steps.map((s) =>
            s.id === stepId ? { ...s, deletedAt: nowMs(), ...touch(deviceId) } : s,
          ),
          ...touch(deviceId),
        }));
      },

      reorderSteps: (taskId, ids) => {
        updateTaskWith(taskId, (t, deviceId) => {
          const map = new Map(ids.map((id, index) => [id, index]));
          return {
            ...t,
            steps: t.steps.map((s) =>
              map.has(s.id) ? { ...s, order: map.get(s.id)!, ...touch(deviceId) } : s,
            ),
            ...touch(deviceId),
          };
        });
      },

      addAttachment: async (taskId, srcPath) => {
        const info = await adapter.attachmentAdd(srcPath);
        updateTaskWith(taskId, (t, deviceId) => ({
          ...t,
          attachments: [
            ...(t.attachments ?? []),
            {
              id: info.id,
              name: info.name,
              size: info.size,
              mime: info.mime,
              relPath: info.relPath,
              updatedAt: nowMs(),
              updatedBy: deviceId,
            },
          ],
          ...touch(deviceId),
        }));
      },

      removeAttachment: (taskId, attachmentId) => {
        updateTaskWith(taskId, (t, deviceId) => ({
          ...t,
          attachments: (t.attachments ?? []).map((a) =>
            a.id === attachmentId
              ? { ...a, deletedAt: nowMs(), ...touch(deviceId) }
              : a,
          ),
          ...touch(deviceId),
        }));
      },

      ensureAttachment: async (relPath) => {
        try {
          if (await adapter.attachmentExists(relPath)) return true;
        } catch (err) {
          log.warn("Failed to check local attachment existence", {
            relPath,
            error: formatLogError(err),
          });
          return false;
        }
        const settings = get().db.settings;
        if (!settings.webdavUrl || !settings.webdavUser) return false;
        try {
          const password = (await adapter.secretGet("webdav-password")) ?? "";
          const base = await remoteBase(settings);
          const b64 = await adapter.webdavDownloadBinary(
            base + relPath,
            settings.webdavUser,
            password,
          );
          if (!b64) {
            log.warn("Remote attachment missing on WebDAV", {
              relPath,
              remoteUrl: base + relPath,
            });
            return false;
          }
          await adapter.attachmentSave(relPath, b64);
          return true;
        } catch (err) {
          log.warn("Failed to fetch remote attachment", {
            relPath,
            error: formatLogError(err),
          });
          return false;
        }
      },

      updateSettings: (patch, options) => {
        if (patch.language !== undefined) {
          setActiveLocale(resolveLocale(patch.language));
        }
        const prevSettings = get().db.settings;
        const nextPatch: Partial<Settings> = { ...patch };
        if (
          patch.myDayRollover &&
          patch.myDayRollover !== "off" &&
          prevSettings.myDayRollover === "off" &&
          patch.myDayRolloverWatermark === undefined
        ) {
          const yesterday = yesterdayISO();
          if (
            !prevSettings.myDayRolloverWatermark ||
            prevSettings.myDayRolloverWatermark < yesterday
          ) {
            nextPatch.myDayRolloverWatermark = yesterday;
          }
        }
        commit(
          (db) => ({ ...db, settings: { ...db.settings, ...nextPatch } }),
          !options?.debounceSave,
        );
        const latestSettings = get().db.settings;
        if (
          !latestSettings.webdavAutoSyncOnChange ||
          !latestSettings.webdavUrl ||
          !latestSettings.webdavUser
        ) {
          cancelRealtimeSync();
        }
        if (
          patch.myDayRollover !== undefined ||
          patch.showDueTodayInMyDay !== undefined ||
          patch.showOverdueInMyDay !== undefined
        ) {
          get().checkMyDayRollover();
        }
      },

      updateProfile: (patch) => {
        commit((db) => {
          const current = resolveProfile(db);
          const next: SharedProfile = { ...current };
          if ("name" in patch) {
            next.name = patch.name?.trim() || undefined;
          }
          if ("subtitle" in patch) {
            next.subtitle = patch.subtitle?.trim() || undefined;
          }
          if ("avatar" in patch) {
            next.avatar = patch.avatar;
          }
          return {
            ...db,
            shared: {
              ...db.shared,
              [SHARED_PROFILE_KEY]: {
                value: next,
                updatedAt: nowMs(),
                updatedBy: db.deviceId,
              },
            },
            settings: {
              ...db.settings,
              profileName: next.name,
              profileSubtitle: next.subtitle,
              avatar: next.avatar,
            },
          };
        });
      },

      setSort: (key, sort) => {
        commit(
          (db) => ({
            ...db,
            settings: {
              ...db.settings,
              sortBy: { ...(db.settings.sortBy ?? {}), [key]: sort },
            },
          }),
          true,
        );
      },

      exportJson: async (path) => {
        await adapter.exportData(path, JSON.stringify(get().db, null, 2));
      },

      importJson: async (path) => {
        const text = await adapter.importData(path);
        const parsed = JSON.parse(text) as Partial<DB>;
        if (!parsed || !Array.isArray(parsed.lists) || !Array.isArray(parsed.tasks)) {
          throw new Error(t("sync.errInvalidBackup"));
        }
        const merged = mergeDB(get().db, normalizeDb(parsed)).db;
        get().replaceDb(merged);
      },

      exportCsv: async (path) => {
        const db = get().db;
        const listById = new Map(db.lists.map((l) => [l.id, l]));
        const colList = t("csv.list");
        const colKind = t("csv.kind");
        const colTitle = t("csv.title");
        const colNotes = t("csv.notes");
        const colStartDate = t("csv.startDate");
        const colStartTime = t("csv.startTime");
        const colDueDate = t("csv.dueDate");
        const colDueTime = t("csv.dueTime");
        const colAllDay = t("csv.allDay");
        const colTimeblock = t("csv.timeblock");
        const colImportant = t("csv.important");
        const colCompleted = t("csv.completed");
        const colSteps = t("csv.steps");
        const yesLabel = t("common.yes");
        const eventLabel = t("task.kind.event");
        const todoLabel = t("task.kind.todo");
        const rows = activeTasks(db).map((task) => {
          const list = listById.get(task.listId);
          const isEvent = isEventTask(task);
          const tb = !isEvent ? sanitizeTaskTimeblock(task.timeblock) : undefined;
          return {
            [colList]: list ? displayListName(list) : "",
            [colKind]: isEvent ? eventLabel : todoLabel,
            [colTitle]: task.title,
            [colNotes]: task.notes ?? "",
            [colStartDate]: task.startDate ?? "",
            [colStartTime]: task.startTime ?? "",
            [colDueDate]: task.dueDate ?? "",
            [colDueTime]: task.dueTime ?? "",
            [colAllDay]: isEvent && task.isAllDay ? yesLabel : "",
            [colTimeblock]: tb ? `${tb.date} ${tb.startTime}-${tb.endTime}` : "",
            [colImportant]: task.importance === "high" ? yesLabel : "",
            [colCompleted]: !isEvent && task.completed ? yesLabel : "",
            [colSteps]: task.steps
              .filter((s) => !s.deletedAt)
              .map((s) => `${s.completed ? "[x]" : "[ ]"} ${s.title}`)
              .join(" | "),
          };
        });
        const csv = Papa.unparse(rows);
        await adapter.exportData(path, "\uFEFF" + csv);
      },

      importCsv: async (path) => {
        const text = await adapter.importData(path);
        const parsed = Papa.parse<Record<string, string>>(text, {
          header: true,
          skipEmptyLines: true,
        });
        if (parsed.errors.length > 0 && parsed.data.length === 0) {
          throw new Error(t("csv.parseError", { msg: parsed.errors[0].message }));
        }
        let db = get().db;
        const now = nowMs();
        const lists = [...db.lists];
        const tasks = [...db.tasks];
        const findOrCreateList = (name: string): string => {
          const target = name.trim();
          if (!target || target === "任务" || target === "Tasks") {
            const def = lists.find((l) => l.id === DEFAULT_LIST_ID && !l.deletedAt);
            if (def) return def.id;
          }
          const finalName = target || t("list.defaultName");
          const existing = lists.find((l) => !l.deletedAt && l.name === finalName);
          if (existing) return existing.id;
          const id = uid("list");
          lists.push({
            id,
            name: finalName,
            order: activeLists({ ...db, lists }).length,
            createdAt: now,
            updatedAt: now,
            updatedBy: db.deviceId,
          });
          return id;
        };
        for (const row of parsed.data) {
          const title = (row["标题"] ?? row["Title"] ?? row["title"] ?? "").trim();
          if (!title) continue;
          const listId = findOrCreateList(row["列表"] ?? row["List"] ?? row["list"] ?? "");
          const kindRaw = (row["类型"] ?? row["Kind"] ?? row["kind"] ?? "").trim().toLowerCase();
          const startRaw = (row["开始日期"] ?? row["Start Date"] ?? row["startDate"] ?? "").trim();
          const startDate = /^\d{4}-\d{2}-\d{2}$/.test(startRaw) ? startRaw : undefined;
          const startTimeRaw = (row["开始时间"] ?? row["Start Time"] ?? row["startTime"] ?? "").trim();
          const startTime = /^\d{2}:\d{2}$/.test(startTimeRaw) ? startTimeRaw : undefined;
          const dueRaw = (row["截止日期"] ?? row["Due Date"] ?? row["due"] ?? "").trim();
          const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(dueRaw) ? dueRaw : undefined;
          const dueTimeRaw = (row["截止时间"] ?? row["Due Time"] ?? row["dueTime"] ?? "").trim();
          const dueTime = /^\d{2}:\d{2}$/.test(dueTimeRaw) ? dueTimeRaw : undefined;
          const isEvent =
            kindRaw === "event" ||
            kindRaw === "日程" ||
            (kindRaw === "" && Boolean(startDate));
          const allDayRaw = (row["全天"] ?? row["All Day"] ?? row["allDay"] ?? "").trim().toLowerCase();
          const isAllDay = isEvent
            ? allDayRaw
              ? ["是", "true", "yes", "1"].includes(allDayRaw)
              : !startTime && !dueTime
            : undefined;
          const tbRaw = (
            row["专注时段"] ??
            row["Focus Timeblock"] ??
            row["timeblock"] ??
            ""
          ).trim();
          const tbMatch = !isEvent
            ? tbRaw.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})[-–](\d{2}:\d{2})$/)
            : null;
          const timeblock = tbMatch
            ? sanitizeTaskTimeblock({
                date: tbMatch[1],
                startTime: tbMatch[2],
                endTime: tbMatch[3],
              })
            : undefined;
          const important = ["是", "true", "yes", "1", "high"].includes(
            (row["重要"] ?? row["Important"] ?? row["important"] ?? "").trim().toLowerCase(),
          );
          const completed =
            !isEvent &&
            ["是", "true", "yes", "1"].includes(
              (row["已完成"] ?? row["Completed"] ?? row["completed"] ?? "").trim().toLowerCase(),
            );
          const steps = (row["步骤"] ?? row["Steps"] ?? row["steps"] ?? "")
            .split("|")
            .map((part) => part.trim())
            .filter(Boolean)
            .map((part, index) => {
              const isDone = /^\[x\]/i.test(part);
              const step = createStep(
                db.deviceId,
                part.replace(/^\[[ x]\]\s*/i, ""),
                index,
              );
              step.completed = isDone;
              return step;
            });
          const order =
            Math.max(
              -1,
              ...tasks.filter((t) => t.listId === listId && !t.deletedAt).map((t) => t.order),
            ) + 1;
          const schedule = normalizeTaskSchedule(
            {
              startDate: isEvent ? (startDate ?? dueDate) : undefined,
              startTime: isEvent ? startTime : undefined,
              dueDate: isEvent ? (dueDate ?? startDate) : dueDate,
              dueTime,
              isAllDay,
            },
            undefined,
            { kind: isEvent ? "event" : "todo" },
          );
          const task = createTask(db.deviceId, {
            listId,
            kind: isEvent ? "event" : "todo",
            title,
            notes: (row["备注"] ?? row["Notes"] ?? row["notes"] ?? "").trim() || undefined,
            ...schedule,
            timeblock,
            importance: important ? "high" : "normal",
            completed,
            completedAt: completed ? now : undefined,
            steps,
            order,
          });
          tasks.push(task);
        }
        db = { ...db, lists, tasks };
        get().replaceDb(db);
      },

      checkRemote: async () => {
        const { ready, db } = get();
        if (!ready || !db.settings.webdavUrl || !db.settings.webdavUser) return;
        if (checked?.db === db && checked.nextCheck > Date.now()) return;
        await get().syncNow("poll");
      },

      syncNow: async (mode) => {
        // 防止前台刷新与系统后台任务并发同步：在首次 await 之前同步占位。
        if (get().sync.running) return;
        const db = get().db;
        const s = db.settings;
        if (!s.webdavUrl || !s.webdavUser) {
          set({
            sync: {
              running: false,
              message: null,
              error: t("sync.fillRequired"),
            },
          });
          return;
        }
        if (cooldown && cooldown.url === s.webdavUrl && cooldown.user === s.webdavUser &&
            cooldown.until > Date.now()) return;
        const sameRemote = () => {
          const current = get().db.settings;
          return current.webdavUrl === s.webdavUrl && current.webdavUser === s.webdavUser &&
            current.webdavEncrypt === s.webdavEncrypt;
        };
        set({ sync: { running: true, message: null, error: null } });
        try {
          const password = (await adapter.secretGet("webdav-password")) ?? "";
          const passphrase = s.webdavEncrypt
            ? ((await adapter.secretGet("sync-passphrase")) ?? "")
            : "";
          const cfg: SyncConfig = {
            url: s.webdavUrl,
            user: s.webdavUser,
            password,
            encrypt: Boolean(s.webdavEncrypt),
            passphrase,
          };
          // 兼容旧版：若本地曾配置过头像/昵称/副标题但尚未写入 shared.profile，以极小时间戳补入，确保远端无资料时能上传、远端已有较新资料时自动让位
          const localForSync: DB =
            !db.shared?.[SHARED_PROFILE_KEY] &&
            (s.avatar?.relPath || s.profileName?.trim() || s.profileSubtitle?.trim())
              ? {
                  ...db,
                  shared: {
                    ...db.shared,
                    [SHARED_PROFILE_KEY]: {
                      value: {
                        name: s.profileName?.trim() || undefined,
                        subtitle: s.profileSubtitle?.trim() || undefined,
                        avatar: s.avatar,
                      } satisfies SharedProfile,
                      updatedAt: 1,
                      updatedBy: db.deviceId,
                    },
                  },
                }
              : db;

          const validator = mode === "poll" && checked?.db === db ? checked.etag : undefined;
          const run = async () => {
            for (let attempt = 0; ; attempt++) {
              if (!sameRemote()) return;
              try {
                return await doSyncWith(localForSync, cfg, adapter, validator);
              } catch (err) {
                const match = /HTTP 429\b(?:\s+Retry-After:\s*(.*))?/i.exec(String(err));
                if (!match) throw err;
                const hint = match[1]?.trim() ?? "";
                const delay = /^\d+$/.test(hint) ? Number(hint) * 1000 : Date.parse(hint) - Date.now();
                const wait = Number.isFinite(delay) ? Math.max(1000, delay)
                  : 1000 * 2 ** attempt + Math.random() * 500;
                cooldown = { url: cfg.url, user: cfg.user, until: Date.now() + wait };
                if (attempt >= 2 || wait > 5000) throw err;
                await new Promise(resolve => setTimeout(resolve, wait));
              }
            }
          };
          const outcome = await run();
          if (!outcome || !sameRemote() || outcome.notModified) {
            set({ sync: { running: false, message: outcome?.message ?? null, error: null } });
            return;
          }
          let retryAttachments = false;

          // 附件：把本地已有、尚未上传到当前远端的文件推上去（任务附件 + 列表/智能视图主题图 + 头像）
          try {
            const base = await remoteBase(s);
            const known = parseUploadedAttachments(
              await kvGetSafe(UPLOADED_KEY),
            );
            const files = new Map<string, string>();
            for (const t of outcome.db.tasks) {
              for (const a of t.attachments ?? []) {
                if (!a.deletedAt) files.set(a.relPath, a.relPath);
              }
            }
            for (const list of outcome.db.lists) {
              if (list.theme?.image?.relPath) {
                files.set(list.theme.image.relPath, list.theme.image.relPath);
              }
            }
            for (const entry of Object.values(outcome.db.shared ?? {})) {
              const val = entry?.value as
                | (ListTheme & SharedProfile)
                | undefined;
              if (val?.image?.relPath) {
                files.set(val.image.relPath, val.image.relPath);
              }
              if (val?.avatar?.relPath) {
                files.set(val.avatar.relPath, val.avatar.relPath);
              }
            }

            let knownChanged = false;
            let ensuredFolder = false;
            for (const relPath of files.keys()) {
              const key = uploadedAttachmentKey(base, cfg.user, relPath);
              if (known.has(key)) continue;
              try {
                if (!(await adapter.attachmentExists(relPath))) continue;
                if (!ensuredFolder) {
                  ensuredFolder = true;
                  try {
                    await adapter.webdavMkcol(base + "attachments", cfg.user, cfg.password);
                  } catch (error) {
                    log.debug("Attachment directory check failed", { error: formatLogError(error) });
                  }
                }
                const b64 = await adapter.attachmentRead(relPath);
                await adapter.webdavUploadBinary(
                  base + relPath,
                  cfg.user,
                  cfg.password,
                  b64,
                );
                known.add(key);
                knownChanged = true;
              } catch (fileErr) {
                retryAttachments = true;
                log.warn("Attachment upload failed (non-fatal)", {
                  relPath,
                  error: formatLogError(fileErr),
                });
              }
            }
            if (knownChanged) {
              await kvSetSafe(UPLOADED_KEY, JSON.stringify([...known]));
            }
          } catch (err) {
            /* 附件同步失败不影响主数据 */
            retryAttachments = true;
            log.warn("Attachment sync failed (non-fatal)", {
              error: formatLogError(err),
            });
          }

          // 若同步期间用户又编辑了本地数据或修改了设置，用最新本地状态与同步结果再做一次 LWW 合并，避免旧快照覆盖进行中的编辑
          const latestLocal = get().db;
          if (!sameRemote()) {
            set({ sync: { running: false, message: null, error: null } });
            return;
          }
          const mergedLatest = mergeDB(latestLocal, outcome.db).db;
          const next: DB = {
            ...mergedLatest,
            settings: { ...latestLocal.settings, lastSyncAt: Date.now() },
          };
          get().replaceDb(next);
          // Some servers echo a validator but ignore If-None-Match and send 200.
          const etag = outcome.etag && outcome.etag !== validator ? outcome.etag : undefined;
          checked = latestLocal === db && !retryAttachments ? {
            db: next,
            etag,
            nextCheck: etag || outcome.uploaded ? 0 : Date.now() + 60_000,
          } : undefined;
          set({
            sync: { running: false, message: outcome.message, error: null },
          });
        } catch (err) {
          log.error("WebDAV sync failed", { error: formatLogError(err) });
          set({
            sync: { running: false, message: null, error: String(err) },
          });
        } finally {
          if (pendingRealtimeSync) {
            pendingRealtimeSync = false;
            scheduleRealtimeSync();
          }
        }
      },

      replaceDb: (db) => {
        setActiveLocale(resolveLocale(db.settings.language));
        set({ db });
        schedule(db, true);
        if (get().ready) {
          get().checkMyDayRollover();
        }
      },
    };
  });
}
