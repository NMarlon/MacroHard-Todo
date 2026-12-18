import { match as pinyinMatch } from "pinyin-pro";
import { isEventTask, isTaskOverdueOnDate } from "./schedule";
import type { Task } from "./model";

export interface SearchMatchOptions {
  /** 任务所属清单的本地化名称（可选，传入后支持按清单名检索） */
  listName?: string;
}

export type SearchMatchField =
  | "title"
  | "step"
  | "note"
  | "tag"
  | "attachment"
  | "list";

export interface SearchMatchSnippet {
  field: SearchMatchField;
  text: string;
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

export type SearchFilter =
  | "all"
  | "todo"
  | "event"
  | "important"
  | "attachment"
  | "overdue"
  | "completed";

export interface SearchHit {
  task: Task;
  score: number;
  snippet: SearchMatchSnippet | null;
}

export interface GroupedSearchResults {
  events: SearchHit[];
  todos: SearchHit[];
  completed: SearchHit[];
  total: number;
}

export const RECENT_SEARCHES_KEY = "macrohard-todo:recent-searches";
export const MAX_RECENT_SEARCHES = 8;

export function normalizeQuery(q: string): string {
  return q.trim().toLowerCase();
}

export function tokenizeQuery(q: string): string[] {
  const normalized = normalizeQuery(q);
  if (!normalized) return [];
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of normalized.split(/\s+/)) {
    if (part && !seen.has(part)) {
      seen.add(part);
      tokens.push(part);
    }
  }
  return tokens;
}

function activeStepTitles(task: Task): string[] {
  return task.steps.filter((s) => !s.deletedAt).map((s) => s.title);
}

function activeAttachmentNames(task: Task): string[] {
  return (task.attachments ?? [])
    .filter((a) => !a.deletedAt && a.name)
    .map((a) => a.name);
}

const HAS_CJK_RE = /[\u3400-\u9fff]/;
const ASCII_ALPHA_RE = /[a-z]/;

function findPinyinIndices(text: string, token: string): number[] | null {
  if (!text || !token || !ASCII_ALPHA_RE.test(token) || !HAS_CJK_RE.test(text)) {
    return null;
  }
  const matched = pinyinMatch(text, token, { continuous: true });
  return matched && matched.length > 0 ? matched : null;
}

function textMatchesToken(text: string, token: string): boolean {
  if (!text) return false;
  if (text.toLowerCase().includes(token)) return true;
  return findPinyinIndices(text, token) !== null;
}

function taskSearchFields(task: Task, options?: SearchMatchOptions): string[] {
  const fields: string[] = [task.title];
  if (task.notes) fields.push(task.notes);
  if (options?.listName) fields.push(options.listName);
  if (task.tags?.length) fields.push(...task.tags);
  fields.push(...activeStepTitles(task));
  fields.push(...activeAttachmentNames(task));
  return fields;
}

export function matchesQuery(
  task: Task,
  query: string,
  options?: SearchMatchOptions,
): boolean {
  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) return true;
  const fields = taskSearchFields(task, options);
  return tokens.every((part) => fields.some((field) => textMatchesToken(field, part)));
}

function clipAroundMatch(raw: string, token: string, radius = 26): string {
  const compact = raw.replace(/\s+/g, " ").trim();
  let idx = compact.toLowerCase().indexOf(token);
  let len = token.length;
  if (idx < 0) {
    const py = findPinyinIndices(compact, token);
    if (py) {
      idx = py[0];
      len = py[py.length - 1] - py[0] + 1;
    }
  }
  if (idx < 0 || compact.length <= radius * 2 + len) return compact;
  const start = Math.max(0, idx - radius);
  const end = Math.min(compact.length, idx + len + radius);
  return `${start > 0 ? "…" : ""}${compact.slice(start, end)}${end < compact.length ? "…" : ""}`;
}

/**
 * 若标题未能覆盖全部搜索词，提取首个命中非标题字段的简短上下文摘要，帮助用户理解「为何命中」。
 */
export function extractSearchSnippet(
  task: Task,
  query: string,
  options?: SearchMatchOptions,
): SearchMatchSnippet | null {
  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) return null;
  const missingTokens = tokens.filter((tok) => !textMatchesToken(task.title, tok));
  if (missingTokens.length === 0) return null;

  const candidates: Array<{ field: SearchMatchField; values: string[] }> = [
    { field: "step", values: activeStepTitles(task) },
    { field: "tag", values: task.tags ?? [] },
    { field: "note", values: task.notes ? [task.notes] : [] },
    { field: "attachment", values: activeAttachmentNames(task) },
    { field: "list", values: options?.listName ? [options.listName] : [] },
  ];

  for (const { field, values } of candidates) {
    for (const value of values) {
      const hitToken = missingTokens.find((tok) => textMatchesToken(value, tok));
      if (hitToken) {
        return {
          field,
          text:
            field === "note" || field === "step"
              ? clipAroundMatch(value, hitToken)
              : value.trim(),
        };
      }
    }
  }
  return null;
}

