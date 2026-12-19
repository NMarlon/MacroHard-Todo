import * as FileSystem from "expo-file-system/legacy";
import * as SecureStore from "expo-secure-store";
import * as Sharing from "expo-sharing";
import { NativeModules, Platform } from "react-native";
import {
  addDaysISO,
  buildDesktopWidgetTaskListSnapshot,
  buildWidgetCalendarSnapshot,
  createLogger,
  desktopWidgetListViewOptions,
  formatLogError,
  resolveLocale,
  t,
  todayISO,
  uid,
  type Attachment,
  type DB,
  type PlatformAdapter,
} from "@macrohard-todo/core";
import { mobileCryptoDecrypt, mobileCryptoEncrypt } from "./mobileCrypto";
import { scheduleNotificationSync } from "../notifications/scheduler";
import {
  playMobileCompletionSound,
  playMobileStepSound,
  triggerMobileFeedback,
} from "../utils/feedback";
import {
  mobileWebdavDownload,
  mobileWebdavDownloadBinary,
  mobileWebdavMkcol,
  mobileWebdavTest,
  mobileWebdavUpload,
  mobileWebdavUploadBinary,
} from "./mobileWebdav";

const ROOT_DIR = `${FileSystem.documentDirectory ?? ""}macrohard-todo/`;
const DB_PATH = `${ROOT_DIR}todo-data.json`;
const KV_PATH = `${ROOT_DIR}kv.json`;
const BACKUPS_DIR = `${ROOT_DIR}backups/`;
const ATTACHMENTS_DIR = `${ROOT_DIR}attachments/`;
const WIDGET_V6_SNAPSHOT_PATH = `${ROOT_DIR}widget-v6-snapshot.json`;
const WIDGET_PENDING_ACTIONS_PATH = `${ROOT_DIR}widget-pending-actions.json`;

export type PendingWidgetAction =
  | {
      id: string;
      type: "complete" | "restore";
      taskId: string;
      completed: boolean;
      widgetId?: number;
      createdAt?: number;
    }
  | {
      id: string;
      type: "add";
      kind?: "todo" | "event";
      taskId: string;
      title: string;
      listId: string;
      startDate?: string | null;
      startTime?: string | null;
      dueDate?: string | null;
      dueTime?: string | null;
      isAllDay?: boolean | null;
      myDay?: string | null;
      important?: boolean;
      widgetId?: number;
      createdAt?: number;
    };

/** 读取原生小组件排队等待应用写入路径执行的操作 */
export async function readPendingWidgetActions(): Promise<PendingWidgetAction[]> {
  await ensureDirs();
  try {
    const info = await FileSystem.getInfoAsync(WIDGET_PENDING_ACTIONS_PATH);
    if (!info.exists) return [];
    const raw = await FileSystem.readAsStringAsync(WIDGET_PENDING_ACTIONS_PATH);
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is PendingWidgetAction => {
      if (!entry || typeof entry !== "object") return false;
      const item = entry as Record<string, unknown>;
      if (typeof item.id !== "string" || typeof item.taskId !== "string") {
        return false;
      }
      if (item.type === "complete" || item.type === "restore") {
        return typeof item.completed === "boolean";
      }
      if (item.type === "add") {
        return (
          typeof item.title === "string" &&
          item.title.trim().length > 0 &&
          typeof item.listId === "string"
        );
      }
      return false;
    });
  } catch (err) {
    createLogger("mobile.widget").warn(
      "Failed to read pending widget actions",
      { error: formatLogError(err) },
    );
    return [];
  }
}

/** 清除已处理的待办操作（保留期间新来的其他操作） */
export async function clearPendingWidgetActions(
  consumedIds: readonly string[],
): Promise<void> {
  await ensureDirs();
  const consumed = new Set(consumedIds);
  const remaining = (await readPendingWidgetActions()).filter(
    (entry) => !consumed.has(entry.id),
  );
  await FileSystem.writeAsStringAsync(
    WIDGET_PENDING_ACTIONS_PATH,
    JSON.stringify(remaining),
  );
}

