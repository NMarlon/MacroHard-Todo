import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LIST_ID,
  buildWidgetCalendarSnapshot,
  calendarMonthGrid,
  createDB,
  createTask,
} from "@macrohard-todo/core";
import { MonthView } from "../src/components/widget/DesktopWidget";

const today = "2026-12-17";
const tomorrow = "2026-12-18";

function renderMonth(selectedDate: string, includeTimeblocks = true) {
  const db = createDB("widget-test");
  const base = { listId: DEFAULT_LIST_ID, dueDate: today };
  db.tasks = [
    createTask(db.deviceId, {
      ...base,
      title: "晨会",
      startDate: today,
      startTime: "09:00",
      dueTime: "09:30",
    }),
    createTask(db.deviceId, {
      ...base,
      title: "修改设计稿",
      dueTime: "17:00",
      timeblock: { date: today, startTime: "13:00", endTime: "14:00" },
    }),
    createTask(db.deviceId, { ...base, title: "核对预算" }),
    createTask(db.deviceId, {
      ...base,
      title: "准备周报",
      dueDate: tomorrow,
      timeblock: { date: today, startTime: "15:00", endTime: "16:00" },
    }),
    createTask(db.deviceId, { ...base, title: "已完成任务", completed: true }),
  ];
  const cells = calendarMonthGrid(2026, 11, 1);
  const { days } = buildWidgetCalendarSnapshot(db, {
    today,
    locale: "zh-CN",
    rangeStart: cells[0].iso,
    rangeEnd: cells[cells.length - 1].iso,
    includeTimeblocks,
  });
  const html = renderToStaticMarkup(createElement(MonthView, {
    cells,
    dayMap: new Map(days.map((day) => [day.date, day])),
    locale: "zh-CN",
    today,
    selectedDate,
    onPickDay: vi.fn(),
    onOpen: vi.fn(),
    onToggle: vi.fn(),
  }));
  const [grid, panel] = html.split('class="w6-month-panel"');
  return { grid, panel };
}

describe("desktop month agenda", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 17, 10));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("limits previews while showing the full selected day with one row per task", () => {
    const { grid, panel } = renderMonth(today);
    expect(grid).toContain("另有 2 项");
    expect(panel).toContain("12月17日 周四 · 今天");
    expect(panel).toContain("4 项");
    expect(panel).toContain("晨会");
    expect(panel).toContain("核对预算");
    expect(panel).toContain("准备周报");
    expect(panel).not.toContain("已完成任务");
    expect(panel.match(/修改设计稿/g)).toHaveLength(1);
    expect(panel).toContain("13:00–14:00");
    expect(panel).toContain("今天 17:00");
    expect(panel.match(/role="checkbox"/g)).toHaveLength(3);
  });

  it("keeps a separate due date, even when focus happened on a previous day", () => {
    const { grid, panel } = renderMonth(tomorrow);
    expect(grid).toContain('aria-current="date" aria-pressed="false"');
    expect(panel).toContain("12月18日 周五");
    expect(panel).toContain("准备周报");
    expect(panel).not.toContain("晨会");
    expect(renderMonth("2026-12-19").panel).toContain("当天暂无安排");
  });

  it("retains deadlines when timeblocks are hidden", () => {
    const { panel } = renderMonth(today, false);
    expect(panel).toContain("修改设计稿");
    expect(panel).toContain("17:00 截止");
    expect(panel).not.toContain("13:00–14:00");
    expect(panel).not.toContain("准备周报");
  });
});
