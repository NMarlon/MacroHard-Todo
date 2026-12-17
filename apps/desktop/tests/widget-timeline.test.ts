import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WidgetCalendarDay, WidgetCalendarItem } from "@macrohard-todo/core";
import {
  DAY_TIMELINE_MIN_WIDTH,
  DayAgenda,
  TimelineGrid,
  WEEK_TIMELINE_MIN_WIDTH,
  WIDGET_HEADER_HIDE_WEEKDAY_WIDTH,
  formatDayHeaderTitle,
  isWidgetTimelineCompact,
  selectTimelineDayDueTodos,
} from "../src/components/widget/DesktopWidget";

const date = "2026-12-19";
const nextDate = "2026-12-20";

function item(overrides: Partial<WidgetCalendarItem>): WidgetCalendarItem {
  return {
    key: "item", taskId: "task", occurrenceId: "task", date,
    kind: "todo", display: "due", status: "open", checkable: true,
    title: "待办", listId: "work", listName: "工作", color: "#5aa7f2",
    important: false, completed: false, overdue: false, ended: false,
    allDay: true, startDate: date, endDate: date, dueDate: date,
    stepsTotal: 0, stepsDone: 0, ...overrides,
  };
}

describe("timeline due row", () => {
  it("keeps only todos due on that day without a specific time", () => {
    const day: WidgetCalendarDay = {
      date, totalCount: 7, overflowCount: 0, overlaps: [],
      items: [
        item({ key: "a", taskId: "a", title: "全天截止 A" }),
        item({ key: "b", taskId: "b", title: "全天截止 B", important: true }),
        item({ key: "timed", taskId: "timed", title: "17 点截止", dueTime: "17:00", allDay: false }),
        item({ key: "other-day", taskId: "other-day", title: "次日截止", dueDate: nextDate }),
        item({ key: "reminder", taskId: "reminder", title: "仅当天提醒", dueDate: undefined }),
        item({ key: "block", taskId: "block", title: "专注时间块", display: "timeblock" }),
        item({ key: "event", taskId: "event", title: "全天活动", kind: "event", display: "allDayEvent", checkable: false }),
      ],
    };
    expect(selectTimelineDayDueTodos(day).map((entry) => entry.title)).toEqual(["全天截止 A", "全天截止 B"]);
    expect(selectTimelineDayDueTodos(undefined)).toEqual([]);
  });

  it("renders per-day due cells above the all-day row and keeps timed deadlines on the timeline", () => {
    const day1: WidgetCalendarDay = {
      date,
      totalCount: 5,
      overflowCount: 0,
      overlaps: [{ startTime: "10:00", endTime: "10:30", minutes: 30, maxConcurrent: 2, itemKeys: ["e1", "e2"] }],
      items: [
        item({ key: "d1-a", taskId: "d1-a", title: "周六截止 1" }),
        item({ key: "d1-b", taskId: "d1-b", title: "周六截止 2" }),
        item({ key: "d1-c", taskId: "d1-c", title: "周六截止 3" }),
        item({ key: "d1-timed", taskId: "d1-timed", title: "17 点截止", dueTime: "17:00", allDay: false }),
        item({ key: "d1-allday", taskId: "d1-allday", title: "周六全天活动", kind: "event", display: "allDayEvent", checkable: false }),
      ],
    };
    const day2: WidgetCalendarDay = {
      date: nextDate,
      totalCount: 1,
      overflowCount: 0,
      overlaps: [],
      items: [
        item({
          key: "d2-a",
          taskId: "d2-a",
          date: nextDate,
          startDate: nextDate,
          endDate: nextDate,
          dueDate: nextDate,
          title: "周日截止 1",
        }),
      ],
    };

    const html = renderToStaticMarkup(
      createElement(TimelineGrid, {
        days: [day1, day2],
        locale: "zh-CN",
        today: date,
        selectedDate: date,
        onPickDate: () => {},
        onOpenDay: () => {},
        onOpen: () => {},
        onToggle: () => {},
      }),
    );

    const dueRowIndex = html.indexOf('class="w6-due-row"');
    const allDayRowIndex = html.indexOf('class="w6-allday-row"');
    const timelineScrollIndex = html.indexOf('class="w6-timeline-scroll"');
    expect(dueRowIndex).toBeGreaterThan(-1);
    expect(allDayRowIndex).toBeGreaterThan(dueRowIndex);
    expect(timelineScrollIndex).toBeGreaterThan(allDayRowIndex);

    const dueRowHtml = html.slice(dueRowIndex, allDayRowIndex);
    const cells = dueRowHtml.split('<div class="w6-due-cell">').slice(1);
    expect(cells).toHaveLength(2);

    // 第一列只展示周六前 2 条截止 + 溢出 + 重叠告警，不含带具体时间的截止项
    expect(cells[0]).toContain("周六截止 1");
    expect(cells[0]).toContain("周六截止 2");
    expect(cells[0]).not.toContain("周六截止 3");
    expect(cells[0]).toContain("另有 1 项");
    expect(cells[0]).toContain("w6-overlap-warn");
    expect(cells[0]).not.toContain("17 点截止");
    expect(cells[0]).not.toContain("周日截止 1");

    // 第二列展示周日自己的截止项（即使当前选中日是周六）
    expect(cells[1]).toContain("周日截止 1");
    expect(cells[1]).not.toContain("周六截止 1");

    // 带具体截止时间的待办仍然渲染在时间轴上
    const timelineHtml = html.slice(timelineScrollIndex);
    expect(timelineHtml).toContain("17 点截止");
    expect(timelineHtml).toContain("deadline");
    // 周视图保留日期列头
    expect(html).toContain('class="w6-timeline-head"');
  });

  it("omits redundant day header in single-day timeline and uses separate width thresholds", () => {
    expect(isWidgetTimelineCompact("day", DAY_TIMELINE_MIN_WIDTH)).toBe(false);
    expect(isWidgetTimelineCompact("day", DAY_TIMELINE_MIN_WIDTH - 1)).toBe(true);
    expect(isWidgetTimelineCompact("week", WEEK_TIMELINE_MIN_WIDTH)).toBe(false);
    expect(isWidgetTimelineCompact("week", WEEK_TIMELINE_MIN_WIDTH - 1)).toBe(true);

    const singleDay: WidgetCalendarDay = {
      date,
      totalCount: 1,
      overflowCount: 0,
      overlaps: [],
      items: [item({ key: "d1", taskId: "d1", title: "单日截止" })],
    };
    const html = renderToStaticMarkup(
      createElement(TimelineGrid, {
        days: [singleDay],
        locale: "zh-CN",
        today: date,
        selectedDate: date,
        onPickDate: () => {},
        onOpenDay: () => {},
        onOpen: () => {},
        onToggle: () => {},
      }),
    );
    expect(html).not.toContain('class="w6-timeline-head"');
    expect(html).toContain('class="w6-due-row"');
    expect(html).toContain("单日截止");
  });

  it("omits weekday from day widget header when width is too narrow", () => {
    expect(formatDayHeaderTitle(date, "zh-CN", WIDGET_HEADER_HIDE_WEEKDAY_WIDTH)).toBe("12月19日 周六");
    expect(formatDayHeaderTitle(date, "zh-CN", WIDGET_HEADER_HIDE_WEEKDAY_WIDTH - 1)).toBe("12月19日");
    expect(formatDayHeaderTitle(date, "en", WIDGET_HEADER_HIDE_WEEKDAY_WIDTH)).toBe("Sat Dec 19");
    expect(formatDayHeaderTitle(date, "en", WIDGET_HEADER_HIDE_WEEKDAY_WIDTH - 1)).toBe("Dec 19");
  });

  it("renders collapsible event and todo section headers in DayAgenda matching list widgets", () => {
    const day: WidgetCalendarDay = {
      date,
      totalCount: 3,
      overflowCount: 0,
      overlaps: [],
      items: [
        item({ key: "e1", taskId: "e1", title: "架构峰会", kind: "event", display: "allDayEvent", checkable: false }),
        item({ key: "e2", taskId: "e2", title: "安全巡检", kind: "event", display: "allDayEvent", checkable: false }),
        item({ key: "t1", taskId: "t1", title: "提交周报" }),
      ],
    };

    const html = renderToStaticMarkup(
      createElement(DayAgenda, {
        day,
        locale: "zh-CN",
        today: date,
        emptyText: "当天暂无安排",
        onOpen: () => {},
        onToggle: () => {},
      }),
    );

    expect(html).toContain('class="w6-divider w6-list-section-toggle"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("<span>日程</span>");
    expect(html).toContain("<span>待办</span>");
    expect(html).not.toContain("添加待办");
    expect(html.indexOf("<span>日程</span>")).toBeLessThan(html.indexOf("<span>待办</span>"));
  });

  it("仅存在日程或仅存在待办时不渲染分组标题", () => {
    const date = "2026-04-14";
    const onlyTodosHtml = renderToStaticMarkup(
      createElement(DayAgenda, {
        day: {
          date,
          totalCount: 1,
          overflowCount: 0,
          overlaps: [],
          items: [item({ key: "t1", taskId: "t1", title: "提交周报" })],
        },
        locale: "zh-CN",
        today: date,
        emptyText: "当天暂无安排",
        onOpen: () => {},
        onToggle: () => {},
      }),
    );

    expect(onlyTodosHtml).toContain("提交周报");
    expect(onlyTodosHtml).not.toContain("w6-list-section-toggle");
    expect(onlyTodosHtml).not.toContain("<span>待办</span>");
    expect(onlyTodosHtml).not.toContain("<span>日程</span>");

    const onlyEventsHtml = renderToStaticMarkup(
      createElement(DayAgenda, {
        day: {
          date,
          totalCount: 1,
          overflowCount: 0,
          overlaps: [],
          items: [
            item({ key: "e1", taskId: "e1", title: "需求评审", kind: "event", display: "event", checkable: false }),
          ],
        },
        locale: "zh-CN",
        today: date,
        emptyText: "当天暂无安排",
        onOpen: () => {},
        onToggle: () => {},
      }),
    );

    expect(onlyEventsHtml).toContain("需求评审");
    expect(onlyEventsHtml).not.toContain("w6-list-section-toggle");
    expect(onlyEventsHtml).not.toContain("<span>待办</span>");
    expect(onlyEventsHtml).not.toContain("<span>日程</span>");
  });
});
