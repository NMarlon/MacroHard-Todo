import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { listen } from "@tauri-apps/api/event";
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
  displayListName,
  dueLabel,
  t as coreT,
  todayISO,
} from "@macrohard-todo/core";
import { Sidebar } from "./components/layout/Sidebar";
import { MainPane } from "./components/layout/MainPane";
import { TaskDetail } from "./components/task/TaskDetail";
import { SettingsPage } from "./components/settings/SettingsPage";
import { ConfirmDialog } from "./components/dialogs/ConfirmDialog";
import { SyncDialog } from "./components/dialogs/SyncDialog";
import { AgentBridgeDialog } from "./components/dialogs/AgentBridgeDialog";
import { MigrationWizard } from "./components/dialogs/MigrationWizard";
import { CloseSmallIcon, MenuIcon, WarningIcon } from "./components/ui/icons";
import { assetUrl } from "./theme/themes";

const notified = new Set<string>();
const NARROW_QUERY = "(max-width: 760px)";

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

  const savedSidebarWidth = db.settings.sidebarWidth;
  const [sidebarWidth, setSidebarWidth] = useState(savedSidebarWidth ?? 240);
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
        st.confirmDelete({
          title: coreT("task.deleteConfirmTitle"),
          message: coreT("task.deleteConfirmMessage", { title: task.title }),
          confirmLabel: coreT("common.delete"),
          danger: true,
          onConfirm: () => st.deleteTask(task.id),
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sidebarOpen]);

  // 提醒
  useEffect(() => {
    if (!ready) return;
    let permissionOk = false;
    let cancelled = false;

    const check = () => {
      const st = useStore.getState();
      if (!st.db.settings.reminderEnabled) return;
      const now = Date.now();
      for (const t of st.db.tasks) {
        if (t.deletedAt || t.completed || !t.reminderAt) continue;
        const key = `${t.id}@${t.reminderAt}`;
        if (t.reminderAt <= now - 10 * 60 * 1000) {
          notified.add(key);
          continue;
        }
        if (t.reminderAt <= now && !notified.has(key)) {
          notified.add(key);
          const list = st.db.lists.find((l) => l.id === t.listId && !l.deletedAt);
          const listName = displayListName(list ?? { id: t.listId, name: "" });
          const due = t.dueDate ? dueLabel(t.dueDate, t.dueTime) : "";
          const body = due ? `${listName} · ${due}` : listName;
          try {
            sendNotification({ title: t.title, body });
          } catch {
            /* ignore */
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
  }, [ready]);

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
        settingsOpen ? "settings-mode" : ""
      }`}
      style={{ "--sidebar-w": `${sidebarWidth}px` } as CSSProperties}
    >
      {settingsOpen ? (
        <SettingsPage />
      ) : (
        <>
          <Sidebar />
          {narrow && sidebarOpen ? (
            <div
              className="sidebar-scrim"
              aria-hidden
              onClick={() => setSidebarOpen(false)}
            />
          ) : null}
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
      <ConfirmDialog />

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
