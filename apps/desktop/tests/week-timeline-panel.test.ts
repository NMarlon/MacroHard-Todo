import { describe, expect, it } from "vitest";
import {
  DEFAULT_LIST_ID,
  createDB,
  createTask,
  partitionWeekCalendarTasks,
} from "@macrohard-todo/core";
import { splitWeekTopTasks } from "../src/components/calendar/WeekTimelinePanel";

const weekDates = [
  "2026-12-14",
  "2026-12-15",
  "2026-12-16",
  "2026-12-17",
  "2026-12-18",
  "2026-12-19",
  "2026-12-20",
];

describe("week timeline top split", () => {
  it("separates undated due todos from all-day and multi-day events while keeping timed deadlines on the timeline", () => {
    const db = createDB("week-test");
    const tasks = [
      createTask(db.deviceId, {
        listId: DEFAULT_LIST_ID,
        title: "周四截止待办",
        dueDate: "2026-12-17",
      }),
      createTask(db.deviceId, {
        listId: DEFAULT_LIST_ID,
        title: "周六截止待办",
        dueDate: "2026-12-19",
      }),
      createTask(db.deviceId, {
        listId: DEFAULT_LIST_ID,
        title: "17 点截止待办",
        dueDate: "2026-12-19",
        dueTime: "17:00",
      }),
      createTask(db.deviceId, {
        listId: DEFAULT_LIST_ID,
        title: "专注时间块待办",
        dueDate: "2026-12-19",
        timeblock: { date: "2026-12-17", startTime: "10:00", endTime: "11:00" },
      }),
      createTask(db.deviceId, {
        listId: DEFAULT_LIST_ID,
        kind: "event",
        title: "全天日程",
        startDate: "2026-12-17",
        dueDate: "2026-12-17",
      }),
      createTask(db.deviceId, {
        listId: DEFAULT_LIST_ID,
        kind: "event",
        title: "跨天架构峰会",
        startDate: "2026-12-16",
        dueDate: "2026-12-19",
      }),
    ];

    const { allDayOrMulti, singleDayTimed } = partitionWeekCalendarTasks(tasks);
    const { dueTodosByDate, allDayItems } = splitWeekTopTasks(
      allDayOrMulti,
      weekDates,
    );

    expect(dueTodosByDate.get("2026-12-17")?.map((t) => t.title)).toEqual([
      "周四截止待办",
    ]);
    expect(dueTodosByDate.get("2026-12-19")?.map((t) => t.title)).toEqual([
      "周六截止待办",
    ]);
    expect(allDayItems.map((t) => t.title)).toEqual([
      "全天日程",
      "跨天架构峰会",
    ]);
    expect(singleDayTimed.map((t) => t.title)).toEqual([
      "17 点截止待办",
      "专注时间块待办",
    ]);
  });
});