/** 将文本拆分为普通片段与高亮片段（支持原文子串与中文拼音/首字母命中，安全处理多词与重叠区间）。 */
export function splitHighlightSegments(
  text: string,
  query: string,
): HighlightSegment[] {
  const tokens = tokenizeQuery(query);
  if (!text || tokens.length === 0) return [{ text, match: false }];
  const lower = text.toLowerCase();
  const ranges: Array<[number, number]> = [];
  for (const tok of tokens) {
    let from = 0;
    let foundDirect = false;
    while (from < lower.length) {
      const idx = lower.indexOf(tok, from);
      if (idx < 0) break;
      ranges.push([idx, idx + tok.length]);
      from = idx + tok.length;
      foundDirect = true;
    }
    if (!foundDirect) {
      const py = findPinyinIndices(text, tok);
      if (py) {
        for (const index of py) {
          ranges.push([index, index + 1]);
        }
      }
    }
  }
  if (ranges.length === 0) return [{ text, match: false }];
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of ranges) {
    const prev = merged[merged.length - 1];
    if (prev && start <= prev[1]) {
      prev[1] = Math.max(prev[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), match: false });
    }
    segments.push({ text: text.slice(start, end), match: true });
    cursor = end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), match: false });
  }
  return segments;
}

function scoreTask(
  task: Task,
  query: string,
  tokens: string[],
  listName?: string,
): number {
  const titleLower = task.title.toLowerCase();
  const full = normalizeQuery(query);
  let score = 0;
  if (titleLower === full) score += 200;
  else if (titleLower.startsWith(full)) score += 140;
  else if (titleLower.includes(full)) score += 100;

  let titleHits = 0;
  for (const tok of tokens) {
    if (titleLower.includes(tok)) {
      titleHits += 1;
      score += titleLower.startsWith(tok) ? 35 : 22;
    } else {
      const py = findPinyinIndices(task.title, tok);
      if (py) {
        titleHits += 1;
        score += py[0] === 0 ? 28 : 16;
      }
    }
  }
  if (titleHits === tokens.length) score += 40;

  const tags = task.tags ?? [];
  for (const tok of tokens) {
    if (tags.some((t) => textMatchesToken(t, tok))) score += 12;
    if (listName && textMatchesToken(listName, tok)) score += 10;
  }
  if (task.importance === "high") score += 4;
  return score;
}

function matchesFilter(
  task: Task,
  filter: SearchFilter,
  today: string,
): boolean {
  const isEvent = isEventTask(task);
  switch (filter) {
    case "all":
      return true;
    case "todo":
      return !isEvent && !task.completed;
    case "event":
      return isEvent;
    case "important":
      return task.importance === "high";
    case "attachment":
      return activeAttachmentNames(task).length > 0;
    case "overdue":
      return !isEvent && !task.completed && isTaskOverdueOnDate(task, today);
    case "completed":
      return !isEvent && task.completed;
  }
}

export function searchTasksGrouped(
  tasks: Task[],
  query: string,
  options?: {
    listNames?: ReadonlyMap<string, string>;
    filter?: SearchFilter;
    today?: string;
  },
): GroupedSearchResults {
  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) {
    return { events: [], todos: [], completed: [], total: 0 };
  }
  const filter = options?.filter ?? "all";
  const today = options?.today ?? "";
  const events: SearchHit[] = [];
  const todos: SearchHit[] = [];
  const completed: SearchHit[] = [];

  for (const task of tasks) {
    if (task.deletedAt) continue;
    if (!matchesFilter(task, filter, today)) continue;
    const listName = options?.listNames?.get(task.listId);
    if (!matchesQuery(task, query, { listName })) continue;
    const hit: SearchHit = {
      task,
      score: scoreTask(task, query, tokens, listName),
      snippet: extractSearchSnippet(task, query, { listName }),
    };
    if (isEventTask(task)) {
      events.push(hit);
    } else if (task.completed) {
      completed.push(hit);
    } else {
      todos.push(hit);
    }
  }

  const byRelevance = (a: SearchHit, b: SearchHit) =>
    b.score - a.score || (b.task.updatedAt ?? 0) - (a.task.updatedAt ?? 0);

  events.sort(byRelevance);
  todos.sort(byRelevance);
  completed.sort(
    (a, b) =>
      b.score - a.score ||
      (b.task.completedAt ?? b.task.updatedAt ?? 0) -
        (a.task.completedAt ?? a.task.updatedAt ?? 0),
  );

  return {
    events,
    todos,
    completed,
    total: events.length + todos.length + completed.length,
  };
}

export function pushRecentSearch(
  history: readonly string[],
  raw: string,
  max = MAX_RECENT_SEARCHES,
): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [...history];
  const key = trimmed.toLowerCase();
  const next = [trimmed, ...history.filter((item) => item.toLowerCase() !== key)];
  return next.slice(0, max);
}

export function removeRecentSearch(
  history: readonly string[],
  target: string,
): string[] {
  const key = target.trim().toLowerCase();
  return history.filter((item) => item.toLowerCase() !== key);
}
