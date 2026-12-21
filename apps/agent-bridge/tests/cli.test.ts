import {
  DEFAULT_LIST_ID,
  addDaysISO,
  todayISO,
  type DB,
  type SyncTransport,
  type Task,
} from "@macrohard-todo/core";
import { describe, expect, it } from "vitest";
import { HELP_TEXT, runCli } from "../src/cli";
import { BridgeError, CONFIG_MISSING_MESSAGE } from "../src/errors";
import { seedDb, WORK_LIST_ID } from "./helpers";
import { version } from "../package.json";

const ENV: Record<string, string> = {
  TODO_WEBDAV_URL: "https://dav.example.com/todos",
  TODO_WEBDAV_USER: "agent",
  TODO_WEBDAV_PASSWORD: "app-password",
};

function makeTask(overrides: Partial<Task> & { id: string }): Task {
  return {
    listId: DEFAULT_LIST_ID,
    title: "Task",
    completed: false,
    createdAt: 1,
    updatedAt: 1,
    importance: "normal",
    myDay: null,
    steps: [],
    order: 0,
    ...overrides,
  };
}

/**
 * In-memory WebDAV server. GET returns the current body, PUT replaces it and
 * rotates the ETag; `conflict` keeps returning 412 to exercise the retry path.
 */
class FakeServer {
  body: string;
  etag = '"etag-1"';
  gets = 0;
  puts = 0;
  authFail = false;
  conflict = false;
  private etagSeq = 0;

  constructor(db: DB) {
    this.body = JSON.stringify(db);
  }

  db(): DB {
    return JSON.parse(this.body) as DB;
  }

  transport(): SyncTransport {
    return {
      webdavDownload: async () => {
        this.gets += 1;
        if (this.authFail) {
          throw new BridgeError("AUTH_FAILED", "Authentication failed.");
        }
        return { body: this.body, etag: this.etag };
      },
      webdavUpload: async (_url, _user, _password, body) => {
        this.puts += 1;
        if (this.authFail) {
          throw new BridgeError("AUTH_FAILED", "Authentication failed.");
        }
        if (this.conflict) {
          return { status: 412, precondition: true, etag: this.etag };
        }
        this.body = body;
        this.etag = `"etag-${++this.etagSeq}"`;
        return { status: 201, precondition: false, etag: this.etag };
      },
      webdavMkcol: async () => ({ status: 201 }),
      webdavTest: async () => ({ status: 200 }),
      webdavUploadBinary: async () => ({ status: 200 }),
      webdavDownloadBinary: async () => null,
      cryptoEncrypt: async () => {
        throw new Error("encryption is not supported in tests");
      },
      cryptoDecrypt: async () => {
        throw new Error("encryption is not supported in tests");
      },
    };
  }
}

function serverWithTasks(): FakeServer {
  const db = seedDb();
  db.tasks.push(
    makeTask({
      id: "task_overdue",
      title: "Pay rent",
      dueDate: "2000-01-01",
      order: 2,
      updatedAt: 10,
    }),
    makeTask({
      id: "task_today",
      title: "Standup",
      dueDate: todayISO(),
      order: 3,
      updatedAt: 11,
    }),
    makeTask({
      id: "task_done",
      title: "Done thing",
      completed: true,
      completedAt: 123,
      order: 4,
      updatedAt: 12,
    }),
    makeTask({
      id: "task_work",
      title: "Work item",
      listId: WORK_LIST_ID,
      order: 5,
      updatedAt: 13,
    }),
  );
  return new FakeServer(db);
}

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

async function run(
  args: string[],
  server: FakeServer,
  env: Record<string, string | undefined> = ENV,
): Promise<RunResult> {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(args, {
    env,
    transport: server.transport(),
    stdout: (text) => out.push(text),
    stderr: (text) => err.push(text),
  });
  return { code, stdout: out.join(""), stderr: err.join("") };
}

function parseJson(result: RunResult): Record<string, unknown> {
  return JSON.parse(result.stdout) as Record<string, unknown>;
}

