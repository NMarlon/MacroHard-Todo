const fs = require("node:fs");
const path = require("node:path");
const { withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

const SOURCE_ROOT = path.join(__dirname, "android-widget");
const PACKAGE_IMPORT = "import com.macrohardtodo.app.widget.TodoWidgetPackage";
const PACKAGE_ADD = "add(TodoWidgetPackage())";

const WIDGETS = [
  {
    receiver: ".widget.TodoDayWidgetProvider",
    label: "@string/widget_v6_label_day",
    info: "@xml/todo_day_widget_info",
  },
  {
    receiver: ".widget.TodoWeekWidgetProvider",
    label: "@string/widget_v6_label_week",
    info: "@xml/todo_week_widget_info",
  },
  {
    receiver: ".widget.TodoMonthWidgetProvider",
    label: "@string/widget_v6_label_month",
    info: "@xml/todo_month_widget_info",
  },
  {
    receiver: ".widget.TodoListWidgetProvider",
    label: "@string/widget_v6_label_list",
    info: "@xml/todo_list_widget_info",
  },
];

const EXTRA_RECEIVERS = [
  {
    $: {
      "android:name": ".widget.TodoV6ActionReceiver",
      "android:exported": "false",
    },
  },
];

const CONFIG_ACTIVITIES = [
  ".widget.TodoV6WidgetConfigActivity",
];

function copyRecursive(source, destination) {
  const stat = fs.statSync(source);
  if (stat.isDirectory()) {
    fs.mkdirSync(destination, { recursive: true });
    for (const entry of fs.readdirSync(source)) {
      copyRecursive(path.join(source, entry), path.join(destination, entry));
    }
    return;
  }
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

function patchMainApplication(filePath) {
  if (!fs.existsSync(filePath)) return;
  let text = fs.readFileSync(filePath, "utf8");
  const original = text;

  if (!text.includes(PACKAGE_IMPORT)) {
    text = text.replace(
      /(import expo\.modules\.ApplicationLifecycleDispatcher)/,
      `${PACKAGE_IMPORT}\n\n$1`,
    );
  }

  if (!text.includes(PACKAGE_ADD)) {
    text = text.replace(
      /(PackageList\(this\)\.packages\.apply\s*\{)/,
      `$1\n          ${PACKAGE_ADD}`,
    );
  }

  if (text !== original) {
    fs.writeFileSync(filePath, text, "utf8");
  }
}

function withAndroidTodoWidget(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const application = modConfig.modResults.manifest.application?.[0];
    if (!application) return modConfig;

    const receivers = application.receiver ?? (application.receiver = []);
    for (const widget of WIDGETS) {
      if (receivers.some((item) => item.$?.["android:name"] === widget.receiver)) {
        continue;
      }
      receivers.push({
        $: {
          "android:name": widget.receiver,
          "android:exported": "false",
          "android:label": widget.label,
        },
        "intent-filter": [
          {
            action: [
              { $: { "android:name": "android.appwidget.action.APPWIDGET_UPDATE" } },
            ],
          },
        ],
        "meta-data": [
          {
            $: {
              "android:name": "android.appwidget.provider",
              "android:resource": widget.info,
            },
          },
        ],
      });
    }

    const allReceivers = application.receiver ?? (application.receiver = []);
    for (const extra of EXTRA_RECEIVERS) {
      if (allReceivers.some((item) => item.$?.["android:name"] === extra.$["android:name"])) {
        continue;
      }
      allReceivers.push(extra);
    }

    const services = application.service ?? (application.service = []);
    const widgetServiceName = ".widget.TodoV6WidgetService";
    if (!services.some((item) => item.$?.["android:name"] === widgetServiceName)) {
      services.push({
        $: {
          "android:name": widgetServiceName,
          "android:exported": "false",
          "android:permission": "android.permission.BIND_REMOTEVIEWS",
        },
      });
    }

    const activities = application.activity ?? (application.activity = []);
    for (const activityName of CONFIG_ACTIVITIES) {
      if (activities.some((item) => item.$?.["android:name"] === activityName)) {
        continue;
      }
      activities.push({
        $: {
          "android:name": activityName,
          "android:exported": "true",
          "android:theme": "@style/Theme.MacroHardTodo.WidgetSheet",
          "android:label": "@string/widget_config_title",
          "android:excludeFromRecents": "true",
        },
      });
    }
    const quickAddActivityName = ".widget.TodoV6QuickAddActivity";
    if (!activities.some((item) => item.$?.["android:name"] === quickAddActivityName)) {
      activities.push({
        $: {
          "android:name": quickAddActivityName,
          "android:exported": "false",
          "android:theme": "@style/Theme.MacroHardTodo.WidgetSheet",
          "android:label": "@string/widget_add_title",
          "android:launchMode": "singleInstance",
          "android:taskAffinity": "",
          "android:excludeFromRecents": "true",
          "android:windowSoftInputMode": "stateVisible|adjustResize",
        },
      });
    }
    return modConfig;
  });

  return withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const mainDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        "app",
        "src",
        "main",
      );
      copyRecursive(path.join(SOURCE_ROOT, "java"), path.join(mainDir, "java"));
      copyRecursive(path.join(SOURCE_ROOT, "res"), path.join(mainDir, "res"));
      const testJavaSrc = path.join(SOURCE_ROOT, "test", "java");
      if (fs.existsSync(testJavaSrc)) {
        copyRecursive(
          testJavaSrc,
          path.join(
            modConfig.modRequest.platformProjectRoot,
            "app",
            "src",
            "test",
            "java",
          ),
        );
      }
      const appBuildGradle = path.join(
        modConfig.modRequest.platformProjectRoot,
        "app",
        "build.gradle",
      );
      if (fs.existsSync(appBuildGradle)) {
        let gradleText = fs.readFileSync(appBuildGradle, "utf8");
        if (!gradleText.includes('testImplementation("junit:junit')) {
          gradleText = gradleText.replace(
            /(dependencies\s*\{)/,
            '$1\n    testImplementation("junit:junit:4.13.2")\n    testImplementation("org.json:json:20240303")',
          );
          fs.writeFileSync(appBuildGradle, gradleText, "utf8");
        }
      }
      patchMainApplication(
        path.join(
          mainDir,
          "java",
          "com",
          "macrohardtodo",
          "app",
          "MainApplication.kt",
        ),
      );
      return modConfig;
    },
  ]);
}

module.exports = withAndroidTodoWidget;
