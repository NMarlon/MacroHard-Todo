import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const plugin = require("../apps/mobile/plugins/withAndroidBuildOptimization.js") as {
  applyGradleProperties: (current: string) => string;
  applyAppBuildGradle: (current: string) => string;
  ANDROID_ABIS: string[];
};

const SAMPLE_GRADLE_PROPERTIES = `# Existing config
org.gradle.jvmargs=-Xmx2048m
expo.useLegacyPackaging=false
android.enableMinifyInReleaseBuilds=true
`;

const SAMPLE_APP_BUILD_GRADLE = `android {
    namespace 'com.macrohardtodo.app'
    defaultConfig {
        applicationId 'com.macrohardtodo.app'
        versionCode 3
        versionName "0.3.0"
    }
    buildTypes {
        release {
            minifyEnabled true
        }
    }
}
`;

describe("withAndroidBuildOptimization", () => {
  it("enables APK compression flags idempotently in gradle.properties", () => {
    const once = plugin.applyGradleProperties(SAMPLE_GRADLE_PROPERTIES);
    const twice = plugin.applyGradleProperties(once);
    expect(twice).toBe(once);
    expect(once).toContain("expo.useLegacyPackaging=true");
    expect(once).not.toContain("expo.useLegacyPackaging=false");
    expect(once).toContain("android.enableBundleCompression=true");
    expect(once).toContain("android.enableShrinkResourcesInReleaseBuilds=true");
    expect(once).toContain("org.gradle.jvmargs=-Xmx2048m");
  });

  it("injects resourceConfigurations and opt-in ABI splits idempotently", () => {
    const once = plugin.applyAppBuildGradle(SAMPLE_APP_BUILD_GRADLE);
    const twice = plugin.applyAppBuildGradle(once);
    expect(twice).toBe(once);
    expect(once).toContain('resourceConfigurations += ["zh", "zh-rCN", "en"]');
    expect(once).toContain("enable = (findProperty('android.enableSeparateBuildPerCPUArchitecture') ?: 'false').toBoolean()");
    expect(once).toContain("universalApk = false");
    for (const abi of plugin.ANDROID_ABIS) {
      expect(once).toContain(`"${abi}"`);
    }
  });

  it("throws when expected Gradle anchors are missing", () => {
    expect(() => plugin.applyAppBuildGradle("android {}")).toThrow(/defaultConfig/);
    expect(() => plugin.applyAppBuildGradle("android { defaultConfig {} }")).toThrow(/buildTypes/);
  });
});

describe("withAndroidCmakeVersion", () => {
  const cmakePlugin = require("../apps/mobile/plugins/withAndroidCmakeVersion.js") as {
    shouldApply: (platform?: string) => boolean;
  };

  it("only applies the CMake 3.31.6 long-path workaround on Windows", () => {
    expect(cmakePlugin.shouldApply("win32")).toBe(true);
    expect(cmakePlugin.shouldApply("linux")).toBe(false);
    expect(cmakePlugin.shouldApply("darwin")).toBe(false);
  });
});
