import { addDaysISO, dateToISO, isoToDate } from "./dates";
import { activeTasks, type DB, type Task, type WeekStartDay } from "./model";
import { getActiveLocale, type Locale } from "../i18n";

const EN_MONTHS_SHORT = [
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
] as const;

export interface CalendarDayCell {
  iso: string;
  year: number;
  month: number; // 0-11
  day: number;
  inMonth: boolean;
}

/** 日历中任务的生效日期：截止日期优先，否则取提醒时间的本地日期 */
export function taskCalendarDate(task: Task): string | undefined {
  if (task.dueDate) return task.dueDate;
  if (task.reminderAt != null) return dateToISO(new Date(task.reminderAt));
  return undefined;
}

/** 生成某个月的完整日历网格（按周起始日对齐，35 或 42 格） */
export function calendarMonthGrid(
  year: number,
  monthZeroBased: number,
  weekStartsOn: WeekStartDay,
): CalendarDayCell[] {
  const first = new Date(year, monthZeroBased, 1);
  const offset = (first.getDay() - weekStartsOn + 7) % 7;
  const daysInMonth = new Date(year, monthZeroBased + 1, 0).getDate();
  const totalCells = Math.ceil((offset + daysInMonth) / 7) * 7;

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(year, monthZeroBased, 1 - offset + i);
    cells.push({
      iso: dateToISO(d),
      year: d.getFullYear(),
      month: d.getMonth(),
      day: d.getDate(),
      inMonth: d.getFullYear() === year && d.getMonth() === monthZeroBased,
    });
  }
  return cells;
}

/** 生成包含 anchorISO 的完整 7 天周视图序列（按周起始日对齐） */
export function calendarWeekDays(
  anchorISO: string,
  weekStartsOn: WeekStartDay,
): CalendarDayCell[] {
  const anchor = isoToDate(anchorISO);
  const offset = (anchor.getDay() - weekStartsOn + 7) % 7;
  const weekStartISO = addDaysISO(anchorISO, -offset);
  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 7; i++) {
    const iso = addDaysISO(weekStartISO, i);
    const d = isoToDate(iso);
    cells.push({
      iso,
      year: d.getFullYear(),
      month: d.getMonth(),
      day: d.getDate(),
      inMonth: true,
    });
  }
  return cells;
}

function compareCalendarTasks(a: Task, b: Task): number {
  if (a.completed !== b.completed) return a.completed ? 1 : -1;
  if (a.dueTime && b.dueTime && a.dueTime !== b.dueTime) {
    return a.dueTime.localeCompare(b.dueTime);
  }
  if (a.dueTime && !b.dueTime) return -1;
  if (!a.dueTime && b.dueTime) return 1;
  if (a.importance !== b.importance) {
    return a.importance === "high" ? -1 : 1;
  }
  return a.order - b.order;
}

/** 按日期聚合有排期任务（支持包含或排除已完成任务） */
export function groupTasksByCalendarDate(
  db: DB,
  options?: { includeCompleted?: boolean },
): Map<string, Task[]> {
  const includeCompleted = options?.includeCompleted ?? true;
  const map = new Map<string, Task[]>();
  for (const task of activeTasks(db)) {
    if (!includeCompleted && task.completed) continue;
    const date = taskCalendarDate(task);
    if (!date) continue;
    const list = map.get(date);
    if (list) list.push(task);
    else map.set(date, [task]);
  }
  for (const list of map.values()) {
    list.sort(compareCalendarTasks);
  }
  return map;
}

/** 格式化日历周视图顶部日期范围：`2026年12月7日 – 12月13日` / `Dec 7 – 13, 2026` */
export function formatCalendarWeekRange(
  start: Date,
  end: Date,
  locale?: Locale,
): string {
  const loc = locale ?? getActiveLocale();
  const sy = start.getFullYear();
  const sm = start.getMonth();
  const sd = start.getDate();
  const ey = end.getFullYear();
  const em = end.getMonth();
  const ed = end.getDate();

  if (loc === "zh-CN") {
    if (sy !== ey) {
      return `${sy}年${sm + 1}月${sd}日 – ${ey}年${em + 1}月${ed}日`;
    }
    return `${sy}年${sm + 1}月${sd}日 – ${em + 1}月${ed}日`;
  }

  if (sy !== ey) {
    return `${EN_MONTHS_SHORT[sm]} ${sd}, ${sy} – ${EN_MONTHS_SHORT[em]} ${ed}, ${ey}`;
  }
  if (sm === em) {
    return `${EN_MONTHS_SHORT[sm]} ${sd} – ${ed}, ${sy}`;
  }
  return `${EN_MONTHS_SHORT[sm]} ${sd} – ${EN_MONTHS_SHORT[em]} ${ed}, ${sy}`;
}
