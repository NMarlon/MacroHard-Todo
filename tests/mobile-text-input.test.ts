import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MOBILE_ROOT = path.resolve(import.meta.dirname, "..", "apps", "mobile");
const APP_TEXT_INPUT_PATH = path.join(
  MOBILE_ROOT,
  "src",
  "components",
  "AppTextInput.tsx",
);

function collectTsxFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      collectTsxFiles(full, out);
    } else if (entry.endsWith(".tsx")) {
      out.push(full);
    }
  }
  return out;
}

describe("mobile AppTextInput regression guard (#31)", () => {
  it("routes all mobile TextInput usages through AppTextInput for consistent Android metrics", () => {
    const files = [
      ...collectTsxFiles(path.join(MOBILE_ROOT, "app")),
      ...collectTsxFiles(path.join(MOBILE_ROOT, "src")),
    ];
    const violations: string[] = [];
    for (const file of files) {
      if (path.resolve(file) === path.resolve(APP_TEXT_INPUT_PATH)) continue;
      const content = readFileSync(file, "utf8");
      if (/<TextInput\b/.test(content)) {
        violations.push(path.relative(MOBILE_ROOT, file));
      }
    }
    expect(violations).toEqual([]);
  });

  it("applies Android includeFontPadding, lineHeight, and textAlignVertical safeguards", () => {
    const src = readFileSync(APP_TEXT_INPUT_PATH, "utf8");
    expect(src).toContain("includeFontPadding: false");
    expect(src).toContain("textAlignVertical");
    expect(src).toContain("lineHeight");
  });
});
