/**
 * Argument parsing and value normalisation for the `todo` CLI.
 *
 * Kept separate from `cli.ts` so the command dispatch stays readable and the
 * date/flag rules can be unit-tested without touching the network layer.
 */
import { parseArgs } from "node:util";
import {
  addDaysISO,
  sanitizeTaskTimeblock,
  todayISO,
  type RecurrenceRule,
  type TaskReminder,
  type TaskTimeblock,
} from "@macrohard-todo/core";
import { BridgeError } from "./errors";
import { validateRecurrenceRule, validateTaskReminders } from "./mutations";

const OPTIONS = {
  json: { type: "boolean" },
  "dry-run": { type: "boolean" },
  agent: { type: "string" },
  help: { type: "boolean", short: "h" },
  myday: { type: "boolean" },
  today: { type: "boolean" },
  overdue: { type: "boolean" },
  completed: { type: "boolean" },
  list: { type: "string" },
  group: { type: "string" },
  confirm: { type: "boolean" },
  search: { type: "string" },
  start: { type: "string" },
  "start-time": { type: "string" },
  due: { type: "string" },
  time: { type: "string" },
  "all-day": { type: "boolean" },
  importance: { type: "string" },
  kind: { type: "string" },
  notes: { type: "string" },
  step: { type: "string", multiple: true },
  title: { type: "string" },
  date: { type: "string" },
  remove: { type: "boolean" },
  yes: { type: "boolean" },
  tag: { type: "string", multiple: true },
  "no-tags": { type: "boolean" },
  repeat: { type: "string" },
  "repeat-interval": { type: "string" },
  "repeat-weekday": { type: "string", multiple: true },
  "repeat-end": { type: "string" },
  "repeat-basis": { type: "string" },
  "no-repeat": { type: "boolean" },
  "timeblock-date": { type: "string" },
  "timeblock-start": { type: "string" },
  "timeblock-end": { type: "string" },
  "no-timeblock": { type: "boolean" },
  remind: { type: "string" },
  "remind-in": { type: "string" },
  "no-remind": { type: "boolean" },
  reminders: { type: "string" },
  timezone: { type: "string" },
} as const;

export interface CliFlags {
  json: boolean;
  dryRun: boolean;
  help: boolean;
  agent: string | undefined;
  myday: boolean;
  today: boolean;
  overdue: boolean;
  completed: boolean;
  list: string | undefined;
  group: string | undefined;
  confirm: boolean;
  search: string | undefined;
  start: string | undefined;
  startTime: string | undefined;
  due: string | undefined;
  time: string | undefined;
  allDay: boolean | undefined;
  importance: string | undefined;
  kind: string | undefined;
  notes: string | undefined;
  steps: string[];
  title: string | undefined;
  date: string | undefined;
  remove: boolean;
  yes: boolean;
  tags: string[];
  noTags: boolean;
  repeat: string | undefined;
  repeatInterval: string | undefined;
  repeatWeekdays: string[];
  repeatEnd: string | undefined;
  repeatBasis: string | undefined;
  noRepeat: boolean;
  timeblockDate: string | undefined;
  timeblockStart: string | undefined;
  timeblockEnd: string | undefined;
  noTimeblock: boolean;
  remind: string | undefined;
  remindIn: string | undefined;
  noRemind: boolean;
  reminders: string | undefined;
  timezone: string | undefined;
}

export interface ParsedCli {
  /** First positional, e.g. `add`. `undefined` when no command was given. */
  command: string | undefined;
  /** Positionals after the command (a step subcommand lives in `args[0]`). */
  args: string[];
  flags: CliFlags;
}

interface ParsedValues {
  json?: boolean;
  "dry-run"?: boolean;
  agent?: string;
  help?: boolean;
  myday?: boolean;
  today?: boolean;
  overdue?: boolean;
  completed?: boolean;
  list?: string;
  group?: string;
  confirm?: boolean;
  search?: string;
  start?: string;
  "start-time"?: string;
  due?: string;
  time?: string;
  "all-day"?: boolean;
  importance?: string;
  kind?: string;
  notes?: string;
  step?: string[];
  title?: string;
  date?: string;
  remove?: boolean;
  yes?: boolean;
  tag?: string[];
  "no-tags"?: boolean;
  repeat?: string;
  "repeat-interval"?: string;
  "repeat-weekday"?: string[];
  "repeat-end"?: string;
  "repeat-basis"?: string;
  "no-repeat"?: boolean;
  "timeblock-date"?: string;
  "timeblock-start"?: string;
  "timeblock-end"?: string;
  "no-timeblock"?: boolean;
  remind?: string;
  "remind-in"?: string;
  "no-remind"?: boolean;
  reminders?: string;
  timezone?: string;
}

/**
 * Parse argv. `node:util.parseArgs` is strict, so typos such as `--jsno`
 * fail loudly instead of being silently ignored.
 */
