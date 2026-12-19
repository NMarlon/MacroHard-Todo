import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");

describe("mobile custom background & list virtualization guards (#30, #32)", () => {
  it("resolves mobile custom wallpaper via local file URI instead of huge Base64 Data URI", () => {
    const listScreen = readFileSync(
      path.join(ROOT, "apps", "mobile", "app", "list", "[id].tsx"),
      "utf8",
    );
    expect(listScreen).toContain("resolveAttachmentUri(relPath)");
    expect(listScreen).not.toContain("resolveThemeBackgroundWith");
    expect(listScreen).toContain("onError=");
  });

  it("derives fallback file extensions from image MIME types in mobileAdapter", () => {
    const adapter = readFileSync(
      path.join(ROOT, "apps", "mobile", "src", "adapter", "mobileAdapter.ts"),
      "utf8",
    );
    expect(adapter).toContain("export function extensionFromMime");
    expect(adapter).toContain('case "image/jpeg":');
    expect(adapter).toContain('case "image/webp":');
    expect(adapter).toContain("extensionFromMime(meta?.mime)");
  });

  it("keeps smart:all virtualized row-by-row and hydrates first frame progressively", () => {
    const listScreen = readFileSync(
      path.join(ROOT, "apps", "mobile", "app", "list", "[id].tsx"),
      "utf8",
    );
    expect(listScreen).toContain("const canReorderSection = false;");
    expect(listScreen).toContain("FIRST_FRAME_ROW_LIMIT");
    expect(listScreen).toContain("data={displayedRows}");
  });
});