describe("read commands", () => {
  it("returns overdue tasks with ids, titles, due dates and list ids", async () => {
    const server = serverWithTasks();
    const result = await run(["tasks", "--overdue", "--json"], server);

    expect(result.code).toBe(0);
    const payload = parseJson(result);
    expect(payload.ok).toBe(true);
    expect(payload.uploaded).toBe(false);
    expect(typeof payload.message).toBe("string");
    expect(Array.isArray(payload.changes)).toBe(true);
    expect(payload.data).toEqual([
      expect.objectContaining({
        id: "task_overdue",
        title: "Pay rent",
        dueDate: "2000-01-01",
        listId: DEFAULT_LIST_ID,
      }),
    ]);
    expect(server.gets).toBe(1);
    expect(server.puts).toBe(0);
  });

  it("filters by my day, today, completed, list and search", async () => {
    const server = serverWithTasks();

    const today = parseJson(await run(["tasks", "--today", "--json"], server));
    expect((today.data as Task[]).map((task) => task.id)).toEqual(["task_today"]);

    const myDay = parseJson(await run(["tasks", "--myday", "--json"], server));
    expect((myDay.data as Task[]).map((task) => task.id)).toEqual(["task_today"]);

    const completed = parseJson(await run(["tasks", "--completed", "--json"], server));
    expect((completed.data as Task[]).map((task) => task.id)).toEqual(["task_done"]);

    const inWork = parseJson(
      await run(["tasks", "--list", WORK_LIST_ID, "--json"], server),
    );
    expect((inWork.data as Task[]).map((task) => task.id)).toEqual(["task_work"]);

    const search = parseJson(
      await run(["tasks", "--search", "rent", "--json"], server),
    );
    expect((search.data as Task[]).map((task) => task.id)).toEqual(["task_overdue"]);
  });

  it("lists lists and groups", async () => {
    const server = serverWithTasks();

    const lists = parseJson(await run(["lists", "--json"], server));
    expect((lists.data as Array<{ id: string }>).map((list) => list.id)).toEqual([
      DEFAULT_LIST_ID,
      WORK_LIST_ID,
    ]);

    const groups = parseJson(await run(["groups", "--json"], server));
    expect(Array.isArray(groups.data)).toBe(true);
  });

  it("gets a single task and prints readable human output", async () => {
    const server = serverWithTasks();

    const json = parseJson(await run(["task", "task_today", "--json"], server));
    expect(json.data).toEqual(expect.objectContaining({ id: "task_today", title: "Standup" }));

    const human = await run(["tasks", "--overdue"], server);
    expect(human.code).toBe(0);
    expect(human.stdout).toContain("Pay rent");
    expect(human.stdout).toContain("id=task_overdue");
  });

  it("rejects conflicting filter flags", async () => {
    const server = serverWithTasks();
    const result = await run(["tasks", "--today", "--overdue", "--json"], server);

    expect(result.code).toBe(2);
    expect(parseJson(result).error).toEqual(
      expect.objectContaining({ code: "INVALID_INPUT" }),
    );
    expect(server.gets).toBe(0);
  });
});

describe("write commands", () => {
  it("creates exactly one task with fields and steps", async () => {
    const server = serverWithTasks();
    const before = server.db().tasks.length;

    const result = await run(
      [
        "add",
        "Submit weekly report",
        "--due",
        "tomorrow",
        "--time",
        "15:00",
        "--importance",
        "high",
        "--myday",
        "--notes",
        "include metrics",
        "--step",
        "Draft outline",
        "--step",
        "Send email",
        "--json",
      ],
      server,
    );

    expect(result.code).toBe(0);
    const payload = parseJson(result);
    expect(payload.ok).toBe(true);
    expect(payload.uploaded).toBe(true);
    expect(payload.data).toEqual(
      expect.objectContaining({
        title: "Submit weekly report",
        listId: DEFAULT_LIST_ID,
        dueDate: addDaysISO(todayISO(), 1),
        dueTime: "15:00",
        importance: "high",
        myDay: todayISO(),
        notes: "include metrics",
      }),
    );
    expect((payload.data as Task).steps.map((step) => step.title)).toEqual([
      "Draft outline",
      "Send email",
    ]);
    expect(server.db().tasks).toHaveLength(before + 1);
    expect(server.puts).toBe(1);
  });

  it("targets DEFAULT_LIST_ID even when another list sorts first", async () => {
    const db = seedDb();
    // A custom list with a lower order would win under "first active list".
    db.lists.push({
      id: "list_priority",
      name: "Priority",
      order: -1,
      createdAt: 1,
      updatedAt: 1,
    });
    const server = new FakeServer(db);

    const result = await run(["add", "Default list task", "--json"], server);

    expect(result.code).toBe(0);
    const created = parseJson(result).data as Task;
    expect(created.listId).toBe(DEFAULT_LIST_ID);
    const stored = server.db().tasks.find((task) => task.id === created.id);
    expect(stored?.listId).toBe(DEFAULT_LIST_ID);
  });

  it("attributes writes to --agent when provided", async () => {
    const server = serverWithTasks();
    const result = await run(
      ["add", "Agent task", "--agent", "agent:hermes", "--json"],
      server,
    );

    expect(parseJson(result).data).toEqual(
      expect.objectContaining({ updatedBy: "agent:hermes" }),
    );
  });

  it("--agent overrides TODO_AGENT_ID from the environment", async () => {
    const server = serverWithTasks();
    const result = await run(
      ["add", "Agent override", "--agent", "agent:cli", "--json"],
      server,
      { ...ENV, TODO_AGENT_ID: "agent:env" },
    );

    expect(parseJson(result).data).toEqual(
      expect.objectContaining({ updatedBy: "agent:cli" }),
    );
  });

  it("updates only the target task and clears fields with empty values", async () => {
    const server = serverWithTasks();
    const before = server.db();

    const result = await run(
      ["update", "task_overdue", "--title", "Pay rent now", "--due", "", "--json"],
      server,
    );

    expect(result.code).toBe(0);
    const updated = server
      .db()
      .tasks.find((task) => task.id === "task_overdue") as Task;
    expect(updated.title).toBe("Pay rent now");
    expect(updated.dueDate).toBeUndefined();

    const untouched = server
      .db()
      .tasks.find((task) => task.id === "task_today") as Task;
    const originalToday = before.tasks.find((task) => task.id === "task_today") as Task;
    expect(untouched.title).toBe(originalToday.title);
    expect(untouched.dueDate).toBe(originalToday.dueDate);
    expect(untouched.completed).toBe(originalToday.completed);
    expect(untouched.updatedAt).toBe(originalToday.updatedAt);
    expect(server.puts).toBe(1);
  });

  it("requires at least one field for update", async () => {
    const server = serverWithTasks();
    const result = await run(["update", "task_overdue", "--json"], server);

    expect(result.code).toBe(2);
    expect(server.gets).toBe(0);
    expect(server.puts).toBe(0);
  });

  it("completes and uncompletes a task", async () => {
    const server = serverWithTasks();

    const completed = parseJson(
      await run(["complete", "task_today", "--json"], server),
    );
    expect(completed.data).toEqual(
      expect.objectContaining({ id: "task_today", completed: true }),
    );
    expect((completed.data as Task).completedAt).toBeTypeOf("number");
    expect((completed.changes as Array<{ action: string }>)[0].action).toBe(
      "task.complete",
    );

    const uncompleted = parseJson(
      await run(["uncomplete", "task_today", "--json"], server),
    );
    expect(uncompleted.data).toEqual(
      expect.objectContaining({ id: "task_today", completed: false }),
    );
  });

  it("sets and removes My Day", async () => {
    const server = serverWithTasks();

    const set = parseJson(await run(["myday", "task_work", "--json"], server));
    expect((set.data as Task).myDay).toBe(todayISO());

    const removed = parseJson(
      await run(["myday", "task_work", "--remove", "--json"], server),
    );
    expect((removed.data as Task).myDay).toBeNull();
  });

  it("adds, toggles and deletes a step on one task", async () => {
    const server = serverWithTasks();

    const added = parseJson(
      await run(["step", "add", "task_today", "Prepare slides", "--json"], server),
    );
    const step = added.data as { id: string; title: string; completed: boolean };
    expect(step.title).toBe("Prepare slides");
    expect(step.completed).toBe(false);

    const toggled = parseJson(
      await run(["step", "toggle", "task_today", step.id, "--json"], server),
    );
    expect((toggled.data as { completed: boolean }).completed).toBe(true);

    const deleted = parseJson(
      await run(["step", "delete", "task_today", step.id, "--json"], server),
    );
    expect((deleted.data as { deletedAt?: number }).deletedAt).toBeTypeOf("number");

    const task = server.db().tasks.find((candidate) => candidate.id === "task_today");
    expect(task?.steps).toHaveLength(1);
  });

  it("moves a task to another list and requires --list", async () => {
    const server = serverWithTasks();

    const moved = parseJson(
      await run(["move", "task_overdue", "--list", WORK_LIST_ID, "--json"], server),
    );
    expect((moved.data as Task).listId).toBe(WORK_LIST_ID);

    const missing = await run(["move", "task_overdue", "--json"], server);
    expect(missing.code).toBe(2);
    expect(parseJson(missing).error).toEqual(
      expect.objectContaining({ code: "INVALID_INPUT" }),
    );
  });
});

