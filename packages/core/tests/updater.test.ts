import { describe, expect, it } from "vitest";
import {
  AUTO_UPDATE_CHECK_INTERVAL_MS,
  compareSemver,
  extractReleaseNotes,
  formatAssetSize,
  isUpdateAvailable,
  isVersionSkipped,
  normalizeDb,
  normalizeVersion,
  parseGitHubRelease,
  parseSemver,
  parseSha256Sums,
  selectLatestRelease,
  selectReleaseAsset,
  shouldAutoCheckUpdate,
  type ReleaseAsset,
} from "../src";

const SAMPLE_ASSETS: ReleaseAsset[] = [
  {
    name: "MacroHard-Todo_0.3.0_android.apk",
    downloadUrl: "https://github.com/lei-ctyh/MacroHardTodo/releases/download/v0.3.0/MacroHard-Todo_0.3.0_android.apk",
    size: 45_000_000,
  },
  {
    name: "MacroHard-Todo_0.3.0_ios_unsigned.ipa",
    downloadUrl: "https://github.com/lei-ctyh/MacroHardTodo/releases/download/v0.3.0/MacroHard-Todo_0.3.0_ios_unsigned.ipa",
    size: 28_000_000,
  },
  {
    name: "MacroHard-Todo_0.3.0_windows_x64_portable.zip",
    downloadUrl: "https://github.com/lei-ctyh/MacroHardTodo/releases/download/v0.3.0/MacroHard-Todo_0.3.0_windows_x64_portable.zip",
    size: 5_200_000,
  },
  {
    name: "MacroHard.Todo_0.3.0_aarch64.dmg",
    downloadUrl: "https://github.com/lei-ctyh/MacroHardTodo/releases/download/v0.3.0/MacroHard.Todo_0.3.0_aarch64.dmg",
    size: 7_500_000,
  },
  {
    name: "MacroHard.Todo_0.3.0_x64.dmg",
    downloadUrl: "https://github.com/lei-ctyh/MacroHardTodo/releases/download/v0.3.0/MacroHard.Todo_0.3.0_x64.dmg",
    size: 8_100_000,
  },
  {
    name: "MacroHard.Todo_0.3.0_amd64.AppImage",
    downloadUrl: "https://github.com/lei-ctyh/MacroHardTodo/releases/download/v0.3.0/MacroHard.Todo_0.3.0_amd64.AppImage",
    size: 72_000_000,
  },
  {
    name: "MacroHard.Todo_0.3.0_amd64.deb",
    downloadUrl: "https://github.com/lei-ctyh/MacroHardTodo/releases/download/v0.3.0/MacroHard.Todo_0.3.0_amd64.deb",
    size: 6_900_000,
  },
  {
    name: "MacroHard.Todo_0.3.0_x64-setup.exe",
    downloadUrl: "https://github.com/lei-ctyh/MacroHardTodo/releases/download/v0.3.0/MacroHard.Todo_0.3.0_x64-setup.exe",
    size: 4_800_000,
  },
  {
    name: "SHA256SUMS.txt",
    downloadUrl: "https://github.com/lei-ctyh/MacroHardTodo/releases/download/v0.3.0/SHA256SUMS.txt",
    size: 980,
  },
];

