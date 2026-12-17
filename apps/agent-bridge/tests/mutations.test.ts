import { DEFAULT_LIST_ID, addDaysISO, todayISO, type DB } from "@macrohard-todo/core";
import { describe, expect, it } from "vitest";
import {
  addStep,
  completeTask,
  createGroup,
  createList,
  createTask,
  deleteStep,
  deleteTask,
  getTask,
  listGroups,
  listLists,
  listTasks,
  moveTask,
  setMyDay,
  toggleStep,
  updateStep,
  updateTask,
  type CreateTaskInput,
  type TaskPatch,
} from "../src/mutations";
import {
  AGENT_ID,
  WORK_LIST_ID,
  expectCode,
  expectPreserved,
  seedDb,
} from "./helpers";

function taskIn(db: DB, id: string) {
  const task = db.tasks.find((candidate) => candidate.id === id);
  if (!task) throw new Error(`task ${id} missing`);
  return task;
}

describe("read operations", () => {
  it("lists active lists and groups", () => {
    const db = seedDb();
    const lists = listLists(db);
    expect(lists.result.map((list) => list.id)).toEqual([DEFAULT_LIST_ID, WORK_LIST_ID]);
    expect(lists.summary.action).toBe("list.lists");

    const groups = listGroups(db);
    expect(groups.result).toEqual([]);
    expect(groups.summary.action).toBe("list.groups");
  });

  it("filters tasks by mode, list and search text", () => {
    const db = seedDb();
    const today = todayISO();
    const alpha = createTask(
      db,
      { listId: DEFAULT_LIST_ID, title: "Alpha report", dueDate: today, myDay: true },
      AGENT_ID,
    );
    const beta = createTask(
      alpha.db,
      { listId: DEFAULT_LIST_ID, title: "Beta", dueDate: "2000-01-01" },
      AGENT_ID,
    );

    expect(listTasks(beta.db, { filter: "today" }).result.map((task) => task.id)).toEqual([
      alpha.result.id,
    ]);
    expect(listTasks(beta.db, { filter: "overdue" }).result.map((task) => task.id)).toEqual([
      beta.result.id,
    ]);
    expect(
      listTasks(beta.db, { filter: "myDay" }).result.map((task) => task.id),
    ).toContain(alpha.result.id);
    expect(listTasks(beta.db, { search: "alpha" }).result.map((task) => task.id)).toEqual([
      alpha.result.id,
    ]);
    expect(listTasks(beta.db, { listId: WORK_LIST_ID }).result).toEqual([]);
  });

  it("returns a single task or NOT_FOUND", () => {
    const db = seedDb();
    const created = createTask(db, { listId: DEFAULT_LIST_ID, title: "Read me" }, AGENT_ID);
    expect(getTask(created.db, created.result.id).result.title).toBe("Read me");
    expectCode(() => getTask(created.db, "task_missing"), "NOT_FOUND");
  });
});