describe("reminders", () => {
  const ASIA_SHANGHAI_9AM = Date.UTC(2030, 11, 2, 1, 0, 0);

  it("sets a relative reminder and reports the epoch", async () => {
    const server = serverWithTasks();
    const before = Date.now();

    const result = await run(["add", "Call mom", "--remind-in", "30m", "--json"], server);
    expect(result.code).toBe(0);

    const task = parseJson(result).data as Task;
    expect(task.reminderAt).toBeTypeOf("number");
    expect(Math.abs(task.reminderAt! - (before + 30 * 60_000))).toBeLessThan(5000);
    expect(server.puts).toBe(1);
  });

  it("accepts ISO with an offset without any timezone configuration", async () => {
    const server = serverWithTasks();
    const result = await run(
      ["add", "Flight", "--remind", "2030-12-02T09:00:00+08:00", "--json"],
      server,
    );

    expect(result.code).toBe(0);
    expect((parseJson(result).data as Task).reminderAt).toBe(ASIA_SHANGHAI_9AM);
    expect(parseJson(result).warnings).toBeUndefined();
  });

  it("converts a wall clock when --timezone is given", async () => {
    const server = serverWithTasks();
    const result = await run(
      [
        "add",
        "Flight",
        "--remind",
        "2030-12-02 09:00",
        "--timezone",
        "Asia/Shanghai",
        "--json",
      ],
      server,
    );

    expect(result.code).toBe(0);
    expect((parseJson(result).data as Task).reminderAt).toBe(ASIA_SHANGHAI_9AM);
    expect(server.puts).toBe(1);
  });

  it("uses TODO_TIMEZONE for a wall clock", async () => {
    const server = serverWithTasks();
    const result = await run(
      ["add", "Flight", "--remind", "2030-12-02 09:00", "--json"],
      server,
      { ...ENV, TODO_TIMEZONE: "Asia/Shanghai" },
    );

    expect(result.code).toBe(0);
    expect((parseJson(result).data as Task).reminderAt).toBe(ASIA_SHANGHAI_9AM);
  });

  it("fails with INVALID_INPUT and no PUT for a wall clock without a timezone", async () => {
    const server = serverWithTasks();
    const result = await run(
      ["add", "Flight", "--remind", "2030-12-02 09:00", "--json"],
      server,
    );

    expect(result.code).toBe(2);
    const error = parseJson(result).error as { code: string; message: string };
    expect(error.code).toBe("INVALID_INPUT");
    expect(error.message).toContain("timezone");
    expect(server.puts).toBe(0);
  });

  it("rejects past reminders and malformed durations without a PUT", async () => {
    const server = serverWithTasks();

    const past = await run(
      ["add", "Old", "--remind", "2000-01-01T00:00:00Z", "--json"],
      server,
    );
    expect(past.code).toBe(2);
    expect((parseJson(past).error as { code: string }).code).toBe("INVALID_INPUT");

    const badDuration = await run(
      ["add", "Bad", "--remind-in", "0m", "--json"],
      server,
    );
    expect(badDuration.code).toBe(2);
    expect(server.puts).toBe(0);
  });

  it("warns when the lead time is under 20 minutes", async () => {
    const server = serverWithTasks();
    const result = await run(
      ["add", "Soon", "--remind-in", "15m", "--json"],
      server,
    );

    expect(result.code).toBe(0);
    const warnings = parseJson(result).warnings as string[];
    expect(warnings.some((warning) => warning.includes("20 minutes"))).toBe(true);
  });

  it("surfaces warnings in human-readable output too", async () => {
    const server = serverWithTasks();
    const result = await run(["add", "Soon", "--remind-in", "15m"], server);

    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Warning:");
    expect(result.stdout).toContain("20 minutes");
    expect(server.puts).toBe(1);
  });

  it("warns but still saves when reminders are disabled", async () => {
    const server = serverWithTasks();
    const db = server.db();
    db.settings.reminderEnabled = false;
    server.body = JSON.stringify(db);

    const result = await run(
      ["add", "Disabled", "--remind", "2030-12-02T09:00:00+08:00", "--json"],
      server,
    );

    expect(result.code).toBe(0);
    expect(parseJson(result).uploaded).toBe(true);
    const warnings = parseJson(result).warnings as string[];
    expect(warnings.some((warning) => warning.includes("disabled"))).toBe(true);
    expect(server.db().settings.reminderEnabled).toBe(false);
  });

  it("clears a reminder with --no-remind", async () => {
    const server = serverWithTasks();
    const added = parseJson(
      await run(["add", "Temp", "--remind", "2030-12-02T09:00:00+08:00", "--json"], server),
    ).data as Task;

    const cleared = await run(["update", added.id, "--no-remind", "--json"], server);
    expect(cleared.code).toBe(0);
    expect((parseJson(cleared).data as Task).reminderAt).toBeUndefined();
    expect(server.puts).toBe(2);
  });

  it("rejects conflicting reminder flags before any network call", async () => {
    const server = serverWithTasks();
    const result = await run(
      ["add", "Conflict", "--remind-in", "30m", "--no-remind", "--json"],
      server,
    );

    expect(result.code).toBe(2);
    expect((parseJson(result).error as { code: string }).code).toBe("INVALID_INPUT");
    expect(server.gets).toBe(0);
    expect(server.puts).toBe(0);
  });
});

