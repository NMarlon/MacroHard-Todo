import { isoToDate } from "./dates";

export interface ChineseHolidayYear {
  /** Official State Council notice reference (国务院办公厅通知文号) */
  source: string;
  /** Official public holiday off-days (YYYY-MM-DD) */
  holidays: readonly string[];
  /** Adjusted weekend makeup workdays (YYYY-MM-DD, 调休补班日) */
  makeupWorkdays: readonly string[];
}

/**
 * 中国大陆法定节假日与调休补班日历表（离线内置，按年度维护）。
 *
 * 年度更新方式：每年 11 月国务院办公厅发布下年度节假日安排通知后，
 * 在此表中追加对应年份条目并在 `packages/core/tests/cn-workday.test.ts` 补充边界单测即可。
 * 未覆盖年份自动优雅回退为标准周一至周五。
 */
export const CN_HOLIDAY_CALENDARS: Readonly<Record<number, ChineseHolidayYear>> = {
  2025: {
    source: "国办发明电〔2024〕12号",
    holidays: [
      // 元旦：1月1日
      "2025-01-01",
      // 春节：1月28日—2月4日
      "2025-01-28",
      "2025-01-29",
      "2025-01-30",
      "2025-01-31",
      "2025-02-01",
      "2025-02-02",
      "2025-02-03",
      "2025-02-04",
      // 清明节：4月4日—6日
      "2025-04-04",
      "2025-04-05",
      "2025-04-06",
      // 劳动节：5月1日—5日
      "2025-05-01",
      "2025-05-02",
      "2025-05-03",
      "2025-05-04",
      "2025-05-05",
      // 端午节：5月31日—6月2日
      "2025-05-31",
      "2025-06-01",
      "2025-06-02",
      // 国庆节、中秋节：10月1日—8日
      "2025-10-01",
      "2025-10-02",
      "2025-10-03",
      "2025-10-04",
      "2025-10-05",
      "2025-10-06",
      "2025-10-07",
      "2025-10-08",
    ],
    makeupWorkdays: [
      // 春节调休上班
      "2025-01-26",
      "2025-02-08",
      // 劳动节调休上班
      "2025-04-27",
      // 国庆/中秋调休上班
      "2025-09-28",
      "2025-10-11",
    ],
  },
  2026: {
    source: "国办发明电〔2025〕7号",
    holidays: [
      // 元旦：1月1日—3日
      "2026-01-01",
      "2026-01-02",
      "2026-01-03",
      // 春节：2月15日—23日
      "2026-02-15",
      "2026-02-16",
      "2026-02-17",
      "2026-02-18",
      "2026-02-19",
      "2026-02-20",
      "2026-02-21",
      "2026-02-22",
      "2026-02-23",
      // 清明节：4月4日—6日
      "2026-04-04",
      "2026-04-05",
      "2026-04-06",
      // 劳动节：5月1日—5日
      "2026-05-01",
      "2026-05-02",
      "2026-05-03",
      "2026-05-04",
      "2026-05-05",
      // 端午节：6月19日—21日
      "2026-06-19",
      "2026-06-20",
      "2026-06-21",
      // 中秋节：9月25日—27日
      "2026-09-25",
      "2026-09-26",
      "2026-09-27",
      // 国庆节：10月1日—7日
      "2026-10-01",
      "2026-10-02",
      "2026-10-03",
      "2026-10-04",
      "2026-10-05",
      "2026-10-06",
      "2026-10-07",
    ],
    makeupWorkdays: [
      // 元旦调休上班
      "2026-01-04",
      // 春节调休上班
      "2026-02-14",
      "2026-02-28",
      // 劳动节调休上班
      "2026-05-09",
      // 国庆节调休上班
      "2026-09-20",
      "2026-10-10",
    ],
  },
  2027: {
    source: "国办发明电〔2026〕10号",
    holidays: [
      // 元旦：1月1日—3日
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
      // 春节：2月5日—13日
      "2027-02-05",
      "2027-02-06",
      "2027-02-07",
      "2027-02-08",
      "2027-02-09",
      "2027-02-10",
      "2027-02-11",
      "2027-02-12",
      "2027-02-13",
      // 清明节：4月3日—5日
      "2027-04-03",
      "2027-04-04",
      "2027-04-05",
      // 劳动节：5月1日—5日
      "2027-05-01",
      "2027-05-02",
      "2027-05-03",
      "2027-05-04",
      "2027-05-05",
      // 端午节：6月9日
      "2027-06-09",
      // 中秋节：9月15日
      "2027-09-15",
      // 国庆节：10月1日—7日
      "2027-10-01",
      "2027-10-02",
      "2027-10-03",
      "2027-10-04",
      "2027-10-05",
      "2027-10-06",
      "2027-10-07",
    ],
    makeupWorkdays: [
      // 春节调休上班
      "2027-01-31",
      "2027-02-14",
      // 劳动节调休上班
      "2027-05-08",
      // 国庆节调休上班
      "2027-09-26",
      "2027-10-09",
    ],
  },
};

const COMPILED_CALENDARS = new Map<
  number,
  { holidays: Set<string>; makeupWorkdays: Set<string> }
>(
  Object.entries(CN_HOLIDAY_CALENDARS).map(([yearStr, entry]) => [
    Number(yearStr),
    {
      holidays: new Set(entry.holidays),
      makeupWorkdays: new Set(entry.makeupWorkdays),
    },
  ]),
);

/** 返回内置中国法定节假日表已覆盖的年份列表（升序） */
export function getCoveredChineseHolidayYears(): number[] {
  return [...COMPILED_CALENDARS.keys()].sort((a, b) => a - b);
}

/** 返回中国大陆法定节假日/调休标记，供日历视图渲染「休 / 班」徽标 */
export function getChineseDayBadge(iso: string): "holiday" | "makeup" | null {
  const year = Number(iso.slice(0, 4));
  const entry = COMPILED_CALENDARS.get(year);
  if (!entry) return null;
  if (entry.holidays.has(iso)) return "holiday";
  if (entry.makeupWorkdays.has(iso)) return "makeup";
  return null;
}

/**
 * 判断 YYYY-MM-DD 是否为中国大陆法定工作日：
 * - 年份已覆盖：法定节假日返回 false，调休补班日返回 true，其余按周一至周五判定；
 * - 年份未覆盖：优雅回退为标准周一至周五。
 */
export function isChineseStatutoryWorkday(iso: string): boolean {
  const year = Number(iso.slice(0, 4));
  const entry = COMPILED_CALENDARS.get(year);
  if (entry) {
    if (entry.holidays.has(iso)) return false;
    if (entry.makeupWorkdays.has(iso)) return true;
  }
  const day = isoToDate(iso).getDay();
  return day >= 1 && day <= 5;
}
