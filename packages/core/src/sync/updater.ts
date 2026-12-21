import type { Settings } from "../domain/model";
import type { Locale } from "../i18n/types";

export const GITHUB_REPO_OWNER = "lei-ctyh";
export const GITHUB_REPO_NAME = "MacroHardTodo";
export const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
export const GITHUB_RELEASES_LIST_API = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases?per_page=10`;
export const GITHUB_RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`;
export const AUTO_UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface ReleaseAsset {
  name: string;
  downloadUrl: string;
  size: number;
}

export interface ReleaseInfo {
  version: string;
  tagName: string;
  name: string;
  htmlUrl: string;
  publishedAt?: string;
  body: string;
  prerelease: boolean;
  assets: ReleaseAsset[];
}

export type RuntimeOs = "windows" | "macos" | "linux" | "android" | "ios";
export type RuntimeArch = "x64" | "arm64" | "arm" | "x86";
export type RuntimeInstallKind =
  | "installer"
  | "portable"
  | "dmg"
  | "appimage"
  | "deb"
  | "apk"
  | "ipa";

export interface RuntimePlatform {
  os: RuntimeOs;
  arch: RuntimeArch;
  installKind: RuntimeInstallKind;
}

export interface SelectedReleaseAssets {
  recommended: ReleaseAsset | null;
  checksums: ReleaseAsset | null;
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, "");
}

export function parseSemver(raw: string): ParsedSemver | null {
  const cleaned = normalizeVersion(raw).split("+")[0] ?? "";
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(cleaned);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split(".") : [],
  };
}

/**
 * 比较两个 SemVer 2.0.0 版本号（兼容 `v` 前缀与 prerelease）。
 * 返回值：`> 0` 表示 a > b，`0` 表示相等，`< 0` 表示 a < b。
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa && !pb) return 0;
  if (!pa) return -1;
  if (!pb) return 1;

  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;

  const aPre = pa.prerelease;
  const bPre = pb.prerelease;
  if (aPre.length === 0 && bPre.length === 0) return 0;
  if (aPre.length === 0) return 1;
  if (bPre.length === 0) return -1;

  const len = Math.max(aPre.length, bPre.length);
  for (let i = 0; i < len; i++) {
    const ai = aPre[i];
    const bi = bPre[i];
    if (ai === undefined) return -1;
    if (bi === undefined) return 1;
    if (ai === bi) continue;

    const aNum = /^\d+$/.test(ai);
    const bNum = /^\d+$/.test(bi);
    if (aNum && bNum) return Number(ai) - Number(bi);
    if (aNum) return -1;
    if (bNum) return 1;
    return ai < bi ? -1 : 1;
  }
  return 0;
}

export function isUpdateAvailable(
  currentVersion: string,
  latestVersion: string,
): boolean {
  return compareSemver(latestVersion, currentVersion) > 0;
}

export function parseGitHubRelease(raw: unknown): ReleaseInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (obj.draft === true) return null;
  const tagName = typeof obj.tag_name === "string" ? obj.tag_name.trim() : "";
  if (!tagName) return null;
  const version = normalizeVersion(tagName);
  if (!parseSemver(version)) return null;

  const htmlUrl =
    typeof obj.html_url === "string" && obj.html_url.startsWith("https://")
      ? obj.html_url
      : `${GITHUB_RELEASES_PAGE_URL}/tag/${tagName}`;

  const rawAssets = Array.isArray(obj.assets) ? obj.assets : [];
  const assets: ReleaseAsset[] = [];
  for (const item of rawAssets) {
    if (!item || typeof item !== "object") continue;
    const a = item as Record<string, unknown>;
    const name = typeof a.name === "string" ? a.name.trim() : "";
    const downloadUrl =
      typeof a.browser_download_url === "string"
        ? a.browser_download_url.trim()
        : "";
    const size =
      typeof a.size === "number" && Number.isFinite(a.size) && a.size >= 0
        ? a.size
        : 0;
    if (name && downloadUrl.startsWith("https://")) {
      assets.push({ name, downloadUrl, size });
    }
  }

  return {
    version,
    tagName,
    name:
      typeof obj.name === "string" && obj.name.trim() ? obj.name.trim() : tagName,
    htmlUrl,
    publishedAt:
      typeof obj.published_at === "string" ? obj.published_at : undefined,
    body: typeof obj.body === "string" ? obj.body : "",
    prerelease: Boolean(obj.prerelease),
    assets,
  };
}

/**
 * 从 GitHub `/releases/latest`（单对象）或 `/releases?per_page=10`（数组）中选出最高可用版本。
 * 默认忽略草稿；`includePrerelease=false` 时忽略预发布版。
 */