export function parseCliArgs(argv: string[]): ParsedCli {
  let values: ParsedValues;
  let positionals: string[];
  try {
    const parsed = parseArgs({
      args: argv,
      options: OPTIONS,
      allowPositionals: true,
      strict: true,
    });
    values = parsed.values;
    positionals = parsed.positionals;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new BridgeError("INVALID_INPUT", `Invalid command line: ${detail}`);
  }

  return {
    command: positionals[0],
    args: positionals.slice(1),
    flags: {
      json: values.json === true,
      dryRun: values["dry-run"] === true,
      help: values.help === true,
      agent: values.agent,
      myday: values.myday === true,
      today: values.today === true,
      overdue: values.overdue === true,
      completed: values.completed === true,
      list: values.list,
      group: values.group,
      confirm: values.confirm === true,
      search: values.search,
      start: values.start,
      startTime: values["start-time"],
      due: values.due,
      time: values.time,
      allDay: values["all-day"],
      importance: values.importance,
      kind: values.kind,
      notes: values.notes,
      steps: Array.isArray(values.step) ? values.step : [],
      title: values.title,
      date: values.date,
      remove: values.remove === true,
      yes: values.yes === true,
      tags: Array.isArray(values.tag) ? values.tag : [],
      noTags: values["no-tags"] === true,
      repeat: values.repeat,
      repeatInterval: values["repeat-interval"],
      repeatWeekdays: Array.isArray(values["repeat-weekday"])
        ? values["repeat-weekday"]
        : [],
      repeatEnd: values["repeat-end"],
      repeatBasis: values["repeat-basis"],
      noRepeat: values["no-repeat"] === true,
      timeblockDate: values["timeblock-date"],
      timeblockStart: values["timeblock-start"],
      timeblockEnd: values["timeblock-end"],
      noTimeblock: values["no-timeblock"] === true,
      remind: values.remind,
      remindIn: values["remind-in"],
      noRemind: values["no-remind"] === true,
      reminders: values.reminders,
      timezone: values.timezone,
    },
  };
}

/**
 * Turn a required positional into its value or fail with usage guidance.
 */
export function requireArg(value: string | undefined, name: string): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new BridgeError(
      "INVALID_INPUT",
      `Missing ${name}. Run todo --help for usage.`,
    );
  }
  return trimmed;
}

/**
 * Resolve `today`, `tomorrow` or `YYYY-MM-DD` (local calendar) to an ISO date.
 * Calendar validity is enforced by the backend mutators.
 */
export function resolveDateArg(value: string): string {
  const trimmed = value.trim();
  const normalized = trimmed.toLowerCase();
  if (normalized === "today") return todayISO();
  if (normalized === "tomorrow") return addDaysISO(todayISO(), 1);
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  throw new BridgeError(
    "INVALID_INPUT",
    `Invalid date "${value}". Use today, tomorrow or YYYY-MM-DD.`,
  );
}

/** Resolve an empty value (used to clear a field) to `undefined`. */
export function optionalDate(value: string | undefined): string | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  return resolveDateArg(value);
}

/** Validate a 24-hour `HH:mm` time. */
export function resolveTimeArg(value: string): string {
  const trimmed = value.trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) {
    throw new BridgeError(
      "INVALID_INPUT",
      `Invalid time "${value}". Use HH:mm in 24-hour time.`,
    );
  }
  return trimmed;
}

/** Resolve an empty time (used to clear a field) to `undefined`. */
export function optionalTime(value: string | undefined): string | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  return resolveTimeArg(value);
}

export function parseImportance(value: string): "normal" | "high" {
  const normalized = value.trim().toLowerCase();
  if (normalized === "normal" || normalized === "high") return normalized;
  throw new BridgeError(
    "INVALID_INPUT",
    `Invalid importance "${value}". Use normal or high.`,
  );
}

export function parseKind(value: string): "todo" | "event" {
  const normalized = value.trim().toLowerCase();
  if (normalized === "todo" || normalized === "event") return normalized;
  throw new BridgeError(
    "INVALID_INPUT",
    `Invalid kind "${value}". Use todo or event.`,
  );
}

export type RecurrenceFlagInput = { clear: true } | { rule: RecurrenceRule };
export type TimeblockFlagInput = { clear: true } | { timeblock: TaskTimeblock };

const REPEAT_FREQS = new Set([
  "daily",
  "weekly",
  "monthly",
  "yearly",
  "cn_workday",
]);

/**
 * Translate `--repeat*` flags into a full recurrence rule.
 *
 * Returns `null` when no recurrence flag is present, `{ clear: true }` for
 * `--no-repeat`, or a validated rule. Repeat detail flags without `--repeat`
 * are rejected explicitly instead of guessing a frequency.
 */
