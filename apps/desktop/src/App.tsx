import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { emitTo, listen } from "@tauri-apps/api/event";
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
  createLogger,
  DESKTOP_WIDGET_SIZE_PRESETS,
  displayListName,
  formatLogError,
  formatTaskScheduleLabel,
  isEventTask,
  isVersionSkipped,
  matchDesktopWidgetSizePreset,
  normalizeDesktopWidgetSettings,
  resolveTaskReminderTimestamps,
  shouldAutoCheckUpdate,
  t as coreT,
  todayISO,
} from "@macrohard-todo/core";
import {
  TRAY_EVENT_TOGGLE_CLICKTHROUGH,
  TRAY_EVENT_TOGGLE_WIDGET,
  WIDGET_EVENT_ACTION,
  WIDGET_EVENT_BOUNDS,
  WIDGET_EVENT_CLOSED,
  WIDGET_EVENT_REQUEST_STATE,
  WIDGET_EVENT_STATE,
  parseWidgetViewKey,
  type WidgetActionPayload,
  type WidgetBoundsPayload,
  type WidgetStatePayload,
} from "./components/widget/widgetProtocol";
import { Sidebar } from "./components/layout/Sidebar";
import { MainPane } from "./components/layout/MainPane";
import { TaskDetail } from "./components/task/TaskDetail";
import { SettingsPage } from "./components/settings/SettingsPage";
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
    listen("global-quick-add", () => {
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
        st.selectTask(null);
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

  // PC 桌面悬浮小组件：主窗口作为唯一写者，统一协调打开/关闭/状态广播/动作执行
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const unlisteners: (() => void)[] = [];
    let boundsTimer: ReturnType<typeof setTimeout> | null = null;

    const getResolvedTheme = (): "light" | "dark" =>
      document.documentElement.dataset.theme === "dark" ? "dark" : "light";

    const pushStateToWidget = () => {
      const st = useStore.getState();
      const payload: WidgetStatePayload = {
        db: st.db,
        resolvedTheme: getResolvedTheme(),
        locale,
      };
      void emitTo("widget", WIDGET_EVENT_STATE, payload).catch(() => {});
    };

    const initialPrefs = normalizeDesktopWidgetSettings(
      useStore.getState().db.settings.desktopWidget,
    );
    if (initialPrefs.enabled) {
      void api.openWidgetWindow(initialPrefs).catch(() => {});
    }

    const bind = async () => {
      try {
        unlisteners.push(
          await listen(WIDGET_EVENT_REQUEST_STATE, () => {
            if (active) pushStateToWidget();
          }),
        );
        unlisteners.push(
          await listen<WidgetActionPayload>(WIDGET_EVENT_ACTION, (event) => {
            if (!active) return;
            const action = event.payload;
            const st = useStore.getState();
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
                  myDay: action.myDay,
                  importance: action.important ? "high" : "normal",
                  dueDate: action.dueDate,
                });
                break;
              case "updatePrefs": {
                const base = normalizeDesktopWidgetSettings(
                  st.db.settings.desktopWidget,
                );
                const patch: Partial<typeof base> = { ...action.patch };
                if (
                  patch.sizePreset &&
                  patch.sizePreset !== "custom" &&
                  patch.width === undefined &&
                  patch.height === undefined
                ) {
                  const size = DESKTOP_WIDGET_SIZE_PRESETS[patch.sizePreset];
                  patch.width = size.width;
                  patch.height = size.height;
                }
                if (patch.displayMode === "quickadd" && !patch.sizePreset) {
                  const size = DESKTOP_WIDGET_SIZE_PRESETS.compact;
                  patch.sizePreset = "compact";
                  patch.width = size.width;
                  patch.height = size.height;
                }
                const next = normalizeDesktopWidgetSettings({
                  ...base,
                  ...patch,
                });
                st.updateSettings({ desktopWidget: next });
                if (
                  patch.pinMode !== undefined ||
                  patch.locked !== undefined ||
                  patch.opacity !== undefined ||
                  patch.width !== undefined ||
                  patch.height !== undefined ||
                  patch.clickThrough !== undefined
                ) {
                  void api
                    .setWidgetWindowOptions({
                      pinMode: next.pinMode,
                      locked: next.locked,
                      opacity: next.opacity,
                      width: next.width,
                      height: next.height,
                      clickThrough: next.clickThrough,
                    })
                    .catch(() => {});
                }
                break;
              }
              case "openMain":
                st.closeSettings();
                if (action.viewKey) {
                  st.setView(parseWidgetViewKey(action.viewKey));
                }
                if (action.taskId) {
                  st.selectTask(action.taskId);
                }
                break;
              case "closeWidget": {
                const cur = normalizeDesktopWidgetSettings(
                  st.db.settings.desktopWidget,
                );
                st.updateSettings({
                  desktopWidget: { ...cur, enabled: false },
                });
                void api.closeWidgetWindow().catch(() => {});
                break;
              }
            }
          }),
        );
        unlisteners.push(
          await listen<WidgetBoundsPayload>(WIDGET_EVENT_BOUNDS, (event) => {
            if (!active) return;
            const { x, y, width, height } = event.payload;
            if (boundsTimer) clearTimeout(boundsTimer);
            boundsTimer = setTimeout(() => {
              const st = useStore.getState();
              const cur = normalizeDesktopWidgetSettings(
                st.db.settings.desktopWidget,
              );
              if (!cur.enabled) return;
              st.updateSettings({
                desktopWidget: normalizeDesktopWidgetSettings({
                  ...cur,
                  x,
                  y,
                  width,
                  height,
                  sizePreset: matchDesktopWidgetSizePreset(width, height),
                }),
              });
            }, 400);
          }),
        );
        unlisteners.push(
          await listen(WIDGET_EVENT_CLOSED, () => {
            if (!active) return;
            const st = useStore.getState();
            const cur = normalizeDesktopWidgetSettings(
              st.db.settings.desktopWidget,
            );
            if (cur.enabled) {
              st.updateSettings({
                desktopWidget: { ...cur, enabled: false },
              });
            }
          }),
        );
        unlisteners.push(
          await listen(TRAY_EVENT_TOGGLE_WIDGET, () => {
            if (!active) return;
            const st = useStore.getState();
            const cur = normalizeDesktopWidgetSettings(
              st.db.settings.desktopWidget,
            );
            const nextEnabled = !cur.enabled;
            const next = { ...cur, enabled: nextEnabled };
            st.updateSettings({ desktopWidget: next });
            if (nextEnabled) {
              void api.openWidgetWindow(next).catch(() => {});
            } else {
              void api.closeWidgetWindow().catch(() => {});
            }
          }),
        );
        unlisteners.push(
          await listen(TRAY_EVENT_TOGGLE_CLICKTHROUGH, () => {
            if (!active) return;
            const st = useStore.getState();
            const cur = normalizeDesktopWidgetSettings(
              st.db.settings.desktopWidget,
            );
            const next = { ...cur, clickThrough: !cur.clickThrough };
            st.updateSettings({ desktopWidget: next });
            void api
              .setWidgetWindowOptions({ clickThrough: next.clickThrough })
              .catch(() => {});
          }),
        );
      } catch {
        /* 浏览器预览模式忽略 Tauri 事件 */
      }
    };
    void bind();

    return () => {
      active = false;
      if (boundsTimer) clearTimeout(boundsTimer);
      for (const un of unlisteners) un();
    };
  }, [ready, locale]);

  // 数据/主题/语言变化时实时推送给小组件（纯只读广播）
  useEffect(() => {
    if (!ready || !db.settings.desktopWidget?.enabled) return;
    const resolvedTheme =
      document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    const payload: WidgetStatePayload = { db, resolvedTheme, locale };
    void emitTo("widget", WIDGET_EVENT_STATE, payload).catch(() => {});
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

  // 定时自动同步
  useEffect(() => {
    if (!ready) return;
    const interval = setInterval(() => {
      const st = useStore.getState();
      const s = st.db.settings;
      if (!s.webdavUrl || !s.webdavUser || st.sync.running) return;
      if (Date.now() - (s.lastSyncAt ?? 0) > 5 * 60 * 1000) {
        void st.syncNow();
      }
    }, 60 * 1000);

    const initial = setTimeout(() => {
      const st = useStore.getState();
      const s = st.db.settings;
      if (s.webdavUrl && s.webdavUser && !st.sync.running) {
        void st.syncNow();
      }
    }, 6000);

    return () => {
      clearInterval(interval);
      clearTimeout(initial);
    };
  }, [ready]);

  // 启动静默检查更新（遵循 24 小时节流与跳过版本设置，离线静默降级）
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const timer = setTimeout(() => {
      const st = useStore.getState();
      if (!shouldAutoCheckUpdate(st.db.settings)) return;
      void checkForDesktopUpdate()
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
