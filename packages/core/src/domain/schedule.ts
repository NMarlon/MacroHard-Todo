import {
  addDaysISO,
  combineDateTime,
  dateToISO,
  daysBetweenISO,
  dueDateLabel,
  isoToDate,
  nowHHmm,
  reminderLabel,
  todayISO,
} from "./dates";
import type { RecurrenceRule, Task, TaskKind, TaskReminder, TaskTimeblock } from "./model";
import { getActiveLocale, type Locale } from "../i18n";

export type ScheduleMode = "date" | "span";

export interface TaskScheduleFields {
  startDate?: string;
  startTime?: string;
  dueDate?: string;
  dueTime?: string;
  isAllDay?: boolean;
  reminders?: TaskReminder[];
  reminderAt?: number;
  recurrence?: RecurrenceRule;
}

export const ALL_DAY_REMINDER_PRESETS: readonly TaskReminder[] = [
  { kind: "dayOffset", days: 0, time: "09:00" },
  { kind: "dayOffset", days: -1, time: "09:00" },
  { kind: "dayOffset", days: -2, time: "09:00" },
  { kind: "dayOffset", days: -7, time: "09:00" },
];

export const TIMED_REMINDER_PRESETS: readonly TaskReminder[] = [
  { kind: "offset", minutes: 0 },
  { kind: "offset", minutes: -5 },
  { kind: "offset", minutes: -15 },
  { kind: "offset", minutes: -30 },
  { kind: "offset", minutes: -60 },
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidISODate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() === m - 1 &&
    dt.getDate() === d
  );
}

export function isValidHHmm(value: unknown): value is string {
  return typeof value === "string" && HHMM_RE.test(value);
}

