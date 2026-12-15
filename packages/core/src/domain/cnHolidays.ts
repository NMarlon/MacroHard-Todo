import { addDaysISO, isoToDate } from "./dates";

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

export interface ChineseDaySubLabel {
  text: string;
  kind: "festival" | "lunar";
}

const LUNAR_DAY_NAMES = [
  "",
  "初一",
  "初二",
  "初三",
  "初四",
  "初五",
  "初六",
  "初七",
  "初八",
  "初九",
  "初十",
  "十一",
  "十二",
  "十三",
  "十四",
  "十五",
  "十六",
  "十七",
  "十八",
  "十九",
  "二十",
  "廿一",
  "廿二",
  "廿三",
  "廿四",
  "廿五",
  "廿六",
  "廿七",
  "廿八",
  "廿九",
  "三十",
];

const MAJOR_SOLAR_FESTIVALS: Readonly<Record<string, string>> = {
  "01-01": "元旦",
  "05-01": "劳动节",
  "10-01": "国庆",
};

const MINOR_SOLAR_FESTIVALS: Readonly<Record<string, string>> = {
  "02-14": "情人节",
  "03-08": "妇女节",
  "06-01": "儿童节",
  "12-25": "圣诞",
};

const MAJOR_LUNAR_FESTIVALS: Readonly<Record<string, string>> = {
  "正月-1": "春节",
  "正月-15": "元宵",
  "五月-5": "端午",
  "八月-15": "中秋",
};

const MINOR_LUNAR_FESTIVALS: Readonly<Record<string, string>> = {
  "七月-7": "七夕",
  "九月-9": "重阳",
  "腊月-8": "腊八",
};

const LUNAR_MONTH_NAMES = [
  "",
  "正月",
  "二月",
  "三月",
  "四月",
  "五月",
  "六月",
  "七月",
  "八月",
  "九月",
  "十月",
  "冬月",
  "腊月",
];

/**
 * 1900–2100 农历编码表（不依赖平台 Intl/ICU，修复 Android Hermes 缺少 zh-CN-u-ca-chinese 数据导致农历错位与 31 日空白的问题）。
 * 每项 20 位：bits 0..3 为闰月月序（0 无闰月）；bit 16 为闰月大小月（1=30天，0=29天）；
 * bits 4..15 对应 1..12 月大小月（第 m 月为 0x10000 >> m，1=30天，0=29天）。
 * 基准历元：1900-01-31（农历 1900 年正月初一，UTC 天序号 -25537）。
 */
const LUNAR_BASE_UTC_DAY = -25537;
const LUNAR_INFO: readonly number[] = [
  0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2,
  0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x18da3, 0x095b0, 0x14977,
  0x04970, 0x0a4b0, 0x1b0b6, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970,
  0x06566, 0x0d4a0, 0x0ea50, 0x16a95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950,
  0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557,
  0x06ca0, 0x0b550, 0x15355, 0x04db0, 0x025b0, 0x18573, 0x052b0, 0x0a9a8, 0x0e950, 0x06aa0,
  0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0,
  0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b6a0, 0x195a6,
  0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x1ad47, 0x0ab60, 0x09570,
  0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x05ac0, 0x0ab60, 0x096e5, 0x092e0,
  0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5,
  0x0a950, 0x0b4a0, 0x0bca4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x05270, 0x0a930,
  0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d520,
  0x0daa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
  0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0,
  0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06b20, 0x1a6c4, 0x0aae0,
  0x092e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4,
  0x092d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6, 0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0,
  0x0b273, 0x06930, 0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4, 0x0d160,
  0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0, 0x0a9d4, 0x0a2d0, 0x0d150, 0x0f252,
  0x0d520,
];

function lunarYearDays(code: number): number {
  let sum = 348;
  for (let bit = 0x8000; bit > 0x8; bit >>= 1) {
    if (code & bit) sum += 1;
  }
  if (code & 0xf) {
    sum += code & 0x10000 ? 30 : 29;
  }
  return sum;
}

const subLabelCache = new Map<string, ChineseDaySubLabel | null>();

