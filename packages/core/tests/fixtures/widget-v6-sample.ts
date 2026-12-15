import {
  DEFAULT_LIST_ID,
  createDB,
  createTask,
  type DB,
  type Task,
  type TaskList,
} from "../../src";

/**
 * 第六版小组件共享样例：日期固定在 2026-12-15 13:40（周二），
 * 覆盖 9+ 事项、全天跨天、时段重叠、重复实例、跨月日期与删除来源。
 * Windows / Android 端测试可复用同一组输入与预期语义。
 */
export const WIDGET_V6_TODAY = "2026-12-15";
export const WIDGET_V6_NOW_TIME = "13:40";
export const WIDGET_V6_NOW = new Date(2026, 11, 15, 13, 40, 0).getTime();

export const WIDGET_V6_LIST_IDS = {
  work: "list_work",
  client: "list_client",
  life: "list_life",
  admin: "list_admin",
  deleted: "list_deleted",
} as const;

export const WIDGET_V6_TASK_IDS = {
  visit: "task_visit",
  standup: "task_standup",
  designFocus: "task_design_focus",
  sync: "task_sync",
  review: "task_review",
  quote: "task_quote",
  minutes: "task_minutes",
  weeklyA: "task_weekly_a",
  weeklyB: "task_weekly_b",
  yearEnd: "task_year_end",
  nextMonth: "task_next_month",
  doneToday: "task_done_today",
  endedEvent: "task_ended_event",
  futureEvent: "task_future_event",
  deletedListTask: "task_deleted_list",
} as const;

function makeList(
  id: string,
  name: string,
  accent: string,
  order: number,
  deleted = false,
): TaskList {
  return {
    id,
    name,
    order,
    createdAt: 1,
    updatedAt: 1,
    updatedBy: "dev",
    theme: { accent },
    ...(deleted ? { deletedAt: 2 } : {}),
  };
}

export function createWidgetV6SampleDb(deviceId = "dev"): DB {
  const base = createDB(deviceId);
  const lists: TaskList[] = [
    makeList(WIDGET_V6_LIST_IDS.work, "产品研发", "#2564cf", 1),
    makeList(WIDGET_V6_LIST_IDS.client, "客户协作", "#2f8a7d", 2),
    makeList(WIDGET_V6_LIST_IDS.life, "个人生活", "#7a68c8", 3),
    makeList(WIDGET_V6_LIST_IDS.admin, "行政财务", "#c9853b", 4),
    makeList(WIDGET_V6_LIST_IDS.deleted, "已删除清单", "#ff0000", 5, true),
  ];

  const rawTasks: Array<Partial<Task> & { id: string; listId: string; title: string }> = [
    {
      id: WIDGET_V6_TASK_IDS.visit,
      listId: WIDGET_V6_LIST_IDS.client,
      title: "客户来访",
      kind: "event",
      startDate: "2026-12-15",
      dueDate: "2026-12-16",
      isAllDay: true,
      order: 1,
    },
    {
      id: WIDGET_V6_TASK_IDS.standup,
      listId: WIDGET_V6_LIST_IDS.work,
      title: "晨会",
      kind: "event",
      startDate: "2026-12-15",
      dueDate: "2026-12-15",
      startTime: "09:30",
      dueTime: "10:00",
      isAllDay: false,
      order: 2,
    },
    {
      id: WIDGET_V6_TASK_IDS.designFocus,
      listId: WIDGET_V6_LIST_IDS.work,
      title: "完善设计稿",
      dueDate: "2026-12-16",
      dueTime: "10:00",
      isAllDay: false,
      timeblock: { date: "2026-12-15", startTime: "13:30", endTime: "14:30" },
      order: 3,
    },
    {
      id: WIDGET_V6_TASK_IDS.sync,
      listId: WIDGET_V6_LIST_IDS.client,
      title: "需求碰头会",
      kind: "event",
      startDate: "2026-12-15",
      dueDate: "2026-12-15",
      startTime: "14:00",
      dueTime: "14:20",
      isAllDay: false,
      order: 4,
    },
    {
      id: WIDGET_V6_TASK_IDS.review,
      listId: WIDGET_V6_LIST_IDS.work,
      title: "产品评审会",
      kind: "event",
      startDate: "2026-12-15",
      dueDate: "2026-12-15",
      startTime: "15:00",
      dueTime: "16:00",
      isAllDay: false,
      order: 5,
    },
    {
      id: WIDGET_V6_TASK_IDS.quote,
      listId: WIDGET_V6_LIST_IDS.admin,
      title: "确认报价单",
      dueDate: "2026-12-15",
      dueTime: "11:00",
      isAllDay: false,
      order: 6,
    },
    {
      id: WIDGET_V6_TASK_IDS.minutes,
      listId: WIDGET_V6_LIST_IDS.admin,
      title: "发出评审纪要",
      dueDate: "2026-12-15",
      dueTime: "17:00",
      isAllDay: false,
      order: 7,
    },
    {
      id: WIDGET_V6_TASK_IDS.weeklyA,
      listId: WIDGET_V6_LIST_IDS.work,
      title: "周例会",
      seriesId: "series_weekly",
      occurrenceKey: "series_weekly:2026-12-08",
      dueDate: "2026-12-08",
      isAllDay: true,
      order: 8,
    },
    {
      id: WIDGET_V6_TASK_IDS.weeklyB,
      listId: WIDGET_V6_LIST_IDS.work,
      title: "周例会",
      seriesId: "series_weekly",
      occurrenceKey: "series_weekly:2026-12-15",
      dueDate: "2026-12-15",
      isAllDay: true,
      order: 9,
    },
    {
      id: WIDGET_V6_TASK_IDS.yearEnd,
      listId: WIDGET_V6_LIST_IDS.life,
      title: "年度总结",
      dueDate: "2026-12-28",
      isAllDay: true,
      order: 10,
    },
    {
      id: WIDGET_V6_TASK_IDS.nextMonth,
      listId: WIDGET_V6_LIST_IDS.life,
      title: "下月计划",
      dueDate: "2027-01-02",
      isAllDay: true,
      order: 11,
    },
    {
      id: WIDGET_V6_TASK_IDS.doneToday,
      listId: WIDGET_V6_LIST_IDS.work,
      title: "已完成事项",
      dueDate: "2026-12-15",
      completed: true,
      completedAt: WIDGET_V6_NOW,
      isAllDay: true,
      order: 12,
    },
    {
      id: WIDGET_V6_TASK_IDS.endedEvent,
      listId: WIDGET_V6_LIST_IDS.life,
      title: "已结束会议",
      kind: "event",
      startDate: "2026-12-14",
      dueDate: "2026-12-14",
      startTime: "10:00",
      dueTime: "11:00",
      isAllDay: false,
      order: 13,
    },
    {
      id: WIDGET_V6_TASK_IDS.futureEvent,
      listId: WIDGET_V6_LIST_IDS.life,
      title: "下月活动",
      kind: "event",
      startDate: "2027-01-02",
      dueDate: "2027-01-02",
      isAllDay: true,
      order: 14,
    },
    {
      id: WIDGET_V6_TASK_IDS.deletedListTask,
      listId: WIDGET_V6_LIST_IDS.deleted,
      title: "不应显示",
      dueDate: "2026-12-15",
      isAllDay: true,
      order: 15,
    },
  ];

  const tasks = rawTasks.map((input) => ({
    ...createTask(deviceId, input),
    id: input.id,
    order: input.order ?? 0,
  }));

  return {
    ...base,
    lists: [...base.lists, ...lists],
    tasks,
  };
}
