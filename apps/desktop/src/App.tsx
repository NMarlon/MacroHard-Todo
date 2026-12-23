import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { emitTo, listen } from "@tauri-apps/api/event";
import { captureRegisteredShortcut } from "./components/settings/shortcutRecording";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import { useStore } from "./store/useStore";
import { api } from "./adapter/api";
import { applyDesktopSystemLocale, useI18n } from "./hooks/useI18n";
import {
  computeAppBadgeCount,
  createDesktopWidgetInstance,
  createLogger,
  createSyncScheduler,
  displayListName,
  formatLogError,
  formatTaskScheduleLabel,
  isEventTask,
  isVersionSkipped,
  matchDesktopWidgetSizePreset,
  normalizeDesktopWidgetInstance,
  normalizeDesktopWidgetInstances,
  removeDesktopWidgetInstance,
  resolveTaskReminderTimestamps,
  shouldAutoCheckUpdate,
  t as coreT,
  todayISO,
  updateDesktopWidgetInstance,
  type DesktopWidgetInstance,
} from "@macrohard-todo/core";
import {
  TRAY_EVENT_TOGGLE_CLICKTHROUGH,
  TRAY_EVENT_TOGGLE_WIDGET,
  WIDGET_EVENT_ACTION,
  WIDGET_EVENT_BOUNDS,
  WIDGET_EVENT_CLOSED,
  WIDGET_EVENT_REQUEST_STATE,
  WIDGET_EVENT_STATE,
  normalizeWidgetAction,
  parseWidgetViewKey,
  widgetWindowLabel,
  type WidgetBoundsPayload,
  type WidgetClosedPayload,
  type WidgetRequestStatePayload,
  type WidgetStatePayload,
} from "./components/widget/widgetProtocol";
import { Sidebar } from "./components/layout/Sidebar";
import { MainPane } from "./components/layout/MainPane";
import { TaskDetail } from "./components/task/TaskDetail";
import { SettingsPage } from "./components/settings/SettingsPage";
import { requestWidgetSettingsFocus } from "./components/settings/widgetSettingsFocus";
import { ConfirmDialog } from "./components/dialogs/ConfirmDialog";
import { SyncDialog } from "./components/dialogs/SyncDialog";
import { AgentBridgeDialog } from "./components/dialogs/AgentBridgeDialog";
import { MigrationWizard } from "./components/dialogs/MigrationWizard";
import { UpdateDialog } from "./components/dialogs/UpdateDialog";
import {
  CloseSmallIcon,
  DownloadIcon,
  MenuIcon,
  WarningIcon,
} from "./components/ui/icons";
import { assetUrl } from "./theme/themes";
import {
  checkForDesktopUpdate,
  type DesktopUpdateCheckResult,
} from "./utils/updater";

const updaterLog = createLogger("desktop.updater");
const widgetLog = createLogger("desktop.widget");

const notified = new Set<string>();
const NARROW_QUERY = "(max-width: 760px)";
const SIDEBAR_RAIL_WIDTH = 44;