describe("safety", () => {
  it("reports CONFIG_MISSING for every command without touching the network", async () => {
    const commands: string[][] = [
      ["lists"],
      ["groups"],
      ["tasks"],
      ["task", "task_x"],
      ["add", "Title"],
      ["update", "task_x", "--title", "Y"],
      ["complete", "task_x"],
      ["uncomplete", "task_x"],
      ["myday", "task_x"],
      ["step", "add", "task_x", "Step"],
      ["step", "toggle", "task_x", "step_x"],
      ["step", "delete", "task_x", "step_x"],
      ["move", "task_x", "--list", DEFAULT_LIST_ID],
      ["delete", "task_x", "--yes"],
      ["delete", "task_x"],
      ["list", "add", "Work", "--confirm"],
      ["group", "add", "Home", "--confirm"],
    ];

    for (const args of commands) {
      const server = serverWithTasks();
      const result = await run(args, server, {});

      expect(result.code, args.join(" ")).toBe(2);
      expect(result.stderr.trim(), args.join(" ")).toBe(CONFIG_MISSING_MESSAGE);
      expect(server.gets, args.join(" ")).toBe(0);
      expect(server.puts, args.join(" ")).toBe(0);
    }
  });

  it("returns CONFIG_MISSING as a JSON error envelope", async () => {
    const server = serverWithTasks();
    const result = await run(["tasks", "--json"], server, {});

    expect(result.code).toBe(2);
    expect(parseJson(result)).toEqual({
      ok: false,
      error: { code: "CONFIG_MISSING", message: CONFIG_MISSING_MESSAGE },
    });
    expect(result.stderr).toBe("");
    expect(server.gets).toBe(0);
  });

  it("refuses to delete without --yes and performs no mutation", async () => {
    const server = serverWithTasks();
    const result = await run(["delete", "task_overdue"], server);

    expect(result.code).toBe(2);
    expect(result.stderr).toContain("Pay rent");
    expect(result.stderr).toContain("--yes");
    expect(server.gets).toBe(1);
    expect(server.puts).toBe(0);
    expect(
      server.db().tasks.find((task) => task.id === "task_overdue")?.deletedAt,
    ).toBeUndefined();
  });

  it("tombstones a task with --yes and hides it from active queries", async () => {
    const server = serverWithTasks();

    const result = await run(["delete", "task_overdue", "--yes", "--json"], server);
    const payload = parseJson(result);
    expect(result.code).toBe(0);
    expect(payload.ok).toBe(true);
    expect((payload.data as Task).deletedAt).toBeTypeOf("number");
    expect(
      server.db().tasks.find((task) => task.id === "task_overdue")?.deletedAt,
    ).toBeTypeOf("number");

    const active = parseJson(await run(["tasks", "--json"], server));
    expect((active.data as Task[]).map((task) => task.id)).not.toContain(
      "task_overdue",
    );
  });

  it("dry-run performs reads but never uploads", async () => {
    const server = serverWithTasks();
    const before = server.db().tasks.length;

    const result = await run(
      ["add", "Preview task", "--dry-run", "--json"],
      server,
    );
    const payload = parseJson(result);

    expect(result.code).toBe(0);
    expect(payload.uploaded).toBe(false);
    expect(String(payload.message).toLowerCase()).toContain("dry run");
    expect(server.gets).toBeGreaterThan(0);
    expect(server.puts).toBe(0);
    expect(server.db().tasks).toHaveLength(before);
  });
});

