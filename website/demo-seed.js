(() => {
  const LS_KEY = "macrohard-todo-db";
  const SEEDED_LANG_KEY = "mht-web-demo-lang";

  const params = new URLSearchParams(window.location.search);
  const reqLang = params.get("lang");
  const forceReset = params.get("reset") === "1";

  const lang =
    reqLang === "zh" || reqLang === "zh-CN"
      ? "zh-CN"
      : reqLang === "en"
        ? "en"
        : (navigator.language || "").toLowerCase().startsWith("zh")
          ? "zh-CN"
          : "en";

  const existing = localStorage.getItem(LS_KEY);
  const prevSeedLang = localStorage.getItem(SEEDED_LANG_KEY);
  // Seed when empty, explicitly reset, or switching demo language before user edits
  if (existing && !forceReset && (!reqLang || prevSeedLang === lang)) {
    return;
  }

  function isoOffset(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  const isZh = lang === "zh-CN";
  const now = Date.now();
  const yesterdayTs = now - 86400_000;
  const today = isoOffset(0);
  const yesterday = isoOffset(-1);
  const tomorrow = isoOffset(1);
  const in3Days = isoOffset(3);
  const reminderToday = new Date();
  reminderToday.setHours(16, 30, 0, 0);
  const deviceId = "web-demo";

  const db = {
    version: 3,
    deviceId,
    groups: [
      {
        id: "grp_work",
        name: isZh ? "工作项目" : "Work & Projects",
        order: 0,
        createdAt: yesterdayTs,
        updatedAt: yesterdayTs,
        updatedBy: deviceId,
      },
      {
        id: "grp_life",
        name: isZh ? "生活与个人" : "Personal & Life",
        order: 1,
        createdAt: yesterdayTs,
        updatedAt: yesterdayTs,
        updatedBy: deviceId,
      },
    ],
    lists: [
      {
        id: "list_default",
        name: isZh ? "任务" : "Tasks",
        order: 0,
        createdAt: yesterdayTs,
        updatedAt: yesterdayTs,
        updatedBy: deviceId,
      },
      {
        id: "list_product",
        name: isZh ? "🎒 出行计划" : "🎒 Trips",
        groupId: "grp_life",
        order: 2,
        theme: { preset: "aurora" },
        createdAt: yesterdayTs,
        updatedAt: yesterdayTs,
        updatedBy: deviceId,
      },
      {
        id: "list_reviews",
        name: isZh ? "📋 周会与评审" : "📋 Reviews",
        groupId: "grp_work",
        order: 1,
        createdAt: yesterdayTs,
        updatedAt: yesterdayTs,
        updatedBy: deviceId,
      },
      {
        id: "list_reading",
        name: isZh ? "📚 阅读与学习" : "📚 Reading",
        groupId: "grp_life",
        order: 0,
        createdAt: yesterdayTs,
        updatedAt: yesterdayTs,
        updatedBy: deviceId,
      },
      {
        id: "list_shopping",
        name: isZh ? "🛒 采购清单" : "🛒 Groceries",
        groupId: "grp_life",
        order: 1,
        createdAt: yesterdayTs,
        updatedAt: yesterdayTs,
        updatedBy: deviceId,
      },
    ],
    tasks: [
      {
        id: "task_try",
        kind: "todo",
        listId: "list_product",
        title: isZh ? "准备周末旅行" : "Pack for the weekend",
        notes: isZh ? "**出发前**再看一眼天气预报，记得带伞。" : "**Before leaving**, check the forecast and pack an umbrella.",
        completed: false,
        createdAt: yesterdayTs,
        updatedAt: now - 600_000,
        updatedBy: deviceId,
        dueDate: today,
        reminderAt: reminderToday.getTime(),
        importance: "high",
        myDay: today,
        tags: isZh ? ["周末"] : ["weekend"],
        steps: [
          {
            id: "s1",
            title: isZh ? "确认车票" : "Confirm train tickets",
            completed: true,
            order: 0,
            updatedAt: yesterdayTs,
          },
          {
            id: "s2",
            title: isZh ? "给相机充电" : "Charge the camera",
            completed: false,
            order: 1,
            updatedAt: yesterdayTs,
          },
          {
            id: "s3",
            title: isZh ? "收拾洗漱用品" : "Pack toiletries",
            completed: false,
            order: 2,
            updatedAt: yesterdayTs,
          },
        ],
        order: 0,
      },
      {
        id: "event_sync",
        kind: "event",
        listId: "list_reviews",
        title: isZh ? "项目周会" : "Weekly team meeting",
        notes: isZh ? "讨论下周的分工。" : "Agree on next week’s assignments.",
        completed: false,
        createdAt: yesterdayTs,
        updatedAt: now - 900_000,
        updatedBy: deviceId,
        startDate: today,
        startTime: "14:00",
        dueDate: today,
        dueTime: "15:30",
        isAllDay: false,
        importance: "normal",
        tags: isZh ? ["会议"] : ["meeting"],
        steps: [],
        order: 1,
      },
      {
        id: "event_sprint",
        kind: "event",
        listId: "list_product",
        title: isZh ? "城市摄影展" : "City photography exhibition",
        completed: false,
        createdAt: yesterdayTs,
        updatedAt: now - 1200_000,
        updatedBy: deviceId,
        startDate: today,
        dueDate: in3Days,
        isAllDay: true,
        importance: "normal",
        tags: isZh ? ["摄影"] : ["photography"],
        steps: [],
        order: 2,
      },
      {
        id: "task_review",
        kind: "todo",
        listId: "list_reviews",
        title: isZh ? "每日站会同步进展（法定工作日重复）" : "Daily standup check-in (workdays)",
        completed: false,
        createdAt: yesterdayTs,
        updatedAt: now - 3600_000,
        updatedBy: deviceId,
        dueDate: today,
        importance: "normal",
        myDay: today,
        recurrence: { freq: isZh ? "cn-workdays" : "weekdays", interval: 1 },
        steps: [
          {
            id: "sr1",
            title: isZh ? "整理昨天的进度" : "Review yesterday’s progress",
            completed: true,
            order: 0,
            updatedAt: yesterdayTs,
          },
          {
            id: "sr2",
            title: isZh ? "列出今天的计划" : "List today’s priorities",
            completed: false,
            order: 1,
            updatedAt: yesterdayTs,
          },
        ],
        order: 3,
      },
      {
        id: "task_mcp",
        kind: "todo",
        listId: "list_shopping",
        title: isZh ? "下班路上取快递" : "Pick up a parcel after work",
        notes: isZh ? "小区门口的快递柜" : "Parcel locker by the gate",
        completed: false,
        createdAt: yesterdayTs,
        updatedAt: now - 1800_000,
        updatedBy: deviceId,
        dueDate: tomorrow,
        importance: "high",
        myDay: today,
        steps: [],
        order: 4,
      },
      {
        id: "task_book",
        kind: "todo",
        listId: "list_reading",
        title: isZh
          ? "阅读《Designing Data-Intensive Applications》第 5 章"
          : "Read Designing Data-Intensive Applications Ch. 5",
        completed: false,
        createdAt: yesterdayTs,
        updatedAt: now - 5400_000,
        updatedBy: deviceId,
        dueDate: in3Days,
        importance: "normal",
        myDay: today,
        steps: [],
        order: 5,
      },
      {
        id: "task_done",
        kind: "todo",
        listId: "list_product",
        title: isZh ? "下载离线地图" : "Download offline maps",
        completed: true,
        completedAt: now - 7200_000,
        createdAt: yesterdayTs,
        updatedAt: now - 7200_000,
        updatedBy: deviceId,
        importance: "normal",
        myDay: today,
        steps: [],
        order: 6,
      },
      {
        id: "task_overdue",
        kind: "todo",
        listId: "list_shopping",
        title: isZh ? "补充手冲咖啡豆与燕麦奶" : "Restock pour-over coffee beans & oat milk",
        completed: false,
        createdAt: yesterdayTs - 86400_000,
        updatedAt: yesterdayTs,
        updatedBy: deviceId,
        dueDate: yesterday,
        importance: "normal",
        steps: [],
        order: 7,
      },
      {
        id: "task_tomorrow",
        kind: "todo",
        listId: "list_product",
        title: isZh ? "整理明天「我的一天」优先事项" : "Plan priorities for Tomorrow's My Day",
        completed: false,
        createdAt: yesterdayTs,
        updatedAt: yesterdayTs,
        updatedBy: deviceId,
        dueDate: tomorrow,
        myDay: tomorrow,
        importance: "high",
        steps: [],
        order: 8,
      },
    ],
    shared: {
      profile: {
        value: { name: "MacroHard Todo", subtitle: isZh ? "在线交互演示" : "Interactive Web Demo" },
        updatedAt: now,
        updatedBy: deviceId,
      },
      mydayTheme: {
        value: { preset: "alpine" },
        updatedAt: now,
        updatedBy: deviceId,
      },
    },
    settings: {
      theme: "light",
      language: lang,
      confirmBeforeDelete: true,
      soundOnComplete: true,
      hapticsEnabled: true,
      addNewOnTop: true,
      starMovesToTop: true,
      weekStartsOn: 1,
      smartLists: { important: true, planned: true, calendar: true, all: true, completed: true },
      autoHideEmptySmartLists: false,
      showDueTodayInMyDay: false,
      myDayRolloverMode: "prompt",
      includeOverdueInMyDay: false,
      reminderEnabled: true,
      appBadgeMode: "myday",
      autoPurgeCompletedDays: 0,
      webdavUrl: isZh
        ? "https://dav.jianguoyun.com/dav/MacroHardTodo"
        : "https://dav.example.com/dav/MacroHardTodo",
      webdavUser: "alex@example.com",
      webdavEncrypt: false,
      sidebarWidth: 244,
    },
  };

  try {
    localStorage.setItem(LS_KEY, JSON.stringify(db));
    localStorage.setItem("mht-device-id", deviceId);
    localStorage.setItem(SEEDED_LANG_KEY, lang);
  } catch {}
})();