export function parseRecurrenceFlags(flags: CliFlags): RecurrenceFlagInput | null {
  const hasDetail =
    flags.repeatInterval !== undefined ||
    flags.repeatWeekdays.length > 0 ||
    flags.repeatEnd !== undefined ||
    flags.repeatBasis !== undefined;
  if (flags.noRepeat) {
    if (flags.repeat !== undefined || hasDetail) {
      throw new BridgeError(
        "INVALID_INPUT",
        "Use either --no-repeat or --repeat options, not both.",
      );
    }
    return { clear: true };
  }
  if (flags.repeat === undefined) {
    if (hasDetail) {
      throw new BridgeError(
        "INVALID_INPUT",
        "--repeat-interval, --repeat-weekday, --repeat-end and --repeat-basis require --repeat <freq>.",
      );
    }
    return null;
  }

  const freq = flags.repeat.trim().toLowerCase();
  if (!REPEAT_FREQS.has(freq)) {
    throw new BridgeError(
      "INVALID_INPUT",
      `Invalid repeat frequency "${flags.repeat}". Use daily, weekly, monthly, yearly or cn_workday.`,
    );
  }

  let interval = 1;
  if (flags.repeatInterval !== undefined) {
    const trimmed = flags.repeatInterval.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new BridgeError(
        "INVALID_INPUT",
        `Invalid repeat interval "${flags.repeatInterval}". Use a positive integer.`,
      );
    }
    interval = Number(trimmed);
    if (!Number.isSafeInteger(interval) || interval < 1) {
      throw new BridgeError(
        "INVALID_INPUT",
        `Invalid repeat interval "${flags.repeatInterval}". Use a positive integer.`,
      );
    }
  }

  let byWeekday: number[] | undefined;
  if (flags.repeatWeekdays.length > 0) {
    const weekdays: number[] = [];
    for (const raw of flags.repeatWeekdays) {
      for (const part of raw.split(",")) {
        const token = part.trim();
        if (!token) continue;
        if (!/^[0-6]$/.test(token)) {
          throw new BridgeError(
            "INVALID_INPUT",
            `Invalid weekday "${token}". Use 0 (Sunday) through 6 (Saturday).`,
          );
        }
        const day = Number(token);
        if (!weekdays.includes(day)) weekdays.push(day);
      }
    }
    if (weekdays.length > 0) byWeekday = weekdays;
  }

  const endDate =
    flags.repeatEnd !== undefined ? resolveDateArg(flags.repeatEnd) : undefined;

  let basis: "schedule" | "completion" | undefined;
  if (flags.repeatBasis !== undefined) {
    const normalized = flags.repeatBasis.trim().toLowerCase();
    if (normalized !== "schedule" && normalized !== "completion") {
      throw new BridgeError(
        "INVALID_INPUT",
        `Invalid repeat basis "${flags.repeatBasis}". Use schedule or completion.`,
      );
    }
    basis = normalized;
  }

  const rule = validateRecurrenceRule({
    freq,
    interval,
    ...(byWeekday ? { byWeekday } : {}),
    ...(endDate !== undefined ? { endDate } : {}),
    ...(basis ? { basis } : {}),
  });
  return { rule };
}

/**
 * Translate `--timeblock-*` flags into a validated timeblock. All three date
 * and time flags must be supplied together; `--no-timeblock` clears instead.
 */
export function parseTimeblockFlags(flags: CliFlags): TimeblockFlagInput | null {
  const hasAny =
    flags.timeblockDate !== undefined ||
    flags.timeblockStart !== undefined ||
    flags.timeblockEnd !== undefined;
  if (flags.noTimeblock) {
    if (hasAny) {
      throw new BridgeError(
        "INVALID_INPUT",
        "Use either --no-timeblock or --timeblock-* options, not both.",
      );
    }
    return { clear: true };
  }
  if (!hasAny) return null;
  if (
    flags.timeblockDate === undefined ||
    flags.timeblockStart === undefined ||
    flags.timeblockEnd === undefined
  ) {
    throw new BridgeError(
      "INVALID_INPUT",
      "--timeblock-date, --timeblock-start and --timeblock-end must be provided together.",
    );
  }
  const timeblock = sanitizeTaskTimeblock({
    date: resolveDateArg(flags.timeblockDate),
    startTime: resolveTimeArg(flags.timeblockStart),
    endTime: resolveTimeArg(flags.timeblockEnd),
  });
  if (!timeblock) {
    throw new BridgeError(
      "INVALID_INPUT",
      "Invalid timeblock: endTime must be later than startTime.",
    );
  }
  return { timeblock };
}

/** Parse `--reminders <json>` as a validated `TaskReminder[]` payload. */
export function parseRemindersJson(value: string): TaskReminder[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new BridgeError(
      "INVALID_INPUT",
      "--reminders must be a JSON array of reminder objects, e.g. '[{\"kind\":\"offset\",\"minutes\":-15}]'.",
    );
  }
  return validateTaskReminders(parsed);
}