describe("list and group creation", () => {
  it("refuses to create without --confirm and performs no network call", async () => {
    const server = serverWithTasks();

    for (const args of [
      ["list", "add", "Personal", "--json"],
      ["group", "add", "Home", "--json"],
    ]) {
      const result = await run(args, server);
      expect(result.code, args.join(" ")).toBe(2);
      const error = parseJson(result).error as { code: string; message: string };
      expect(error.code).toBe("USER_DECLINED");
      expect(error.message).toContain("--confirm");
    }
    expect(server.gets).toBe(0);
    expect(server.puts).toBe(0);
    expect(server.db().lists).toHaveLength(2);
    expect(server.db().groups).toEqual([]);
  });

  it("creates one list with the next order when confirmed", async () => {
    const server = serverWithTasks();

    const result = await run(["list", "add", "Personal", "--confirm", "--json"], server);
    expect(result.code).toBe(0);
    const payload = parseJson(result);
    expect(payload.uploaded).toBe(true);
    expect(payload.data).toEqual(
      expect.objectContaining({ name: "Personal", order: 2 }),
    );
    expect((payload.changes as Array<{ action: string }>)[0].action).toBe("list.create");

    const lists = server.db().lists;
    expect(lists.map((list) => list.name)).toEqual(["任务", "Work", "Personal"]);
    expect(server.puts).toBe(1);
  });

  it("creates a group and a list inside it", async () => {
    const db = seedDb();
    db.groups = [
      { id: "group_home", name: "Home", order: 0, createdAt: 1, updatedAt: 1 },
    ];
    const server = new FakeServer(db);

    const group = parseJson(await run(["group", "add", "Errands", "--confirm", "--json"], server));
    expect(group.data).toEqual(expect.objectContaining({ name: "Errands", order: 1 }));

    const list = parseJson(
      await run(
        ["list", "add", "Chores", "--group", "group_home", "--confirm", "--json"],
        server,
      ),
    );
    expect(list.data).toEqual(expect.objectContaining({ groupId: "group_home" }));
    expect(server.puts).toBe(2);
  });

  it("dry-run still requires confirmation and never uploads", async () => {
    const server = serverWithTasks();

    const refused = await run(["list", "add", "Preview", "--dry-run", "--json"], server);
    expect(refused.code).toBe(2);
    expect((parseJson(refused).error as { code: string }).code).toBe("USER_DECLINED");
    expect(server.gets).toBe(0);
    expect(server.puts).toBe(0);

    const preview = await run(
      ["list", "add", "Preview", "--confirm", "--dry-run", "--json"],
      server,
    );
    expect(preview.code).toBe(0);
    const payload = parseJson(preview);
    expect(payload.uploaded).toBe(false);
    expect(server.gets).toBeGreaterThan(0);
    expect(server.puts).toBe(0);
    expect(server.db().lists.some((list) => list.name === "Preview")).toBe(false);
  });

  it("rejects duplicate names and unknown groups", async () => {
    const server = serverWithTasks();

    const duplicate = await run(["list", "add", "work", "--confirm", "--json"], server);
    expect(duplicate.code).toBe(2);
    const error = parseJson(duplicate).error as { code: string; message: string };
    expect(error.code).toBe("INVALID_INPUT");
    expect(error.message).toContain(WORK_LIST_ID);

    const missingGroup = await run(
      ["list", "add", "Projects", "--group", "group_missing", "--confirm", "--json"],
      server,
    );
    expect(missingGroup.code).toBe(2);
    expect((parseJson(missingGroup).error as { code: string }).code).toBe("NOT_FOUND");
    expect(server.puts).toBe(0);
  });
});

