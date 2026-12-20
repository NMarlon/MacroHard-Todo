import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DEFAULT_LIST_ID,
  addDaysISO,
  createTodoStore,
  todayISO,
  type DB,
  type PlatformAdapter,
  type RecurrenceRule,
  type Task,
} from "@macrohard-todo/core";
import { createWebdavTransport } from "../src/transport";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, "..", "..", "..");
const ARTIFACTS_ROOT = join(REPO_ROOT, ".test-artifacts");

const USER = "e2e-user";
const PASS = "e2e-app-password";
const AUTH = `Basic ${Buffer.from(`${USER}:${PASS}`, "utf8").toString("base64")}`;
const MCP_TOKEN = "e2e-mcp-token";
const PROTOCOL_VERSION = "2024-11-05";
const LAST_SYNC_AT = 1_700_000_000_000;

interface WebdavHarness {
  server: Server;
  url: string;
  rawBody(): string;
  db(): DB;
  setDocument(doc: unknown): void;
  puts: number;
  gets: number;
  failNextPutWith412(): void;
  close(): Promise<void>;
}

function createWebdavHarness(initialDocument: unknown): Promise<WebdavHarness> {
  let body = JSON.stringify(initialDocument);
  let etag = '"v1"';
  let seq = 1;
  let puts = 0;
  let gets = 0;
  let force412 = false;

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    if (req.headers.authorization !== AUTH) {
      res.writeHead(401, { "WWW-Authenticate": "Basic realm=e2e" }).end("unauthorized");
      return;
    }
    const pathname = new URL(req.url ?? "/", "http://localhost").pathname;

    if (req.method === "MKCOL") {
      res.writeHead(201).end();
      return;
    }
    if (!pathname.endsWith("/MacroHardTodo/data.json")) {
      res.writeHead(404).end("not found");
      return;
    }
    if (req.method === "GET") {
      gets += 1;
      // Model OpenResty's weak validator for negotiated gzip responses.
      const validator = req.headers["accept-encoding"] === "identity" ? etag : `W/${etag}`;
      res.writeHead(200, { ETag: validator, "Content-Type": "application/json" }).end(body);
      return;
    }
    if (req.method === "PUT") {
      puts += 1;
      if (force412) {
        force412 = false;
        res.writeHead(412).end("precondition failed");
        return;
      }
      const ifMatch = req.headers["if-match"];
      if (typeof ifMatch === "string" && ifMatch !== etag) {
        res.writeHead(412).end("precondition failed");
        return;
      }
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => {
        body = Buffer.concat(chunks).toString("utf8");
        seq += 1;
        etag = `"v${seq}"`;
        res.writeHead(201, { ETag: etag }).end();
      });
      return;
    }
    res.writeHead(405).end();
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        throw new Error("WebDAV harness failed to bind");
      }
      resolve({
        server,
        url: `http://127.0.0.1:${address.port}/dav/`,
        rawBody: () => body,
        db: () => JSON.parse(body) as DB,
        setDocument: (doc: unknown) => {
          body = JSON.stringify(doc);
        },
        get puts() {
          return puts;
        },
        get gets() {
          return gets;
        },
        failNextPutWith412: () => {
          force412 = true;
        },
        close: () =>
          new Promise<void>((done) => {
            server.close(() => done());
            server.closeIdleConnections();
            server.closeAllConnections();
          }),
      });
    });
  });
}

interface ProcessResult {
  code: number;
  stdout: string;
  stderr: string;
}

