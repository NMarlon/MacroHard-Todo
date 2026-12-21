// Run from the repo root after npm run agent:build. No registry or live WebDAV.
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const exec = promisify(execFile);
const { version } = JSON.parse(await readFile("package.json", "utf8"));
const artifacts = resolve(".test-artifacts", "release", version);
await mkdir(artifacts, { recursive: true });
const archive = join(artifacts, "macrohard-todo-mcp-" + version + ".tgz");
function npm(cwd, args) {
  execFileSync("npm", args, { cwd, shell: process.platform === "win32", stdio: "inherit" });
}
const work = await mkdtemp(join(tmpdir(), "macrohard-bridge-"));
const client = new Client({ name: "candidate-check", version });
const settings = { lastSyncAt: 123456, language: "zh-CN" };
let db = {
  schemaVersion: 1, deviceId: "test-device", settings, groups: [], tasks: [], shared: {},
  lists: [{ id: "list_default", name: "Test", order: 0, createdAt: 1, updatedAt: 1, updatedBy: "test-device" }],
};
const calls = [];
let generation = 1;
const server = createServer(async (req, res) => {
  calls.push(req.method);
  const tag = '"v' + generation + '"';
  if (req.url !== "/MacroHardTodo/data.json") return res.writeHead(404).end();
  if (req.method === "GET") {
    return res.writeHead(200, { ETag: tag, "Content-Type": "application/json" }).end(JSON.stringify(db));
  }
  if (req.method !== "PUT") return res.writeHead(405).end();
  if (req.headers["if-match"] !== tag) return res.writeHead(412).end();
  let body = "";
  for await (const chunk of req.setEncoding("utf8")) body += chunk;
  db = JSON.parse(body);
  generation++;
  res.writeHead(204).end();
});

try {
  npm("apps/agent-bridge", ["pack", "--offline", "--ignore-scripts", "--pack-destination", "../../.test-artifacts/release/" + version]);
  console.log("SHA256", createHash("sha256").update(await readFile(archive)).digest("hex"), archive);
  await copyFile(archive, join(work, "candidate.tgz"));
  await writeFile(join(work, "package.json"), '{"private":true}');
  npm(work, ["install", "--offline", "--no-audit", "--no-fund", "--ignore-scripts", "./candidate.tgz"]);
  const root = join(work, "node_modules", "macrohard-todo-mcp");
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  assert.equal(manifest.version, version);
  const cli = join(root, manifest.bin.todo);
  const mcp = join(root, manifest.bin["macrohard-todo-mcp"]);
  for (const path of [cli, mcp]) {
    const { stdout } = await exec(process.execPath, [path, "--version"], { cwd: work, timeout: 15000 });
    assert.equal(stdout.trim(), version);
  }
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const env = {
    TODO_WEBDAV_URL: "http://127.0.0.1:" + server.address().port + "/",
    TODO_WEBDAV_USER: "fixture",
    TODO_WEBDAV_PASSWORD: "fixture",
  };
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], cwd: work, env }));
  assert.equal(client.getServerVersion().version, version);
  assert.ok((await client.listTools()).tools.some(tool => tool.name === "todo_batch"));
  console.log("CLI, MCP and handshake verified", version);

  async function batch(kind, operations, confirm = false, valid = true) {
    calls.length = 0;
    const before = JSON.stringify(db);
    let result;
    if (kind === "CLI") {
      const args = [cli, "batch", JSON.stringify(operations), "--json"];
      if (confirm) args.push("--yes");
      const output = await exec(process.execPath, args, { cwd: work, env, timeout: 15000 })
        .catch(error => {
          if (valid || !error.stdout) throw error;
          return error;
        });
      result = JSON.parse(output.stdout);
    } else {
      const response = await client.callTool({ name: "todo_batch", arguments: { operations, confirm } });
      result = JSON.parse(response.content[0].text);
    }
    assert.equal(result.ok, valid, JSON.stringify(result.error));
    if (valid) {
      assert.deepEqual(calls, ["GET", "PUT"]);
      assert.equal(result.uploaded, true);
      assert.equal(result.data.length, operations.length);
    } else {
      assert.ok(calls.every(method => method === "GET"));
      assert.equal(JSON.stringify(db), before);
    }
    assert.deepEqual(db.settings, settings);
    assert.equal(db.deviceId, "test-device");
    console.log(kind, operations.length, valid ? "accepted" : "rejected", calls.join(" "));
  }

  for (const kind of ["CLI", "MCP"]) {
    for (const size of [50, 100]) {
      const before = db.tasks.length;
      await batch(kind, Array.from({ length: size }, (_, i) => ({ op: "create", title: kind + size + "-" + i })));
      assert.equal(db.tasks.length, before + size);
      assert.equal(new Set(db.tasks.map(task => task.id)).size, db.tasks.length);
    }
    const [a, b, c] = db.tasks.slice(-3);
    const edit = { op: "update", id: a.id, title: "更新 " + kind };
    const remove = { op: "delete", id: c.id };
    await batch(kind, [edit, remove], false, false);
    await batch(kind, [edit, { op: "complete", id: "unknown" }], false, false);
    await batch(kind, [edit, { op: "complete", id: b.id }, remove], true);
    assert.equal(db.tasks.find(task => task.id === a.id).title, edit.title);
    assert.ok(db.tasks.find(task => task.id === b.id).completed);
    assert.ok(db.tasks.find(task => task.id === c.id).deletedAt);
  }
  console.log("PASS P0-05", db.tasks.length, "distinct IDs");
} finally {
  await client.close();
  server.close();
  server.closeAllConnections();
  await rm(work, { recursive: true, force: true });
}
