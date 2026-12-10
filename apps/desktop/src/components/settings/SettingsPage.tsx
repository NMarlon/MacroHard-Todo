import { useEffect, useState, type ReactNode } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api } from "../../adapter/api";
import { useI18n } from "../../hooks/useI18n";
import {
  getAgentBridgeReadiness,
  getWeekStartOptions,
  normalizeDesktopWidgetSettings,
  DESKTOP_WIDGET_SIZE_PRESETS,
  profileDisplay,
  resolveProfile,
  type AppBadgeMode,
  type DesktopWidgetPinMode,
  type DesktopWidgetSizePreset,
  type DesktopWidgetThemeMode,
  type LanguageSetting,
  type MessageKey,
  type MyDayRolloverMode,
  type ToggleableSmartViewId,
  type WeekStartsOnSetting,
} from "@macrohard-todo/core";
import { useStore } from "../../store/useStore";
import { useAvatar } from "../../hooks/useAvatar";
import { assetUrl } from "../../theme/themes";
import { Modal } from "../dialogs/Modal";
import { UpdateDialog } from "../dialogs/UpdateDialog";
import { ToggleSwitch } from "../ui/ToggleSwitch";
import {
  checkForDesktopUpdate,
  type DesktopUpdateCheckResult,
} from "../../utils/updater";
import {
  AllIcon,
  BackIcon,
  BellIcon,
  BotIcon,
  CalendarDaysIcon,
  CalendarIcon,
  ChevronRightIcon,
  ClockIcon,
  CloseIcon,
  CloudIcon,
  CompletedIcon,
  CopyIcon,
  DownloadIcon,
  EditIcon,
  FolderIcon,
  InfoIcon,
  LightbulbIcon,
  OpenIcon,
  PinIcon,
  RefreshIcon,
  SlidersIcon,
  SparklesIcon,
  StarFilledIcon,
  StarOutlineIcon,
  SunIcon,
  SunriseIcon,
  UploadIcon,
} from "../ui/icons";

type DataDirStatus =
  | { state: "loading" }
  | { state: "ready"; path: string }
  | { state: "unavailable" };

type SettingsTab =
  | "general"
  | "views"
  | "widget"
  | "notifications"
  | "syncData"
  | "about";

const SETTINGS_NAV: readonly {
  id: SettingsTab;
  labelKey: MessageKey;
  Icon: typeof SlidersIcon;
}[] = [
  { id: "general", labelKey: "settings.section.general", Icon: SlidersIcon },
  { id: "views", labelKey: "settings.section.views", Icon: SunIcon },
  { id: "widget", labelKey: "widget.title", Icon: PinIcon },
  {
    id: "notifications",
    labelKey: "settings.section.notifications",
    Icon: BellIcon,
  },
  { id: "syncData", labelKey: "settings.section.syncData", Icon: CloudIcon },
  { id: "about", labelKey: "settings.section.about", Icon: InfoIcon },
];

const SMART_LIST_SETTINGS: {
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
  {
    id: "completed",
    labelKey: "view.completed",
    Icon: CompletedIcon,
    color: "var(--smart-red)",
  },
  {
    id: "all",
    labelKey: "view.all",
    Icon: AllIcon,
    color: "var(--smart-red)",
  },
];

const THEME_OPTIONS: readonly {
  value: "light" | "dark" | "system";
  labelKey: MessageKey;
}[] = [
  { value: "light", labelKey: "theme.light" },
  { value: "dark", labelKey: "theme.dark" },
  { value: "system", labelKey: "theme.system" },
];

const LANGUAGE_OPTIONS: readonly {
  value: LanguageSetting;
  labelKey: MessageKey;
}[] = [
  { value: "system", labelKey: "language.system" },
  { value: "en", labelKey: "language.en" },
  { value: "zh-CN", labelKey: "language.zhCN" },
];

const APP_BADGE_OPTIONS: readonly {
  value: AppBadgeMode;
  labelKey: MessageKey;
}[] = [
  { value: "off", labelKey: "notifications.badgeOff" },
  { value: "myday", labelKey: "notifications.badgeMyDay" },
  { value: "overdue_and_today", labelKey: "notifications.badgeOverdueToday" },
];

const PURGE_DAY_PRESETS = [0, 7, 14, 30, 90, 180, 365] as const;
const APP_VERSION =
  typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.1.0";
const REPO_URL = "https://github.com/lei-ctyh/MacroHardTodo";
const CHANGELOG_URL = `${REPO_URL}/blob/master/CHANGELOG.md`;
const BUG_REPORT_URL = `${REPO_URL}/issues/new?template=bug_report.yml`;
const FEATURE_REQUEST_URL = `${REPO_URL}/issues/new?template=feature_request.yml`;

