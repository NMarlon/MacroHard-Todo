import { dueLabel, todayISO } from "./dates";
import { resolveLocale, t, type Locale } from "../i18n";
import {
  activeLists,
  activeTasks,
  displayListName,
  type AppBadgeMode,
  type DB,
} from "./model";
import { isTaskInMyDay, myDayOptionsFromSettings } from "./views";

/** iOS restricts local scheduled notifications to 64 per app; keep a 4-slot safety margin */
export const MAX_SCHEDULED_REMINDERS = 60;
export const REMINDER_NOTIFICATION_PREFIX = "task:";

export function reminderNotificationId(taskId: string): string {
  return `${REMINDER_NOTIFICATION_PREFIX}${taskId}`;
}

export function isReminderNotificationId(id: string): boolean {
  return id.startsWith(REMINDER_NOTIFICATION_PREFIX);
}

export interface ScheduledReminderPlan {
  id: string;
  taskId: string;
  title: string;
  body: string;
  reminderAt: number;
}

/**
 * 筛选待调度的本地任务提醒：
 * - 总开关关闭时返回空数组
 * - 仅包含未删除、未完成且提醒时间晚于 `now` 的任务
 * - 按提醒时间升序排列并截断至 `maxCount`（默认 60，避免超过 iOS 64 条上限）
 */
export function selectPendingReminders(
  db: DB,
  options?: { now?: number; maxCount?: number; locale?: Locale },
): ScheduledReminderPlan[] {
  if (!db.settings.reminderEnabled) return [];
  const now = options?.now ?? Date.now();
  const maxCount = options?.maxCount ?? MAX_SCHEDULED_REMINDERS;
  const locale = options?.locale ?? resolveLocale(db.settings.language);
  const listById = new Map(activeLists(db).map((l) => [l.id, l]));

  const upcoming = activeTasks(db)
    .filter(
      (task) =>
        !task.completed &&
        typeof task.reminderAt === "number" &&
        Number.isFinite(task.reminderAt) &&
        task.reminderAt > now,
    )
    .sort((a, b) => {
      const diff = (a.reminderAt ?? 0) - (b.reminderAt ?? 0);
      if (diff !== 0) return diff;
      if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
      return a.id.localeCompare(b.id);
    })
    .slice(0, Math.max(0, maxCount));

  return upcoming.map((task) => {
    const list = listById.get(task.listId);
    const listLabel = list
      ? displayListName(list, locale)
      : displayListName({ id: task.listId, name: "" }, locale);
    const due = task.dueDate
      ? dueLabel(task.dueDate, task.dueTime, locale)
      : "";
    const body = due ? `${listLabel} · ${due}` : listLabel;
    return {
      id: reminderNotificationId(task.id),
      taskId: task.id,
      title: task.title,
      body,
      reminderAt: task.reminderAt!,
    };
  });
}

/**
 * 计算移动端 App 图标角标数量：
 * - `off`: 0
 * - `myday`: 「我的一天」未完成任务数（遵守 `showDueTodayInMyDay`）
 * - `overdue_and_today`: 截止日期为今天或已逾期的未完成任务数
 */
export function computeAppBadgeCount(
  db: DB,
  options?: { mode?: AppBadgeMode; today?: string },
): number {
  const mode = options?.mode ?? db.settings.appBadgeMode ?? "myday";
  if (mode === "off") return 0;
  const today = options?.today ?? todayISO();
  const incomplete = activeTasks(db).filter((task) => !task.completed);
  if (mode === "myday") {
    const myDayOpts = myDayOptionsFromSettings(db.settings);
    return incomplete.filter((task) => isTaskInMyDay(task, today, myDayOpts)).length;
  }
  return incomplete.filter(
    (task) => Boolean(task.dueDate && task.dueDate <= today),
  ).length;
}

export function appBadgeModeLabel(
  mode: AppBadgeMode | undefined,
  locale?: Locale,
  short = false,
): string {
  switch (mode) {
    case "off":
      return t("notifications.badgeOff", undefined, locale);
    case "overdue_and_today":
      return t(
        short
          ? "notifications.badgeOverdueTodayShort"
          : "notifications.badgeOverdueToday",
        undefined,
        locale,
      );
    case "myday":
    default:
      return t(
        short ? "notifications.badgeMyDayShort" : "notifications.badgeMyDay",
        undefined,
        locale,
      );
  }
}
