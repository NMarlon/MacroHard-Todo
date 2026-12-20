import { DEFAULT_LIST_ID, resolveDataUrl, type DB, type SyncTransport } from "@macrohard-todo/core";
import * as z from "zod";
import type { BridgeConfig } from "./config";
import { BridgeError, isBridgeError } from "./errors";
import { completeTask, createTask, deleteTask, updateTask, type MutationOutcome } from "./mutations";
import { fetchRemote, type RemoteDocument } from "./remote";

const id = z.string().trim().min(1);
const fields = {
  title: id.optional(),
  notes: z.string().optional(),
  dueDate: z.string().optional(),
  dueTime: z.string().optional(),
  importance: z.enum(["normal", "high"]).optional(),
  tags: z.array(z.string()).optional(),
};
export const batchSchema = z.object({
  operations: z.array(z.discriminatedUnion("op", [
    z.object({ ...fields, op: z.literal("create"), title: id, listId: id.optional(),
      steps: z.array(id).optional(), myDay: z.boolean().optional() }).strict(),
    z.object({ ...fields, op: z.literal("update"), id,
      dueDate: fields.dueDate.nullable(), dueTime: fields.dueTime.nullable() }).strict(),
    z.object({ op: z.literal("complete"), id, completed: z.boolean().optional() }).strict(),
    z.object({ op: z.literal("delete"), id }).strict(),
  ])).min(1),
  confirm: z.boolean().optional(),
}).strict();
type Batch = z.infer<typeof batchSchema>;

function applyOne(db: DB, item: Batch["operations"][number], agent: string) {
  switch (item.op) {
    case "create":
      return createTask(db, { ...item, listId: item.listId ?? DEFAULT_LIST_ID }, agent);
    case "update": {
      const { op, id, ...patch } = item;
      if (!Object.keys(patch).length) throw new BridgeError("INVALID_INPUT", "Empty update.");
      return updateTask(db, id, patch, agent);
    }
    case "complete": return completeTask(db, item.id, item.completed ?? true, agent);
    case "delete": return deleteTask(db, item.id, agent);
  }
}

export function applyBatch(db: DB, batch: Batch, agent: string) {
  if (!batch.confirm && batch.operations.some(item => item.op === "delete")) {
    throw new BridgeError("INVALID_INPUT", "Batch deletion requires confirm: true (CLI --yes).");
  }
  const taskIds = new Set<string>();
  const result = batch.operations.map((item, index) => {
    try {
      const next = applyOne(db, item, agent);
      db = next.db;
      next.summary.taskIds.forEach(id => taskIds.add(id));
      return { index, op: item.op, id: next.result.id };
    } catch (error) {
      if (!isBridgeError(error)) throw error;
      throw new BridgeError(error.code, `operations[${index}]: ${error.message}`);
    }
  });
  return { db, result, summary: { action: "task.batch", taskIds: [...taskIds] } };
}

/** Rebase only touched entities. Never regenerate IDs or replay recurrence on retry. */
function rebase(base: DB, latest: DB, outcome: MutationOutcome<unknown>): DB {
  const ids = new Set(outcome.summary.taskIds);
  const changed = outcome.db.tasks.filter(task => ids.has(task.id));
  for (const task of changed) {
    const before = base.tasks.find(t => t.id === task.id);
    const current = latest.tasks.find(t => t.id === task.id);
    if (JSON.stringify(before) !== JSON.stringify(current) ||
        (!before && task.occurrenceKey && latest.tasks.some(t => !t.deletedAt && t.occurrenceKey === task.occurrenceKey)) ||
        !latest.lists.some(list => list.id === task.listId && !list.deletedAt)) {
      throw new BridgeError("CONFLICT", `Task ${task.id} or its list changed. Refresh before retrying.`);
    }
  }
  const replacements = new Map(changed.map(task => [task.id, task]));
  const tasks = latest.tasks.map(task => {
    const replacement = replacements.get(task.id);
    replacements.delete(task.id);
    return replacement ?? task;
  });
  return { ...latest, tasks: [...tasks, ...replacements.values()] };
}

function supportsBatchWrite(url: string, tag: string): boolean {
  if (/^"[!#-~\x80-\xff]*"$/.test(tag)) return true;
  // Jianguoyun compares the bare token verbatim. Adding quotes causes a 412.
  return new URL(url).origin === "https://dav.jianguoyun.com" &&
    /^[A-Za-z0-9._-]+$/.test(tag);
}

export async function uploadBatch(config: BridgeConfig, transport: SyncTransport,
  initial: RemoteDocument, outcome: MutationOutcome<unknown>) {
  let remote = initial;
  let db = outcome.db;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!remote.etag || !supportsBatchWrite(config.webdavUrl, remote.etag)) {
      throw new BridgeError("CONFLICT", "Batch requires a supported ETag for conditional writes. Use single-task commands.");
    }
    const body = JSON.stringify({ ...db, settings: remote.rawSettings });
    const response = await transport.webdavUpload(resolveDataUrl(config.webdavUrl),
      config.webdavUser, config.webdavPassword, body, remote.etag);
    if (!response.precondition) return { db, uploaded: true, message: "Batch uploaded." };
    if (attempt === 0) {
      remote = await fetchRemote(config, transport);
      db = rebase(initial.db, remote.db, outcome);
    }
  }
  throw new BridgeError("CONFLICT", "Batch conflicted twice. Refresh before retrying.");
}