/** 通知 Android 桌面小组件刷新（原生模块未接入时静默降级） */
function refreshHomeWidgets() {
  if (Platform.OS !== "android") return;
  try {
    const bridge = NativeModules.TodoWidgetBridge as
      | { refresh?: () => void }
      | undefined;
    bridge?.refresh?.();
  } catch (err) {
    createLogger("mobile.widget").warn("Widget refresh failed", {
      error: formatLogError(err),
    });
  }
}

let kvCache: Record<string, string> | null = null;
let dirsEnsured = false;
let lastBackupDate: string | null = null;
let widgetSnapshotTimer: ReturnType<typeof setTimeout> | null = null;
let widgetSnapshotFrame: number | null = null;
let latestWidgetSnapshotDb: DB | null = null;
const WIDGET_SNAPSHOT_DEBOUNCE_MS = 1200;

async function writeAndroidWidgetSnapshot(db: DB): Promise<void> {
  const nowDate = new Date();
  const today = todayISO();
  const nowTime = `${String(nowDate.getHours()).padStart(2, "0")}:${String(
    nowDate.getMinutes(),
  ).padStart(2, "0")}`;
  const locale = resolveLocale(db.settings.language);
  const calendarSnapshot = buildWidgetCalendarSnapshot(db, {
    today,
    now: nowDate.getTime(),
    locale,
    theme: "light",
    rangeStart: addDaysISO(today, -62),
    rangeEnd: addDaysISO(today, 186),
    includeCompleted: true,
    includeTimeblocks: true,
  });
  const rawListViewOptions = desktopWidgetListViewOptions(db, locale);
  const listViewOptions = rawListViewOptions.map((option) => ({
    viewKey: option.key,
    label: option.label,
    kind: option.kind,
    colorLight: option.color ?? null,
    colorDark: option.color ?? null,
  }));
  const listViews = rawListViewOptions.map((option) => {
    const snap = buildDesktopWidgetTaskListSnapshot(db, {
      viewKey: option.key,
      today,
      now: nowDate.getTime(),
      nowTime,
      locale,
      includeCompleted: true,
      includeTimeblocks: true,
    });
    return {
      viewKey: snap.viewKey,
      title: snap.title,
      kind: option.kind,
      missing: !snap.hasValidView,
      supportsCompletedToggle: option.key !== "smart:completed",
      canQuickAdd: option.key !== "smart:completed",
      events: snap.events,
      entries: snap.entries,
    };
  });
  const v6Snapshot = {
    ...calendarSnapshot,
    listViewOptions,
    listViews,
  };
  await ensureDirs();
  await FileSystem.writeAsStringAsync(
    WIDGET_V6_SNAPSHOT_PATH,
    JSON.stringify(v6Snapshot),
  );
  refreshHomeWidgets();
}

function scheduleAndroidWidgetSnapshot(db: DB): void {
  // iOS WidgetKit 需在 macOS 工程中通过 App Group 读取同一份快照，当前不落盘避免白白占用 JS 线程
  if (Platform.OS !== "android") return;
  latestWidgetSnapshotDb = db;
  if (widgetSnapshotTimer) {
    clearTimeout(widgetSnapshotTimer);
  }
  if (widgetSnapshotFrame !== null) {
    cancelAnimationFrame(widgetSnapshotFrame);
    widgetSnapshotFrame = null;
  }
  widgetSnapshotTimer = setTimeout(() => {
    widgetSnapshotTimer = null;
    widgetSnapshotFrame = requestAnimationFrame(() => {
      widgetSnapshotFrame = null;
      const target = latestWidgetSnapshotDb;
      if (!target) return;
      void writeAndroidWidgetSnapshot(target).catch((err) => {
        createLogger("mobile.widget").warn("Widget snapshot write failed", {
          error: formatLogError(err),
        });
      });
    });
  }, WIDGET_SNAPSHOT_DEBOUNCE_MS);
}

async function ensureDirs(): Promise<void> {
  if (dirsEnsured) return;
  for (const dir of [ROOT_DIR, BACKUPS_DIR, ATTACHMENTS_DIR]) {
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    }
  }
  dirsEnsured = true;
}