describe("updater core", () => {
  it("compares SemVer versions including v-prefix and prereleases", () => {
    expect(normalizeVersion(" v0.3.0 ")).toBe("0.3.0");
    expect(parseSemver("not-a-ver")).toBeNull();
    expect(compareSemver("0.3.0", "0.2.3")).toBeGreaterThan(0);
    expect(compareSemver("v0.2.3", "0.2.3")).toBe(0);
    expect(compareSemver("0.3.0-beta.1", "0.3.0")).toBeLessThan(0);
    expect(compareSemver("0.3.0", "0.3.0-rc.1")).toBeGreaterThan(0);
    expect(compareSemver("0.3.0-beta.2", "0.3.0-beta.10")).toBeLessThan(0);
    expect(compareSemver("0.3.0-alpha.1", "0.3.0-beta.1")).toBeLessThan(0);
    expect(compareSemver("0.3.0-1", "0.3.0-alpha")).toBeLessThan(0);
    expect(compareSemver("0.3.0-alpha", "0.3.0-1")).toBeGreaterThan(0);
    expect(compareSemver("0.3.0-alpha", "0.3.0-alpha.1")).toBeLessThan(0);
    expect(compareSemver("0.3.0-alpha.1", "0.3.0-alpha")).toBeGreaterThan(0);
    expect(compareSemver("bad", "bad")).toBe(0);
    expect(compareSemver("bad", "0.1.0")).toBeLessThan(0);
    expect(compareSemver("0.1.0", "bad")).toBeGreaterThan(0);
    expect(compareSemver("1.0.0", "0.9.9")).toBeGreaterThan(0);
    expect(compareSemver("0.2.4", "0.2.3")).toBeGreaterThan(0);
    expect(isUpdateAvailable("0.2.3", "v0.3.0")).toBe(true);
    expect(isUpdateAvailable("0.3.0", "0.3.0")).toBe(false);
    expect(isUpdateAvailable("0.3.0", "0.2.3")).toBe(false);
  });

  it("parses GitHub release payloads and rejects malformed input", () => {
    expect(parseGitHubRelease(null)).toBeNull();
    expect(parseGitHubRelease({})).toBeNull();
    expect(parseGitHubRelease({ tag_name: "invalid" })).toBeNull();

    const parsed = parseGitHubRelease({
      tag_name: "v0.3.0",
      name: "MacroHard Todo v0.3.0",
      html_url: "https://github.com/lei-ctyh/MacroHardTodo/releases/tag/v0.3.0",
      published_at: "2026-12-08T00:00:00Z",
      body: "## 本次更新\n\n- 新增桌面小组件\n\n## 安装包说明\n\n- Windows",
      prerelease: false,
      assets: [
        null,
        { name: "bad.exe", browser_download_url: "http://insecure.example/a", size: 1 },
        {
          name: "MacroHard.Todo_0.3.0_x64-setup.exe",
          browser_download_url:
            "https://github.com/lei-ctyh/MacroHardTodo/releases/download/v0.3.0/MacroHard.Todo_0.3.0_x64-setup.exe",
          size: 4800000,
        },
      ],
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.version).toBe("0.3.0");
    expect(parsed?.assets).toHaveLength(1);
    expect(extractReleaseNotes(parsed!.body)).toBe("- 新增桌面小组件");
    expect(extractReleaseNotes("")).toBe("");
    expect(extractReleaseNotes("- Plain note")).toBe("- Plain note");
    expect(
      extractReleaseNotes("### Added\n- A\n\n### Changed\n- B\n\n### Fixed\n- C", "zh-CN"),
    ).toBe("### 新增\n- A\n\n### 优化\n- B\n\n### 修复\n- C");
    expect(extractReleaseNotes("### Changed\n- B", "en")).toBe("### Changed\n- B");

    const fallbackUrl = parseGitHubRelease({
      tag_name: "v0.3.1",
      html_url: "http://not-https",
    });
    expect(fallbackUrl?.htmlUrl).toContain("/releases/tag/v0.3.1");
    expect(fallbackUrl?.name).toBe("v0.3.1");
  });

  it("selects the right release asset for every platform and install kind", () => {
    expect(
      selectReleaseAsset(SAMPLE_ASSETS, { os: "windows", arch: "x64", installKind: "installer" })
        .recommended?.name,
    ).toBe("MacroHard.Todo_0.3.0_x64-setup.exe");

    expect(
      selectReleaseAsset(SAMPLE_ASSETS, { os: "windows", arch: "x64", installKind: "portable" })
        .recommended?.name,
    ).toBe("MacroHard-Todo_0.3.0_windows_x64_portable.zip");

    expect(
      selectReleaseAsset(SAMPLE_ASSETS, { os: "macos", arch: "arm64", installKind: "dmg" })
        .recommended?.name,
    ).toBe("MacroHard.Todo_0.3.0_aarch64.dmg");

    expect(
      selectReleaseAsset(SAMPLE_ASSETS, { os: "macos", arch: "x64", installKind: "dmg" })
        .recommended?.name,
    ).toBe("MacroHard.Todo_0.3.0_x64.dmg");

    expect(
      selectReleaseAsset(SAMPLE_ASSETS, { os: "linux", arch: "x64", installKind: "appimage" })
        .recommended?.name,
    ).toBe("MacroHard.Todo_0.3.0_amd64.AppImage");

    expect(
      selectReleaseAsset(SAMPLE_ASSETS, { os: "linux", arch: "x64", installKind: "deb" })
        .recommended?.name,
    ).toBe("MacroHard.Todo_0.3.0_amd64.deb");

    expect(
      selectReleaseAsset(SAMPLE_ASSETS, { os: "android", arch: "arm64", installKind: "apk" })
        .recommended?.name,
    ).toBe("MacroHard-Todo_0.3.0_android.apk");

    const splitApkAssets: ReleaseAsset[] = [
      {
        name: "MacroHard-Todo_0.3.0_android-armeabi-v7a.apk",
        downloadUrl: "https://example.com/armeabi-v7a.apk",
        size: 13_000_000,
      },
      {
        name: "MacroHard-Todo_0.3.0_android-arm64-v8a.apk",
        downloadUrl: "https://example.com/arm64-v8a.apk",
        size: 14_000_000,
      },
      {
        name: "MacroHard-Todo_0.3.0_android-x86.apk",
        downloadUrl: "https://example.com/x86.apk",
        size: 14_500_000,
      },
      {
        name: "MacroHard-Todo_0.3.0_android-x86_64.apk",
        downloadUrl: "https://example.com/x86_64.apk",
        size: 14_200_000,
      },
    ];
    expect(
      selectReleaseAsset(splitApkAssets, { os: "android", arch: "arm64", installKind: "apk" })
        .recommended?.name,
    ).toBe("MacroHard-Todo_0.3.0_android-arm64-v8a.apk");
    expect(
      selectReleaseAsset(splitApkAssets, { os: "android", arch: "arm", installKind: "apk" })
        .recommended?.name,
    ).toBe("MacroHard-Todo_0.3.0_android-armeabi-v7a.apk");
    expect(
      selectReleaseAsset(splitApkAssets, { os: "android", arch: "x86", installKind: "apk" })
        .recommended?.name,
    ).toBe("MacroHard-Todo_0.3.0_android-x86.apk");
    expect(
      selectReleaseAsset(splitApkAssets, { os: "android", arch: "x64", installKind: "apk" })
        .recommended?.name,
    ).toBe("MacroHard-Todo_0.3.0_android-x86_64.apk");

    const ios = selectReleaseAsset(SAMPLE_ASSETS, {
      os: "ios",
      arch: "arm64",
      installKind: "ipa",
    });
    expect(ios.recommended?.name).toBe("MacroHard-Todo_0.3.0_ios_unsigned.ipa");
    expect(ios.checksums?.name).toBe("SHA256SUMS.txt");
  });

  it("parses SHA256SUMS.txt accurately", () => {
    const hashA = "a".repeat(64);
    const hashB = "B".repeat(64);
    const sums = parseSha256Sums(
      `# comment\n${hashA}  MacroHard.Todo_0.3.0_x64-setup.exe\n${hashB} *MacroHard-Todo_0.3.0_android.apk\ninvalid line\n`,
    );
    expect(sums.get("MacroHard.Todo_0.3.0_x64-setup.exe")).toBe(hashA);
    expect(sums.get("MacroHard-Todo_0.3.0_android.apk")).toBe("b".repeat(64));
    expect(sums.size).toBe(2);
  });

  it("enforces 24h auto-check throttle, skip-version, size formatting, and normalizeDb defaults", () => {
    const now = 1_750_000_000_000;
    expect(shouldAutoCheckUpdate({ autoCheckUpdates: false }, now)).toBe(false);
    expect(shouldAutoCheckUpdate({ autoCheckUpdates: true }, now)).toBe(true);
    expect(
      shouldAutoCheckUpdate(
        { autoCheckUpdates: true, lastUpdateCheckAt: now - 1000 },
        now,
      ),
    ).toBe(false);
    expect(
      shouldAutoCheckUpdate(
        {
          autoCheckUpdates: true,
          lastUpdateCheckAt: now - AUTO_UPDATE_CHECK_INTERVAL_MS,
        },
        now,
      ),
    ).toBe(true);

    expect(isVersionSkipped({}, "0.3.0")).toBe(false);
    expect(isVersionSkipped({ skippedUpdateVersion: "v0.3.0" }, "0.3.0")).toBe(
      true,
    );
    expect(isVersionSkipped({ skippedUpdateVersion: "0.2.9" }, "0.3.0")).toBe(
      false,
    );

    expect(formatAssetSize(0)).toBe("");
    expect(formatAssetSize(512)).toBe("512 B");
    expect(formatAssetSize(2048)).toBe("2.0 KB");
    expect(formatAssetSize(5 * 1024 * 1024)).toBe("5.0 MB");

    const db = normalizeDb({});
    expect(db.settings.autoCheckUpdates).toBe(true);
    expect(db.settings.lastUpdateCheckAt).toBeUndefined();
    expect(db.settings.skippedUpdateVersion).toBeUndefined();

    const dbCustom = normalizeDb({
      settings: {
        ...db.settings,
        autoCheckUpdates: false,
        includePrereleaseUpdates: true,
        lastUpdateCheckAt: now,
        skippedUpdateVersion: " 0.3.0 ",
      },
    });
    expect(dbCustom.settings.autoCheckUpdates).toBe(false);
    expect(dbCustom.settings.includePrereleaseUpdates).toBe(true);
    expect(dbCustom.settings.lastUpdateCheckAt).toBe(now);
    expect(dbCustom.settings.skippedUpdateVersion).toBe("0.3.0");
  });

  it("selects highest stable or prerelease version while ignoring drafts", () => {
    const releases = [
      { tag_name: "v0.5.0-beta.2", draft: true, prerelease: true, assets: [] },
      { tag_name: "v0.4.2-beta.1", draft: false, prerelease: true, assets: [] },
      { tag_name: "v0.4.2-beta.2", draft: false, prerelease: true, assets: [] },
      { tag_name: "v0.4.1", draft: false, prerelease: false, assets: [] },
      { tag_name: "v0.4.0", draft: false, prerelease: false, assets: [] },
    ];

    expect(selectLatestRelease(releases, false)?.version).toBe("0.4.1");
    expect(selectLatestRelease(releases, true)?.version).toBe("0.4.2-beta.2");
    expect(selectLatestRelease(releases[0], true)).toBeNull();
    expect(selectLatestRelease(releases[2], false)).toBeNull();
    expect(selectLatestRelease(releases[2], true)?.prerelease).toBe(true);
  });
});
