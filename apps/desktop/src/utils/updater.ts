import {
  GITHUB_LATEST_RELEASE_API,
  GITHUB_RELEASES_LIST_API,
  isUpdateAvailable,
  selectLatestRelease,
  selectReleaseAsset,
  type ReleaseAsset,
  type ReleaseInfo,
  type RuntimePlatform,
} from "@macrohard-todo/core";
import { api } from "../adapter/api";

export const DESKTOP_APP_VERSION =
  typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.1.0";

export interface DesktopUpdateCheckResult {
  currentVersion: string;
  release: ReleaseInfo;
  hasUpdate: boolean;
  platform: RuntimePlatform;
  recommendedAsset: ReleaseAsset | null;
  checksumsAsset: ReleaseAsset | null;
}

const FALLBACK_PLATFORM: RuntimePlatform = {
  os: "windows",
  arch: "x64",
  installKind: "installer",
};

export async function checkForDesktopUpdate(
  includePrerelease = false,
): Promise<DesktopUpdateCheckResult> {
  let platform: RuntimePlatform = FALLBACK_PLATFORM;
  try {
    platform = await api.getRuntimePlatform();
  } catch {
    /* 浏览器预览模式使用默认平台 */
  }

  let raw: unknown;
  try {
    raw = await api.checkLatestRelease(includePrerelease);
  } catch (err) {
    // 仅在非 Tauri 浏览器预览下回退到 fetch；Tauri 环境下保留真实网络/接口错误
    const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
    if (inTauri) throw err;
    const url = includePrerelease
      ? GITHUB_RELEASES_LIST_API
      : GITHUB_LATEST_RELEASE_API;
    const resp = await fetch(url, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    raw = await resp.json();
  }

  const release = selectLatestRelease(raw, includePrerelease);
  if (!release) {
    throw new Error("Invalid GitHub release payload");
  }

  const { recommended, checksums } = selectReleaseAsset(release.assets, platform);
  return {
    currentVersion: DESKTOP_APP_VERSION,
    release,
    hasUpdate: isUpdateAvailable(DESKTOP_APP_VERSION, release.version),
    platform,
    recommendedAsset: recommended,
    checksumsAsset: checksums,
  };
}