describe("error mapping", () => {
  it("maps a non-JSON remote to exit 4", async () => {
    const server = serverWithTasks();
    server.body = "MHT1-not-json";

    const json = await run(["tasks", "--json"], server);
    expect(json.code).toBe(4);
    expect(parseJson(json).error).toEqual(
      expect.objectContaining({ code: "ENCRYPTED_OR_INVALID_REMOTE" }),
    );

    const human = await run(["tasks"], server);
    expect(human.code).toBe(4);
    expect(human.stderr).toContain("not plain JSON");
  });

  it("maps authentication failure to exit 5", async () => {
    const server = serverWithTasks();
    server.authFail = true;

    const result = await run(["tasks", "--json"], server);
    expect(result.code).toBe(5);
    expect(parseJson(result).error).toEqual(
      expect.objectContaining({ code: "AUTH_FAILED" }),
    );
  });

  it("maps a repeated 412 to exit 3", async () => {
    const server = serverWithTasks();
    server.conflict = true;

    const result = await run(["add", "Conflicting task", "--json"], server);
    expect(result.code).toBe(3);
    expect(parseJson(result).error).toEqual(
      expect.objectContaining({ code: "CONFLICT" }),
    );
    expect(server.puts).toBe(2);
  });

  it("maps unknown task ids to exit 2 with a NOT_FOUND hint", async () => {
    const server = serverWithTasks();
    const result = await run(["task", "task_missing", "--json"], server);

    expect(result.code).toBe(2);
    const error = parseJson(result).error as { code: string; message: string };
    expect(error.code).toBe("NOT_FOUND");
    expect(error.message).toContain("task_missing");
    expect(error.message).toContain("todo tasks --json");
  });

  it("reports an unknown list filter with a list hint", async () => {
    const server = serverWithTasks();
    const result = await run(
      ["tasks", "--list", "list_missing", "--json"],
      server,
    );

    expect(result.code).toBe(2);
    const error = parseJson(result).error as { code: string; message: string };
    expect(error.code).toBe("NOT_FOUND");
    expect(error.message).toContain("todo lists --json");
  });
});

describe("help and output shape", () => {
  it("prints the package version without configuration or WebDAV", async () => {
    const server = serverWithTasks();
    const result = await run(["--version"], server, {});
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toBe(version);
    expect(server.gets + server.puts).toBe(0);
  });

  it("prints help with examples and exits 0 without a network call", async () => {
    const server = serverWithTasks();

    for (const args of [["--help"], ["add", "--help"]]) {
      const result = await run(args, server);
      expect(result.code).toBe(0);
      expect(result.stdout).toContain("Usage: todo <command>");
      expect(result.stdout).toContain("Examples:");
      expect(result.stdout).toContain("todo delete <id> --yes");
      expect(result.stdout).toContain("Exit codes:");
    }
    expect(server.gets).toBe(0);
    expect(HELP_TEXT).toContain("todo tasks --overdue --json");
  });

  it("shows help without WebDAV configuration and never contacts the network", async () => {
    const server = serverWithTasks();
    const result = await run(["--help"], server, {});

    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Usage: todo <command>");
    expect(server.gets).toBe(0);
    expect(server.puts).toBe(0);
  });

  it("uses the stable success envelope for every command", async () => {
    const cases: string[][] = [
      ["lists", "--json"],
      ["groups", "--json"],
      ["tasks", "--json"],
      ["task", "task_today", "--json"],
      ["add", "Envelope task", "--json"],
      ["update", "task_today", "--title", "Renamed", "--json"],
      ["complete", "task_today", "--json"],
      ["myday", "task_today", "--json"],
    ];

    for (const args of cases) {
      const server = serverWithTasks();
      const result = await run(args, server);
      expect(result.code, args.join(" ")).toBe(0);

      const payload = parseJson(result);
      expect(Object.keys(payload).sort(), args.join(" ")).toEqual([
        "changes",
        "data",
        "message",
        "ok",
        "uploaded",
      ]);
      expect(payload.ok).toBe(true);
      expect(Array.isArray(payload.changes)).toBe(true);
    }
  });
});