function getLunarParts(iso: string): { month: string; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  const utcDay = Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
  let offset = utcDay - LUNAR_BASE_UTC_DAY;
  if (offset < 0) return null;

  let yearIdx = 0;
  while (yearIdx < LUNAR_INFO.length) {
    const yd = lunarYearDays(LUNAR_INFO[yearIdx]);
    if (offset < yd) break;
    offset -= yd;
    yearIdx += 1;
  }
  if (yearIdx >= LUNAR_INFO.length) return null;

  const code = LUNAR_INFO[yearIdx];
  const leapMonth = code & 0xf;
  for (let m = 1; m <= 12; m += 1) {
    const mDays = code & (0x10000 >> m) ? 30 : 29;
    if (offset < mDays) {
      return { month: LUNAR_MONTH_NAMES[m], day: offset + 1 };
    }
    offset -= mDays;
    if (leapMonth === m) {
      const lDays = code & 0x10000 ? 30 : 29;
      if (offset < lDays) {
        return { month: `闰${LUNAR_MONTH_NAMES[m]}`, day: offset + 1 };
      }
      offset -= lDays;
    }
  }
  return null;
}

function qingmingDayInApril(year: number): number {
  if (year >= 2000 && year <= 2099) {
    const yy = year % 100;
    return Math.floor(yy * 0.2422 + 4.81) - Math.floor(yy / 4);
  }
  return 4;
}

function normalizeLunarMonthDisplay(month: string): string {
  return month.replace("十一月", "冬月").replace("十二月", "腊月");
}

/**
 * 返回中文日历单元格右上角副标题：
 * 优先级：重要法定/传统节日 > 次要节日 > 农历初一月份（冬月/腊月/正月等）> 农历日（初二~三十）。
 */
export function getChineseDaySubLabel(iso: string): ChineseDaySubLabel | null {
  if (subLabelCache.has(iso)) {
    return subLabelCache.get(iso) ?? null;
  }

  const year = Number(iso.slice(0, 4));
  const mmdd = iso.slice(5, 10);
  const lunar = getLunarParts(iso);

  const isLunarLeap = lunar ? lunar.month.startsWith("闰") : false;
  const lunarKey = lunar && !isLunarLeap ? `${lunar.month}-${lunar.day}` : "";

  let majorFestival: string | undefined;
  if (lunar && !isLunarLeap) {
    majorFestival = MAJOR_LUNAR_FESTIVALS[lunarKey];
    if (!majorFestival && lunar.month === "腊月" && (lunar.day === 29 || lunar.day === 30)) {
      const nextLunar = getLunarParts(addDaysISO(iso, 1));
      if (nextLunar && nextLunar.month === "正月" && nextLunar.day === 1) {
        majorFestival = "除夕";
      }
    }
  }
  if (!majorFestival) {
    majorFestival = MAJOR_SOLAR_FESTIVALS[mmdd];
  }
  if (!majorFestival && mmdd.startsWith("04-")) {
    const d = Number(iso.slice(8, 10));
    if (d === qingmingDayInApril(year)) {
      majorFestival = "清明";
    }
  }

  let result: ChineseDaySubLabel | null = null;
  if (majorFestival) {
    result = { text: majorFestival, kind: "festival" };
  } else if (lunar && !isLunarLeap && MINOR_LUNAR_FESTIVALS[lunarKey]) {
    result = { text: MINOR_LUNAR_FESTIVALS[lunarKey], kind: "festival" };
  } else if (MINOR_SOLAR_FESTIVALS[mmdd]) {
    result = { text: MINOR_SOLAR_FESTIVALS[mmdd], kind: "festival" };
  } else if (lunar) {
    result = {
      text:
        lunar.day === 1
          ? normalizeLunarMonthDisplay(lunar.month)
          : LUNAR_DAY_NAMES[lunar.day],
      kind: "lunar",
    };
  }

  if (subLabelCache.size >= 600) {
    subLabelCache.clear();
  }
  subLabelCache.set(iso, result);
  return result;
}