export function hhmmToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToHHmm(totalMinutes: number): string {
  const normalized = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function addMinutesToDateTime(
  iso: string,
  time: string,
  deltaMinutes: number,
): { iso: string; time: string } {
  const raw = hhmmToMinutes(time) + Math.round(deltaMinutes);
  const dayShift = Math.floor(raw / 1440);
  return {
    iso: dayShift === 0 ? iso : addDaysISO(iso, dayShift),
    time: minutesToHHmm(raw),
  };
}

export function diffDateTimeMinutes(
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string,
): number {
  return (
    daysBetweenISO(startDate, endDate) * 1440 +
    (hhmmToMinutes(endTime) - hhmmToMinutes(startTime))
  );
}

export function defaultNextHourHHmm(now: Date = new Date()): string {
  const nextHour = (now.getHours() + 1) % 24;
  return `${String(nextHour).padStart(2, "0")}:00`;
}

export function isSpanTask(
  task: Pick<Task, "startDate">,
): boolean {
  return isValidISODate(task.startDate);
}

export function getTaskScheduleMode(
  task: Pick<Task, "startDate">,
): ScheduleMode {
  return isSpanTask(task) ? "span" : "date";
}

export function isTaskAllDay(
  task: Pick<Task, "isAllDay" | "startTime" | "dueTime">,
): boolean {
  if (typeof task.isAllDay === "boolean") return task.isAllDay;
  return !isValidHHmm(task.startTime) && !isValidHHmm(task.dueTime);
}

/** 段状任务跨度天数（不含首日：同日为 0，9/6–9/7 为 1） */
export function getTaskSpanDays(
  task: Pick<Task, "startDate" | "dueDate">,
): number {
  if (!isValidISODate(task.startDate) || !isValidISODate(task.dueDate)) return 0;
  return Math.max(0, daysBetweenISO(task.startDate, task.dueDate));
}

/** 跨天任务在指定日期上的进行进度；单日任务或不在区间内返回 null */
export function getSpanDayProgress(
  task: Pick<Task, "startDate" | "dueDate">,
  dateISO: string,
): { current: number; total: number } | null {
  if (!isValidISODate(task.startDate) || !isValidISODate(task.dueDate)) {
    return null;
  }
  if (task.dueDate <= task.startDate) return null;
  if (dateISO < task.startDate || dateISO > task.dueDate) return null;
  const total = daysBetweenISO(task.startDate, task.dueDate) + 1;
  const current = daysBetweenISO(task.startDate, dateISO) + 1;
  return { current, total };
}

export function reminderKey(r: TaskReminder): string {
  switch (r.kind) {
    case "offset":
      return `offset:${Math.round(r.minutes)}`;
    case "dayOffset":
      return `dayOffset:${Math.round(r.days)}:${r.time}`;
    case "absolute":
      return `absolute:${Math.round(r.at)}`;
  }
}

export function sanitizeTaskReminders(
  raw: unknown,
): TaskReminder[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: TaskReminder[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    let clean: TaskReminder | null = null;
    if (
      obj.kind === "offset" &&
      typeof obj.minutes === "number" &&
      Number.isFinite(obj.minutes)
    ) {
      clean = { kind: "offset", minutes: Math.round(obj.minutes) };
    } else if (
      obj.kind === "dayOffset" &&
      typeof obj.days === "number" &&
      Number.isFinite(obj.days) &&
      isValidHHmm(obj.time)
    ) {
      clean = {
        kind: "dayOffset",
        days: Math.round(obj.days),
        time: obj.time,
      };
    } else if (
      obj.kind === "absolute" &&
      typeof obj.at === "number" &&
      Number.isFinite(obj.at) &&
      obj.at > 0
    ) {
      clean = { kind: "absolute", at: Math.round(obj.at) };
    }
    if (!clean) continue;
    const key = reminderKey(clean);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out.length > 0 ? out : undefined;
}

/** 提醒锚点：点状锚定 dueDate，段状锚定 startDate */
export function getReminderAnchor(
  task: Pick<Task, "startDate" | "startTime" | "dueDate" | "dueTime" | "isAllDay">,
): { date: string; time?: string } | null {
  const allDay = isTaskAllDay(task);
  if (isValidISODate(task.startDate)) {
    return {
      date: task.startDate,
      time: allDay ? undefined : (isValidHHmm(task.startTime) ? task.startTime : undefined),
    };
  }
  if (isValidISODate(task.dueDate)) {
    return {
      date: task.dueDate,
      time: allDay ? undefined : (isValidHHmm(task.dueTime) ? task.dueTime : undefined),
    };
  }
  return null;
}

export function resolveReminderTimestamp(
  reminder: TaskReminder,
  task: Pick<Task, "startDate" | "startTime" | "dueDate" | "dueTime" | "isAllDay">,
): number | null {
  if (reminder.kind === "absolute") {
    return Number.isFinite(reminder.at) ? reminder.at : null;
  }
  const anchor = getReminderAnchor(task);
  if (!anchor) return null;
  if (reminder.kind === "dayOffset") {
    const targetDate = addDaysISO(anchor.date, reminder.days);
    const dt = combineDateTime(targetDate, reminder.time);
    return dt ? dt.getTime() : null;
  }
  const dt = combineDateTime(anchor.date, anchor.time ?? "09:00");
  if (!dt) return null;
  return dt.getTime() + reminder.minutes * 60_000;
}

/** 解析任务所有有效提醒时间戳（升序去重）；无 reminders 数组时兼容读取 reminderAt */
export function resolveTaskReminderTimestamps(
  task: Pick<
    Task,
    "startDate" | "startTime" | "dueDate" | "dueTime" | "isAllDay" | "reminders" | "reminderAt"
  >,
): number[] {
  const set = new Set<number>();
  if (task.reminders && task.reminders.length > 0) {
    for (const r of task.reminders) {
      const ts = resolveReminderTimestamp(r, task);
      if (ts !== null && Number.isFinite(ts)) set.add(ts);
    }
  } else if (typeof task.reminderAt === "number" && Number.isFinite(task.reminderAt)) {
    set.add(task.reminderAt);
  }
  return [...set].sort((a, b) => a - b);
}

/** 计算回写到 reminderAt 的主提醒时间戳（优先最早未过期，否则最早一条） */
export function primaryReminderAt(
  task: Pick<
    Task,
    "startDate" | "startTime" | "dueDate" | "dueTime" | "isAllDay" | "reminders" | "reminderAt"
  >,
  now = Date.now(),
): number | undefined {
  const stamps = resolveTaskReminderTimestamps(task);
  if (stamps.length === 0) return undefined;
  return stamps.find((ts) => ts > now) ?? stamps[0];
}

/**
 * 归一化并校验日程字段：
 * - 全天模式自动清空 startTime / dueTime
 * - 段状模式保证 end >= start（开始晚于结束时按原跨度或默认 +1h 自动顺延结束）
 * - 自动同步主提醒时间戳 reminderAt
 */
export function normalizeTaskSchedule(
  input: TaskScheduleFields,
  prev?: TaskScheduleFields,
  options?: { edited?: "start" | "end"; now?: number; kind?: TaskKind },
): TaskScheduleFields {
  let startDate = isValidISODate(input.startDate) ? input.startDate : undefined;
  let dueDate = isValidISODate(input.dueDate) ? input.dueDate : undefined;
  let startTime = isValidHHmm(input.startTime) ? input.startTime : undefined;
  let dueTime = isValidHHmm(input.dueTime) ? input.dueTime : undefined;

  // 待办只有截止时间点：不保留开始日期/开始时间
  if (options?.kind === "todo") {
    startDate = undefined;
    startTime = undefined;
  }
  // 日程必须占用时间段：没有开始日期时用截止日期或今天兜底
  if (options?.kind === "event" && !startDate) {
    startDate = dueDate ?? todayISO();
  }
  const kind = options?.kind;
  const recurrence = kind === "event" ? undefined : input.recurrence;

  const isAllDay =
    typeof input.isAllDay === "boolean"
      ? input.isAllDay
      : !startTime && !dueTime;

  if (isAllDay) {
    startTime = undefined;
    dueTime = undefined;
  }

  if (startDate) {
    if (!dueDate) {
      if (!isAllDay && startTime) {
        const end = addMinutesToDateTime(startDate, startTime, 60);
        dueDate = end.iso;
        dueTime = end.time;
      } else {
        dueDate = startDate;
      }
    }

    if (isAllDay) {
      if (dueDate < startDate) {
        if (options?.edited === "end") {
          dueDate = startDate;
        } else {
          const prevSpan =
            prev && isValidISODate(prev.startDate) && isValidISODate(prev.dueDate)
              ? Math.max(0, daysBetweenISO(prev.startDate, prev.dueDate))
              : 0;
          dueDate = addDaysISO(startDate, prevSpan);
        }
      }
    } else {
      const sTime = startTime ?? "09:00";
      const eTime = dueTime ?? "10:00";
      startTime = sTime;
      dueTime = eTime;
      const diff = diffDateTimeMinutes(startDate, sTime, dueDate, eTime);
      if (diff < 0) {
        if (options?.edited === "end") {
          const clamped = addMinutesToDateTime(startDate, sTime, 60);
          dueDate = clamped.iso;
          dueTime = clamped.time;
        } else {
          const prevDuration =
            prev &&
            isValidISODate(prev.startDate) &&
            isValidISODate(prev.dueDate) &&
            isValidHHmm(prev.startTime) &&
            isValidHHmm(prev.dueTime)
              ? Math.max(
                  15,
                  diffDateTimeMinutes(
                    prev.startDate,
                    prev.startTime,
                    prev.dueDate,
                    prev.dueTime,
                  ),
                )
              : 60;
          const shifted = addMinutesToDateTime(startDate, sTime, prevDuration);
          dueDate = shifted.iso;
          dueTime = shifted.time;
        }
      }
    }
  } else {
    // 点状模式不保留 startTime
    startTime = undefined;
  }

  const hasDateAnchor = Boolean(startDate || dueDate);
  const sanitized = sanitizeTaskReminders(input.reminders);
  const filteredReminders = sanitized
    ? sanitized.filter((r) => {
        if (r.kind === "absolute") return true;
        if (!hasDateAnchor) return false;
        if (isAllDay && r.kind === "offset") return false;
        return true;
      })
    : undefined;
  const reminders =
    filteredReminders && filteredReminders.length > 0
      ? filteredReminders
      : undefined;
  let reminderAt =
    typeof input.reminderAt === "number" && Number.isFinite(input.reminderAt)
      ? input.reminderAt
      : undefined;

  const scheduleObj: TaskScheduleFields = {
    startDate,
    startTime,
    dueDate,
    dueTime,
    isAllDay,
    reminders,
    reminderAt,
    recurrence: hasDateAnchor ? recurrence : undefined,
  };

  if (reminders && reminders.length > 0) {
    reminderAt = primaryReminderAt(scheduleObj, options?.now);
  } else if (input.reminders !== undefined) {
    // 显式清空 reminders 数组（或所有相对提醒被过滤）时同步清空 reminderAt
    reminderAt = undefined;
  }

  return {
    ...scheduleObj,
    reminderAt,
  };
}

/** 模式切换（日期 ↔ 时间段） */
export function switchScheduleMode(
  cur: TaskScheduleFields,
  target: ScheduleMode,
  today = todayISO(),
  now: Date = new Date(),
): TaskScheduleFields {
  const currentMode = getTaskScheduleMode(cur);
  if (currentMode === target) return normalizeTaskSchedule(cur, cur, { now: now.getTime() });

  const allDay = isTaskAllDay(cur);

  if (target === "span") {
    const startDate = isValidISODate(cur.dueDate) ? cur.dueDate : today;
    if (allDay) {
      return normalizeTaskSchedule(
        {
          ...cur,
          startDate,
          dueDate: startDate,
          startTime: undefined,
          dueTime: undefined,
          isAllDay: true,
        },
        cur,
        { now: now.getTime() },
      );
    }
    const startTime = isValidHHmm(cur.dueTime) ? cur.dueTime : defaultNextHourHHmm(now);
    const end = addMinutesToDateTime(startDate, startTime, 60);
    return normalizeTaskSchedule(
      {
        ...cur,
        startDate,
        startTime,
        dueDate: end.iso,
        dueTime: end.time,
        isAllDay: false,
      },
      cur,
      { now: now.getTime() },
    );
  }

  // span -> date: 丢弃 startDate，保留原 startDate 作为新 dueDate（跨天切单日保留起始日）
  const nextDueDate = isValidISODate(cur.startDate)
    ? cur.startDate
    : isValidISODate(cur.dueDate)
      ? cur.dueDate
      : today;
  const nextDueTime = allDay
    ? undefined
    : isValidHHmm(cur.startTime)
      ? cur.startTime
      : isValidHHmm(cur.dueTime)
        ? cur.dueTime
        : undefined;

  return normalizeTaskSchedule(
    {
      ...cur,
      startDate: undefined,
      startTime: undefined,
      dueDate: nextDueDate,
      dueTime: nextDueTime,
      isAllDay: allDay,
    },
    cur,
    { now: now.getTime() },
  );
}

/** 切换「全天」开关并自动联动时间与提醒选项 */
export function toggleScheduleAllDay(
  cur: TaskScheduleFields,
  nextAllDay: boolean,
  today = todayISO(),
  now: Date = new Date(),
): TaskScheduleFields {
  const curAllDay = isTaskAllDay(cur);
  if (curAllDay === nextAllDay) {
    return normalizeTaskSchedule({ ...cur, isAllDay: nextAllDay }, cur, {
      now: now.getTime(),
    });
  }

  const mode = getTaskScheduleMode(cur);
  const existingReminders = sanitizeTaskReminders(cur.reminders);

  let mappedReminders: TaskReminder[] | undefined;
  if (existingReminders) {
    const converted: TaskReminder[] = existingReminders.map((r) => {
      if (r.kind === "absolute") return r;
      if (nextAllDay) {
        if (r.kind === "dayOffset") return r;
        const absMin = Math.abs(r.minutes);
        if (r.minutes <= -1440) {
          const days = -Math.max(1, Math.round(absMin / 1440));
          return { kind: "dayOffset", days, time: "09:00" };
        }
        return { kind: "dayOffset", days: 0, time: "09:00" };
      }
      if (r.kind === "offset") return r;
      if (r.days === 0) return { kind: "offset", minutes: 0 };
      if (r.days === -1) return { kind: "offset", minutes: -1440 };
      return r;
    });
    mappedReminders = sanitizeTaskReminders(converted);
  }

  if (nextAllDay) {
    return normalizeTaskSchedule(
      {
        ...cur,
        startTime: undefined,
        dueTime: undefined,
        isAllDay: true,
        reminders: mappedReminders,
      },
      cur,
      { now: now.getTime() },
    );
  }

  // 全天关闭 -> 补默认时间
  const defaultStart = defaultNextHourHHmm(now);
  if (mode === "span") {
    const startDate = isValidISODate(cur.startDate) ? cur.startDate : today;
    const dueDate = isValidISODate(cur.dueDate) ? cur.dueDate : startDate;
    const end =
      dueDate === startDate
        ? addMinutesToDateTime(startDate, defaultStart, 60)
        : { iso: dueDate, time: "18:00" };
    return normalizeTaskSchedule(
      {
        ...cur,
        startDate,
        startTime: dueDate === startDate ? defaultStart : "09:00",
        dueDate: end.iso,
        dueTime: end.time,
        isAllDay: false,
        reminders: mappedReminders,
      },
      cur,
      { now: now.getTime() },
    );
  }

  return normalizeTaskSchedule(
    {
      ...cur,
      dueDate: isValidISODate(cur.dueDate) ? cur.dueDate : today,
      dueTime: defaultStart,
      isAllDay: false,
      reminders: mappedReminders,
    },
    cur,
    { now: now.getTime() },
  );
}

/** 清除面板所有日程、提醒与重复配置 */
export function clearTaskSchedule(): TaskScheduleFields {
  return {
    startDate: undefined,
    startTime: undefined,
    dueDate: undefined,
    dueTime: undefined,
    isAllDay: true,
    reminders: undefined,
    reminderAt: undefined,
    recurrence: undefined,
  };
}

/**
 * 清除待办截止日期（方案 B：弱依附）：
 * - 清空日期、时间与强依附于日期的重复规则
 * - 清空失去锚点的相对提醒（dayOffset / offset），保留用户独立设置的绝对提醒
 */
export function clearTaskDueDate(
  cur: TaskScheduleFields,
  now = Date.now(),
): TaskScheduleFields {
  const sanitized = sanitizeTaskReminders(cur.reminders);
  if (sanitized !== undefined) {
    const abs = sanitized.filter((r) => r.kind === "absolute");
    return normalizeTaskSchedule(
      {
        startDate: undefined,
        startTime: undefined,
        dueDate: undefined,
        dueTime: undefined,
        isAllDay: true,
        reminders: abs,
        reminderAt: undefined,
        recurrence: undefined,
      },
      cur,
      { now },
    );
  }
  // 兼容旧数据：仅存在独立 reminderAt 时予以保留
  const legacyAt =
    typeof cur.reminderAt === "number" && Number.isFinite(cur.reminderAt)
      ? cur.reminderAt
      : undefined;
  return {
    startDate: undefined,
    startTime: undefined,
    dueDate: undefined,
    dueTime: undefined,
    isAllDay: true,
    reminders: legacyAt !== undefined ? [{ kind: "absolute", at: legacyAt }] : undefined,
    reminderAt: legacyAt,
    recurrence: undefined,
  };
}

/** 判断任务在指定日期是否处于排期激活状态（支持段状区间 startDate <= iso <= dueDate） */
export function isTaskActiveOnDate(
  task: Pick<Task, "startDate" | "dueDate">,
  dateISO: string,
): boolean {
  if (isValidISODate(task.startDate) && isValidISODate(task.dueDate)) {
    return task.startDate <= dateISO && dateISO <= task.dueDate;
  }
  if (isValidISODate(task.startDate)) {
    return task.startDate === dateISO;
  }
  return task.dueDate === dateISO;
}

/** 是否为日程（时间驱动，无完成/逾期语义） */
export function isEventTask(task: Pick<Task, "kind">): boolean {
  return task.kind === "event";
}

/**
 * 调度形态决定类型：有开始日期 = 日程，没有 = 待办。
 * 显式 `event` 优先；不变量由写路径保证（待办不得有 startDate）。
 */
export function resolveTaskKind(input: {
  kind?: TaskKind;
  startDate?: string;
}): TaskKind {
  if (input.kind === "event" || input.kind === "todo") return input.kind;
  return isValidISODate(input.startDate) ? "event" : "todo";
}

/** 判断任务是否已逾期：段状任务处于进行中（dueDate >= today 且未到结束时刻）不算逾期；日程永不逾期 */
export function isTaskOverdueOnDate(
  task: Pick<Task, "dueDate" | "dueTime" | "isAllDay" | "startTime" | "kind">,
  today = todayISO(),
  nowTime = nowHHmm(),
): boolean {
  if (isEventTask(task)) return false;
  if (!isValidISODate(task.dueDate)) return false;
  if (task.dueDate < today) return true;
  if (task.dueDate > today) return false;
  if (isTaskAllDay(task)) return false;
  if (!isValidHHmm(task.dueTime)) return false;
  return task.dueTime < nowTime;
}

/** 重复任务是否在指定日期处于逾期状态（已完成/日程不判逾期） */
export function isRecurringOverdueOnDate(
  task: Pick<
    Task,
    | "recurrence"
    | "completed"
    | "dueDate"
    | "dueTime"
    | "isAllDay"
    | "startTime"
    | "kind"
  >,
  today = todayISO(),
  nowTime = nowHHmm(),
): boolean {
  if (isEventTask(task) || !task.recurrence || task.completed) return false;
  return isTaskOverdueOnDate(task, today, nowTime);
}

function shortDateToken(iso: string, locale: Locale, refYear: number): string {
  const d = isoToDate(iso);
  if (locale === "zh-CN") {
    return d.getFullYear() === refYear
      ? `${d.getMonth() + 1}月${d.getDate()}日`
      : `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  }
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return d.getFullYear() === refYear
    ? `${months[d.getMonth()]} ${d.getDate()}`
    : `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** 格式化任务行日程标签（点状 / 同日时段 / 跨天全天 / 跨天时段） */
export function formatTaskScheduleLabel(
  task: Pick<Task, "startDate" | "startTime" | "dueDate" | "dueTime" | "isAllDay">,
  locale?: Locale,
  today = todayISO(),
): string {
  const loc = locale ?? getActiveLocale();
  const allDay = isTaskAllDay(task);
  const refYear = isoToDate(today).getFullYear();

  if (isValidISODate(task.startDate)) {
    const endDate = isValidISODate(task.dueDate) ? task.dueDate : task.startDate;
    if (task.startDate === endDate) {
      const dateText = dueDateLabel(task.startDate, loc);
      if (!allDay && isValidHHmm(task.startTime) && isValidHHmm(task.dueTime)) {
        return `${dateText} ${task.startTime}–${task.dueTime}`;
      }
      return dateText;
    }
    const startText = shortDateToken(task.startDate, loc, refYear);
    const endText = shortDateToken(endDate, loc, refYear);
    if (!allDay && isValidHHmm(task.startTime) && isValidHHmm(task.dueTime)) {
      return `${startText} ${task.startTime} – ${endText} ${task.dueTime}`;
    }
    return `${startText} – ${endText}`;
  }

  if (!isValidISODate(task.dueDate)) return "";
  const base = dueDateLabel(task.dueDate, loc);
  if (!allDay && isValidHHmm(task.dueTime)) {
    return `${base} ${task.dueTime}`;
  }
  return base;
}

/** 跨天进度标签：第 2/3 天 / Day 2/3 */
export function formatSpanProgressLabel(
  task: Pick<Task, "startDate" | "dueDate">,
  dateISO = todayISO(),
  locale?: Locale,
): string | null {
  const progress = getSpanDayProgress(task, dateISO);
  if (!progress) return null;
  const loc = locale ?? getActiveLocale();
  return loc === "zh-CN"
    ? `第 ${progress.current}/${progress.total} 天`
    : `Day ${progress.current}/${progress.total}`;
}

/** 日程总时长/跨度标签（全天单日返回 null；全天跨天显示共 N 天；时段同日显示小时/分钟） */
export function formatScheduleDurationLabel(
  task: Pick<Task, "startDate" | "startTime" | "dueDate" | "dueTime" | "isAllDay">,
  locale?: Locale,
): string | null {
  if (!isValidISODate(task.startDate)) return null;
  const endDate = isValidISODate(task.dueDate) ? task.dueDate : task.startDate;
  const loc = locale ?? getActiveLocale();
  const isZh = loc === "zh-CN";
  const allDay = isTaskAllDay(task);

  if (allDay) {
    const days = Math.max(0, daysBetweenISO(task.startDate, endDate)) + 1;
    if (days <= 1) return null;
    return isZh ? `共 ${days} 天` : `${days} days`;
  }

  if (isValidHHmm(task.startTime) && isValidHHmm(task.dueTime)) {
    const mins = diffDateTimeMinutes(
      task.startDate,
      task.startTime,
      endDate,
      task.dueTime,
    );
    if (mins <= 0) return null;
    if (endDate !== task.startDate) {
      const days = Math.max(0, daysBetweenISO(task.startDate, endDate)) + 1;
      return isZh ? `共 ${days} 天` : `${days} days`;
    }
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) {
      return isZh ? `${h} 小时 ${m} 分钟` : `${h}h ${m}m`;
    }
    if (h > 0) {
      return isZh ? `${h} 小时` : `${h}h`;
    }
    return isZh ? `${m} 分钟` : `${m}m`;
  }

  return null;
}

/** 人类可读的单条提醒描述 */
export function describeTaskReminder(
  reminder: TaskReminder,
  locale?: Locale,
): string {
  const loc = locale ?? getActiveLocale();
  const isZh = loc === "zh-CN";
  if (reminder.kind === "absolute") {
    return reminderLabel(reminder.at, loc);
  }
  if (reminder.kind === "dayOffset") {
    if (reminder.days === 0) {
      return isZh ? `当天 ${reminder.time}` : `On the day ${reminder.time}`;
    }
    const abs = Math.abs(reminder.days);
    if (reminder.days < 0) {
      return isZh
        ? `提前 ${abs} 天 ${reminder.time}`
        : `${abs}d before ${reminder.time}`;
    }
    return isZh
      ? `延后 ${abs} 天 ${reminder.time}`
      : `${abs}d after ${reminder.time}`;
  }
  const m = reminder.minutes;
  if (m === 0) return isZh ? "准时" : "On time";
  const abs = Math.abs(m);
  if (abs % 1440 === 0) {
    const d = abs / 1440;
    return isZh ? `提前 ${d} 天` : `${d}d before`;
  }
  if (abs % 60 === 0) {
    const h = abs / 60;
    return isZh ? `提前 ${h} 小时` : `${h}h before`;
  }
  return isZh ? `提前 ${abs} 分钟` : `${abs}m before`;
}

/** 从旧任务平滑构造编辑态日程对象（兼容仅存在 reminderAt 的旧任务） */
export function taskToScheduleFields(task: Task): TaskScheduleFields {
  const reminders =
    task.reminders && task.reminders.length > 0
      ? task.reminders
      : task.reminderAt
        ? [{ kind: "absolute" as const, at: task.reminderAt }]
        : undefined;
  return {
    startDate: task.startDate,
    startTime: task.startTime,
    dueDate: task.dueDate,
    dueTime: task.dueTime,
    isAllDay: isTaskAllDay(task),
    reminders,
    reminderAt: task.reminderAt,
    recurrence: task.recurrence,
  };
}

/** 将日程整体平移到新的开始日期，保持原有跨天长度与起止时间不变 */
export function shiftEventStartDate(
  task: Pick<Task, "startDate" | "dueDate" | "startTime" | "dueTime" | "isAllDay">,
  targetStartDate: string,
): { startDate: string; dueDate: string } {
  const start = isValidISODate(task.startDate)
    ? task.startDate
    : isValidISODate(task.dueDate)
      ? task.dueDate
      : targetStartDate;
  const end =
    isValidISODate(task.dueDate) && task.dueDate >= start
      ? task.dueDate
      : start;
  const spanDays = Math.max(0, daysBetweenISO(start, end));
  return {
    startDate: targetStartDate,
    dueDate:
      spanDays > 0 ? addDaysISO(targetStartDate, spanDays) : targetStartDate,
  };
}

export const DEFAULT_TIMEBLOCK_MINUTES = 60;
export const MIN_TIMEBLOCK_MINUTES = 15;

/** 校验并归一化待办时间块；非法值返回 undefined */
export function sanitizeTaskTimeblock(
  raw: unknown,
): TaskTimeblock | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const candidate = raw as Partial<TaskTimeblock>;
  if (
    !isValidISODate(candidate.date) ||
    !isValidHHmm(candidate.startTime) ||
    !isValidHHmm(candidate.endTime)
  ) {
    return undefined;
  }
  const startMin = hhmmToMinutes(candidate.startTime);
  const endMin = hhmmToMinutes(candidate.endTime);
  if (endMin <= startMin) return undefined;
  return {
    date: candidate.date,
    startTime: candidate.startTime,
    endTime: candidate.endTime,
  };
}

/** 是否为带有有效计划时间块的待办（日程永不携带 timeblock） */
export function hasTaskTimeblock(
  task: Pick<Task, "kind" | "timeblock">,
): boolean {
  return !isEventTask(task) && Boolean(sanitizeTaskTimeblock(task.timeblock));
}

/** 按 15 分钟刻度对齐并构造合法的时间块（默认 60 分钟，不越过当日 23:59） */
export function buildTaskTimeblock(
  date: string,
  startMinutesRaw: number,
  durationMinutes: number = DEFAULT_TIMEBLOCK_MINUTES,
): TaskTimeblock {
  const safeDuration = Math.max(
    MIN_TIMEBLOCK_MINUTES,
    Math.min(1439, Math.round(durationMinutes / 15) * 15 || DEFAULT_TIMEBLOCK_MINUTES),
  );
  const snappedStart = Math.round(startMinutesRaw / 15) * 15;
  const maxStart = Math.max(0, 1440 - safeDuration);
  const startMin = Math.max(0, Math.min(maxStart, snappedStart));
  const endMin = Math.min(1439, Math.max(startMin + MIN_TIMEBLOCK_MINUTES, startMin + safeDuration));
  return {
    date,
    startTime: minutesToHHmm(startMin),
    endTime: minutesToHHmm(endMin),
  };
}

/** 计算时间块时长（分钟） */
export function timeblockDurationMinutes(tb: TaskTimeblock): number {
  const diff = hhmmToMinutes(tb.endTime) - hhmmToMinutes(tb.startTime);
  return Math.max(MIN_TIMEBLOCK_MINUTES, diff);
}

/** 调整时间块结束时刻（按 15 分钟步进，最短 15 分钟，最晚 23:59） */
export function resizeTaskTimeblock(
  tb: TaskTimeblock,
  nextEndMinutesRaw: number,
): TaskTimeblock {
  const startMin = hhmmToMinutes(tb.startTime);
  const snappedEnd = Math.round(nextEndMinutesRaw / 15) * 15;
  const clampedEnd = Math.max(
    startMin + MIN_TIMEBLOCK_MINUTES,
    Math.min(1439, snappedEnd),
  );
  return {
    date: tb.date,
    startTime: tb.startTime,
    endTime: minutesToHHmm(clampedEnd),
  };
}

/** 格式化时间块区间（如 "14:00–15:00"） */
export function formatTimeblockTimeRange(tb: TaskTimeblock): string {
  return `${tb.startTime}–${tb.endTime}`;
}

/** 计算给定日期所在本地日期的 ISO（用于将 completedAt 转成按完成日期重复的基准日） */
export function timestampToLocalISO(ts: number): string {
  return dateToISO(new Date(ts));
}
