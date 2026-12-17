import { describe, expect, it } from "vitest";
import type { WidgetCalendarDay, WidgetCalendarItem } from "@macrohard-todo/core";
import { selectSelectedDayDueTodos } from "../src/components/widget/DesktopWidget";

const date = "2026-12-19";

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

describe("timeline selected-day due strip", () => {
  it("keeps only todos due on the selected date without a specific time", () => {
    const day: WidgetCalendarDay = {
      date, totalCount: 7, overflowCount: 0, overlaps: [],
      items: [
        item({ key: "a", taskId: "a", title: "全天截止 A" }),
        item({ key: "b", taskId: "b", title: "全天截止 B", important: true }),
        item({ key: "timed", taskId: "timed", title: "17 点截止", dueTime: "17:00", allDay: false }),
        item({ key: "other-day", taskId: "other-day", title: "次日截止", dueDate: "2026-12-20" }),
        item({ key: "reminder", taskId: "reminder", title: "仅当天提醒", dueDate: undefined }),
        item({ key: "block", taskId: "block", title: "专注时间块", display: "timeblock" }),
        item({ key: "event", taskId: "event", title: "全天活动", kind: "event", display: "allDayEvent", checkable: false }),
      ],
    };
    expect(selectSelectedDayDueTodos(day).map((entry) => entry.title)).toEqual(["全天截止 A", "全天截止 B"]);
    expect(selectSelectedDayDueTodos(undefined)).toEqual([]);
  });
});