function runProcess(
  command: string,
  args: string[],
  options: { env: Record<string, string | undefined>; cwd?: string; timeoutMs?: number },
): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? REPO_ROOT,
      env: options.env as NodeJS.ProcessEnv,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Process timed out: ${command} ${args.join(" ")}`));
    }, options.timeoutMs ?? 20_000);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

interface CliEnvelope {
  ok: boolean;
  data?: unknown;
  error?: { code: string; message: string };
  uploaded?: boolean;
}

async function runCliBinary(
  cliPath: string,
  args: string[],
  env: Record<string, string>,
): Promise<{ result: ProcessResult; envelope: CliEnvelope }> {
  const result = await runProcess(process.execPath, [cliPath, ...args, "--json"], {
    env: { ...process.env, ...env },
  });
  let envelope: CliEnvelope;
  try {
    envelope = JSON.parse(result.stdout) as CliEnvelope;
  } catch {
    throw new Error(
      `CLI did not emit JSON (exit ${result.code})\nstdout: ${result.stdout}\nstderr: ${result.stderr}`,
    );
  }
  return { result, envelope };
}

interface RpcMessage {
  id?: number | string;
  method?: string;
  result?: {
    serverInfo?: { name?: string };
    tools?: Array<{ name?: string }>;
    content?: Array<{ type: string; text?: string }>;
    isError?: boolean;
  };
  error?: { code?: number; message?: string };
}

interface McpClient {
  callTool(args: { name: string; arguments?: Record<string, unknown> }): Promise<CliEnvelope>;
  listTools(): Promise<string[]>;
  close(): Promise<void>;
}

async function postMcp(
  endpoint: string,
  body: unknown,
  sessionId?: string,
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    Authorization: `Bearer ${MCP_TOKEN}`,
  };
  if (sessionId) {
    headers["mcp-session-id"] = sessionId;
    headers["mcp-protocol-version"] = PROTOCOL_VERSION;
  }
  return fetch(endpoint, { method: "POST", headers, body: JSON.stringify(body) });
}

async function readRpcMessages(response: Response): Promise<RpcMessage[]> {
  const contentType = response.headers.get("content-type") ?? "";
  const text = await response.text();
  if (!contentType.includes("text/event-stream")) {
    if (!text.trim()) return [];
    return [JSON.parse(text) as RpcMessage];
  }
  const messages: RpcMessage[] = [];
  for (const block of text.split(/\r?\n\r?\n/)) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.replace(/^data:\s?/, ""))
      .join("\n");
    if (data) messages.push(JSON.parse(data) as RpcMessage);
  }
  return messages;
}

interface McpProcess {
  client: McpClient;
  child: ChildProcess;
}

async function startMcpServerProcess(
  mcpPath: string,
  env: Record<string, string>,
): Promise<McpProcess> {
  const child = spawn(process.execPath, [mcpPath, "--http"], {
    cwd: REPO_ROOT,
    env: { ...process.env, ...env, TODO_MCP_TOKEN: MCP_TOKEN, TODO_HTTP_PORT: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  const endpoint = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`MCP server did not start in time\nstdout: ${stdout}\nstderr: ${stderr}`));
    }, 15_000);
    const onData = (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
      const match = stdout.match(/listening on (http:\/\/127\.0\.0\.1:\d+)/);
      if (match) {
        clearTimeout(timer);
        child.stdout.off("data", onData);
        resolve(`${match[1]}/mcp`);
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`MCP server exited early (${code})\nstdout: ${stdout}\nstderr: ${stderr}`));
    });
  });

  const initResponse = await postMcp(endpoint, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: "e2e-client", version: "1.0.0" },
    },
  });
  const sessionId = initResponse.headers.get("mcp-session-id") ?? "";
  await readRpcMessages(initResponse);
  if (!sessionId) {
    throw new Error("MCP server did not return a session id");
  }

  let rpcId = 2;
  async function rpc(body: Record<string, unknown>): Promise<RpcMessage> {
    const response = await postMcp(
      endpoint,
      { jsonrpc: "2.0", id: rpcId++, ...body },
      sessionId,
    );
    if (response.status !== 200) {
      throw new Error(`MCP HTTP ${response.status}: ${await response.text()}`);
    }
    const messages = await readRpcMessages(response);
    const message = messages.find((item) => item.result !== undefined || item.error !== undefined);
    if (!message) throw new Error("MCP returned no JSON-RPC result");
    if (message.error) throw new Error(`MCP error: ${message.error.message}`);
    return message;
  }

  const client: McpClient = {
    async callTool({ name, arguments: args = {} }): Promise<CliEnvelope> {
      const message = await rpc({
        method: "tools/call",
        params: { name, arguments: args },
      });
      const text = message.result?.content?.[0]?.text ?? "{}";
      return JSON.parse(text) as CliEnvelope;
    },
    async listTools(): Promise<string[]> {
      const message = await rpc({ method: "tools/list", params: {} });
      return (message.result?.tools ?? [])
        .map((tool) => tool.name)
        .filter((name): name is string => typeof name === "string");
    },
    async close(): Promise<void> {
      if (child.exitCode !== null) return;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          child.kill("SIGKILL");
          resolve();
        }, 3_000);
        child.once("close", () => {
          clearTimeout(timer);
          resolve();
        });
        child.kill();
      });
    },
  };
  return { client, child };
}

/**
 * Minimal in-memory PlatformAdapter wired to the real WebDAV harness, so the
 * shared PC/mobile store factory can load, mutate and sync end-to-end.
 */
function createMemoryAdapter(
  initialDocument: unknown,
): { adapter: PlatformAdapter; saved(): DB } {
  const transport = createWebdavTransport();
  let localBody = JSON.stringify(initialDocument);
  const kv = new Map<string, string>();
  const adapter: PlatformAdapter = {
    loadDb: async () => ({ db: JSON.parse(localBody) as DB, path: "memory://todo-data.json" }),
    saveDb: async (db) => {
      localBody = JSON.stringify(db);
    },
    exportData: async () => undefined,
    importData: async () => JSON.stringify({ lists: [], tasks: [] }),
    attachmentAdd: async () => {
      throw new Error("attachments are not used in this e2e test");
    },
    attachmentRead: async () => "",
    attachmentSave: async () => undefined,
    attachmentExists: async () => false,
    attachmentDelete: async () => undefined,
    attachmentReveal: async () => undefined,
    secretSet: async (key, value) => {
      kv.set(`secret:${key}`, value);
    },
    secretGet: async (key) => (key === "webdav-password" ? PASS : (kv.get(`secret:${key}`) ?? null)),
    secretDelete: async (key) => {
      kv.delete(`secret:${key}`);
    },
    kvGet: (key) => kv.get(key) ?? null,
    kvSet: (key, value) => {
      kv.set(key, value);
    },
    kvGetSync: (key) => kv.get(key) ?? null,
    webdavTest: (url, username, password) => transport.webdavTest(url, username, password),
    webdavDownload: (url, username, password) =>
      transport.webdavDownload(url, username, password),
    webdavUpload: (url, username, password, body, ifMatch) =>
      transport.webdavUpload(url, username, password, body, ifMatch),
    webdavMkcol: (url, username, password) => transport.webdavMkcol(url, username, password),
    webdavUploadBinary: async () => ({ status: 200 }),
    webdavDownloadBinary: async () => null,
    cryptoEncrypt: async () => {
      throw new Error("encrypted sync is not used in this e2e test");
    },
    cryptoDecrypt: async () => {
      throw new Error("encrypted sync is not used in this e2e test");
    },
  };
  return { adapter, saved: () => JSON.parse(localBody) as DB };
}

describe("E2E: AI CLI + MCP task field parity over real WebDAV", () => {
  let tempDir = "";
  let cliPath = "";
  let mcpPath = "";
  let harness: WebdavHarness;
  let rawSettings: Record<string, unknown>;
  let env: Record<string, string>;
  let eventDate = "";
  let todoDue = "";
  let repeatEnd = "";
  let createdEvent: Task;
  let createdTodo: Task;

  beforeAll(async () => {
    eventDate = addDaysISO(todayISO(), 5);
    todoDue = addDaysISO(todayISO(), 3);
    repeatEnd = addDaysISO(todayISO(), 90);

    rawSettings = {
      profileName: "E2E Profile",
      webdavUser: USER,
      lastSyncAt: LAST_SYNC_AT,
      reminderEnabled: true,
      // Legacy single-window widget config: normalizeDb migrates this to
      // desktopWidgets locally, but the AI bridge must upload settings verbatim.
      desktopWidget: {
        enabled: true,
        viewKey: "myday",
        displayMode: "list",
      },
    };
    const lists = [
      {
        id: DEFAULT_LIST_ID,
        name: "任务",
        order: 0,
        createdAt: 1,
        updatedAt: 1,
        updatedBy: "dev_e2e",
      },
    ];
    // Server not yet started; placeholder URL is filled in after binding.
    harness = await createWebdavHarness({
      schemaVersion: 1,
      deviceId: "dev_e2e",
      lists,
      groups: [],
      tasks: [],
      shared: {},
      settings: rawSettings,
    });
    rawSettings.webdavUrl = harness.url;
    harness.setDocument({
      schemaVersion: 1,
      deviceId: "dev_e2e",
      lists,
      groups: [],
      tasks: [],
      shared: {},
      settings: rawSettings,
    });

    await mkdir(ARTIFACTS_ROOT, { recursive: true });
    tempDir = await mkdtemp(join(ARTIFACTS_ROOT, "e2e-agent-bridge-"));
    await build({
      entryPoints: {
        cli: join(REPO_ROOT, "apps", "agent-bridge", "src", "bin.ts"),
        mcp: join(REPO_ROOT, "apps", "agent-bridge", "src", "mcp-bin.ts"),
      },
      outdir: tempDir,
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node20",
      banner: { js: "#!/usr/bin/env node" },
      logLevel: "silent",
    });
    cliPath = join(tempDir, "cli.js");
    mcpPath = join(tempDir, "mcp.js");
    env = {
      TODO_WEBDAV_URL: harness.url,
      TODO_WEBDAV_USER: USER,
      TODO_WEBDAV_PASSWORD: PASS,
      TODO_AGENT_ID: "agent:e2e",
    };
  }, 60_000);

  afterAll(async () => {
    if (harness) await harness.close();
    if (tempDir) await rm(tempDir, { recursive: true, force: true });
  });

  it("creates events and rich todos via the CLI, preserves settings, and rejects invalid writes", async () => {
    // Exercise the ETag 412 retry path once over real HTTP.
    harness.failNextPutWith412();

    const eventResult = await runCliBinary(
      cliPath,
      [
        "add",
        "E2E 产品评审",
        "--kind",
        "event",
        "--start",
        eventDate,
        "--start-time",
        "14:00",
        "--due",
        eventDate,
        "--time",
        "15:30",
        "--notes",
        "会议备注",
        "--tag",
        "work",
        "--tag",
        " review ",
        "--tag",
        "work",
        "--reminders",
        JSON.stringify([{ kind: "offset", minutes: -15 }]),
      ],
      env,
    );
    expect(eventResult.result.code, eventResult.result.stderr).toBe(0);
    expect(eventResult.envelope.ok).toBe(true);
    expect(eventResult.envelope.uploaded).toBe(true);
    createdEvent = eventResult.envelope.data as Task;
    expect(createdEvent.kind).toBe("event");
    expect(createdEvent.startDate).toBe(eventDate);
    expect(createdEvent.startTime).toBe("14:00");
    expect(createdEvent.dueDate).toBe(eventDate);
    expect(createdEvent.dueTime).toBe("15:30");
    expect(createdEvent.notes).toBe("会议备注");
    expect(createdEvent.tags).toEqual(["work", "review"]);
    expect(createdEvent.reminders).toEqual([{ kind: "offset", minutes: -15 }]);
    expect(typeof createdEvent.reminderAt).toBe("number");
    expect(createdEvent.recurrence).toBeUndefined();
    expect(createdEvent.timeblock).toBeUndefined();

    const todoResult = await runCliBinary(
      cliPath,
      [
        "add",
        "E2E 整理周报",
        "--due",
        todoDue,
        "--time",
        "17:00",
        "--repeat",
        "weekly",
        "--repeat-interval",
        "2",
        "--repeat-weekday",
        "1,3,5",
        "--repeat-end",
        repeatEnd,
        "--repeat-basis",
        "completion",
        "--tag",
        "work",
        "--timeblock-date",
        todoDue,
        "--timeblock-start",
        "15:00",
        "--timeblock-end",
        "16:00",
        "--reminders",
        JSON.stringify([
          { kind: "offset", minutes: -30 },
          { kind: "dayOffset", days: -1, time: "09:00" },
        ]),
        "--step",
        "收集数据",
      ],
      env,
    );
    expect(todoResult.result.code, todoResult.result.stderr).toBe(0);
    expect(todoResult.envelope.ok).toBe(true);
    createdTodo = todoResult.envelope.data as Task;
    expect(createdTodo.kind).toBe("todo");
    expect(createdTodo.dueDate).toBe(todoDue);
    expect(createdTodo.dueTime).toBe("17:00");
    expect(createdTodo.tags).toEqual(["work"]);
    expect(createdTodo.recurrence).toEqual({
      freq: "weekly",
      interval: 2,
      byWeekday: [1, 3, 5],
      endDate: repeatEnd,
      basis: "completion",
      occurrenceIndex: 1,
    });
    expect(createdTodo.timeblock).toEqual({
      date: todoDue,
      startTime: "15:00",
      endTime: "16:00",
    });
    expect(createdTodo.reminders).toHaveLength(2);
    expect(createdTodo.steps.map((step) => step.title)).toEqual(["收集数据"]);

    const remoteAfterCreates = harness.db();
    expect(remoteAfterCreates.deviceId).toBe("dev_e2e");
    expect(remoteAfterCreates.settings).toEqual(rawSettings);
    expect(JSON.stringify(remoteAfterCreates.settings)).toBe(JSON.stringify(rawSettings));
    expect(remoteAfterCreates.settings).not.toHaveProperty("desktopWidgets");
    expect(remoteAfterCreates.tasks.map((task) => task.id).sort()).toEqual(
      [createdEvent.id, createdTodo.id].sort(),
    );

    // Rename a step through the CLI and verify human/JSON surfaces.
    const stepId = createdTodo.steps[0]!.id;
    const renamed = await runCliBinary(
      cliPath,
      ["step", "rename", createdTodo.id, stepId, "收集并核对数据"],
      env,
    );
    expect(renamed.result.code, renamed.result.stderr).toBe(0);
    expect(renamed.envelope.ok).toBe(true);
    expect((renamed.envelope.data as { title: string }).title).toBe("收集并核对数据");

    // Filters over real WebDAV.
    const events = await runCliBinary(cliPath, ["tasks", "--kind", "event"], env);
    expect(events.result.code, events.result.stderr).toBe(0);
    expect((events.envelope.data as Task[]).map((task) => task.id)).toEqual([
      createdEvent.id,
    ]);
    const tagged = await runCliBinary(
      cliPath,
      ["tasks", "--tag", " WORK "],
      env,
    );
    expect(tagged.result.code, tagged.result.stderr).toBe(0);
    expect((tagged.envelope.data as Task[]).map((task) => task.id).sort()).toEqual(
      [createdEvent.id, createdTodo.id].sort(),
    );

    // Invalid event writes fail before touching the remote document.
    const putsBefore = harness.puts;
    const badRecurrence = await runCliBinary(
      cliPath,
      [
        "add",
        "非法日程",
        "--kind",
        "event",
        "--start",
        eventDate,
        "--repeat",
        "daily",
      ],
      env,
    );
    expect(badRecurrence.result.code).toBe(2);
    expect(badRecurrence.envelope.ok).toBe(false);
    expect(badRecurrence.envelope.error?.code).toBe("INVALID_INPUT");

    const badTimeblock = await runCliBinary(
      cliPath,
      [
        "add",
        "非法日程",
        "--kind",
        "event",
        "--start",
        eventDate,
        "--timeblock-date",
        eventDate,
        "--timeblock-start",
        "09:00",
        "--timeblock-end",
        "10:00",
      ],
      env,
    );
    expect(badTimeblock.result.code).toBe(2);
    expect(badTimeblock.envelope.error?.code).toBe("INVALID_INPUT");
    expect(harness.puts).toBe(putsBefore);
  }, 60_000);

  it("serves full task-field tools over MCP HTTP and keeps settings intact", async () => {
    const mcp = await startMcpServerProcess(mcpPath, env);
    try {
      const toolNames = await mcp.client.listTools();
      expect(toolNames).toHaveLength(17);
      expect(toolNames).toContain("todo_update_step");

      const createResult = await mcp.client.callTool({
        name: "todo_create_task",
        arguments: {
          title: "E2E MCP 任务",
          dueDate: todoDue,
          notes: "来自 MCP",
          tags: [" mcp ", "work", "mcp"],
          recurrence: {
            freq: "monthly",
            interval: 1,
            basis: "schedule",
          },
          timeblock: {
            date: todoDue,
            startTime: "10:00",
            endTime: "11:30",
          },
          reminders: [{ kind: "dayOffset", days: 0, time: "09:00" }],
          steps: ["准备材料"],
        },
      });
      expect(createResult.ok, JSON.stringify(createResult)).toBe(true);
      const mcpTask = createResult.data as Task;
      expect(mcpTask.kind).toBe("todo");
      expect(mcpTask.tags).toEqual(["mcp", "work"]);
      expect(mcpTask.recurrence).toEqual({
        freq: "monthly",
        interval: 1,
        basis: "schedule",
        occurrenceIndex: 1,
      });
      expect(mcpTask.timeblock).toEqual({
        date: todoDue,
        startTime: "10:00",
        endTime: "11:30",
      });
      expect(mcpTask.notes).toBe("来自 MCP");

      const stepId = mcpTask.steps[0]!.id;
      const stepResult = await mcp.client.callTool({
        name: "todo_update_step",
        arguments: { taskId: mcpTask.id, stepId, title: "准备并复核材料", completed: true },
      });
      expect(stepResult.ok, JSON.stringify(stepResult)).toBe(true);
      expect(stepResult.data).toEqual(
        expect.objectContaining({ title: "准备并复核材料", completed: true }),
      );

      const updated = await mcp.client.callTool({
        name: "todo_update_task",
        arguments: {
          id: mcpTask.id,
          title: "E2E MCP 任务（已更新）",
          tags: ["final"],
          notes: "",
        },
      });
      expect(updated.ok, JSON.stringify(updated)).toBe(true);
      const updatedTask = updated.data as Task;
      expect(updatedTask.title).toBe("E2E MCP 任务（已更新）");
      expect(updatedTask.tags).toEqual(["final"]);
      expect(updatedTask.notes).toBeUndefined();

      const cleared = await mcp.client.callTool({
        name: "todo_update_task",
        arguments: {
          id: mcpTask.id,
          recurrence: null,
          timeblock: null,
          reminders: null,
        },
      });
      expect(cleared.ok, JSON.stringify(cleared)).toBe(true);
      const clearedTask = cleared.data as Task;
      expect(clearedTask.recurrence).toBeUndefined();
      expect(clearedTask.timeblock).toBeUndefined();
      expect(clearedTask.reminders).toBeUndefined();
      expect(clearedTask.reminderAt).toBeUndefined();

      const byEvent = await mcp.client.callTool({
        name: "todo_list_tasks",
        arguments: { kind: "event", tag: "review" },
      });
      expect(byEvent.ok).toBe(true);
      expect((byEvent.data as Task[]).map((task) => task.id)).toEqual([createdEvent.id]);

      const byTodoTag = await mcp.client.callTool({
        name: "todo_list_tasks",
        arguments: { kind: "todo", tag: "work" },
      });
      expect(byTodoTag.ok).toBe(true);
      expect((byTodoTag.data as Task[]).map((task) => task.id)).toEqual([createdTodo.id]);

      const putsBefore = harness.puts;
      const badEvent = await mcp.client.callTool({
        name: "todo_create_task",
        arguments: {
          title: "非法日程",
          kind: "event",
          startDate: eventDate,
          recurrence: { freq: "daily", interval: 1 },
        },
      });
      expect(badEvent.ok).toBe(false);
      expect(badEvent.error?.code).toBe("INVALID_INPUT");
      expect(harness.puts).toBe(putsBefore);

      const remote = harness.db();
      expect(remote.settings).toEqual(rawSettings);
      expect(JSON.stringify(remote.settings)).toBe(JSON.stringify(rawSettings));
      expect(remote.settings).not.toHaveProperty("desktopWidgets");
      const storedTodo = remote.tasks.find((task) => task.id === createdTodo.id);
      expect(storedTodo?.steps[0]?.title).toBe("收集并核对数据");
      const getsBeforeBatch = harness.gets;
      const batch = await mcp.client.callTool({
        name: "todo_batch",
        arguments: {
          operations: Array.from({ length: 50 }, (_, index) => ({
            op: "create", title: `Batch ${index}`,
          })),
        },
      });
      expect(batch.ok, JSON.stringify(batch)).toBe(true);
      expect(harness.gets - getsBeforeBatch).toBe(1);
      expect(harness.puts - putsBefore).toBe(1);
      expect(harness.db().tasks).toHaveLength(remote.tasks.length + 50);
      expect(harness.db().settings).toEqual(rawSettings);
    } finally {
      await mcp.client.close();
    }
  }, 60_000);

  it("round-trips AI data through the shared PC/mobile store and syncs back", async () => {
    const remoteBeforeStore = JSON.parse(harness.rawBody()) as DB;
    const pc = createMemoryAdapter(remoteBeforeStore);
    const pcStore = createTodoStore(pc.adapter);
    await pcStore.getState().init();

    const loadedTodo = pcStore
      .getState()
      .db.tasks.find((task) => task.id === createdTodo.id);
    const loadedEvent = pcStore
      .getState()
      .db.tasks.find((task) => task.id === createdEvent.id);
    expect(loadedTodo).toBeDefined();
    expect(loadedTodo?.tags).toEqual(["work"]);
    expect(loadedTodo?.recurrence?.freq).toBe("weekly");
    expect(loadedTodo?.timeblock?.startTime).toBe("15:00");
    expect(loadedTodo?.steps[0]?.title).toBe("收集并核对数据");
    expect(loadedEvent?.kind).toBe("event");
    expect(loadedEvent?.tags).toEqual(["work", "review"]);

    // PC creates an event and updates an AI-created todo, then syncs.
    const pcEventId = pcStore.getState().addTask({
      listId: DEFAULT_LIST_ID,
      title: "E2E PC 新建日程",
      kind: "event",
      startDate: addDaysISO(todayISO(), 7),
      startTime: "09:00",
      dueDate: addDaysISO(todayISO(), 7),
      dueTime: "10:00",
      importance: "high",
    });
    expect(pcEventId).toBeTruthy();
    pcStore.getState().updateTask(pcEventId!, {
      tags: ["pc"],
      notes: "从 PC 创建的日程",
    });
    pcStore.getState().updateTask(createdTodo.id, {
      tags: ["pc-sync"],
      timeblock: { date: todoDue, startTime: "10:00", endTime: "11:00" },
    });
    await pcStore.getState().syncNow();
    expect(pcStore.getState().sync.error).toBeNull();
    expect(pcStore.getState().sync.message).toBeTruthy();

    const remoteAfterPcSync = harness.db();
    const pcEvent = remoteAfterPcSync.tasks.find((task) => task.id === pcEventId);
    expect(pcEvent?.kind).toBe("event");
    expect(pcEvent?.tags).toEqual(["pc"]);
    expect(pcEvent?.notes).toBe("从 PC 创建的日程");
    expect(pcEvent?.startDate).toBe(addDaysISO(todayISO(), 7));
    expect(pcEvent?.startTime).toBe("09:00");
    expect(pcEvent?.dueTime).toBe("10:00");
    const syncedTodo = remoteAfterPcSync.tasks.find((task) => task.id === createdTodo.id);
    expect(syncedTodo?.tags).toEqual(["pc-sync"]);
    expect(syncedTodo?.timeblock).toEqual({
      date: todoDue,
      startTime: "10:00",
      endTime: "11:00",
    });

    // Mobile shares the same store shape: it sees both AI and PC data.
    const mobile = createMemoryAdapter(remoteAfterPcSync);
    const mobileStore = createTodoStore(mobile.adapter);
    await mobileStore.getState().init();
    const mobileTasks = mobileStore.getState().db.tasks;
    expect(mobileTasks.find((task) => task.id === pcEventId)?.title).toBe(
      "E2E PC 新建日程",
    );
    expect(mobileTasks.find((task) => task.id === createdTodo.id)?.timeblock)
      .toEqual({
        date: todoDue,
        startTime: "10:00",
        endTime: "11:00",
      });
    expect(mobileTasks.find((task) => task.id === createdEvent.id)?.dueTime).toBe(
      "15:30",
    );

    // The AI CLI sees the PC-created event and updated tags after app sync.
    const pcCreated = await runCliBinary(
      cliPath,
      ["tasks", "--kind", "event", "--tag", "pc"],
      env,
    );
    expect(pcCreated.result.code, pcCreated.result.stderr).toBe(0);
    expect((pcCreated.envelope.data as Task[]).map((task) => task.id)).toEqual([
      pcEventId,
    ]);
    const pcUpdated = await runCliBinary(cliPath, ["task", createdTodo.id], env);
    expect(pcUpdated.result.code, pcUpdated.result.stderr).toBe(0);
    expect((pcUpdated.envelope.data as Task).tags).toEqual(["pc-sync"]);
  }, 60_000);
});