export function SettingsPage() {
  const { locale, t } = useI18n();
  const db = useStore((s) => s.db);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const closeSettings = useStore((s) => s.closeSettings);
  const openDialog = useStore((s) => s.openDialog);
  const updateSettings = useStore((s) => s.updateSettings);
  const updateProfile = useStore((s) => s.updateProfile);
  const exportJson = useStore((s) => s.exportJson);
  const importJson = useStore((s) => s.importJson);
  const exportCsv = useStore((s) => s.exportCsv);
  const importCsv = useStore((s) => s.importCsv);
  const syncNow = useStore((s) => s.syncNow);
  const sync = useStore((s) => s.sync);
  const { avatarUrl, hasCustomAvatar, pickAvatar, clearAvatar } = useAvatar();

  const [activeTab, setActiveTab] = useState<SettingsTab>("general");
  const [dataDirStatus, setDataDirStatus] = useState<DataDirStatus>({
    state: "loading",
  });
  const [autostart, setAutostart] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);
  const [copiedAbout, setCopiedAbout] = useState(false);
  const [starBannerVisible, setStarBannerVisible] = useState(true);
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [subtitleDraft, setSubtitleDraft] = useState("");
  const [message, setMessage] = useState<
    { kind: "ok" | "err" | "info"; text: string } | null
  >(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<
    { kind: "ok" | "err" | "available"; text: string } | null
  >(null);
  const [updateInfo, setUpdateInfo] = useState<DesktopUpdateCheckResult | null>(
    null,
  );
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .dataDir()
      .then((path) => {
        if (!alive) return;
        setDataDirStatus(
          path ? { state: "ready", path } : { state: "unavailable" },
        );
      })
      .catch(() => {
        if (alive) setDataDirStatus({ state: "unavailable" });
      });
    isEnabled()
      .then((enabled) => {
        if (alive) setAutostart(enabled);
      })
      .catch(() => {
        if (alive) setAutostart(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const settings = db.settings;
  const rawProfile = resolveProfile(db);
  const profile = profileDisplay(db);
  const widgetPrefs = normalizeDesktopWidgetSettings(settings.desktopWidget);

  const updateWidgetPrefs = (patch: Partial<typeof widgetPrefs>) => {
    const withSize =
      patch.sizePreset &&
      patch.sizePreset !== "custom" &&
      patch.width === undefined
        ? {
            ...patch,
            ...DESKTOP_WIDGET_SIZE_PRESETS[patch.sizePreset],
          }
        : patch;
    const next = normalizeDesktopWidgetSettings({
      ...widgetPrefs,
      ...withSize,
    });
    updateSettings({ desktopWidget: next });
    if (patch.enabled === true) {
      void api.openWidgetWindow(next).catch(() => {});
    } else if (patch.enabled === false) {
      void api.closeWidgetWindow().catch(() => {});
    } else if (
      next.enabled &&
      (patch.pinMode !== undefined ||
        patch.locked !== undefined ||
        patch.sizePreset !== undefined ||
        patch.clickThrough !== undefined)
    ) {
      void api
        .setWidgetWindowOptions({
          pinMode: next.pinMode,
          locked: next.locked,
          width: next.width,
          height: next.height,
          clickThrough: next.clickThrough,
        })
        .catch(() => {});
    }
  };

  const startEditProfile = () => {
    setNameDraft(rawProfile.name ?? "");
    setSubtitleDraft(rawProfile.subtitle ?? "");
    setEditingProfile(true);
  };

  const saveProfile = () => {
    updateProfile({
      name: nameDraft.trim() || undefined,
      subtitle: subtitleDraft.trim() || undefined,
    });
    setEditingProfile(false);
  };

  const toggleAutostart = async (next: boolean) => {
    try {
      if (next) await enable();
      else await disable();
      setAutostart(await isEnabled());
    } catch (err) {
      setMessage({
        kind: "err",
        text: t("settings.autostartFailed", { err: String(err) }),
      });
    }
  };

  const toggleSmartList = (id: ToggleableSmartViewId, visible: boolean) => {
    updateSettings({
      smartListVisibility: {
        ...settings.smartListVisibility,
        [id]: visible,
      },
    });
    if (!visible && view.type === "smart" && view.id === id) {
      setView({ type: "smart", id: "myday" });
    }
  };

  const copyDataDir = async () => {
    if (dataDirStatus.state !== "ready") return;
    try {
      await navigator.clipboard.writeText(dataDirStatus.path);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      setMessage({ kind: "err", text: t("settings.copyPathFailed") });
    }
  };

  const handleCheckUpdate = async () => {
    if (updateChecking) return;
    setUpdateChecking(true);
    setUpdateStatus(null);
    try {
      const res = await checkForDesktopUpdate();
      updateSettings({ lastUpdateCheckAt: Date.now() });
      if (res.hasUpdate) {
        setUpdateInfo(res);
        setUpdateStatus({
          kind: "available",
          text: t("updater.availableShort", { version: res.release.version }),
        });
        setUpdateDialogOpen(true);
      } else {
        setUpdateInfo(null);
        setUpdateStatus({
          kind: "ok",
          text: t("updater.upToDate", { version: res.currentVersion }),
        });
      }
    } catch (err) {
      setUpdateStatus({
        kind: "err",
        text: t("updater.checkFailed", { err: String(err) }),
      });
    } finally {
      setUpdateChecking(false);
    }
  };

  const openExternal = async (url: string) => {
    try {
      await openUrl(url);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const copyAppInfo = async () => {
    try {
      await navigator.clipboard.writeText(
        `MacroHard Todo v${APP_VERSION}\nDevice: ${db.deviceId}`,
      );
      setCopiedAbout(true);
      setTimeout(() => setCopiedAbout(false), 1800);
    } catch {
      setMessage({ kind: "err", text: t("settings.copyAboutFailed") });
    }
  };

  const doExportJson = async () => {
    try {
      const path = await save({
        defaultPath: "macrohard-todo-backup.json",
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!path) return;
      setBusy("export-json");
      await exportJson(path);
      setMessage({ kind: "ok", text: t("settings.exportedJson") });
    } catch (err) {
      setMessage({
        kind: "err",
        text: t("settings.exportFailed", { err: String(err) }),
      });
    } finally {
      setBusy(null);
    }
  };

  const doImportJson = async () => {
    try {
      const path = await open({
        multiple: false,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (typeof path !== "string") return;
      setBusy("import-json");
      await importJson(path);
      setMessage({ kind: "ok", text: t("settings.importedJson") });
    } catch (err) {
      setMessage({
        kind: "err",
        text: t("settings.importFailed", { err: String(err) }),
      });
    } finally {
      setBusy(null);
    }
  };

  const doExportCsv = async () => {
    try {
      const path = await save({
        defaultPath: "macrohard-todo.csv",
        filters: [{ name: "CSV", extensions: ["csv"] }],
      });
      if (!path) return;
      setBusy("export-csv");
      await exportCsv(path);
      setMessage({ kind: "ok", text: t("settings.exportedCsv") });
    } catch (err) {
      setMessage({
        kind: "err",
        text: t("settings.exportFailed", { err: String(err) }),
      });
    } finally {
      setBusy(null);
    }
  };

  const doImportCsv = async () => {
    try {
      const path = await open({
        multiple: false,
        filters: [{ name: "CSV", extensions: ["csv"] }],
      });
      if (typeof path !== "string") return;
      setBusy("import-csv");
      await importCsv(path);
      setMessage({ kind: "ok", text: t("settings.importedCsv") });
    } catch (err) {
      setMessage({
        kind: "err",
        text: t("settings.importFailed", { err: String(err) }),
      });
    } finally {
      setBusy(null);
    }
  };

  const hasWebdav = Boolean(settings.webdavUrl && settings.webdavUser);
  const agentReadiness = getAgentBridgeReadiness(settings);
  const agentSummary =
    agentReadiness.status === "ready"
      ? t("agentGuide.statusReady")
      : agentReadiness.status === "encrypted_unsupported"
        ? t("agentGuide.statusEncrypted")
        : t("agentGuide.statusNeedSync");
  const syncSummary = sync.running
    ? t("settings.syncing")
    : sync.error
      ? t("settings.syncFailed", { err: sync.error })
      : hasWebdav
        ? settings.lastSyncAt
          ? t("settings.lastSync", {
              time: new Date(settings.lastSyncAt).toLocaleString(locale),
            })
          : t("settings.notSyncedYet")
        : t("settings.notConfigured");

  const weekStartOptions = getWeekStartOptions(locale);
  const purgeOptions = PURGE_DAY_PRESETS.includes(
    settings.autoPurgeCompletedDays as (typeof PURGE_DAY_PRESETS)[number],
  )
    ? [...PURGE_DAY_PRESETS]
    : [...PURGE_DAY_PRESETS, settings.autoPurgeCompletedDays].sort(
        (a, b) => a - b,
      );

  const activeNavItem =
    SETTINGS_NAV.find((item) => item.id === activeTab) ?? SETTINGS_NAV[0];

  return (
    <div className="settings-page">
      <aside className="settings-sidebar" aria-label={t("settings.title")}>
        <div className="settings-sidebar-top">
          <button
            type="button"
            className="settings-back-btn"
            onClick={closeSettings}
            aria-label={t("common.back")}
            title={t("settings.backTitle")}
          >
            <BackIcon size={17} strokeWidth={1.75} />
          </button>
          <h1 className="settings-page-title">{t("settings.title")}</h1>
        </div>

        <button
          type="button"
          className="settings-profile-card"
          onClick={startEditProfile}
          title={t("settings.editProfileShort")}
        >
          <span
            className={`settings-avatar ${avatarUrl ? "has-photo" : "has-logo"}`}
          >
            <img src={avatarUrl ?? assetUrl("logo.png")} alt="" />
          </span>
          <span className="settings-profile-info">
            <span className="settings-profile-name">{profile.name}</span>
            {profile.subtitle ? (
              <span className="settings-profile-sub">{profile.subtitle}</span>
            ) : null}
          </span>
        </button>

        <nav className="settings-nav" role="tablist" aria-orientation="vertical">
          {SETTINGS_NAV.map(({ id, labelKey, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`settings-nav-item ${active ? "active" : ""}`}
                onClick={() => setActiveTab(id)}
              >
                <Icon size={16} strokeWidth={1.6} />
                <span>{t(labelKey)}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="settings-scroll">
        <div className="settings-content">
          <h2 className="settings-heading">{t(activeNavItem.labelKey)}</h2>

          {message ? (
            <div
              className={`status-line ${
                message.kind === "err" ? "error" : "info"
              }`}
            >
              {message.text}
            </div>
          ) : null}

          {activeTab === "general" ? (
            <>
              <SettingGroup title={t("settings.group.appearance")}>
                <SettingRow label={t("settings.section.theme")}>
                  <div
                    className="settings-segmented"
                    role="radiogroup"
                    aria-label={t("settings.section.theme")}
                  >
                    {THEME_OPTIONS.map((opt) => {
                      const selected = settings.theme === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          className={`settings-seg-tab ${selected ? "active" : ""}`}
                          onClick={() => updateSettings({ theme: opt.value })}
                        >
                          {t(opt.labelKey)}
                        </button>
                      );
                    })}
                  </div>
                </SettingRow>
                <SettingRow
                  label={t("language.label")}
                  htmlFor="language-select"
                >
                  <select
                    id="language-select"
                    className="settings-select"
                    value={settings.language}
                    onChange={(e) =>
                      updateSettings({
                        language: e.target.value as LanguageSetting,
                      })
                    }
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {t(opt.labelKey)}
                      </option>
                    ))}
                  </select>
                </SettingRow>
                <SettingRow
                  label={t("weekStart.label")}
                  htmlFor="week-start-select"
                >
                  <select
                    id="week-start-select"
                    className="settings-select"
                    value={String(settings.weekStartsOn)}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const next: WeekStartsOnSetting =
                        raw === "system"
                          ? "system"
                          : (Number(raw) as Exclude<
                              WeekStartsOnSetting,
                              "system"
                            >);
                      updateSettings({ weekStartsOn: next });
                    }}
                  >
                    {weekStartOptions.map((opt) => (
                      <option key={String(opt.value)} value={String(opt.value)}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </SettingRow>
              </SettingGroup>

              <SettingGroup title={t("settings.group.taskBehavior")}>
                <SettingToggleRow
                  label={t("settings.addTasksOnTop")}
                  checked={settings.addTasksOnTop}
                  onChange={(checked) =>
                    updateSettings({ addTasksOnTop: checked })
                  }
                />
                <SettingToggleRow
                  label={t("settings.moveStarredToTop")}
                  checked={settings.moveStarredToTop}
                  onChange={(checked) =>
                    updateSettings({ moveStarredToTop: checked })
                  }
                />
                <SettingToggleRow
                  label={t("settings.playCompletionSound")}
                  checked={settings.playCompletionSound}
                  onChange={(checked) =>
                    updateSettings({ playCompletionSound: checked })
                  }
                />
                <SettingToggleRow
                  label={t("settings.confirmBeforeDelete")}
                  checked={settings.confirmBeforeDelete}
                  onChange={(checked) =>
                    updateSettings({ confirmBeforeDelete: checked })
                  }
                />
                <SettingToggleRow
                  label={t("settings.autostartSystem")}
                  checked={autostart}
                  onChange={(checked) => void toggleAutostart(checked)}
                />
              </SettingGroup>
            </>
          ) : null}

          {activeTab === "views" ? (
            <>
              <SettingGroup title={t("settings.section.smartLists")}>
                {SMART_LIST_SETTINGS.map(({ id, labelKey, Icon, color }) => {
                  const checked = settings.smartListVisibility?.[id] !== false;
                  const label = t(labelKey);
                  return (
                    <SettingRow
                      key={id}
                      label={label}
                      icon={
                        <span style={{ color, display: "inline-flex" }}>
                          <Icon size={16} strokeWidth={1.5} />
                        </span>
                      }
                    >
                      <ToggleSwitch
                        checked={checked}
                        ariaLabel={t("settings.smartListToggleAria", { label })}
                        onChange={(next) => toggleSmartList(id, next)}
                      />
                    </SettingRow>
                  );
                })}
                <SettingToggleRow
                  label={t("settings.autoHideEmptySmartLists")}
                  checked={settings.autoHideEmptySmartLists}
                  onChange={(checked) =>
                    updateSettings({ autoHideEmptySmartLists: checked })
                  }
                />
              </SettingGroup>

              <SettingGroup title={t("settings.group.myDayRules")}>
                <SettingToggleRow
                  label={t("settings.showDueTodayInMyDay")}
                  checked={settings.showDueTodayInMyDay}
                  onChange={(checked) =>
                    updateSettings({ showDueTodayInMyDay: checked })
                  }
                />
                <SettingToggleRow
                  label={t("settings.showOverdueInMyDay")}
                  checked={settings.showOverdueInMyDay}
                  onChange={(checked) =>
                    updateSettings({ showOverdueInMyDay: checked })
                  }
                />
                <SettingRow
                  label={t("settings.myDayRollover")}
                  description={t("settings.myDayRolloverHint")}
                  htmlFor="myday-rollover-select"
                >
                  <select
                    id="myday-rollover-select"
                    className="settings-select"
                    value={settings.myDayRollover}
                    onChange={(e) =>
                      updateSettings({
                        myDayRollover: e.target.value as MyDayRolloverMode,
                      })
                    }
                  >
                    <option value="off">
                      {t("settings.myDayRolloverOff")}
                    </option>
                    <option value="prompt">
                      {t("settings.myDayRolloverPrompt")}
                    </option>
                    <option value="auto">
                      {t("settings.myDayRolloverAuto")}
                    </option>
                  </select>
                </SettingRow>
              </SettingGroup>
            </>
          ) : null}

          {activeTab === "widget" ? (
            <>
              <SettingGroup>
                <SettingToggleRow
                  label={t("settings.desktopWidget")}
                  description={t("settings.desktopWidgetHint")}
                  checked={widgetPrefs.enabled}
                  onChange={(checked) => updateWidgetPrefs({ enabled: checked })}
                />
              </SettingGroup>

              {widgetPrefs.enabled ? (
                <SettingGroup>
                  <SettingRow
                    label={t("widget.layer")}
                    htmlFor="widget-pin-select"
                  >
                    <select
                      id="widget-pin-select"
                      className="settings-select"
                      value={widgetPrefs.pinMode}
                      onChange={(e) =>
                        updateWidgetPrefs({
                          pinMode: e.target.value as DesktopWidgetPinMode,
                        })
                      }
                    >
                      <option value="normal">{t("widget.pinNormalShort")}</option>
                      <option value="top">{t("widget.pinTopShort")}</option>
                      <option value="bottom">{t("widget.pinBottomShort")}</option>
                    </select>
                  </SettingRow>
                  <SettingRow
                    label={t("widget.size")}
                    htmlFor="widget-size-select"
                  >
                    <select
                      id="widget-size-select"
                      className="settings-select"
                      value={widgetPrefs.sizePreset}
                      onChange={(e) =>
                        updateWidgetPrefs({
                          sizePreset: e.target
                            .value as DesktopWidgetSizePreset,
                        })
                      }
                    >
                      <option value="compact">{t("widget.sizeCompact")}</option>
                      <option value="standard">
                        {t("widget.sizeStandard")}
                      </option>
                      <option value="large">{t("widget.sizeLarge")}</option>
                      <option value="custom">{t("widget.sizeCustom")}</option>
                    </select>
                  </SettingRow>
                  <SettingRow
                    label={t("widget.theme")}
                    htmlFor="widget-theme-select"
                  >
                    <select
                      id="widget-theme-select"
                      className="settings-select"
                      value={widgetPrefs.themeMode}
                      onChange={(e) =>
                        updateWidgetPrefs({
                          themeMode: e.target.value as DesktopWidgetThemeMode,
                        })
                      }
                    >
                      <option value="follow">{t("widget.themeFollow")}</option>
                      <option value="light">{t("widget.themeLight")}</option>
                      <option value="dark">{t("widget.themeDark")}</option>
                      <option value="night">{t("widget.themeNight")}</option>
                    </select>
                  </SettingRow>
                  <SettingToggleRow
                    label={t("widget.showCompleted")}
                    checked={widgetPrefs.showCompleted}
                    onChange={(checked) =>
                      updateWidgetPrefs({ showCompleted: checked })
                    }
                  />
                  <SettingToggleRow
                    label={t("widget.clickThrough")}
                    description={t("widget.clickThroughHint")}
                    checked={widgetPrefs.clickThrough}
                    onChange={(checked) =>
                      updateWidgetPrefs({ clickThrough: checked })
                    }
                  />
                </SettingGroup>
              ) : null}
            </>
          ) : null}

          {activeTab === "notifications" ? (
            <SettingGroup>
              <SettingToggleRow
                label={t("date.reminder")}
                checked={settings.reminderEnabled}
                onChange={(checked) =>
                  updateSettings({ reminderEnabled: checked })
                }
              />
              <SettingRow
                label={t("notifications.badgeLabel")}
                htmlFor="app-badge-select"
              >
                <select
                  id="app-badge-select"
                  className="settings-select"
                  value={settings.appBadgeMode}
                  onChange={(e) =>
                    updateSettings({
                      appBadgeMode: e.target.value as AppBadgeMode,
                    })
                  }
                >
                  {APP_BADGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {t(opt.labelKey)}
                    </option>
                  ))}
                </select>
              </SettingRow>
            </SettingGroup>
          ) : null}

          {activeTab === "syncData" ? (
            <>
              <SettingGroup title={t("settings.group.sync")}>
                <div
                  className="settings-row clickable"
                  role="button"
                  tabIndex={0}
                  onClick={() => openDialog("sync")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openDialog("sync");
                    }
                  }}
                >
                  <span className="settings-row-icon">
                    <CloudIcon size={16} strokeWidth={1.5} />
                  </span>
                  <div className="settings-row-text">
                    <div className="settings-row-title">{t("sync.title")}</div>
                    <div
                      className={`settings-row-desc ${sync.error ? "error" : ""}`}
                    >
                      {syncSummary}
                    </div>
                  </div>
                  <div className="settings-row-control">
                    {hasWebdav ? (
                      <button
                        type="button"
                        className="settings-chip-btn primary"
                        disabled={sync.running}
                        onClick={(e) => {
                          e.stopPropagation();
                          void syncNow();
                        }}
                      >
                        {sync.running
                          ? t("settings.syncingShort")
                          : t("settings.syncNowShort")}
                      </button>
                    ) : null}
                    <ChevronRightIcon
                      size={16}
                      strokeWidth={1.5}
                      className="settings-action-chevron"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  className="settings-row clickable"
                  onClick={() => openDialog("agent")}
                >
                  <span className="settings-row-icon">
                    <BotIcon size={16} strokeWidth={1.5} />
                  </span>
                  <span className="settings-row-text">
                    <span className="settings-row-title">
                      {t("agentGuide.title")}
                    </span>
                    <span
                      className={`settings-row-desc ${
                        agentReadiness.status === "encrypted_unsupported"
                          ? "error"
                          : ""
                      }`}
                    >
                      {agentSummary}
                    </span>
                  </span>
                  <span className="settings-row-control">
                    <ChevronRightIcon
                      size={16}
                      strokeWidth={1.5}
                      className="settings-action-chevron"
                    />
                  </span>
                </button>

                <button
                  type="button"
                  className="settings-row clickable"
                  onClick={() => openDialog("migration")}
                >
                  <span className="settings-row-icon">
                    <RefreshIcon size={16} strokeWidth={1.5} />
                  </span>
                  <span className="settings-row-text">
                    <span className="settings-row-title">
                      {t("settings.migration")}
                    </span>
                  </span>
                  <span className="settings-row-control">
                    <ChevronRightIcon
                      size={16}
                      strokeWidth={1.5}
                      className="settings-action-chevron"
                    />
                  </span>
                </button>
              </SettingGroup>

              <SettingGroup title={t("settings.group.backup")}>
                <SettingRow
                  label={t("settings.exportData")}
                  icon={<DownloadIcon size={16} strokeWidth={1.5} />}
                >
                  <button
                    type="button"
                    className="settings-chip-btn"
                    disabled={busy !== null}
                    onClick={() => void doExportJson()}
                  >
                    JSON
                  </button>
                  <button
                    type="button"
                    className="settings-chip-btn"
                    disabled={busy !== null}
                    onClick={() => void doExportCsv()}
                  >
                    CSV
                  </button>
                </SettingRow>

                <SettingRow
                  label={t("settings.importData")}
                  icon={<UploadIcon size={16} strokeWidth={1.5} />}
                >
                  <button
                    type="button"
                    className="settings-chip-btn"
                    disabled={busy !== null}
                    onClick={() => void doImportJson()}
                  >
                    JSON
                  </button>
                  <button
                    type="button"
                    className="settings-chip-btn"
                    disabled={busy !== null}
                    onClick={() => void doImportCsv()}
                  >
                    CSV
                  </button>
                </SettingRow>

                <SettingRow
                  label={t("settings.autoPurge")}
                  icon={<ClockIcon size={16} strokeWidth={1.5} />}
                  htmlFor="purge-days-select"
                >
                  <select
                    id="purge-days-select"
                    className="settings-select"
                    value={settings.autoPurgeCompletedDays}
                    onChange={(e) =>
                      updateSettings({
                        autoPurgeCompletedDays: Math.max(
                          0,
                          Number(e.target.value) || 0,
                        ),
                      })
                    }
                  >
                    {purgeOptions.map((days) => (
                      <option key={days} value={days}>
                        {days === 0
                          ? t("common.off")
                          : t("settings.autoPurgeDays", { days })}
                      </option>
                    ))}
                  </select>
                </SettingRow>

                {dataDirStatus.state === "ready" ? (
                  <button
                    type="button"
                    className="settings-row clickable"
                    title={dataDirStatus.path}
                    onClick={() => void copyDataDir()}
                  >
                    <span className="settings-row-icon">
                      <FolderIcon size={16} strokeWidth={1.5} />
                    </span>
                    <span className="settings-row-text">
                      <span className="settings-row-title">
                        {t("settings.dataDirShort")}
                      </span>
                      <span className="settings-row-desc mono">
                        {copiedPath
                          ? t("settings.copiedPath")
                          : dataDirStatus.path}
                      </span>
                    </span>
                    <span className="settings-row-control">
                      <CopyIcon
                        size={14}
                        strokeWidth={1.5}
                        className="settings-action-chevron"
                      />
                    </span>
                  </button>
                ) : dataDirStatus.state === "unavailable" ? (
                  <SettingRow
                    label={t("settings.dataDirShort")}
                    description={t("settings.browserStorage")}
                    icon={<FolderIcon size={16} strokeWidth={1.5} />}
                  />
                ) : null}
              </SettingGroup>
            </>
          ) : null}

          {activeTab === "about" ? (
            <>
              <SettingGroup>
                <div className="settings-about-row">
                  <div className="settings-about-logo">
                    <img src={assetUrl("logo.png")} alt="" />
                  </div>
                  <div className="settings-about-heading">
                    <div className="settings-about-name">MacroHard Todo</div>
                    <div className="settings-about-sub">
                      {t("settings.aboutVersion", { version: APP_VERSION })}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn small settings-about-check-btn"
                    disabled={updateChecking}
                    onClick={() => void handleCheckUpdate()}
                  >
                    <RefreshIcon
                      size={13}
                      className={updateChecking ? "spin" : undefined}
                    />
                    <span>
                      {updateChecking
                        ? t("updater.checking")
                        : t("settings.checkUpdate")}
                    </span>
                  </button>
                </div>

                {updateStatus ? (
                  <div
                    className={`settings-update-status-row ${updateStatus.kind}`}
                  >
                    <span>{updateStatus.text}</span>
                    {updateStatus.kind === "available" && updateInfo ? (
                      <button
                        type="button"
                        className="btn small primary"
                        onClick={() => setUpdateDialogOpen(true)}
                      >
                        {t("updater.viewUpdate")}
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <SettingToggleRow
                  label={t("settings.autoCheckUpdates")}
                  checked={settings.autoCheckUpdates}
                  onChange={(v) => updateSettings({ autoCheckUpdates: v })}
                />
              </SettingGroup>

              <SettingGroup title={t("settings.group.links")}>
                <button
                  type="button"
                  className="settings-row clickable"
                  onClick={() => void openExternal(REPO_URL)}
                >
                  <span className="settings-row-icon">
                    <OpenIcon size={15} strokeWidth={1.5} />
                  </span>
                  <span className="settings-row-text">
                    <span className="settings-row-title">
                      {t("settings.githubRepo")}
                    </span>
                  </span>
                  <span className="settings-row-control">
                    <ChevronRightIcon
                      size={16}
                      strokeWidth={1.5}
                      className="settings-action-chevron"
                    />
                  </span>
                </button>
                <button
                  type="button"
                  className="settings-row clickable"
                  onClick={() => void openExternal(CHANGELOG_URL)}
                >
                  <span className="settings-row-icon">
                    <SparklesIcon size={15} strokeWidth={1.5} />
                  </span>
                  <span className="settings-row-text">
                    <span className="settings-row-title">
                      {t("settings.changelog")}
                    </span>
                  </span>
                  <span className="settings-row-control">
                    <ChevronRightIcon
                      size={16}
                      strokeWidth={1.5}
                      className="settings-action-chevron"
                    />
                  </span>
                </button>
                <button
                  type="button"
                  className="settings-row clickable"
                  onClick={() => void openExternal(BUG_REPORT_URL)}
                >
                  <span className="settings-row-icon">
                    <InfoIcon size={15} strokeWidth={1.5} />
                  </span>
                  <span className="settings-row-text">
                    <span className="settings-row-title">
                      {t("settings.bugReport")}
                    </span>
                  </span>
                  <span className="settings-row-control">
                    <ChevronRightIcon
                      size={16}
                      strokeWidth={1.5}
                      className="settings-action-chevron"
                    />
                  </span>
                </button>
                <button
                  type="button"
                  className="settings-row clickable"
                  onClick={() => void openExternal(FEATURE_REQUEST_URL)}
                >
                  <span className="settings-row-icon">
                    <LightbulbIcon size={15} strokeWidth={1.5} />
                  </span>
                  <span className="settings-row-text">
                    <span className="settings-row-title">
                      {t("settings.featureRequest")}
                    </span>
                  </span>
                  <span className="settings-row-control">
                    <ChevronRightIcon
                      size={16}
                      strokeWidth={1.5}
                      className="settings-action-chevron"
                    />
                  </span>
                </button>
                <button
                  type="button"
                  className="settings-row clickable"
                  onClick={() => void copyAppInfo()}
                >
                  <span className="settings-row-icon">
                    <CopyIcon size={15} strokeWidth={1.5} />
                  </span>
                  <span className="settings-row-text">
                    <span className="settings-row-title">
                      {copiedAbout
                        ? t("settings.copied")
                        : t("settings.copyVersionInfo")}
                    </span>
                  </span>
                </button>
              </SettingGroup>

              {starBannerVisible ? (
                <div className="settings-star-banner">
                  <StarFilledIcon size={16} className="settings-star-icon" />
                  <span className="settings-star-text">
                    {t("settings.starBanner")}
                  </span>
                  <button
                    type="button"
                    className="btn small settings-star-cta"
                    onClick={() => void openExternal(REPO_URL)}
                  >
                    <OpenIcon size={13} />
                    <span>{t("settings.starCta")}</span>
                  </button>
                  <button
                    type="button"
                    className="settings-star-close"
                    onClick={() => setStarBannerVisible(false)}
                    aria-label={t("settings.closeNotice")}
                  >
                    <CloseIcon size={14} />
                  </button>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      {editingProfile ? (
        <Modal
          title={t("settings.editProfileShort")}
          narrow
          onClose={() => setEditingProfile(false)}
          footer={
            <>
              <span className="spacer" />
              <button
                type="button"
                className="btn"
                onClick={() => setEditingProfile(false)}
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={saveProfile}
              >
                {t("common.save")}
              </button>
            </>
          }
        >
          <div className="profile-modal-avatar-box">
            <button
              type="button"
              className={`profile-modal-avatar ${avatarUrl ? "has-photo" : "has-logo"}`}
              onClick={() => void pickAvatar()}
              title={t("settings.changeAvatar")}
              aria-label={t("settings.changeAvatar")}
            >
              <img src={avatarUrl ?? assetUrl("logo.png")} alt="" />
              <span className="profile-modal-avatar-badge" aria-hidden>
                <EditIcon size={12} strokeWidth={2} />
              </span>
            </button>
            {hasCustomAvatar ? (
              <button
                type="button"
                className="profile-modal-reset"
                onClick={clearAvatar}
              >
                {t("settings.resetAvatar")}
              </button>
            ) : null}
          </div>
          <div
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                saveProfile();
              }
            }}
          >
            <div className="form-row">
              <label htmlFor="profile-name-input">
                {t("settings.nickname")}
              </label>
              <input
                id="profile-name-input"
                type="text"
                autoFocus
                value={nameDraft}
                placeholder="MacroHard Todo"
                onChange={(e) => setNameDraft(e.target.value)}
              />
            </div>
            <div className="form-row">
              <label htmlFor="profile-subtitle-input">
                {t("settings.subtitle")}
              </label>
              <input
                id="profile-subtitle-input"
                type="text"
                value={subtitleDraft}
                placeholder={
                  settings.webdavUser
                    ? t("settings.subtitleDefaultUser", {
                        user: settings.webdavUser,
                      })
                    : t("settings.subtitleBlank")
                }
                onChange={(e) => setSubtitleDraft(e.target.value)}
              />
            </div>
          </div>
        </Modal>
      ) : null}
      {updateDialogOpen && updateInfo ? (
        <UpdateDialog
          info={updateInfo}
          onClose={() => setUpdateDialogOpen(false)}
        />
      ) : null}
    </div>
  );
}

function SettingGroup({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <section className="settings-group">
      {title ? <h3 className="settings-group-title">{title}</h3> : null}
      <div className="settings-card-list">{children}</div>
    </section>
  );
}

function SettingRow({
  label,
  description,
  icon,
  htmlFor,
  children,
}: {
  label: string;
  description?: string;
  icon?: ReactNode;
  htmlFor?: string;
  children?: ReactNode;
}) {
  return (
    <div className="settings-row">
      {icon ? <span className="settings-row-icon">{icon}</span> : null}
      <div className="settings-row-text">
        {htmlFor ? (
          <label className="settings-row-title" htmlFor={htmlFor}>
            {label}
          </label>
        ) : (
          <div className="settings-row-title">{label}</div>
        )}
        {description ? (
          <div className="settings-row-desc">{description}</div>
        ) : null}
      </div>
      {children ? <div className="settings-row-control">{children}</div> : null}
    </div>
  );
}

function SettingToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <SettingRow label={label} description={description}>
      <ToggleSwitch checked={checked} ariaLabel={label} onChange={onChange} />
    </SettingRow>
  );
}