async function readKvStore(): Promise<Record<string, string>> {
  if (kvCache) return kvCache;
  try {
    const info = await FileSystem.getInfoAsync(KV_PATH);
    if (info.exists) {
      const text = await FileSystem.readAsStringAsync(KV_PATH);
      kvCache = JSON.parse(text) as Record<string, string>;
      return kvCache;
    }
  } catch (err) {
    createLogger("mobile.storage").warn("Failed to read KV store; falling back to empty map", {
      error: formatLogError(err),
    });
  }
  kvCache = {};
  return kvCache;
}

export function resolveAttachmentUri(relPath: string): string {
  if (relPath.includes("..") || !relPath.startsWith("attachments/")) {
    throw new Error(t("desktop.invalidAttachmentPath"));
  }
  return `${ROOT_DIR}${relPath}`;
}

function safeAttachmentUri(relPath: string): string {
  return resolveAttachmentUri(relPath);
}

function guessMime(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    case "bmp":
      return "image/bmp";
    case "heic":
    case "heif":
      return "image/heic";
    case "pdf":
      return "application/pdf";
    case "txt":
    case "md":
      return "text/plain";
    case "doc":
    case "docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case "xls":
    case "xlsx":
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case "ppt":
    case "pptx":
      return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    case "zip":
      return "application/zip";
    default:
      return "application/octet-stream";
  }
}

export function extensionFromMime(mime?: string | null): string {
  const normalized = mime?.split(";")[0]?.trim().toLowerCase() ?? "";
  switch (normalized) {
    case "image/jpeg":
    case "image/jpg":
      return ".jpg";
    case "image/png":
      return ".png";
    case "image/webp":
      return ".webp";
    case "image/gif":
      return ".gif";
    case "image/bmp":
      return ".bmp";
    case "image/heic":
      return ".heic";
    case "image/heif":
      return ".heif";
    case "application/pdf":
      return ".pdf";
    case "text/plain":
      return ".txt";
    default:
      return "";
  }
}

const pendingAttachmentMeta = new Map<
  string,
  { name?: string; mime?: string }
>();

export function setPendingAttachmentMeta(
  uri: string,
  name?: string | null,
  mime?: string | null,
): void {
  const cleanName = name?.trim();
  const cleanMime = mime?.trim();
  if (cleanName || cleanMime) {
    pendingAttachmentMeta.set(uri, {
      name: cleanName || undefined,
      mime: cleanMime || undefined,
    });
  }
}