export function selectLatestRelease(
  raw: unknown,
  includePrerelease = false,
): ReleaseInfo | null {
  const candidates = Array.isArray(raw) ? raw : [raw];
  let best: ReleaseInfo | null = null;
  for (const item of candidates) {
    const parsed = parseGitHubRelease(item);
    if (!parsed) continue;
    if (!includePrerelease && parsed.prerelease) continue;
    if (!best || compareSemver(parsed.version, best.version) > 0) {
      best = parsed;
    }
  }
  return best;
}

export function selectReleaseAsset(
  assets: readonly ReleaseAsset[],
  platform: RuntimePlatform,
): SelectedReleaseAssets {
  const checksums =
    assets.find((a) => a.name.toLowerCase() === "sha256sums.txt") ?? null;

  const findBy = (pred: (lower: string) => boolean): ReleaseAsset | null =>
    assets.find((a) => pred(a.name.toLowerCase())) ?? null;

  let recommended: ReleaseAsset | null = null;
  switch (platform.os) {
    case "windows":
      if (platform.installKind === "portable") {
        recommended =
          findBy((n) => n.endsWith("_portable.zip")) ??
          findBy((n) => n.endsWith("-setup.exe"));
      } else {
        recommended =
          findBy((n) => n.endsWith("-setup.exe")) ??
          findBy((n) => n.endsWith("_portable.zip"));
      }
      break;
    case "macos":
      recommended =
        platform.arch === "arm64"
          ? findBy((n) => n.endsWith("_aarch64.dmg")) ??
            findBy((n) => n.endsWith(".dmg"))
          : findBy((n) => n.endsWith("_x64.dmg")) ??
            findBy((n) => n.endsWith(".dmg"));
      break;
    case "linux":
      recommended =
        platform.installKind === "appimage"
          ? findBy((n) => n.endsWith(".appimage")) ??
            findBy((n) => n.endsWith(".deb"))
          : findBy((n) => n.endsWith(".deb")) ??
            findBy((n) => n.endsWith(".appimage"));
      break;
    case "android": {
      const abiByArch: Record<RuntimeArch, string> = {
        arm64: "arm64-v8a",
        arm: "armeabi-v7a",
        x64: "x86_64",
        x86: "x86",
      };
      const preferredAbi = abiByArch[platform.arch];
      recommended =
        findBy((n) => n.endsWith(`_android-${preferredAbi}.apk`)) ??
        findBy((n) => n.endsWith("_android-arm64-v8a.apk")) ??
        findBy((n) => n.endsWith("_android.apk")) ??
        findBy((n) => n.endsWith(".apk"));
      break;
    }
    case "ios":
      recommended = findBy((n) => n.endsWith(".ipa"));
      break;
  }

  return { recommended, checksums };
}

/** 解析 `sha256sum` 生成的 `SHA256SUMS.txt` 文本（`<64-hex>  <filename>`） */
export function parseSha256Sums(content: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(line);
    if (!match) continue;
    const hash = match[1].toLowerCase();
    const filename = match[2].trim();
    if (filename) {
      map.set(filename, hash);
    }
  }
  return map;
}

const ZH_CHANGELOG_HEADINGS: Record<string, string> = {
  added: "新增",
  changed: "优化",
  fixed: "修复",
  removed: "移除",
  deprecated: "废弃",
  security: "安全",
};

/** 从 GitHub Release body 提取「本次更新」段落（剔除冗长的安装包说明与安全提示），中文环境本地化常见分节标题 */
export function extractReleaseNotes(body: string, locale?: Locale): string {
  const trimmed = body.trim();
  if (!trimmed) return "";
  const stopIdx = trimmed.search(/\n##\s*(安装包说明|Downloads|Install)/i);
  const sliced = stopIdx >= 0 ? trimmed.slice(0, stopIdx).trim() : trimmed;
  const cleaned = sliced.replace(/^##\s*本次更新\s*\r?\n+/, "").trim();
  if (locale !== "zh-CN") return cleaned;
  return cleaned.replace(
    /^(#{1,3})\s+(Added|Changed|Fixed|Removed|Deprecated|Security)\s*$/gim,
    (_match, hashes: string, heading: string) =>
      `${hashes} ${ZH_CHANGELOG_HEADINGS[heading.toLowerCase()] ?? heading}`,
  );
}

export function shouldAutoCheckUpdate(
  settings: Pick<Settings, "autoCheckUpdates" | "lastUpdateCheckAt">,
  now: number = Date.now(),
): boolean {
  if (settings.autoCheckUpdates === false) return false;
  const last = settings.lastUpdateCheckAt;
  if (typeof last === "number" && Number.isFinite(last)) {
    return now - last >= AUTO_UPDATE_CHECK_INTERVAL_MS;
  }
  return true;
}

export function isVersionSkipped(
  settings: Pick<Settings, "skippedUpdateVersion">,
  version: string,
): boolean {
  if (!settings.skippedUpdateVersion) return false;
  return (
    normalizeVersion(settings.skippedUpdateVersion) === normalizeVersion(version)
  );
}

export function formatAssetSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}
