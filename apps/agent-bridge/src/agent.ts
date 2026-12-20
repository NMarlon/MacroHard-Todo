import {
  doSyncWith,
  fingerprint,
  resolveDataUrl,
  t,
  type DB,
  type MessageKey,
  type SyncTransport,
} from "@macrohard-todo/core";
import type { BridgeConfig } from "./config";
import { toSyncConfig } from "./config";
import {
  BridgeError,
  ENCRYPTED_REMOTE_MESSAGE,
  isBridgeError,
  redactCredentials,
  redactUrl,
} from "./errors";
import type { ChangeSummary, MutationOutcome } from "./mutations";
import { fetchRemote, type RemoteDocument } from "./remote";
import { createWebdavTransport } from "./transport";
import { uploadBatch } from "./batch";

const writes = new Map<string, Promise<void>>();

export interface MutateOptions {
  /** Use a caller-supplied transport (tests, custom agents). */
  transport?: SyncTransport;
  /** Compute the summary without touching the remote document. */
  dryRun?: boolean;
}

export interface MutateRemoteOutcome<T> {
  /** Value returned by the mutator (task, step, …). */
  result: T;
  /** Structured description of what changed. */
  summary: ChangeSummary;
  /** True when a change was uploaded to WebDAV. */
  uploaded: boolean;
  /** Human-readable sync result from `doSyncWith`. */
  syncMessage: string;
  /** The merged document after the sync (mutated document in dry-run). */
  db: DB;
  /** Non-blocking advisories produced by the mutator (e.g. reminder latency). */
  warnings?: string[];
}

function matchesMessage(message: string, key: MessageKey): boolean {
  return (
    message === t(key, undefined, "en") || message === t(key, undefined, "zh-CN")
  );
}

/**
 * Map errors thrown by core `doSyncWith` onto the bridge taxonomy.
 *
 * `doSyncWith` throws plain `Error`s with localized messages for conflict and
 * invalid-format cases, so those are matched before falling back to INTERNAL.
 */
function mapSyncError(error: unknown, url: string): BridgeError {
  if (isBridgeError(error)) return error;
  const message = error instanceof Error ? error.message : String(error);
  const displayUrl = redactUrl(url);

  if (matchesMessage(message, "sync.errConflict")) {
    return new BridgeError(
      "CONFLICT",
      `The todo document changed while the agent was writing and could not be resolved automatically. Nothing was saved; retry the operation. (${displayUrl})`,
      { url: displayUrl, cause: error },
    );
  }
  if (matchesMessage(message, "sync.errInvalidFormat")) {
    return new BridgeError(
      "REMOTE_INVALID",
      `The remote document at ${displayUrl} is not a valid MacroHard Todo data file.`,
      { url: displayUrl, cause: error },
    );
  }
  if (
    matchesMessage(message, "sync.errEncryptedNeedsPass") ||
    matchesMessage(message, "sync.errInvalidDecrypted") ||
    matchesMessage(message, "sync.errInvalidCipher")
  ) {
    return new BridgeError("ENCRYPTED_OR_INVALID_REMOTE", ENCRYPTED_REMOTE_MESSAGE, {
      url: displayUrl,
      cause: error,
    });
  }

  return new BridgeError(
    "INTERNAL",
    redactCredentials(`Unexpected sync failure: ${message}`),
    {
      url: displayUrl,
      cause: error,
    },
  );
}

/**
 * Download and validate the remote todo document without modifying it.
 */
export async function readRemote(
  config: BridgeConfig,
  transport: SyncTransport = createWebdavTransport(),
): Promise<RemoteDocument> {
  return fetchRemote(config, transport);
}

/**
 * Run a pure mutator against the downloaded remote document and persist the
 * result through core `doSyncWith` (ETag `If-Match` + single 412 retry).
 *
 * The mutator must return a `MutationOutcome`, i.e. the complete next document.
 */
export async function mutateRemote<T>(
  config: BridgeConfig,
  mutator: (db: DB) => MutationOutcome<T>,
  options: MutateOptions = {},
): Promise<MutateRemoteOutcome<T>> {
  const key = JSON.stringify([resolveDataUrl(config.webdavUrl), config.webdavUser]);
  const pending = writes.get(key) ?? Promise.resolve();
  const result = pending.then(() => writeRemote(config, mutator, options));
  const tail = result.then(() => undefined, () => undefined);
  writes.set(key, tail);
  try {
    return await result;
  } finally {
    if (writes.get(key) === tail) writes.delete(key);
  }
}

async function writeRemote<T>(
  config: BridgeConfig,
  mutator: (db: DB) => MutationOutcome<T>,
  options: MutateOptions,
): Promise<MutateRemoteOutcome<T>> {
  const transport = options.transport ?? createWebdavTransport();
  const remote = await fetchRemote(config, transport);
  const { db, rawSettings } = remote;
  const url = resolveDataUrl(config.webdavUrl);

  let outcome: MutationOutcome<T>;
  try {
    outcome = mutator(db);
  } catch (error) {
    if (isBridgeError(error)) throw error;
    const detail = error instanceof Error ? error.message : String(error);
    throw new BridgeError(
      "INTERNAL",
      redactCredentials(`Failed to apply the requested change: ${detail}`),
      { url: redactUrl(url), cause: error },
    );
  }
  const summary = outcome.summary;
  const result = outcome.result;

  if (options.dryRun) {
    return {
      result,
      summary,
      uploaded: false,
      syncMessage: "Dry run: no changes were uploaded.",
      db: outcome.db,
      warnings: outcome.warnings,
    };
  }

  if (fingerprint(outcome.db) === fingerprint(db)) {
    return {
      result,
      summary,
      uploaded: false,
      syncMessage: "No changes to upload.",
      db: outcome.db,
      warnings: outcome.warnings,
    };
  }

  // `normalizeDb` may add defaults or migrate legacy settings (e.g.
  // `desktopWidget` → `desktopWidgets`). Upload the original remote settings
  // verbatim so AI writes never rewrite user settings.
  const uploadDb: DB =
    rawSettings !== undefined
      ? { ...outcome.db, settings: rawSettings as DB["settings"] }
      : outcome.db;

  try {
    const sync = summary.action === "task.batch"
      ? await uploadBatch(config, transport, remote, outcome)
      : await doSyncWith(uploadDb, toSyncConfig(config), transport);
    return {
      result,
      summary,
      uploaded: sync.uploaded,
      syncMessage: sync.message,
      db: sync.db,
      warnings: outcome.warnings,
    };
  } catch (error) {
    throw mapSyncError(error, url);
  }
}
