const fs = require("node:fs");
const path = require("node:path");

const PROPS_MARKER = "# macrohard-todo: android-build-optimization";
const RESOURCE_MARKER = "// macrohard-todo: android-resource-configs";
const SPLITS_MARKER = "// macrohard-todo: android-abi-splits";

const ANDROID_ABIS = ["armeabi-v7a", "arm64-v8a", "x86", "x86_64"];

const GRADLE_PROPS = [
  ["expo.useLegacyPackaging", "true"],
  ["android.enableBundleCompression", "true"],
  ["android.enableShrinkResourcesInReleaseBuilds", "true"],
];

function applyGradleProperties(current) {
  const managedKeys = new Set(GRADLE_PROPS.map(([k]) => `${k}=`));
  const lines = current
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      if (trimmed === PROPS_MARKER) return false;
      for (const prefix of managedKeys) {
        if (trimmed.startsWith(prefix)) return false;
      }
      return true;
    });

  while (lines.length > 0 && lines[lines.length - 1].trim() === "") {
    lines.pop();
  }

  lines.push(
    "",
    PROPS_MARKER,
    ...GRADLE_PROPS.map(([k, v]) => `${k}=${v}`),
  );
  return `${lines.join("\n")}\n`;
}

function applyAppBuildGradle(current) {
  let next = current;

  if (!next.includes(RESOURCE_MARKER)) {
    const defaultConfigPattern = /(defaultConfig\s*\{)/;
    if (!defaultConfigPattern.test(next)) {
      throw new Error(
        "withAndroidBuildOptimization: could not find defaultConfig block in app/build.gradle",
      );
    }
    // Include "zh" alongside "zh-rCN" so values-zh widget strings are preserved.
    next = next.replace(
      defaultConfigPattern,
      `$1\n        ${RESOURCE_MARKER}\n        resourceConfigurations += ["zh", "zh-rCN", "en"]`,
    );
  }

  if (!next.includes(SPLITS_MARKER)) {
    const buildTypesPattern = /([ \t]*buildTypes\s*\{)/;
    if (!buildTypesPattern.test(next)) {
      throw new Error(
        "withAndroidBuildOptimization: could not find buildTypes block in app/build.gradle",
      );
    }
    const abiList = ANDROID_ABIS.map((abi) => `"${abi}"`).join(", ");
    const splitsBlock = [
      `    ${SPLITS_MARKER}`,
      "    // Opt-in via -Pandroid.enableSeparateBuildPerCPUArchitecture=true so debug",
      "    // and expo run:android continue emitting a single app-debug.apk.",
      "    splits {",
      "        abi {",
      "            reset()",
      "            enable = (findProperty('android.enableSeparateBuildPerCPUArchitecture') ?: 'false').toBoolean()",
      "            universalApk = false",
      `            include ${abiList}`,
      "        }",
      "    }",
      "",
    ].join("\n");
    next = next.replace(buildTypesPattern, `${splitsBlock}$1`);
  }

  return next;
}

function withAndroidBuildOptimization(config) {
  const { withDangerousMod } = require("expo/config-plugins");
  config = withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const gradlePropertiesPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        "gradle.properties",
      );
      const current = fs.existsSync(gradlePropertiesPath)
        ? fs.readFileSync(gradlePropertiesPath, "utf8")
        : "";
      fs.writeFileSync(
        gradlePropertiesPath,
        applyGradleProperties(current),
        "utf8",
      );
      return modConfig;
    },
  ]);

  return withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const buildGradlePath = path.join(
        modConfig.modRequest.platformProjectRoot,
        "app",
        "build.gradle",
      );
      const current = fs.readFileSync(buildGradlePath, "utf8");
      fs.writeFileSync(buildGradlePath, applyAppBuildGradle(current), "utf8");
      return modConfig;
    },
  ]);
}

withAndroidBuildOptimization.applyGradleProperties = applyGradleProperties;
withAndroidBuildOptimization.applyAppBuildGradle = applyAppBuildGradle;
withAndroidBuildOptimization.ANDROID_ABIS = ANDROID_ABIS;

module.exports = withAndroidBuildOptimization;