describe("task mutations", () => {
  it("creates a task with app-compatible ordering (newest on top)", () => {
    const db = seedDb();
    const first = createTask(db, { listId: DEFAULT_LIST_ID, title: "  First  " }, AGENT_ID);
    expect(first.result.title).toBe("First");
    expect(first.result.listId).toBe(DEFAULT_LIST_ID);
    expect(first.result.updatedBy).toBe(AGENT_ID);
    expect(first.result.completed).toBe(false);
    expect(first.result.importance).toBe("normal");
    expect(first.result.myDay).toBeNull();
    expect(first.result.order).toBe(0);

    const second = createTask(first.db, { listId: DEFAULT_LIST_ID, title: "Second" }, AGENT_ID);
    expect(second.result.order).toBe(-1);

    const third = createTask(second.db, { listId: DEFAULT_LIST_ID, title: "Third" }, AGENT_ID);
    expect(third.result.order).toBe(-2);
    expectPreserved(db, third.db);
  });

  it("appends tasks when addTasksOnTop is disabled", () => {
    const db = seedDb();
    const base: DB = { ...db, settings: { ...db.settings, addTasksOnTop: false } };
    const first = createTask(base, { listId: DEFAULT_LIST_ID, title: "First" }, AGENT_ID);
    const second = createTask(first.db, { listId: DEFAULT_LIST_ID, title: "Second" }, AGENT_ID);
    expect(first.result.order).toBe(0);
    expect(second.result.order).toBe(1);
  });

  it("supports due date, time, importance, my day, notes and initial steps", () => {
    const db = seedDb();
    const created = createTask(
      db,
      {
        listId: DEFAULT_LIST_ID,
        title: "Plan",
        notes: "keep it short",
        dueDate: "2026-12-25",
        dueTime: "09:30",
        importance: "high",
        myDay: true,
        steps: ["draft", { title: "review", completed: true }],
      },
      AGENT_ID,
    );
    expect(created.result.dueDate).toBe("2026-12-25");
    expect(created.result.dueTime).toBe("09:30");
    expect(created.result.importance).toBe("high");
    expect(created.result.myDay).toBe(todayISO());
    expect(created.result.notes).toBe("keep it short");
    expect(created.result.steps.map((step) => step.title)).toEqual(["draft", "review"]);
    expect(created.result.steps[1]?.completed).toBe(true);
    expect(created.result.steps.every((step) => step.updatedBy === AGENT_ID)).toBe(true);
  });

  it("rejects invalid create input", () => {
    const db = seedDb();
    expectCode(
      () => createTask(db, { listId: "list_missing", title: "x" }, AGENT_ID),
      "NOT_FOUND",
    );
    expectCode(() => createTask(db, { listId: DEFAULT_LIST_ID, title: "   " }, AGENT_ID), "INVALID_INPUT");
    expectCode(
      () =>
        createTask(
          db,
          { listId: DEFAULT_LIST_ID, title: "x", dueDate: "2026-02-30" },
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );
    expectCode(
      () =>
        createTask(
          db,
          { listId: DEFAULT_LIST_ID, title: "x", dueTime: "25:00" },
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );
  });

  it("rejects malformed runtime input with INVALID_INPUT", () => {
    const db = seedDb();
    const created = createTask(db, { listId: DEFAULT_LIST_ID, title: "A" }, AGENT_ID);

    const nullStep = {
      listId: DEFAULT_LIST_ID,
      title: "x",
      steps: [null],
    } as unknown as CreateTaskInput;
    expectCode(() => createTask(db, nullStep, AGENT_ID), "INVALID_INPUT");

    const nonArraySteps = {
      listId: DEFAULT_LIST_ID,
      title: "x",
      steps: "draft",
    } as unknown as CreateTaskInput;
    expectCode(() => createTask(db, nonArraySteps, AGENT_ID), "INVALID_INPUT");

    expectCode(
      () => updateTask(created.db, created.result.id, null as unknown as TaskPatch, AGENT_ID),
      "INVALID_INPUT",
    );
  });

  it("updates mutable fields with monotonic timestamps", () => {
    const db = seedDb();
    const created = createTask(db, { listId: DEFAULT_LIST_ID, title: "A" }, AGENT_ID);

    const first = updateTask(
      created.db,
      created.result.id,
      { title: "B", importance: "high" },
      AGENT_ID,
    );
    expect(first.result.title).toBe("B");
    expect(first.result.importance).toBe("high");
    expect(first.result.updatedAt).toBeGreaterThan(created.result.updatedAt);

    const second = updateTask(first.db, created.result.id, { notes: "hi" }, AGENT_ID);
    expect(second.result.updatedAt).toBeGreaterThan(first.result.updatedAt);
    expect(second.result.updatedBy).toBe(AGENT_ID);
    expectPreserved(db, second.db);
  });

  it("rejects unknown ids and unknown fields", () => {
    const db = seedDb();
    const created = createTask(db, { listId: DEFAULT_LIST_ID, title: "A" }, AGENT_ID);
    expectCode(() => updateTask(created.db, "task_missing", { title: "x" }, AGENT_ID), "NOT_FOUND");

    const patch = { listId: WORK_LIST_ID } as unknown as TaskPatch;
    expectCode(
      () => updateTask(created.db, created.result.id, patch, AGENT_ID),
      "INVALID_INPUT",
    );
  });

  it("completes and uncompletes a task", () => {
    const db = seedDb();
    const created = createTask(db, { listId: DEFAULT_LIST_ID, title: "A" }, AGENT_ID);

    const done = completeTask(created.db, created.result.id, true, AGENT_ID);
    expect(done.result.completed).toBe(true);
    expect(done.result.completedAt).toBeTypeOf("number");
    expect(listTasks(done.db, { filter: "completed" }).result).toHaveLength(1);
    expect(listTasks(done.db, { filter: "all" }).result).toHaveLength(0);

    const undone = completeTask(done.db, created.result.id, false, AGENT_ID);
    expect(undone.result.completed).toBe(false);
    expect(undone.result.completedAt).toBeUndefined();
    expect(done.result.updatedBy).toBe(AGENT_ID);
    expectPreserved(db, done.db);
    expectPreserved(db, undone.db);
  });

  it("creates the next occurrence when completing a recurring task", () => {
    const db = seedDb();
    const created = createTask(
      db,
      {
        listId: DEFAULT_LIST_ID,
        title: "daily",
        dueDate: "2026-12-01",
        steps: ["one"],
        myDay: true,
      },
      AGENT_ID,
    );
    const withRule: DB = {
      ...created.db,
      tasks: created.db.tasks.map((task) =>
        task.id === created.result.id
          ? { ...task, recurrence: { freq: "daily", interval: 1, occurrenceIndex: 1 } }
          : task,
      ),
    };

    const done = completeTask(withRule, created.result.id, true, AGENT_ID);
    expect(done.summary.taskIds).toHaveLength(2);
    const nextId = done.summary.taskIds.find((id) => id !== created.result.id);
    const next = nextId ? taskIn(done.db, nextId) : undefined;
    expect(next).toBeDefined();
    expect(next?.completed).toBe(false);
    expect(next?.dueDate).toBe("2026-12-02");
    expect(next?.myDay).toBeNull();
    expect(next?.occurrenceKey).toBe(`${created.result.id}:2026-12-02`);
    expect(next?.steps).toHaveLength(1);
    expect(next?.steps[0]?.id).not.toBe(created.result.steps[0]?.id);
    expect(next?.updatedBy).toBe(AGENT_ID);
    expect(next?.updatedAt).toBeGreaterThanOrEqual(created.result.updatedAt);
    expectPreserved(db, done.db);

    // Completing again must not spawn a duplicate of the same occurrence.
    const again = completeTask(done.db, created.result.id, true, AGENT_ID);
    expect(again.summary.taskIds).toHaveLength(1);
    expect(again.db.tasks).toHaveLength(done.db.tasks.length);

    const undone = completeTask(done.db, created.result.id, false, AGENT_ID);
    expect(undone.db.tasks).toHaveLength(done.db.tasks.length);
  });

  it("shifts the reminder onto the next recurring occurrence", () => {
    const db = seedDb();
    const reminder = new Date(2026, 11, 1, 9, 0, 0, 0);
    const created = createTask(
      db,
      {
        listId: DEFAULT_LIST_ID,
        title: "daily reminder",
        dueDate: "2026-12-01",
        reminderAt: reminder.getTime(),
      },
      AGENT_ID,
    );
    expect(created.result.reminderAt).toBe(reminder.getTime());

    const withRule: DB = {
      ...created.db,
      tasks: created.db.tasks.map((task) =>
        task.id === created.result.id
          ? { ...task, recurrence: { freq: "daily", interval: 1, occurrenceIndex: 1 } }
          : task,
      ),
    };

    const done = completeTask(withRule, created.result.id, true, AGENT_ID);
    const nextId = done.summary.taskIds.find((id) => id !== created.result.id);
    const next = nextId ? taskIn(done.db, nextId) : undefined;

    expect(next?.dueDate).toBe("2026-12-02");
    // The reminder keeps its offset from the due date: 09:00 on the next day.
    expect(next?.reminderAt).toBe(new Date(2026, 11, 2, 9, 0, 0, 0).getTime());
    expectPreserved(db, done.db);
  });

  it("deletes with a tombstone and excludes the task from active queries", () => {
    const db = seedDb();
    const created = createTask(db, { listId: DEFAULT_LIST_ID, title: "A" }, AGENT_ID);

    const deleted = deleteTask(created.db, created.result.id, AGENT_ID);
    expect(deleted.result.deletedAt).toBeTypeOf("number");
    expect(deleted.db.tasks).toHaveLength(1);
    expect(taskIn(deleted.db, created.result.id).deletedAt).toBeTypeOf("number");
    expect(listTasks(deleted.db).result).toHaveLength(0);
    expectCode(() => getTask(deleted.db, created.result.id), "NOT_FOUND");
    expectPreserved(db, deleted.db);
  });

  it("sets and clears my day", () => {
    const db = seedDb();
    const created = createTask(db, { listId: DEFAULT_LIST_ID, title: "A" }, AGENT_ID);

    const set = setMyDay(created.db, created.result.id, "2026-12-01", AGENT_ID);
    expect(set.result.myDay).toBe("2026-12-01");

    const cleared = setMyDay(set.db, created.result.id, null, AGENT_ID);
    expect(cleared.result.myDay).toBeNull();
    expect(cleared.result.updatedBy).toBe(AGENT_ID);
    expectPreserved(db, set.db);
    expectPreserved(db, cleared.db);
    expectCode(
      () => setMyDay(created.db, created.result.id, "01-12-2026", AGENT_ID),
      "INVALID_INPUT",
    );
  });

  it("moves a task to another list", () => {
    const db = seedDb();
    const created = createTask(db, { listId: DEFAULT_LIST_ID, title: "A" }, AGENT_ID);

    const moved = moveTask(created.db, created.result.id, WORK_LIST_ID, AGENT_ID);
    expect(moved.result.listId).toBe(WORK_LIST_ID);
    expect(moved.result.order).toBe(0);
    expect(moved.result.updatedBy).toBe(AGENT_ID);
    expect(listTasks(moved.db, { listId: WORK_LIST_ID }).result).toHaveLength(1);
    expect(listTasks(moved.db, { listId: DEFAULT_LIST_ID }).result).toHaveLength(0);
    expectPreserved(db, moved.db);

    expectCode(
      () => moveTask(created.db, created.result.id, "list_missing", AGENT_ID),
      "NOT_FOUND",
    );
  });

  it("creates, updates and lists span tasks preserving settings and active-day filtering", () => {
    const db = seedDb();
    const today = todayISO();
    const created = createTask(
      db,
      {
        listId: DEFAULT_LIST_ID,
        title: "Beijing trip",
        startDate: today,
        dueDate: addDaysISO(today, 2),
        isAllDay: true,
        reminders: [{ kind: "dayOffset", days: 0, time: "09:00" }],
      },
      AGENT_ID,
    );
    expect(created.result.startDate).toBe(today);
    expect(created.result.dueDate).toBe(addDaysISO(today, 2));
    expect(created.result.isAllDay).toBe(true);
    expect(created.result.reminders).toEqual([
      { kind: "dayOffset", days: 0, time: "09:00" },
    ]);
    expect(typeof created.result.reminderAt).toBe("number");
    expect(listTasks(created.db, { filter: "today" }).result.map((t) => t.id)).toContain(
      created.result.id,
    );
    expect(listTasks(created.db, { filter: "overdue" }).result.map((t) => t.id)).not.toContain(
      created.result.id,
    );
    expectPreserved(db, created.db);

    const updated = updateTask(
      created.db,
      created.result.id,
      { dueTime: "15:00", isAllDay: false },
      AGENT_ID,
    );
    expect(updated.result.startDate).toBe(today);
    expect(updated.result.dueTime).toBe("15:00");
    expect(updated.result.isAllDay).toBe(false);
    expectPreserved(db, updated.db);
  });
});

describe("list and group creation", () => {
  it("creates a list with the next order and agent attribution", () => {
    const db = seedDb();
    const created = createList(db, { name: "  Personal  " }, AGENT_ID);

    expect(created.result.name).toBe("Personal");
    expect(created.result.order).toBe(2);
    expect(created.result.id).toMatch(/^list_/);
    expect(created.result.updatedBy).toBe(AGENT_ID);
    expect(created.result.createdAt).toBe(created.result.updatedAt);
    expect(created.summary.action).toBe("list.create");
    expect(listLists(created.db).result.map((list) => list.name)).toEqual([
      "任务",
      "Work",
      "Personal",
    ]);
    expectPreserved(db, created.db);
  });

  it("creates a list inside an active group", () => {
    const db = seedDb();
    const group = createGroup(db, { name: "Home" }, AGENT_ID);
    expect(group.result.name).toBe("Home");
    expect(group.result.order).toBe(0);
    expect(group.result.updatedBy).toBe(AGENT_ID);
    expect(group.summary.action).toBe("group.create");

    const list = createList(group.db, { name: "Chores", groupId: group.result.id }, AGENT_ID);
    expect(list.result.groupId).toBe(group.result.id);
    expect(listGroups(list.db).result.map((entry) => entry.id)).toEqual([group.result.id]);
    expectPreserved(db, list.db);
  });

  it("rejects duplicates case-insensitively with the existing id", () => {
    const db = seedDb();
    const error = expectCode(() => createList(db, { name: " work " }, AGENT_ID), "INVALID_INPUT");
    expect(error.message).toContain(WORK_LIST_ID);

    const group = createGroup(db, { name: "Home" }, AGENT_ID);
    const groupError = expectCode(
      () => createGroup(group.db, { name: "HOME" }, AGENT_ID),
      "INVALID_INPUT",
    );
    expect(groupError.message).toContain(group.result.id);
  });

  it("rejects empty, too-long and unknown-group input", () => {
    const db = seedDb();
    expectCode(() => createList(db, { name: "   " }, AGENT_ID), "INVALID_INPUT");
    expectCode(() => createGroup(db, { name: "" }, AGENT_ID), "INVALID_INPUT");
    expectCode(
      () => createList(db, { name: "x".repeat(101) }, AGENT_ID),
      "INVALID_INPUT",
    );
    expectCode(
      () => createGroup(db, { name: "y".repeat(101) }, AGENT_ID),
      "INVALID_INPUT",
    );
    expectCode(
      () => createList(db, { name: "Projects", groupId: "group_missing" }, AGENT_ID),
      "NOT_FOUND",
    );
    expectCode(
      () => createList(db, { name: "Projects", groupId: "  " }, AGENT_ID),
      "INVALID_INPUT",
    );
  });

  it("does not count tombstoned entities as duplicates and ignores their order", () => {
    const db = seedDb();
    const tombstoned: DB = {
      ...db,
      lists: db.lists.map((list) =>
        list.id === WORK_LIST_ID ? { ...list, order: 99, deletedAt: 1 } : list,
      ),
    };
    const created = createList(tombstoned, { name: "Work" }, AGENT_ID);
    expect(created.result.name).toBe("Work");
    expect(created.result.order).toBe(1);
    expect(created.db.lists).toHaveLength(3);
  });
});

describe("step mutations", () => {
  it("adds, updates, toggles and tombstones a step while touching the parent task", () => {
    const db = seedDb();
    const created = createTask(db, { listId: DEFAULT_LIST_ID, title: "A" }, AGENT_ID);
    const taskId = created.result.id;

    const added = addStep(created.db, taskId, " step 1 ", AGENT_ID);
    expect(added.result.title).toBe("step 1");
    expect(added.result.completed).toBe(false);
    expect(added.result.updatedBy).toBe(AGENT_ID);
    expect(taskIn(added.db, taskId).updatedAt).toBeGreaterThan(created.result.updatedAt);

    const updated = updateStep(
      added.db,
      taskId,
      added.result.id,
      { title: "renamed", completed: true },
      AGENT_ID,
    );
    expect(updated.result.title).toBe("renamed");
    expect(updated.result.completed).toBe(true);
    expect(updated.result.updatedAt).toBeGreaterThan(added.result.updatedAt);

    const toggled = toggleStep(updated.db, taskId, added.result.id, AGENT_ID);
    expect(toggled.result.completed).toBe(false);

    const removed = deleteStep(toggled.db, taskId, added.result.id, AGENT_ID);
    expect(removed.result.deletedAt).toBeTypeOf("number");
    expect(taskIn(removed.db, taskId).steps).toHaveLength(1);
    expect(taskIn(removed.db, taskId).updatedAt).toBeGreaterThan(
      taskIn(toggled.db, taskId).updatedAt,
    );

    expectCode(
      () => addStep(created.db, taskId, "   ", AGENT_ID),
      "INVALID_INPUT",
    );
    expectCode(
      () => updateStep(created.db, taskId, "step_missing", { title: "x" }, AGENT_ID),
      "NOT_FOUND",
    );
    expectPreserved(db, removed.db);
  });
});

describe("event semantics", () => {
  it("creates events, derives kind from startDate, and rejects invalid ranges", () => {
    const db = seedDb();
    const created = createTask(
      db,
      {
        listId: DEFAULT_LIST_ID,
        title: "会议",
        kind: "event",
        dueDate: "2026-12-09",
      },
      AGENT_ID,
    );
    expect(created.result.kind).toBe("event");
    expect(created.result.startDate).toBe("2026-12-09");

    const completed = completeTask(created.db, created.result.id, true, AGENT_ID);
    expect(completed.result.completed).toBe(false);

    const derived = createTask(
      db,
      { listId: DEFAULT_LIST_ID, title: "出差", startDate: "2026-12-09" },
      AGENT_ID,
    );
    expect(derived.result.kind).toBe("event");

    expectCode(
      () =>
        createTask(
          db,
          {
            listId: DEFAULT_LIST_ID,
            title: "x",
            kind: "todo",
            startDate: "2026-12-09",
          },
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );
    expectCode(
      () =>
        createTask(
          db,
          { listId: DEFAULT_LIST_ID, title: "y", kind: "event" },
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );

    const todo = createTask(
      db,
      { listId: DEFAULT_LIST_ID, title: "买菜", dueDate: "2026-12-09" },
      AGENT_ID,
    );
    expect(todo.result.kind).toBe("todo");
    expectCode(
      () =>
        updateTask(todo.db, todo.result.id, { startDate: "2026-12-09" }, AGENT_ID),
      "INVALID_INPUT",
    );
    expectCode(
      () => updateTask(created.db, created.result.id, { startDate: null }, AGENT_ID),
      "INVALID_INPUT",
    );
  });
});

describe("task field parity (tags, recurrence, timeblock, reminders)", () => {
  it("normalizes tags on create and replaces or clears them on update", () => {
    const db = seedDb();
    const created = createTask(
      db,
      {
        listId: DEFAULT_LIST_ID,
        title: "Tagged",
        tags: ["  Work  ", "", "Urgent", "Work"],
      },
      AGENT_ID,
    );
    expect(created.result.tags).toEqual(["Work", "Urgent"]);
    expectPreserved(db, created.db);

    const replaced = updateTask(
      created.db,
      created.result.id,
      { tags: [" Home ", "home"] },
      AGENT_ID,
    );
    expect(replaced.result.tags).toEqual(["Home", "home"]);

    const clearedByNull = updateTask(
      replaced.db,
      created.result.id,
      { tags: null },
      AGENT_ID,
    );
    expect(clearedByNull.result.tags).toBeUndefined();

    const emptyOnCreate = createTask(
      db,
      { listId: DEFAULT_LIST_ID, title: "No tags", tags: ["   ", ""] },
      AGENT_ID,
    );
    expect(emptyOnCreate.result.tags).toBeUndefined();

    const clearedByEmpty = updateTask(
      created.db,
      created.result.id,
      { tags: [] },
      AGENT_ID,
    );
    expect(clearedByEmpty.result.tags).toBeUndefined();

    expectCode(
      () =>
        createTask(
          db,
          {
            listId: DEFAULT_LIST_ID,
            title: "Bad tags",
            tags: "work" as unknown as string[],
          },
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );
    expectCode(
      () =>
        createTask(
          db,
          {
            listId: DEFAULT_LIST_ID,
            title: "Bad tags",
            tags: [1 as unknown as string],
          },
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );
  });

  it("validates recurrence rules and anchors missing due dates to today", () => {
    const db = seedDb();
    const fullRule = {
      freq: "weekly" as const,
      interval: 2,
      byWeekday: [1, 3, 5],
      endDate: "2026-12-31",
      basis: "completion" as const,
      totalOccurrences: 10,
      anchorDay: 15,
      anchorMonth: 11,
      occurrenceIndex: 2,
    };
    const created = createTask(
      db,
      {
        listId: DEFAULT_LIST_ID,
        title: "Recurring",
        dueDate: "2026-12-01",
        recurrence: fullRule,
      },
      AGENT_ID,
    );
    expect(created.result.recurrence).toEqual(fullRule);
    expect(created.result.dueDate).toBe("2026-12-01");
    expectPreserved(db, created.db);

    const anchored = createTask(
      db,
      {
        listId: DEFAULT_LIST_ID,
        title: "No due",
        recurrence: { freq: "daily", interval: 1 },
      },
      AGENT_ID,
    );
    expect(anchored.result.dueDate).toBe(todayISO());
    expect(anchored.result.recurrence).toEqual({
      freq: "daily",
      interval: 1,
      occurrenceIndex: 1,
    });

    const updated = updateTask(
      created.db,
      created.result.id,
      { recurrence: { freq: "monthly", interval: 1 } },
      AGENT_ID,
    );
    expect(updated.result.recurrence).toEqual({
      freq: "monthly",
      interval: 1,
      occurrenceIndex: 1,
    });
    expect(updated.result.dueDate).toBe("2026-12-01");

    const anchoredOnUpdate = updateTask(
      updateTask(anchored.db, anchored.result.id, { dueDate: null }, AGENT_ID).db,
      anchored.result.id,
      { recurrence: { freq: "cn_workday", interval: 1 } },
      AGENT_ID,
    );
    expect(anchoredOnUpdate.result.dueDate).toBe(todayISO());
    expect(anchoredOnUpdate.result.recurrence?.freq).toBe("cn_workday");

    const cleared = updateTask(
      created.db,
      created.result.id,
      { recurrence: null },
      AGENT_ID,
    );
    expect(cleared.result.recurrence).toBeUndefined();

    const invalidRules: unknown[] = [
      { freq: "hourly", interval: 1 },
      { freq: "daily", interval: 0 },
      { freq: "daily", interval: 1.5 },
      { freq: "daily" },
      { freq: "weekly", interval: 1, byWeekday: [7] },
      { freq: "weekly", interval: 1, byWeekday: ["1"] },
      { freq: "daily", interval: 1, endDate: "2026-02-30" },
      { freq: "daily", interval: 1, basis: "later" },
      { freq: "daily", interval: 1, totalOccurrences: 0 },
      { freq: "daily", interval: 1, anchorDay: 32 },
      { freq: "daily", interval: 1, anchorMonth: 12 },
      { freq: "daily", interval: 1, occurrenceIndex: 0 },
      { freq: "daily", interval: 1, extra: true },
      "daily",
      null,
    ];
    for (const rule of invalidRules) {
      expectCode(
        () =>
          createTask(
            db,
            {
              listId: DEFAULT_LIST_ID,
              title: "Bad rule",
              dueDate: "2026-12-01",
              recurrence: rule as CreateTaskInput["recurrence"],
            },
            AGENT_ID,
          ),
        "INVALID_INPUT",
      );
    }

    expectCode(
      () =>
        updateTask(
          created.db,
          created.result.id,
          { kind: "event" } as unknown as TaskPatch,
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );
  });

  it("rejects recurrence and timeblock on events but keeps kind immutable", () => {
    const db = seedDb();
    const event = createTask(
      db,
      {
        listId: DEFAULT_LIST_ID,
        title: "Meeting",
        kind: "event",
        startDate: "2026-12-10",
        startTime: "09:00",
        dueTime: "10:00",
      },
      AGENT_ID,
    );
    expect(event.result.kind).toBe("event");

    expectCode(
      () =>
        createTask(
          db,
          {
            listId: DEFAULT_LIST_ID,
            title: "Bad event",
            kind: "event",
            startDate: "2026-12-10",
            recurrence: { freq: "daily", interval: 1 },
          },
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );
    expectCode(
      () =>
        createTask(
          db,
          {
            listId: DEFAULT_LIST_ID,
            title: "Bad event",
            kind: "event",
            startDate: "2026-12-10",
            timeblock: {
              date: "2026-12-10",
              startTime: "09:00",
              endTime: "10:00",
            },
          },
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );
    expectCode(
      () =>
        updateTask(
          event.db,
          event.result.id,
          { recurrence: { freq: "daily", interval: 1 } },
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );
    expectCode(
      () =>
        updateTask(
          event.db,
          event.result.id,
          { recurrence: null },
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );
    expectCode(
      () =>
        updateTask(
          event.db,
          event.result.id,
          {
            timeblock: {
              date: "2026-12-10",
              startTime: "09:00",
              endTime: "10:00",
            },
          },
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );
    expectCode(
      () => updateTask(event.db, event.result.id, { timeblock: null }, AGENT_ID),
      "INVALID_INPUT",
    );
  });

  it("validates, replaces and clears todo timeblocks", () => {
    const db = seedDb();
    const timeblock = {
      date: "2026-12-18",
      startTime: "09:00",
      endTime: "11:00",
    };
    const created = createTask(
      db,
      { listId: DEFAULT_LIST_ID, title: "Deep work", timeblock },
      AGENT_ID,
    );
    expect(created.result.timeblock).toEqual(timeblock);
    expectPreserved(db, created.db);

    const replaced = updateTask(
      created.db,
      created.result.id,
      {
        timeblock: {
          date: "2026-12-19",
          startTime: "14:00",
          endTime: "15:30",
        },
      },
      AGENT_ID,
    );
    expect(replaced.result.timeblock).toEqual({
      date: "2026-12-19",
      startTime: "14:00",
      endTime: "15:30",
    });

    const cleared = updateTask(
      replaced.db,
      created.result.id,
      { timeblock: null },
      AGENT_ID,
    );
    expect(cleared.result.timeblock).toBeUndefined();

    const invalidTimeblocks: unknown[] = [
      { date: "2026-02-30", startTime: "09:00", endTime: "10:00" },
      { date: "2026-12-18", startTime: "9:00", endTime: "10:00" },
      { date: "2026-12-18", startTime: "10:00", endTime: "10:00" },
      { date: "2026-12-18", startTime: "11:00", endTime: "10:00" },
      { date: "2026-12-18", startTime: "09:00" },
    ];
    for (const bad of invalidTimeblocks) {
      expectCode(
        () =>
          createTask(
            db,
            {
              listId: DEFAULT_LIST_ID,
              title: "Bad block",
              timeblock: bad as CreateTaskInput["timeblock"],
            },
            AGENT_ID,
          ),
        "INVALID_INPUT",
      );
      expectCode(
        () =>
          updateTask(
            created.db,
            created.result.id,
            { timeblock: bad as TaskPatch["timeblock"] },
            AGENT_ID,
          ),
        "INVALID_INPUT",
      );
    }
  });

  it("supports multi-reminder arrays and clears reminderAt with the rules", () => {
    const db = seedDb();
    const reminders = [
      { kind: "dayOffset" as const, days: -1, time: "09:00" },
      { kind: "dayOffset" as const, days: 0, time: "09:00" },
    ];
    const created = createTask(
      db,
      {
        listId: DEFAULT_LIST_ID,
        title: "Trip",
        dueDate: "2026-12-20",
        isAllDay: true,
        reminders,
      },
      AGENT_ID,
    );
    expect(created.result.reminders).toEqual(reminders);
    expect(typeof created.result.reminderAt).toBe("number");

    const clearedNull = updateTask(
      created.db,
      created.result.id,
      { reminders: null },
      AGENT_ID,
    );
    expect(clearedNull.result.reminders).toBeUndefined();
    expect(clearedNull.result.reminderAt).toBeUndefined();

    const clearedEmpty = updateTask(
      created.db,
      created.result.id,
      { reminders: [] },
      AGENT_ID,
    );
    expect(clearedEmpty.result.reminders).toBeUndefined();
    expect(clearedEmpty.result.reminderAt).toBeUndefined();

    expectCode(
      () =>
        createTask(
          db,
          {
            listId: DEFAULT_LIST_ID,
            title: "Bad reminders",
            reminders: [{ kind: "offset", minutes: "15" }] as unknown as NonNullable<
              CreateTaskInput["reminders"]
            >,
          },
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );
    expectCode(
      () =>
        updateTask(
          created.db,
          created.result.id,
          {
            reminders: [{ kind: "nope" }] as unknown as NonNullable<
              TaskPatch["reminders"]
            >,
          },
          AGENT_ID,
        ),
      "INVALID_INPUT",
    );
  });

  it("filters tasks by kind and case-insensitive tag", () => {
    const db = seedDb();
    const today = todayISO();
    const todo = createTask(
      db,
      {
        listId: DEFAULT_LIST_ID,
        title: "Todo",
        dueDate: today,
        tags: ["Work", "Urgent"],
      },
      AGENT_ID,
    );
    const event = createTask(
      todo.db,
      {
        listId: DEFAULT_LIST_ID,
        title: "Event",
        kind: "event",
        startDate: today,
        tags: ["work"],
      },
      AGENT_ID,
    );

    expect(
      listTasks(event.db, { kind: "todo" }).result.map((task) => task.id),
    ).toEqual([todo.result.id]);
    expect(
      listTasks(event.db, { kind: "event" }).result.map((task) => task.id),
    ).toEqual([event.result.id]);
    expect(
      listTasks(event.db, { tag: "  WORK " }).result.map((task) => task.id),
    ).toEqual([event.result.id, todo.result.id]);
    expect(
      listTasks(event.db, { kind: "todo", tag: "urgent" }).result.map((task) => task.id),
    ).toEqual([todo.result.id]);
    expect(listTasks(event.db, { tag: "missing" }).result).toEqual([]);
    expectCode(
      () => listTasks(event.db, { kind: "other" as unknown as "todo" }),
      "INVALID_INPUT",
    );
  });

  it("clears notes with null or an empty string", () => {
    const db = seedDb();
    const created = createTask(
      db,
      { listId: DEFAULT_LIST_ID, title: "Notes", notes: "keep it" },
      AGENT_ID,
    );
    const clearedEmpty = updateTask(
      created.db,
      created.result.id,
      { notes: "" },
      AGENT_ID,
    );
    expect(clearedEmpty.result.notes).toBeUndefined();

    const withNotes = updateTask(
      clearedEmpty.db,
      created.result.id,
      { notes: "again" },
      AGENT_ID,
    );
    const clearedNull = updateTask(
      withNotes.db,
      created.result.id,
      { notes: null },
      AGENT_ID,
    );
    expect(clearedNull.result.notes).toBeUndefined();
  });
});
