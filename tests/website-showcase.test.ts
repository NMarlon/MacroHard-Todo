import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";

it("ships localized calendar, week planner, widget, and sync screenshots in the Pages directory", () => {
  for (const name of [
    "calendar-zh",
    "calendar-en",
    "calendar-week-zh",
    "calendar-week-en",
    "widget-zh",
    "widget-en",
    "widget-month-zh",
    "widget-month-en",
    "sync-pc",
    "sync-android",
  ]) {
    const image = readFileSync(`docs/screenshots/${name}.png`);
    expect(image.toString("ascii", 1, 4)).toBe("PNG");
    expect(image.readUInt32BE(16)).toBeGreaterThan(700);
  }
});

const seed = readFileSync("website/demo-seed.js", "utf8");

it.each([
  ["zh", "准备周末旅行", "下班路上取快递"],
  ["en", "Pack for the weekend", "Pick up a parcel after work"],
])("keeps the %s demo actionable and only resets edits on request", (lang, trip, parcel) => {
  const db = "macrohard-todo-db";
  const storage = new Map<string, string>();
  const load = (search: string) => runInNewContext(seed, {
    window: { location: { search } },
    URLSearchParams,
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  });
  const query = `?lang=${lang}`;
  load(query);
  const { tasks } = JSON.parse(storage.get(db)!);
  const packing = tasks.find((task: { title: string }) => task.title === trip);
  expect(packing.steps.length).toBeGreaterThan(1);
  expect(packing.myDay).toBeTruthy();
  expect(tasks).toContainEqual(expect.objectContaining({ title: parcel, myDay: packing.myDay }));
  storage.set(db, '{"tasks":[]}');
  load(query);
  expect(JSON.parse(storage.get(db)!).tasks).toEqual([]);
  load(query + "&reset=1");
  expect(JSON.parse(storage.get(db)!).tasks).toHaveLength(tasks.length);
});

it("keeps navigation, tabs, and anchor references linked to unique elements", () => {
  const html = readFileSync("website/index.html", "utf8");
  const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), (m) => m[1]);
  expect(new Set(ids).size).toBe(ids.length);
  for (const [, id] of html.matchAll(/(?:href="#|aria-controls=")([^"]+)"/g)) {
    expect(ids).toContain(id);
  }
});

it("preserves hero positioning, interactive migration, and three highlight panels", () => {
  const html = readFileSync("website/index.html", "utf8");
  expect(html).toContain(">MacroHard Todo</h1>");
  expect(html).toContain("Microsoft To Do 用户的下一站");
  expect(html).toContain('id="mig-stage"');
  expect(html).not.toContain('id="mig-stage" hidden');

  const tabs = Array.from(
    html.matchAll(/class="scene-tab[^"]*"[^>]*aria-selected="(true|false)"[^>]*aria-controls="([^"]+)"/g),
  );
  expect(tabs.map(([, selected, id]) => [id, selected])).toEqual([
    ["panel-calendar", "true"],
    ["panel-widgets", "false"],
    ["panel-sync", "false"],
  ]);
  expect(html).toContain('id="panel-widgets" aria-labelledby="tab-widgets" hidden');
  expect(html).toContain('id="panel-sync" aria-labelledby="tab-sync" hidden');
});

it("defines both zh and en translations for every data-i18n key in index.html", () => {
  const html = readFileSync("website/index.html", "utf8");
  const js = readFileSync("website/app.js", "utf8");
  const keys = new Set(Array.from(html.matchAll(/data-i18n="([^"]+)"/g), (m) => m[1]));
  expect(keys.size).toBeGreaterThan(40);

  const enStart = js.indexOf("    en: {");
  const zhStart = js.indexOf("    zh: {");
  const dictEnd = js.indexOf("  const CODE_SNIPPETS");
  const enBlock = js.slice(enStart, zhStart);
  const zhBlock = js.slice(zhStart, dictEnd);

  for (const key of keys) {
    expect(enBlock, `Missing en i18n key: ${key}`).toContain(`"${key}":`);
    expect(zhBlock, `Missing zh i18n key: ${key}`).toContain(`"${key}":`);
  }
});