export default function App() {
  const ready = useStore((s) => s.ready);
  const db = useStore((s) => s.db);
  const settingsOpen = useStore((s) => s.settingsOpen);
  const dialog = useStore((s) => s.dialog);
  const view = useStore((s) => s.view);
  const selectedTaskId = useStore((s) => s.selectedTaskId);
  const loadWarning = useStore((s) => s.loadWarning);
  const updateSettings = useStore((s) => s.updateSettings);
  const { locale, t } = useI18n();
  const [warningDismissed, setWarningDismissed] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [availableUpdate, setAvailableUpdate] =
    useState<DesktopUpdateCheckResult | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false);

  const savedSidebarWidth = db.settings.sidebarWidth;
  const [sidebarWidth, setSidebarWidth] = useState(savedSidebarWidth ?? 240);
  const [sidebarResizing, setSidebarResizing] = useState(false);
  const sidebarCollapsed = !narrow && (db.settings.sidebarCollapsed ?? false);
  const resizeDrag = useRef<{ startX: number; startWidth: number } | null>(
    null,
  );

  const clampSidebarWidth = (value: number) =>
    Math.min(420, Math.max(200, Math.round(value)));

  useEffect(() => {
    if (typeof savedSidebarWidth === "number") {
      setSidebarWidth(savedSidebarWidth);
    }
  }, [savedSidebarWidth]);

  const startSidebarResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    resizeDrag.current = { startX: event.clientX, startWidth: sidebarWidth };
    setSidebarResizing(true);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const onMove = (e: PointerEvent) => {
      if (!resizeDrag.current) return;
      setSidebarWidth(
        clampSidebarWidth(
          resizeDrag.current.startWidth +
            e.clientX -
            resizeDrag.current.startX,
        ),
      );
    };
    const cleanup = () => {
      resizeDrag.current = null;
      setSidebarResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", cleanup);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    const onUp = (e: PointerEvent) => {
      const drag = resizeDrag.current;
      if (drag) {
        const width = clampSidebarWidth(
          drag.startWidth + e.clientX - drag.startX,
        );
        setSidebarWidth(width);
        updateSettings({ sidebarWidth: width });
      }
      cleanup();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", cleanup);
  };

  const resetSidebarWidth = () => {
    setSidebarWidth(240);
    updateSettings({ sidebarWidth: 240 });
  };

  useEffect(() => {
    void (async () => {
      try {
        const osLocale = await api.getSystemLocale();
        applyDesktopSystemLocale(osLocale);
      } catch {
        /* 浏览器预览模式 */
      }
      await useStore.getState().init();
    })();
  }, []);

  // 同步文档 lang 与系统托盘/Rust 后端语言
  useEffect(() => {
    document.documentElement.lang = locale;
    void api.setTrayLanguage(locale).catch(() => {
      /* 浏览器预览模式 */
    });
  }, [locale]);

  // 窄窗口：侧栏收起为抽屉
  useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY);
    const apply = () => {
      setNarrow(mq.matches);
      if (!mq.matches) setSidebarOpen(false);
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // 切换视图后收起抽屉
  useEffect(() => {
    setSidebarOpen(false);
  }, [view]);

  // 主题
  useEffect(() => {
    const theme = db.settings.theme;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && mq.matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      void api.setTitleBarTheme(dark).catch(() => {
        /* 浏览器预览或非 Windows 环境 */
      });
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [db.settings.theme]);

  // 全局快捷键 -> 聚焦快速添加
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen<string | null>("global-quick-add", ({ payload }) => {
      if (captureRegisteredShortcut(payload)) return;
      useStore.getState().focusQuickAdd();
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {
        /* 浏览器环境 */
      });
    return () => unlisten?.();
  }, []);

  // 禁用浏览器原生右键菜单（保留输入框与已选文本的复制/粘贴体验）
  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"]')) return;
      if (window.getSelection()?.toString().trim()) return;
      e.preventDefault();
    };
    window.addEventListener("contextmenu", onContextMenu);
    return () => window.removeEventListener("contextmenu", onContextMenu);
  }, []);

  // 应用内快捷键
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        useStore.getState().focusQuickAdd();
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === "f" || e.key.toLowerCase() === "k")
      ) {
        e.preventDefault();
        const st = useStore.getState();
        if (narrow) {
          setSidebarOpen(true);
        } else if (st.db.settings.sidebarCollapsed) {
          st.updateSettings({ sidebarCollapsed: false });
        }
        st.focusSearch();
        return;
      }
      if (e.key === "Escape") {
        const st = useStore.getState();
        if (
          st.dialog ||
          st.confirm ||
          document.querySelector('[role="dialog"][aria-modal="true"]')
        ) {
          return;
        }
        if (sidebarOpen) {
          setSidebarOpen(false);
          return;
        }
        if (st.settingsOpen) {
          st.closeSettings();
          return;
        }
        if (st.selectedTaskId) {
          st.selectTask(null);
          return;
        }
        if (st.query.trim()) {
          st.setQuery("");
          return;
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const inEditable = Boolean(
        target?.closest('input, textarea, select, [contenteditable="true"]'),
      );
      if (inEditable) return;

      if (!narrow && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        const st = useStore.getState();
        st.updateSettings({
          sidebarCollapsed: !(st.db.settings.sidebarCollapsed ?? false),
        });
        return;
      }

      const st = useStore.getState();
      if (
        st.settingsOpen ||
        st.dialog ||
        st.confirm ||
        !st.selectedTaskId ||
        document.querySelector('[role="dialog"][aria-modal="true"]')
      ) {
        return;
      }
      const task = st.db.tasks.find(
        (t) => t.id === st.selectedTaskId && !t.deletedAt,
      );
      if (!task) return;

      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === "t") {
        e.preventDefault();
        const today = todayISO();
        st.setMyDay(task.id, task.myDay === today ? null : today);
      } else if ((e.ctrlKey || e.metaKey) && key === "d") {
        e.preventDefault();
        st.toggleComplete(task.id);
      } else if (e.key === "Delete") {
        e.preventDefault();
        const taskIsEvent = isEventTask(task);
        st.confirmDelete({
          title: coreT(
            taskIsEvent ? "event.deleteConfirmTitle" : "task.deleteConfirmTitle",
          ),
          message: coreT(
            taskIsEvent
              ? "event.deleteConfirmMessage"
              : "task.deleteConfirmMessage",
            { title: task.title },
          ),
          confirmLabel: coreT("common.delete"),
          danger: true,
          onConfirm: () => st.deleteTask(task.id),
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sidebarOpen, narrow]);

  // 提醒
  useEffect(() => {
    if (!ready) return;
    let permissionOk = false;
    let cancelled = false;

    const check = () => {
      const st = useStore.getState();
      if (!st.db.settings.reminderEnabled) return;
      const now = Date.now();
      for (const task of st.db.tasks) {
        if (task.deletedAt || (!isEventTask(task) && task.completed)) continue;
        const stamps = resolveTaskReminderTimestamps(task);
        if (stamps.length === 0) continue;
        for (const stamp of stamps) {
          const key = `${task.id}@${stamp}`;
          if (stamp <= now - 10 * 60 * 1000) {
            notified.add(key);
            continue;
          }
          if (stamp <= now && !notified.has(key)) {
            notified.add(key);
            const list = st.db.lists.find(
              (l) => l.id === task.listId && !l.deletedAt,
            );
            const listName = displayListName(
              list ?? { id: task.listId, name: "" },
              locale,
            );
            const schedule = formatTaskScheduleLabel(task, locale);
            const body = schedule ? `${listName} · ${schedule}` : listName;
            try {
              sendNotification({ title: task.title, body });
            } catch {
              /* ignore */
            }
          }
        }
      }
    };

    (async () => {
      try {
        let granted = await isPermissionGranted();
        if (!granted) granted = (await requestPermission()) === "granted";
        permissionOk = granted;
      } catch {
        permissionOk = false;
      }
      if (!cancelled && permissionOk) check();
    })();

    const timer = setInterval(() => {
      if (permissionOk) check();
    }, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [ready, locale]);

  // 跨天或窗口恢复可见时检查「我的一天」未完成顺延（不依赖 db，避免写回循环）
  useEffect(() => {
    if (!ready) return;
    const checkRollover = () => {
      useStore.getState().checkMyDayRollover();
    };
    const onVis = () => {
      if (document.visibilityState === "visible") checkRollover();
    };
    document.addEventListener("visibilitychange", onVis);
    const rolloverTimer = setInterval(checkRollover, 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(rolloverTimer);
    };
  }, [ready]);

  // PC 桌面悬浮小组件（第六版多实例）：主窗口作为唯一写者，按实例窗口路由状态与动作
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const unlisteners: (() => void)[] = [];
    const boundsTimers = new Map<string, ReturnType<typeof setTimeout>>();

    const getResolvedTheme = (): "light" | "dark" =>
      document.documentElement.dataset.theme === "dark" ? "dark" : "light";

    const readInstances = (): DesktopWidgetInstance[] => {
      const settings = useStore.getState().db.settings;
      return normalizeDesktopWidgetInstances(
        settings.desktopWidgets,
        settings.desktopWidget,
      );
    };

    const windowOptions = (instance: DesktopWidgetInstance) => ({
      x: instance.x,
      y: instance.y,
      width: instance.width,
      height: instance.height,
      pinMode: instance.pinMode,
      locked: instance.locked,
      opacity: instance.opacity,
      clickThrough: instance.clickThrough,
    });

    const openInstance = (instance: DesktopWidgetInstance) => {
      if (!instance.enabled) return;
      void api
        .openWidgetWindow(instance.id, windowOptions(instance))
        .catch(() => {});
    };

    const pushStateTo = (targetInstanceId?: string) => {
      const st = useStore.getState();
      const payload: Omit<WidgetStatePayload, "instanceId"> = {
        db: st.db,
        resolvedTheme: getResolvedTheme(),
        locale,
      };
      const instances = normalizeDesktopWidgetInstances(
        st.db.settings.desktopWidgets,
        st.db.settings.desktopWidget,
      );
      for (const instance of instances) {
        if (!instance.enabled) continue;
        if (targetInstanceId && instance.id !== targetInstanceId) continue;
        void emitTo(widgetWindowLabel(instance.id), WIDGET_EVENT_STATE, {
          ...payload,
          instanceId: instance.id,
        } satisfies WidgetStatePayload).catch(() => {});
      }
    };

    for (const instance of readInstances()) {
      if (instance.enabled) openInstance(instance);
    }

    const bind = async () => {
      try {
        unlisteners.push(
          await listen<WidgetRequestStatePayload | undefined>(
            WIDGET_EVENT_REQUEST_STATE,
            (event) => {
              if (!active) return;
              const instanceId = event.payload?.instanceId;
              if (instanceId) {
                const instance = normalizeDesktopWidgetInstances(
                  useStore.getState().db.settings.desktopWidgets,
                  useStore.getState().db.settings.desktopWidget,
                ).find((item) => item.id === instanceId);
                if (!instance || !instance.enabled) return;
                pushStateTo(instanceId);
              } else {
                pushStateTo();
              }
            },
          ),
        );
        unlisteners.push(
          await listen<unknown>(WIDGET_EVENT_ACTION, (event) => {
            if (!active) return;
            const st = useStore.getState();
            const instances = normalizeDesktopWidgetInstances(
              st.db.settings.desktopWidgets,
              st.db.settings.desktopWidget,
            );
            const action = normalizeWidgetAction(event.payload, instances);
            if (!action) return;
            switch (action.type) {
              case "toggleComplete":
                st.toggleComplete(action.id);
                break;
              case "toggleImportance":
                st.toggleImportance(action.id);
                break;
              case "addTask":
                st.addTask({
                  listId: action.listId,
                  title: action.title,
                  kind: action.kind,
                  startDate: action.startDate,
                  startTime: action.startTime,
                  dueDate: action.dueDate,
                  dueTime: action.dueTime,
                  isAllDay: action.isAllDay,
                  myDay: action.myDay,
                  importance: action.important ? "high" : "normal",
                });
                break;
              case "updatePrefs": {
                const current = instances.find(
                  (item) => item.id === action.instanceId,
                );
                if (!current) return;
                const patch: Partial<DesktopWidgetInstance> = {
                  ...action.patch,
                };
                const next = updateDesktopWidgetInstance(
                  instances,
                  action.instanceId,
                  patch,
                );
                st.updateSettings({ desktopWidgets: next });
                const updated = next.find(
                  (item) => item.id === action.instanceId,
                );
                if (
                  updated &&
                  (patch.pinMode !== undefined ||
                    patch.locked !== undefined ||
                    patch.opacity !== undefined ||
                    patch.width !== undefined ||
                    patch.height !== undefined ||
                    patch.clickThrough !== undefined)
                ) {
                  // A lock or pin click may arrive before the pending resize is saved.
                  // Only apply the changed options so the window keeps its current bounds.
                  void api
                    .setWidgetWindowOptions(updated.id, {
                      pinMode: patch.pinMode !== undefined ? updated.pinMode : undefined,
                      locked: patch.locked,
                      clickThrough: patch.clickThrough,
                      opacity: patch.opacity !== undefined ? updated.opacity : undefined,
                      width: patch.width !== undefined ? updated.width : undefined,
                      height: patch.height !== undefined ? updated.height : undefined,
                    })
                    .catch((error) => widgetLog.warn("Failed to apply widget options", {
                      error: formatLogError(error),
                    }));
                }
                break;
              }
              case "openMain":
                if (action.openSettings) {
                  requestWidgetSettingsFocus(action.instanceId);
                  st.openSettings();
                  break;
                }
                st.closeSettings();
                if (action.viewKey) {
                  st.setView(parseWidgetViewKey(action.viewKey));
                }
                if (action.taskId) {
                  st.selectTask(action.taskId);
                }
                break;
              case "closeWidget": {
                const next = updateDesktopWidgetInstance(
                  instances,
                  action.instanceId,
                  { enabled: false },
                );
                st.updateSettings({ desktopWidgets: next });
                void api.closeWidgetWindow(action.instanceId).catch(() => {});
                break;
              }
              case "removeWidget": {
                const next = removeDesktopWidgetInstance(
                  instances,
                  action.instanceId,
                );
                st.updateSettings({ desktopWidgets: next });
                void api.closeWidgetWindow(action.instanceId).catch(() => {});
                break;
              }
            }
          }),
        );
        unlisteners.push(
          await listen<WidgetBoundsPayload>(WIDGET_EVENT_BOUNDS, (event) => {
            if (!active) return;
            const { instanceId, x, y, width, height } = event.payload;
            const prevTimer = boundsTimers.get(instanceId);
            if (prevTimer) clearTimeout(prevTimer);
            boundsTimers.set(
              instanceId,
              setTimeout(() => {
                boundsTimers.delete(instanceId);
                const st = useStore.getState();
                const instances = normalizeDesktopWidgetInstances(
                  st.db.settings.desktopWidgets,
                  st.db.settings.desktopWidget,
                );
                const cur = instances.find((item) => item.id === instanceId);
                if (!cur || !cur.enabled) return;
                st.updateSettings({
                  desktopWidgets: updateDesktopWidgetInstance(
                    instances,
                    instanceId,
                    {
                      x,
                      y,
                      width,
                      height,
                      sizePreset: matchDesktopWidgetSizePreset(width, height),
                    },
                  ),
                });
              }, 400),
            );
          }),
        );
        unlisteners.push(
          await listen<WidgetClosedPayload | undefined>(
            WIDGET_EVENT_CLOSED,
            (event) => {
              if (!active) return;
              const instanceId = event.payload?.instanceId;
              if (!instanceId) return;
              const st = useStore.getState();
              const instances = normalizeDesktopWidgetInstances(
                st.db.settings.desktopWidgets,
                st.db.settings.desktopWidget,
              );
              const cur = instances.find((item) => item.id === instanceId);
              if (!cur || !cur.enabled) return;
              st.updateSettings({
                desktopWidgets: updateDesktopWidgetInstance(
                  instances,
                  instanceId,
                  { enabled: false },
                ),
              });
            },
          ),
        );
        unlisteners.push(
          await listen<string | null>(TRAY_EVENT_TOGGLE_WIDGET, ({ payload }) => {
            if (!active || captureRegisteredShortcut(payload)) return;
            const st = useStore.getState();
            let instances = normalizeDesktopWidgetInstances(
              st.db.settings.desktopWidgets,
              st.db.settings.desktopWidget,
            );
            if (instances.some((item) => item.enabled)) {
              for (const item of instances.filter((i) => i.enabled)) {
                void api.closeWidgetWindow(item.id).catch(() => {});
              }
              instances = instances.map((item, index) =>
                normalizeDesktopWidgetInstance(
                  { ...item, enabled: false },
                  index,
                ),
              );
              st.updateSettings({ desktopWidgets: instances });
            } else {
              if (instances.length === 0) {
                instances = [
                  createDesktopWidgetInstance("list", { dateISO: todayISO() }),
                ];
              } else {
                instances = instances.map((item, index) =>
                  normalizeDesktopWidgetInstance(
                    { ...item, enabled: true },
                    index,
                  ),
                );
              }
              st.updateSettings({ desktopWidgets: instances });
              for (const item of instances) {
                if (item.enabled) openInstance(item);
              }
            }
          }),
        );
        unlisteners.push(
          await listen(TRAY_EVENT_TOGGLE_CLICKTHROUGH, () => {
            if (!active) return;
            const st = useStore.getState();
            const instances = normalizeDesktopWidgetInstances(
              st.db.settings.desktopWidgets,
              st.db.settings.desktopWidget,
            );
            const enabled = instances.filter((item) => item.enabled);
            if (enabled.length === 0) return;
            const nextValue = !enabled.some((item) => item.clickThrough);
            let next = instances;
            for (const item of enabled) {
              next = updateDesktopWidgetInstance(next, item.id, {
                clickThrough: nextValue,
              });
              void api
                .setWidgetWindowOptions(item.id, { clickThrough: nextValue })
                .catch(() => {});
            }
            st.updateSettings({ desktopWidgets: next });
          }),
        );
      } catch {
        /* 浏览器预览模式忽略 Tauri 事件 */
      }
    };
    void bind();

    return () => {
      active = false;
      for (const timer of boundsTimers.values()) clearTimeout(timer);
      boundsTimers.clear();
      for (const un of unlisteners) un();
    };
  }, [ready, locale]);

  // 数据/主题/语言变化时实时推送给所有启用的小组件实例（纯只读广播）
  useEffect(() => {
    if (!ready) return;
    const instances = normalizeDesktopWidgetInstances(
      db.settings.desktopWidgets,
      db.settings.desktopWidget,
    );
    if (!instances.some((item) => item.enabled)) return;
    const resolvedTheme =
      document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    for (const instance of instances) {
      if (!instance.enabled) continue;
      const payload: WidgetStatePayload = {
        db,
        resolvedTheme,
        locale,
        instanceId: instance.id,
      };
      void emitTo(widgetWindowLabel(instance.id), WIDGET_EVENT_STATE, payload).catch(
        () => {},
      );
    }
  }, [ready, db, locale, db.settings.theme]);

  // 同步任务栏 / Dock / 托盘应用角标计数
  useEffect(() => {
    if (!ready) return;
    const syncBadge = () => {
      const count = computeAppBadgeCount(useStore.getState().db);
      void api.setAppBadge(count).catch(() => {});
    };
    syncBadge();
    const midnightTimer = setInterval(syncBadge, 60 * 1000);
    return () => {
      clearInterval(midnightTimer);
    };
  }, [
    ready,
    db.tasks,
    db.settings.appBadgeMode,
    db.settings.showDueTodayInMyDay,
    db.settings.showOverdueInMyDay,
  ]);

  // 前台条件读取，隐藏或失焦时降频，断网暂停。
  useEffect(() => {
    if (!ready) return;
    const mode = () => !navigator.onLine ? "paused" :
      document.hidden || !document.hasFocus() ? "background" : "active";
    const scheduler = createSyncScheduler(() => useStore.getState().checkRemote(), mode());
    const refresh = () => scheduler.setMode(mode());
    const online = () => {
      refresh();
      if (mode() === "background") scheduler.wake();
    };
    const controller = new AbortController();
    const { signal } = controller;
    document.addEventListener("visibilitychange", refresh, { signal });
    window.addEventListener("focus", refresh, { signal });
    window.addEventListener("blur", refresh, { signal });
    window.addEventListener("offline", refresh, { signal });
    window.addEventListener("online", online, { signal });
    for (const event of ["pointerdown", "keydown", "wheel"]) {
      window.addEventListener(event, scheduler.activity, { signal, passive: true, capture: true });
    }
    return () => {
      controller.abort();
      scheduler.dispose();
    };
  }, [ready]);

  // 启动静默检查更新（遵循 24 小时节流与跳过版本设置，离线静默降级）
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const timer = setTimeout(() => {
      const st = useStore.getState();
      if (!shouldAutoCheckUpdate(st.db.settings)) return;
      void checkForDesktopUpdate(Boolean(st.db.settings.includePrereleaseUpdates))
        .then((res) => {
          if (!alive) return;
          const latestState = useStore.getState();
          latestState.updateSettings({ lastUpdateCheckAt: Date.now() });
          if (
            res.hasUpdate &&
            !isVersionSkipped(latestState.db.settings, res.release.version)
          ) {
            setAvailableUpdate(res);
          }
        })
        .catch((err) => {
          updaterLog.warn("Silent startup update check failed", {
            error: formatLogError(err),
          });
        });
    }, 8000);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [ready]);

  if (!ready) {
    return (
      <div
        style={{
          height: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          color: "var(--text-secondary)",
        }}
      >
        <div className="brand-logo">
          <img src={assetUrl("logo.png")} alt="" />
        </div>
        {t("common.loading")}
      </div>
    );
  }

  return (
    <div
      className={`app-shell ${sidebarOpen ? "sidebar-open" : ""} ${
        sidebarCollapsed ? "sidebar-collapsed" : ""
      } ${sidebarResizing ? "sidebar-resizing" : ""} ${
        settingsOpen ? "settings-mode" : ""
      }`}
      style={
        {
          "--sidebar-w": `${sidebarCollapsed ? SIDEBAR_RAIL_WIDTH : sidebarWidth}px`,
        } as CSSProperties
      }
    >
      {settingsOpen ? (
        <SettingsPage />
      ) : (
        <>
          <Sidebar
            collapsed={sidebarCollapsed}
            onExpand={() => updateSettings({ sidebarCollapsed: false })}
          />
          {narrow && sidebarOpen ? (
            <div
              className="sidebar-scrim"
              aria-hidden
              onClick={() => setSidebarOpen(false)}
            />
          ) : null}
          {sidebarCollapsed ? null : (
            <div
              className="sidebar-resizer"
              role="separator"
              aria-orientation="vertical"
              aria-valuemin={200}
              aria-valuemax={420}
              aria-valuenow={Math.round(sidebarWidth)}
              title={t("desktop.sidebarResizeTitle")}
              onPointerDown={startSidebarResize}
              onDoubleClick={resetSidebarWidth}
            />
          )}
          <MainPane
            onOpenSidebar={() => setSidebarOpen(true)}
            narrow={narrow}
          />
          {selectedTaskId ? <TaskDetail /> : null}
        </>
      )}

      {dialog === "sync" ? <SyncDialog /> : null}
      {dialog === "agent" ? <AgentBridgeDialog /> : null}
      {dialog === "migration" ? <MigrationWizard /> : null}
      {updateDialogOpen && availableUpdate ? (
        <UpdateDialog
          info={availableUpdate}
          onClose={() => setUpdateDialogOpen(false)}
        />
      ) : null}
      <ConfirmDialog />

      {availableUpdate && !updateBannerDismissed && !updateDialogOpen ? (
        <div className="update-toast-banner">
          <DownloadIcon size={15} />
          <span className="update-toast-text">
            {t("updater.bannerText", {
              version: availableUpdate.release.version,
            })}
          </span>
          <button
            type="button"
            className="btn small primary"
            onClick={() => {
              setUpdateDialogOpen(true);
              setUpdateBannerDismissed(true);
            }}
          >
            {t("updater.viewUpdate")}
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 24, height: 24 }}
            onClick={() => setUpdateBannerDismissed(true)}
            aria-label={t("settings.closeNotice")}
          >
            <CloseSmallIcon size={14} />
          </button>
        </div>
      ) : null}

      {loadWarning && !warningDismissed ? (
        <div
          className="status-line warn"
          style={{
            position: "fixed",
            left: "50%",
            bottom: 20,
            transform: "translateX(-50%)",
            maxWidth: 640,
            boxShadow: "var(--shadow)",
            background: "var(--bg-main)",
            zIndex: 80,
          }}
        >
          <WarningIcon />
          <span style={{ flex: 1 }}>{loadWarning}</span>
          <button
            className="icon-btn"
            style={{ width: 24, height: 24 }}
            onClick={() => setWarningDismissed(true)}
            aria-label={t("settings.closeNotice")}
          >
            <CloseSmallIcon />
          </button>
        </div>
      ) : null}
    </div>
  );
}
