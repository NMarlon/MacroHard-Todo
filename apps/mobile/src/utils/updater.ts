import { Alert, Linking, Platform } from "react-native";
import Constants from "expo-constants";
import {
  GITHUB_LATEST_RELEASE_API,
  GITHUB_RELEASES_LIST_API,
  extractReleaseNotes,
  isUpdateAvailable,
  selectLatestRelease,
  selectReleaseAsset,
  type MessageKey,
  type ReleaseAsset,
  type ReleaseInfo,
  type RuntimePlatform,
} from "@macrohard-todo/core";

export const MOBILE_APP_VERSION = Constants.expoConfig?.version ?? "0.1.0";

export interface MobileUpdateCheckResult {
  currentVersion: string;
  release: ReleaseInfo;
  hasUpdate: boolean;
  recommendedAsset: ReleaseAsset | null;
}

export async function checkForMobileUpdate(
  includePrerelease = false,
): Promise<MobileUpdateCheckResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const url = includePrerelease
      ? GITHUB_RELEASES_LIST_API
      : GITHUB_LATEST_RELEASE_API;
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": `MacroHardTodo/${MOBILE_APP_VERSION} (${Platform.OS})`,
      },
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const raw = await resp.json();
    const release = selectLatestRelease(raw, includePrerelease);
    if (!release) {
      throw new Error("Invalid release payload");
    }
    const runtime: RuntimePlatform =
      Platform.OS === "ios"
        ? { os: "ios", arch: "arm64", installKind: "ipa" }
        : { os: "android", arch: "arm64", installKind: "apk" };
    const { recommended } = selectReleaseAsset(release.assets, runtime);
    return {
      currentVersion: MOBILE_APP_VERSION,
      release,
      hasUpdate: isUpdateAvailable(MOBILE_APP_VERSION, release.version),
      recommendedAsset: recommended,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function showMobileUpdateAlert(
  info: MobileUpdateCheckResult,
  opts: {
    t: (key: MessageKey, params?: Record<string, string | number>) => string;
    onSkip: (version: string) => void;
  },
) {
  const { t, onSkip } = opts;
  const rawNotes = extractReleaseNotes(info.release.body);
  const summary = rawNotes
    ? rawNotes.length > 420
      ? `${rawNotes.slice(0, 420)}…`
      : rawNotes
    : t("updater.noNotes");
  const message = `${t("updater.currentToLatest", {
    current: info.currentVersion,
    latest: info.release.version,
  })}\n\n${summary}`;

  const isAndroidApk =
    Platform.OS === "android" && Boolean(info.recommendedAsset?.downloadUrl);
  const primaryUrl = isAndroidApk
    ? info.recommendedAsset!.downloadUrl
    : info.release.htmlUrl;
  const primaryLabel = isAndroidApk
    ? t("updater.mobileDownloadApk")
    : t("updater.openRelease");

  Alert.alert(
    t("updater.availableTitle", { version: info.release.version }),
    message,
    [
      {
        text: t("updater.skipVersion"),
        style: "destructive",
        onPress: () => onSkip(info.release.version),
      },
      {
        text: t("updater.later"),
        style: "cancel",
      },
      {
        text: primaryLabel,
        onPress: () => {
          void Linking.openURL(primaryUrl).catch(() => {});
        },
      },
    ],
  );
}
