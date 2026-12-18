import { describe, expect, it } from "vitest";
import {
  DEFAULT_LIST_ID,
  createTask,
  extractSearchSnippet,
  matchesQuery,
  normalizeQuery,
  pushRecentSearch,
  removeRecentSearch,
  searchTasksGrouped,
  splitHighlightSegments,
} from "@macrohard-todo/core";

describe("search", () => {
  it("normalizeQuery trims surrounding whitespace and lowercases ASCII", () => {
    expect(normalizeQuery("  Buy MILK  ")).toBe("buy milk");
    expect(normalizeQuery("   ")).toBe("");
    expect(normalizeQuery("\t周报\n")).toBe("周报");
  });

  it("empty or whitespace-only query matches every task", () => {
    const task = createTask("dev", { listId: DEFAULT_LIST_ID, title: "任意任务" });
    expect(matchesQuery(task, "")).toBe(true);
    expect(matchesQuery(task, "   \t ")).toBe(true);
  });

  it("matches across title, notes, tags, active steps, active attachments, and list name", () => {
    const task = createTask("dev", {
      listId: "list_work",
      title: "Prepare Q4 Roadmap",
      notes: "Sync with Design team about WebDAV",
      tags: ["Urgent", "Frontend"],
      steps: [
        {
          id: "s1",
          title: "Draft architecture doc",
          completed: false,
          order: 0,
          updatedAt: 1,
          updatedBy: "dev",
        },
        {
          id: "s2",
          title: "Obsolete secret keyword",
          completed: false,
          order: 1,
          updatedAt: 2,
          updatedBy: "dev",
          deletedAt: 2,
        },
      ],
      attachments: [
        {
          id: "a1",
          name: "budget-2026.pdf",
          size: 1024,
          mime: "application/pdf",
          relPath: "attachments/a1.pdf",
          updatedAt: 1,
        },
        {
          id: "a2",
          name: "removed-file.docx",
          size: 512,
          mime: "application/octet-stream",
          relPath: "attachments/a2.docx",
          updatedAt: 2,
          deletedAt: 2,
        },
      ],
    });

    expect(matchesQuery(task, "roadmap")).toBe(true);
    expect(matchesQuery(task, "q4 webdav urgent architecture")).toBe(true);
    expect(matchesQuery(task, "FRONTEND design")).toBe(true);
    expect(matchesQuery(task, "budget pdf")).toBe(true);
    expect(matchesQuery(task, "产品研发", { listName: "🚀 产品研发" })).toBe(true);
    expect(matchesQuery(task, "roadmap nonexistent")).toBe(false);
    expect(matchesQuery(task, "obsolete")).toBe(false);
    expect(matchesQuery(task, "removed-file")).toBe(false);
  });

  it("extractSearchSnippet returns null when title covers all tokens and returns context otherwise", () => {
    const task = createTask("dev", {
      listId: DEFAULT_LIST_ID,
      title: "季度复盘",
      notes: "这是一段非常长的备注内容，里面提到了关键的架构师评审会议纪要需要归档。",
      steps: [
        {
          id: "s1",
          title: "确认报销单据",
          completed: false,
          order: 0,
          updatedAt: 1,
          updatedBy: "dev",
        },
      ],
      tags: ["财务"],
    });

    expect(extractSearchSnippet(task, "季度 复盘")).toBeNull();
    expect(extractSearchSnippet(task, "报销")).toEqual({
      field: "step",
      text: "确认报销单据",
    });
    expect(extractSearchSnippet(task, "财务")).toEqual({
      field: "tag",
      text: "财务",
    });
    const noteSnippet = extractSearchSnippet(task, "架构师评审");
    expect(noteSnippet?.field).toBe("note");
    expect(noteSnippet?.text).toContain("架构师评审");
    expect(extractSearchSnippet(task, "生活", { listName: "日常生活" })).toEqual({
      field: "list",
      text: "日常生活",
    });
  });

  it("splitHighlightSegments handles multi-token, overlapping, and regex-special chars safely", () => {
    expect(splitHighlightSegments("C++ (2026) roadmap", "c++ (2026)")).toEqual([
      { text: "C++", match: true },
      { text: " ", match: false },
      { text: "(2026)", match: true },
      { text: " roadmap", match: false },
    ]);
    expect(splitHighlightSegments("abcdef", "abc bcd")).toEqual([
      { text: "abcd", match: true },
      { text: "ef", match: false },
    ]);
  });

  it("searchTasksGrouped groups, ranks by relevance, and respects filters", () => {
    const exact = createTask("dev", {
      listId: "l1",
      title: "周报",
      updatedAt: 10,
    });
    const noteHit = createTask("dev", {
      listId: "l1",
      title: "其他事项",
      notes: "记得交周报",
      importance: "high",
      updatedAt: 100,
    });
    const event = createTask("dev", {
      listId: "l2",
      title: "周报同步会",
      kind: "event",
      startDate: "2026-12-18",
      dueDate: "2026-12-18",
      isAllDay: true,
      updatedAt: 50,
    });
    const done = createTask("dev", {
      listId: "l1",
      title: "上周周报",
      completed: true,
      completedAt: 200,
      updatedAt: 200,
    });
    const overdue = createTask("dev", {
      listId: "l1",
      title: "逾期周报",
      dueDate: "2026-12-01",
      updatedAt: 5,
    });

    const all = [noteHit, done, event, exact, overdue];
    const listNames = new Map([
      ["l1", "任务"],
      ["l2", "会议"],
    ]);
    const res = searchTasksGrouped(all, "周报", {
      listNames,
      today: "2026-12-18",
    });

    expect(res.total).toBe(5);
    expect(res.events.map((h) => h.task.id)).toEqual([event.id]);
    expect(res.completed.map((h) => h.task.id)).toEqual([done.id]);
    expect(res.todos[0].task.id).toBe(exact.id);
    expect(res.todos[res.todos.length - 1].task.id).toBe(noteHit.id);
    expect(res.todos[res.todos.length - 1].snippet?.field).toBe("note");

    expect(
      searchTasksGrouped(all, "周报", { filter: "overdue", today: "2026-12-18" }).todos.map(
        (h) => h.task.id,
      ),
    ).toEqual([overdue.id]);
    expect(
      searchTasksGrouped(all, "周报", { filter: "important", today: "2026-12-18" }).todos.map(
        (h) => h.task.id,
      ),
    ).toEqual([noteHit.id]);
    expect(
      searchTasksGrouped(all, "周报", { filter: "completed", today: "2026-12-18" }).total,
    ).toBe(1);
    expect(
      searchTasksGrouped(all, "会议", { listNames, filter: "event", today: "2026-12-18" }).total,
    ).toBe(1);
  });

  it("matches Chinese full pinyin, initials, and highlights matched characters", () => {
    const task = createTask("dev", {
      listId: "l1",
      title: "杭州架构师峰会",
      notes: "准备产品需求评审资料",
    });

    expect(matchesQuery(task, "hz")).toBe(true);
    expect(matchesQuery(task, "hangzhou")).toBe(true);
    expect(matchesQuery(task, "hzjgs")).toBe(true);
    expect(matchesQuery(task, "hz fh")).toBe(true);
    expect(matchesQuery(task, "hz xqps")).toBe(true);
    expect(matchesQuery(task, "bj")).toBe(false);
    expect(matchesQuery(task, "cpyf", { listName: "🚀 产品研发" })).toBe(true);

    expect(splitHighlightSegments("杭州架构师峰会", "hz")).toEqual([
      { text: "杭州", match: true },
      { text: "架构师峰会", match: false },
    ]);
    expect(splitHighlightSegments("杭州架构师峰会", "hz fh")).toEqual([
      { text: "杭州", match: true },
      { text: "架构师", match: false },
      { text: "峰会", match: true },
    ]);
    expect(extractSearchSnippet(task, "hz")).toBeNull();
    expect(extractSearchSnippet(task, "xqps")).toEqual({
      field: "note",
      text: "准备产品需求评审资料",
    });
  });

  it("manages recent searches with dedupe, cap, and removal", () => {
    let h: string[] = [];
    h = pushRecentSearch(h, "  周报 ", 3);
    h = pushRecentSearch(h, "Roadmap", 3);
    h = pushRecentSearch(h, "预算", 3);
    h = pushRecentSearch(h, "roadmap", 3);
    expect(h).toEqual(["roadmap", "预算", "周报"]);
    h = pushRecentSearch(h, "测试", 3);
    expect(h).toEqual(["测试", "roadmap", "预算"]);
    h = removeRecentSearch(h, "ROADMAP");
    expect(h).toEqual(["测试", "预算"]);
  });
});