export const mobileAdapter: PlatformAdapter = {
  loadDb: async () => {
    await ensureDirs();
    const info = await FileSystem.getInfoAsync(DB_PATH);
    if (!info.exists) {
      return { db: null, path: DB_PATH, warning: null };
    }
    const text = await FileSystem.readAsStringAsync(DB_PATH);
    try {
      return { db: JSON.parse(text) as DB, path: DB_PATH, warning: null };
    } catch (err) {
      const log = createLogger("mobile.storage");
      const corruptPath = `${ROOT_DIR}todo-data.corrupt-${Date.now()}.json`;
      log.error("Failed to parse mobile todo-data.json", {
        error: formatLogError(err),
        corruptPath,
      });
      await FileSystem.copyAsync({ from: DB_PATH, to: corruptPath }).catch(
        (copyErr) => {
          log.warn("Failed to back up corrupt todo-data.json", {
            error: formatLogError(copyErr),
          });
        },
      );
      return {
        db: null,
        path: DB_PATH,
        warning: t("storage.corruptWarning", { err: String(err) }),
      };
    }
  },

  saveDb: async (db) => {
    await ensureDirs();
    const today = todayISO();
    if (lastBackupDate !== today) {
      const backupTarget = `${BACKUPS_DIR}todo-${today}.json`;
      const [dbInfo, backupInfo] = await Promise.all([
        FileSystem.getInfoAsync(DB_PATH),
        FileSystem.getInfoAsync(backupTarget),
      ]);
      if (dbInfo.exists && !backupInfo.exists) {
        await FileSystem.copyAsync({ from: DB_PATH, to: backupTarget }).catch(
          (backupErr) => {
            createLogger("mobile.storage").warn("Daily backup copy failed", {
              error: formatLogError(backupErr),
            });
          },
        );
      }
      if (dbInfo.exists || backupInfo.exists) {
        lastBackupDate = today;
      }
    }
    const tmpPath = `${DB_PATH}.tmp`;
    await FileSystem.writeAsStringAsync(tmpPath, JSON.stringify(db));
    await FileSystem.moveAsync({ from: tmpPath, to: DB_PATH });
  },

  exportData: async (path, content) => {
    await FileSystem.writeAsStringAsync(path, content);
  },

  importData: async (path) => FileSystem.readAsStringAsync(path),

  attachmentAdd: async (srcPath): Promise<Attachment> => {
    await ensureDirs();
    const meta = pendingAttachmentMeta.get(srcPath);
    pendingAttachmentMeta.delete(srcPath);

    const rawSegment = srcPath.split("?")[0].split("/").pop() || "file";
    let decoded = rawSegment;
    try {
      decoded = decodeURIComponent(rawSegment);
    } catch {
      /* keep raw */
    }
    const name = meta?.name || decoded || "file";
    const extMatch = /\.([a-zA-Z0-9]{1,10})$/.exec(name);
    const ext = extMatch
      ? `.${extMatch[1].toLowerCase()}`
      : extensionFromMime(meta?.mime);
    const id = uid("att");
    const relPath = `attachments/${id}${ext}`;
    const dest = safeAttachmentUri(relPath);
    await FileSystem.copyAsync({ from: srcPath, to: dest });
    const stat = await FileSystem.getInfoAsync(dest);
    return {
      id,
      name: extMatch || !ext ? name : `${name}${ext}`,
      size: stat.exists && "size" in stat ? (stat.size ?? 0) : 0,
      mime: meta?.mime || guessMime(ext ? `file${ext}` : name),
      relPath,
      updatedAt: Date.now(),
    };
  },

  attachmentRead: async (relPath) =>
    FileSystem.readAsStringAsync(safeAttachmentUri(relPath), {
      encoding: FileSystem.EncodingType.Base64,
    }),

  attachmentSave: async (relPath, base64) => {
    await ensureDirs();
    await FileSystem.writeAsStringAsync(safeAttachmentUri(relPath), base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
  },

  attachmentExists: async (relPath) => {
    const info = await FileSystem.getInfoAsync(safeAttachmentUri(relPath));
    return info.exists;
  },

  attachmentDelete: async (relPath) => {
    const uri = safeAttachmentUri(relPath);
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists) await FileSystem.deleteAsync(uri, { idempotent: true });
  },

  attachmentReveal: async (relPath) => {
    const uri = safeAttachmentUri(relPath);
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) {
      throw new Error(t("desktop.attachmentMissing"));
    }
    if (!(await Sharing.isAvailableAsync())) {
      throw new Error(t("desktop.sharingUnavailable"));
    }
    await Sharing.shareAsync(uri, {
      mimeType: guessMime(relPath),
      dialogTitle: t("desktop.shareDialogTitle"),
    });
  },

  secretSet: (key, value) => SecureStore.setItemAsync(key, value),
  secretGet: (key) => SecureStore.getItemAsync(key),
  secretDelete: (key) => SecureStore.deleteItemAsync(key),

  cryptoEncrypt: (passphrase, plaintext) => mobileCryptoEncrypt(passphrase, plaintext),
  cryptoDecrypt: (passphrase, payload) => mobileCryptoDecrypt(passphrase, payload),

  webdavTest: mobileWebdavTest,
  webdavDownload: mobileWebdavDownload,
  webdavUpload: mobileWebdavUpload,
  webdavMkcol: mobileWebdavMkcol,
  webdavUploadBinary: mobileWebdavUploadBinary,
  webdavDownloadBinary: mobileWebdavDownloadBinary,

  kvGet: async (key) => {
    const kv = await readKvStore();
    return kv[key] ?? null;
  },
  kvSet: async (key, value) => {
    await ensureDirs();
    const kv = await readKvStore();
    kv[key] = value;
    await FileSystem.writeAsStringAsync(KV_PATH, JSON.stringify(kv));
  },

  playCompletionSound: () => playMobileCompletionSound(),
  playStepCompletionSound: () => playMobileStepSound(),
  onFeedback: (event, settings) => triggerMobileFeedback(event, settings),

  onDbSaved: async (db) => {
    scheduleNotificationSync(db);
    scheduleAndroidWidgetSnapshot(db);
  },
};