describe("task field parity flags", () => {
  it("creates a todo with tags, recurrence and timeblock", async () => {
    const server = serverWithTasks();
    const result = await run(
      [
        "add",
        "Weekly deep work",
        "--due",
        "2026-12-20",
        "--tag",
        " work ",
        "--tag",
        "Focus",
        "--tag",
        "work",
        "--repeat",
        "weekly",
        "--repeat-interval",
        "2",
        "--repeat-weekday",
        "1,3",
        "--repeat-weekday",
        "5",
        "--repeat-end",
        "2027-01-31",
        "--repeat-basis",
        "completion",
        "--timeblock-date",
        "2026-12-20",
        "--timeblock-start",
        "09:00",
        "--timeblock-end",
        "11:00",
        "--json",
      ],
      server,
    );
    expect(result.code).toBe(0);
    const task = parseJson(result).data as Task;
    expect(task.tags).toEqual(["work", "Focus"]);
    expect(task.recurrence).toEqual({
      freq: "weekly",
      interval: 2,
      byWeekday: [1, 3, 5],
      endDate: "2027-01-31",
      basis: "completion",
      occurrenceIndex: 1,
    });
    expect(task.timeblock).toEqual({
      date: "2026-12-20",
      startTime: "09:00",
      endTime: "11:00",
    });
    expect(task.dueDate).toBe("2026-12-20");
    expect(server.puts).toBe(1);
  });

  it("anchors recurrence to today when no due date is supplied", async () => {
    const server = serverWithTasks();
    const result = await run(
      ["add", "Daily habit", "--repeat", "daily", "--json"],
      server,
    );
    expect(result.code).toBe(0);
    const task = parseJson(result).data as Task;
    expect(task.dueDate).toBe(todayISO());
    expect(task.recurrence?.freq).toBe("daily");
    expect(task.recurrence?.interval).toBe(1);
    expect(task.recurrence?.occurrenceIndex).toBe(1);
  });

  it("updates and clears tags, recurrence and timeblock", async () => {
    const server = serverWithTasks();
    const added = parseJson(
      await run(
        [
          "add",
          "Mutable",
          "--due",
          "2026-12-20",
          "--tag",
          "old",
          "--repeat",
          "daily",
          "--timeblock-date",
          "2026-12-20",
          "--timeblock-start",
          "08:00",
          "--timeblock-end",
          "09:00",
          "--json",
        ],
        server,
      ),
    ).data as Task;

    const replaced = parseJson(
      await run(
        [
          "update",
          added.id,
          "--tag",
          "new",
          "--tag",
          "later",
          "--repeat",
          "monthly",
          "--repeat-interval",
          "3",
          "--timeblock-date",
          "2026-12-21",
          "--timeblock-start",
          "10:00",
          "--timeblock-end",
          "12:00",
          "--json",
        ],
        server,
      ),
    ).data as Task;
    expect(replaced.tags).toEqual(["new", "later"]);
    expect(replaced.recurrence).toEqual({
      freq: "monthly",
      interval: 3,
      occurrenceIndex: 1,
    });
    expect(replaced.timeblock).toEqual({
      date: "2026-12-21",
      startTime: "10:00",
      endTime: "12:00",
    });

    const cleared = parseJson(
      await run(
        [
          "update",
          added.id,
          "--no-tags",
          "--no-repeat",
          "--no-timeblock",
          "--json",
        ],
        server,
      ),
    ).data as Task;
    expect(cleared.tags).toBeUndefined();
    expect(cleared.recurrence).toBeUndefined();
    expect(cleared.timeblock).toBeUndefined();
  });

  it("rejects invalid or conflicting field flags before any network call", async () => {
    const server = serverWithTasks();
    const cases: string[][] = [
      ["add", "Bad", "--repeat", "hourly", "--json"],
      ["add", "Bad", "--repeat-interval", "2", "--json"],
      ["add", "Bad", "--repeat", "daily", "--repeat-weekday", "7", "--json"],
      ["add", "Bad", "--repeat", "daily", "--no-repeat", "--json"],
      [
        "add",
        "Bad",
        "--timeblock-date",
        "2026-12-20",
        "--timeblock-start",
        "10:00",
        "--timeblock-end",
        "09:00",
        "--json",
      ],
      [
        "add",
        "Bad",
        "--timeblock-date",
        "2026-12-20",
        "--timeblock-start",
        "09:00",
        "--json",
      ],
      ["add", "Bad", "--tag", "work", "--no-tags", "--json"],
      ["add", "Bad", "--no-repeat", "--json"],
      ["update", "task_today", "--no-tags", "--tag", "x", "--json"],
      ["update", "task_today", "--no-repeat", "--repeat", "daily", "--json"],
      [
        "update",
        "task_today",
        "--no-timeblock",
        "--timeblock-date",
        "2026-12-20",
        "--json",
      ],
    ];
    for (const args of cases) {
      const result = await run(args, server);
      expect(result.code, args.join(" ")).toBe(2);
      expect(
        (parseJson(result).error as { code: string }).code,
        args.join(" "),
      ).toBe("INVALID_INPUT");
    }
    expect(server.gets).toBe(0);
    expect(server.puts).toBe(0);
  });

  it("rejects recurrence and timeblock on events", async () => {
    const server = serverWithTasks();
    const withRecurrence = await run(
      [
        "add",
        "Event",
        "--kind",
        "event",
        "--due",
        "2026-12-20",
        "--repeat",
        "daily",
        "--json",
      ],
      server,
    );
    expect(withRecurrence.code).toBe(2);
    expect(
      (parseJson(withRecurrence).error as { code: string }).code,
    ).toBe("INVALID_INPUT");

    const withTimeblock = await run(
      [
        "add",
        "Event",
        "--kind",
        "event",
        "--due",
        "2026-12-20",
        "--timeblock-date",
        "2026-12-20",
        "--timeblock-start",
        "09:00",
        "--timeblock-end",
        "10:00",
        "--json",
      ],
      server,
    );
    expect(withTimeblock.code).toBe(2);
    expect(
      (parseJson(withTimeblock).error as { code: string }).code,
    ).toBe("INVALID_INPUT");
    expect(server.puts).toBe(0);
  });

  it("accepts reminders JSON and clears them with an empty array or --no-remind", async () => {
    const server = serverWithTasks();
    const reminders = [
      { kind: "dayOffset", days: -1, time: "09:00" },
      { kind: "dayOffset", days: 0, time: "09:00" },
    ];
    const added = parseJson(
      await run(
        [
          "add",
          "Trip",
          "--due",
          "2030-12-20",
          "--time",
          "09:00",
          "--reminders",
          JSON.stringify(reminders),
          "--json",
        ],
        server,
      ),
    ).data as Task;
    expect(added.reminders).toEqual(reminders);
    expect(typeof added.reminderAt).toBe("number");

    const updated = parseJson(
      await run(
        [
          "update",
          added.id,
          "--reminders",
          JSON.stringify([{ kind: "offset", minutes: -30 }]),
          "--json",
        ],
        server,
      ),
    ).data as Task;
    expect(updated.reminders).toEqual([{ kind: "offset", minutes: -30 }]);

    const cleared = parseJson(
      await run(["update", added.id, "--reminders", "[]", "--json"], server),
    ).data as Task;
    expect(cleared.reminders).toBeUndefined();
    expect(cleared.reminderAt).toBeUndefined();

    // --no-remind clears stored multi-reminder rules as well
    await run(
      [
        "update",
        added.id,
        "--reminders",
        JSON.stringify(reminders),
        "--json",
      ],
      server,
    );
    const noRemind = parseJson(
      await run(["update", added.id, "--no-remind", "--json"], server),
    ).data as Task;
    expect(noRemind.reminders).toBeUndefined();
    expect(noRemind.reminderAt).toBeUndefined();
  });

  it("rejects malformed --reminders and conflicts before any network call", async () => {
    const server = serverWithTasks();
    const cases: string[][] = [
      ["add", "Bad", "--reminders", "{not json", "--json"],
      ["add", "Bad", "--reminders", "{}", "--json"],
      [
        "add",
        "Bad",
        "--reminders",
        '[{"kind":"offset","minutes":-10}]',
        "--remind-in",
        "30m",
        "--json",
      ],
      [
        "add",
        "Bad",
        "--reminders",
        "[]",
        "--no-remind",
        "--json",
      ],
      [
        "update",
        "task_today",
        "--reminders",
        '[{"kind":"dayOffset","days":0,"time":"25:00"}]',
        "--json",
      ],
    ];
    for (const args of cases) {
      const result = await run(args, server);
      expect(result.code, args.join(" ")).toBe(2);
      expect(
        (parseJson(result).error as { code: string }).code,
        args.join(" "),
      ).toBe("INVALID_INPUT");
    }
    expect(server.gets).toBe(0);
    expect(server.puts).toBe(0);
  });

  it("filters tasks by --kind and --tag", async () => {
    const server = serverWithTasks();
    const added = await run(
      ["add", "Tagged todo", "--due", "2026-12-20", "--tag", "Work", "--json"],
      server,
    );
    expect(added.code).toBe(0);
    const event = await run(
      [
        "add",
        "Tagged event",
        "--kind",
        "event",
        "--due",
        "2026-12-20",
        "--tag",
        "work",
        "--json",
      ],
      server,
    );
    expect(event.code).toBe(0);
    const todoId = (parseJson(added).data as Task).id;
    const eventId = (parseJson(event).data as Task).id;

    const events = parseJson(
      await run(["tasks", "--kind", "event", "--tag", " WORK ", "--json"], server),
    );
    expect((events.data as Task[]).map((task) => task.id)).toEqual([eventId]);

    const todos = parseJson(
      await run(["tasks", "--kind", "todo", "--tag", "work", "--json"], server),
    );
    expect((todos.data as Task[]).map((task) => task.id)).toEqual([todoId]);

    const badKind = await run(["tasks", "--kind", "meeting", "--json"], server);
    expect(badKind.code).toBe(2);

    const multipleTags = await run(
      ["tasks", "--tag", "a", "--tag", "b", "--json"],
      server,
    );
    expect(multipleTags.code).toBe(2);
  });

  it("renames a step and supports readable summaries for new fields", async () => {
    const server = serverWithTasks();
    const added = parseJson(
      await run(
        [
          "add",
          "Step owner",
          "--due",
          "2026-12-20",
          "--tag",
          "Work",
          "--repeat",
          "daily",
          "--timeblock-date",
          "2026-12-20",
          "--timeblock-start",
          "09:00",
          "--timeblock-end",
          "10:00",
          "--step",
          "Old title",
          "--json",
        ],
        server,
      ),
    ).data as Task;
    const stepId = added.steps[0]?.id as string;

    const renamed = await run(
      ["step", "rename", added.id, stepId, "New", "title", "--json"],
      server,
    );
    expect(renamed.code).toBe(0);
    expect((parseJson(renamed).data as { title: string }).title).toBe("New title");

    const human = await run(["task", added.id], server);
    expect(human.code).toBe(0);
    expect(human.stdout).toContain("tags: Work");
    expect(human.stdout).toContain("repeat: daily");
    expect(human.stdout).toContain("timeblock: 2026-12-20 09:00-10:00");

    const list = await run(["tasks", "--tag", "work"], server);
    expect(list.code).toBe(0);
    expect(list.stdout).toContain("tags=Work");
    expect(list.stdout).toContain("repeat=daily");
    expect(list.stdout).toContain("timeblock=2026-12-20 09:00-10:00");
  });

  it("documents new flags in help text", () => {
    expect(HELP_TEXT).toContain("--repeat");
    expect(HELP_TEXT).toContain("--timeblock-date");
    expect(HELP_TEXT).toContain("--no-tags");
    expect(HELP_TEXT).toContain("--reminders");
    expect(HELP_TEXT).toContain("todo step rename");
    expect(HELP_TEXT).toContain("--kind todo|event");
  });
});
