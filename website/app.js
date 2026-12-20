(() => {
  const I18N = {
    en: {
      "nav.highlights": "Highlights",
      "nav.migration": "Migration",
      "nav.themes": "Wallpapers",
      "nav.ai": "AI & MCP",
      "nav.features": "Features",
      "nav.download": "Download",
      "nav.faq": "FAQ",
      "nav.github": "GitHub",
      "hero.title": "MacroHard Todo",
      "hero.subtitle":
        "Open-source, clean, and local-first — the natural next home for Microsoft To Do users.",
      "hero.downloadCta": "Download Free",
      "hero.githubCta": "Star on GitHub",
      "live.reset": "Reset",
      "live.fullscreen": "Full screen",

      "hl.blue": "Tasks and events, effortlessly aligned",
      "hl.dark": "Calendar, widgets, and multi-device sync",
      "hl.tabCalendar": "Calendar & Planning",
      "hl.tabWidgets": "Desktop & Phone Widgets",
      "hl.tabSync": "Sync & Local Backup",
      "hl.calTitle": "Events and tasks, clear at a glance",
      "hl.calP1": "Switch between month, week, and agenda views with lunar & holiday markers",
      "hl.calP2": "Workday repeat skips holidays and follows makeup workdays automatically",
      "hl.calP3": "Open a week timeline beside your list and drag tasks into time blocks",
      "hl.calLink": "Desktop shortcuts guide",
      "hl.calAlt": "Calendar month view showing multi-day events, meetings, and due tasks",
      "hl.calWeekAlt": "Side-by-side task list and week timeline with focus timeblocks",
      "hl.calModeMonth": "Month View",
      "hl.calModeWeek": "Week Planner",

      "hl.widTitle": "Pin your day, check off in place",
      "hl.widP1": "Open multiple floating desktop widgets — pinned on top or docked",
      "hl.widP2": "4 scrollable Android home widgets with one-tap check-off",
      "hl.widP3": "Customize opacity and list per widget, synced live with the app",
      "hl.widTabMonth": "Month Widget",
      "hl.widTabList": "List Widget",
      "hl.widMonthAlt": "Real desktop month widget with calendar grid and selected day agenda",
      "hl.widListAlt": "Real desktop list widget showing today's events and tasks",

      "hl.syncTitle": "Your data, synced on your terms",
      "hl.syncP1": "No account needed, works offline; sync straight to your own WebDAV",
      "hl.syncP2": "Desktop, phone, and AI share one folder and merge edits cleanly",
      "hl.syncP3": "21 days of automatic desktop backups, plus JSON / CSV export anytime",
      "hl.syncLink": "Set up WebDAV sync",
      "hl.storageLink": "Storage & backups",
      "hl.syncNow": "Simulate sync",
      "hl.syncDesktop": "Desktop",
      "hl.syncMobile": "Mobile",
      "hl.syncReady": "Synced",
      "hl.syncSyncing": "Syncing...",
      "hl.syncMerged": "Just merged",
      "hl.syncEvent1": "Weekly team meeting",
      "hl.syncTask1": "Prepare next week's demo",
      "hl.syncTask3": "Pick up parcel after work",
      "hl.syncTask2": "Summarize review notes",
      "hl.syncHubTitle": "Your WebDAV Folder",
      "hl.syncProv1": "Jianguoyun",
      "hl.syncProv3": "Synology NAS",
      "hl.syncProv4": "AI Agent (MCP)",

      "mig.title": "Move over from Microsoft To Do",
      "mig.subtitle":
        "Sign in once with Microsoft, pick the lists to keep, and bring everything home locally.",
      "mig.point1": "Keeps lists, subtasks, due dates, reminders, and notes intact",
      "mig.point2": "Preview and pick lists first — re-imports skip duplicates automatically",
      "mig.point3": "Connects straight from your device to Microsoft, no middleman",
      "guide.mig": "Migration guide",

      "migSim.title": "Migrate from Microsoft To Do",
      "migSim.step1": "Configure",
      "migSim.step2": "Authorize",
      "migSim.step3": "Select",
      "migSim.step4": "Done",
      "migSim.clientId": "Microsoft Entra Application Client ID",
      "migSim.howToGet": "How to get a Client ID",
      "migSim.openPortal": "Open Azure Portal",
      "migSim.copyCode": "Copy code",
      "migSim.copied": "Copied",
      "migSim.enterCode": "Enter the code in your browser to finish sign-in...",
      "migSim.reopen": "Reopen",
      "migSim.deselectAll": "Deselect all",
      "migSim.l0": "Tasks",
      "migSim.l1": "🚀 Product Roadmap",
      "migSim.l2": "📋 Weekly Reviews",
      "migSim.l3": "📚 Reading & Notes",
      "migSim.l4": "🛒 Groceries",
      "migSim.doneTitle": "Import complete",
      "migSim.statLists": "New lists",
      "migSim.statTasks": "New tasks",
      "migSim.statSkipped": "Skipped",
      "migSim.prev": "← Back",
      "migSim.cancel": "Cancel",
      "migSim.signIn": "Sign in with Microsoft",
      "migSim.doneBtn": "Done",

      "themes.blue": "Curated wallpapers, or make it your own",
      "themes.dark": "Desktop and mobile, tailored to every list",
      "themes.mobile": "Phone",
      "themes.pc": "Desktop",
      "themes.cardTitle": "Consistent across PC & phone",
      "themes.point1": "14 original wallpapers crafted for both desktop and mobile",
      "themes.point2": "14 solid color themes, or set any photo of your own",
      "themes.point3": "Style each list independently and keep it synced across devices",

      "wp.dawn": "Dawn",
      "wp.sea": "Sea",
      "wp.forest": "Forest",
      "wp.night": "Night",
      "wp.desert": "Dunes",
      "wp.aurora": "Aurora",
      "wp.city": "City",
      "wp.bloom": "Bloom",
      "wp.alpine": "Alpine",
      "wp.autumn": "Autumn",
      "wp.lake": "Lake",
      "wp.sakura": "Sakura",
      "wp.canyon": "Canyon",
      "wp.nebula": "Nebula",

      "ai.blue": "Work faster with AI",
      "ai.dark": "Let Claude Code & Cursor manage your tasks",
      "ai.title": "One command to let AI manage tasks",
      "ai.subtitle":
        "Connect your WebDAV with <code>npx -y macrohard-todo-mcp</code>. Ask your agent to capture or break down tasks while every device stays updated.",
      "ai.point1": "Works over MCP and ships with a standalone <code>todo</code> CLI",
      "ai.point2": "Always asks before deleting tasks or creating new lists",
      "ai.point3": "Copy a ready-to-paste config straight from app Settings",
      "ai.docsLink": "AI Bridge docs",
      "ai.tabChat": "Example",
      "ai.copy": "Copy",
      "ai.copied": "Copied",
      "ai.chatYou": "You",
      "ai.ask": "Break down our weekend camping prep into a checklist and add it to My Day.",
      "ai.task": "Pack for weekend camping",
      "ai.synced": "Synced via WebDAV",
      "ai.tent": "Check the tent and stakes",
      "ai.food": "Buy food and drinking water",
      "ai.power": "Charge the power bank",

      "grid.blue": "Local-first, without compromises",
      "grid.dark": "Every detail built for real daily use",
      "f1.title": "Local-first",
      "f1.desc": "No account required, works offline. Data stays on your device with 21 days of desktop backups.",
      "f2.title": "Sync your way",
      "f2.desc": "Connect Jianguoyun, Nextcloud, Synology NAS, or any WebDAV server with automatic merge.",
      "f3.title": "Calendar & planning",
      "f3.desc": "Month and week views, drag-to-schedule blocks, lunar dates, and holiday-aware repeat rules.",
      "f4.title": "Desktop & phone widgets",
      "f4.desc": "Floating desktop widgets and 4 native Android home widgets for quick glancing and check-off.",
      "f5.title": "Search & Markdown",
      "f5.desc": "Fast global search with Pinyin matching, <code>Ctrl+F</code> shortcut, and clean Markdown notes.",
      "f6.title": "Always portable",
      "f6.desc": "Open format with one-click JSON and CSV export — never locked into any platform.",

      "dl.title": "Available on every platform",
      "dl.dark": "Free, open source, ready out of the box",
      "dl.win": "NSIS installer & portable ZIP",
      "dl.macArm": "Native Apple Silicon .dmg",
      "dl.macIntel": "Intel x64 .dmg",
      "dl.linux": "Universal AppImage & .deb",
      "dl.android": "Standalone APK (arm64-v8a default, plus ABI splits)",
      "dl.ios": "iOS 16.4+ unsigned IPA (AltStore / Sideloadly)",
      "dl.get": "Download",
      "dl.note":
        "As an independent open-source project without commercial code signing, allow once in Windows SmartScreen or macOS Privacy settings. Verify with <code>SHA256SUMS.txt</code>.",

      "guide.install": "Installation guide",
      "guide.ios": "iOS sideload guide",
      "guide.docs": "Documentation hub",
      "guide.notes": "Release notes",
      "guide.sync": "Set up WebDAV",

      "faq.title": "Frequently asked questions",
      "faq.account": "Is it free? Do I need an account?",
      "faq.local": "Completely free and open source under the MIT license. Use it offline with no account required.",
      "faq.devices": "How do I sync across devices?",
      "faq.sync":
        "Configure the same WebDAV account and directory on each device to merge edits automatically. Sync the device that already holds your tasks first.",
      "faq.apple": "How do I install on iPhone?",
      "faq.sign":
        "Sign and install the unsigned IPA from your computer using Sideloadly or AltStore (requires iOS 16.4+). Free Apple IDs usually require renewal every 7 days.",
      "faq.ai": "Do I have to connect AI to use it?",
      "faq.optional":
        "Not at all. The MCP server and CLI are completely optional — only configure them if you want Claude Code or Cursor to manage tasks for you.",
      "faq.backup": "How do I back up or export my tasks?",
      "faq.export":
        "Desktop automatically keeps 21 days of daily snapshots, and you can export full JSON or CSV anytime from Settings (back up local attachments separately).",

      "footer.mit": "MIT License · Independent Open-Source Project",
      "footer.releases": "Releases",
      "footer.changelog": "Changelog",
      "footer.docs": "Docs",
      "footer.aiDocs": "MCP Docs",
      "os.windows": "Download for Windows",
      "os.macos": "Download for macOS",
      "os.linux": "Download for Linux",
      "os.android": "Download for Android",
      "os.ios": "Download for iOS",
    },
    zh: {
      "nav.highlights": "核心亮点",
      "nav.migration": "一键迁移",
      "nav.themes": "原创壁纸",
      "nav.ai": "AI 接入",
      "nav.features": "功能一览",
      "nav.download": "下载应用",
      "nav.faq": "常见问题",
      "nav.github": "GitHub",
      "hero.title": "MacroHard Todo",
      "hero.subtitle": "开源、简洁、安全的本地待办，Microsoft To Do 用户的下一站。",
      "hero.downloadCta": "立即下载",
      "hero.githubCta": "GitHub 点亮 Star",
      "live.reset": "重置",
      "live.fullscreen": "全屏",

      "hl.blue": "待办与日程，顺手安排好",
      "hl.dark": "日历、小组件与多端同步",
      "hl.tabCalendar": "日历与排期",
      "hl.tabWidgets": "双端小组件",
      "hl.tabSync": "多端同步与备份",
      "hl.calTitle": "日程和待办，一页看清",
      "hl.calP1": "月历、周历、列表随时切换，自带农历与调休",
      "hl.calP2": "按法定工作日重复，放假跳过、补班照常提醒",
      "hl.calP3": "在列表旁展开周历，把待办直接拖进时间段",
      "hl.calLink": "桌面快捷键指南",
      "hl.calAlt": "2026 年 10 月日历视图，包含国庆假期、周六补班角标、跨天日程与待办任务",
      "hl.calWeekAlt": "清单旁展开全高周历排期，展示专注时间块与日程时间轴",
      "hl.calModeMonth": "月历 · 调休",
      "hl.calModeWeek": "周历排期",

      "hl.widTitle": "钉在桌面上，随手勾选",
      "hl.widP1": "电脑桌面可同时放多个小组件，置顶或贴桌面",
      "hl.widP2": "Android 主屏 4 款原生小组件，点一下就勾选",
      "hl.widP3": "透明度和显示清单各自独立，改动即时同步",
      "hl.widTabMonth": "月历小组件",
      "hl.widTabList": "清单小组件",
      "hl.widMonthAlt": "真实桌面月历小组件，左侧月历视图、右侧当日日程与待办",
      "hl.widListAlt": "真实桌面清单小组件，展示今日日程与待办任务",

      "hl.syncTitle": "数据归你，换设备接着用",
      "hl.syncP1": "不用注册，离线照用；同步直连自己的网盘",
      "hl.syncP2": "电脑、手机和 AI 共用同一目录，改完自动合并",
      "hl.syncP3": "桌面自动留存 21 天备份，随时导出 JSON / CSV",
      "hl.syncLink": "配置 WebDAV 同步",
      "hl.storageLink": "备份与存储说明",
      "hl.syncNow": "模拟同步",
      "hl.syncDesktop": "桌面端",
      "hl.syncMobile": "移动端",
      "hl.syncReady": "已同步",
      "hl.syncSyncing": "同步中...",
      "hl.syncMerged": "刚刚已合并",
      "hl.syncEvent1": "项目周会",
      "hl.syncTask1": "准备下周演示 Demo",
      "hl.syncTask3": "下班路上取快递",
      "hl.syncTask2": "整理架构评审纪要",
      "hl.syncHubTitle": "你自己的 WebDAV 目录",
      "hl.syncProv1": "坚果云",
      "hl.syncProv3": "群晖 NAS",
      "hl.syncProv4": "AI Agent (MCP)",

      "mig.title": "从微软 To Do 无缝搬家",
      "mig.subtitle": "授权一次微软账号，勾选要带走的清单，完整导回本地。",
      "mig.point1": "保留清单、子步骤、截止日期、提醒和备注",
      "mig.point2": "导入前自由勾选，重复导入自动去重",
      "mig.point3": "本机直连微软接口，不经过任何第三方中转",
      "guide.mig": "查看迁移指南",

      "migSim.title": "从微软 To Do 迁移",
      "migSim.step1": "配置",
      "migSim.step2": "授权",
      "migSim.step3": "选择",
      "migSim.step4": "完成",
      "migSim.clientId": "Microsoft Entra 应用客户端 ID",
      "migSim.howToGet": "如何获取客户端 ID",
      "migSim.openPortal": "打开 Azure Portal",
      "migSim.copyCode": "复制代码",
      "migSim.copied": "已复制",
      "migSim.enterCode": "请在浏览器输入代码完成登录...",
      "migSim.reopen": "重新打开",
      "migSim.deselectAll": "取消全选",
      "migSim.l0": "任务",
      "migSim.l1": "🚀 产品迭代",
      "migSim.l2": "📋 周会与评审",
      "migSim.l3": "📚 阅读与学习",
      "migSim.l4": "🛒 采购清单",
      "migSim.doneTitle": "导入完成",
      "migSim.statLists": "新建列表",
      "migSim.statTasks": "新建任务",
      "migSim.statSkipped": "跳过重复",
      "migSim.prev": "← 上一步",
      "migSim.cancel": "取消",
      "migSim.signIn": "登录微软账号",
      "migSim.doneBtn": "完成",

      "themes.blue": "精美壁纸，也能随心自定义",
      "themes.dark": "电脑与手机，每一页都赏心悦目",
      "themes.mobile": "手机预览",
      "themes.pc": "电脑预览",
      "themes.cardTitle": "双端一致，随心换肤",
      "themes.point1": "14 套原创壁纸，电脑横屏与手机竖屏专属适配",
      "themes.point2": "14 套纯色主题，也支持用自己的照片当背景",
      "themes.point3": "每个清单独立换肤，电脑和手机保持一致",

      "wp.dawn": "破晓",
      "wp.sea": "海面",
      "wp.forest": "森林",
      "wp.night": "星夜",
      "wp.desert": "沙丘",
      "wp.aurora": "极光",
      "wp.city": "城市",
      "wp.bloom": "花园",
      "wp.alpine": "雪山",
      "wp.autumn": "秋林",
      "wp.lake": "湖光",
      "wp.sakura": "樱暮",
      "wp.canyon": "峡谷",
      "wp.nebula": "星云",

      "ai.blue": "AI 助你事半功倍",
      "ai.dark": "让 Claude Code 和 Cursor 帮你管待办",
      "ai.title": "一行命令，让 AI 帮你记待办",
      "ai.subtitle":
        "用 <code>npx -y macrohard-todo-mcp</code> 连上你的 WebDAV，聊天时让 AI 拆步骤、记待办，电脑和手机自动同步。",
      "ai.point1": "支持 MCP 协议，也附带独立的 <code>todo</code> 命令行",
      "ai.point2": "删任务、建清单前都会先问你确认，不怕误操作",
      "ai.point3": "在应用设置里一键复制配置，贴上就能用",
      "ai.docsLink": "查看 AI 接入文档",
      "ai.tabChat": "对话示例",
      "ai.copy": "复制",
      "ai.copied": "已复制",
      "ai.chatYou": "你",
      "ai.ask": "帮我把这周末的露营准备拆成待办，加到「我的一天」。",
      "ai.task": "准备周末露营",
      "ai.synced": "已写入 WebDAV",
      "ai.tent": "检查帐篷和地钉",
      "ai.food": "采购食材与饮用水",
      "ai.power": "给充电宝充满电",

      "grid.blue": "本地优先，好用不妥协",
      "grid.dark": "日常用到的细节，全都准备好了",
      "f1.title": "本地优先",
      "f1.desc": "不注册账号、断网也能用。数据留在本地，桌面自动留存 21 天每日备份。",
      "f2.title": "自由同步",
      "f2.desc": "支持坚果云、Nextcloud、群晖 NAS 等任意 WebDAV，多设备修改自动合并。",
      "f3.title": "日历与调休",
      "f3.desc": "支持月历、周历与拖拽排期，内置农历和法定节假日调休，补班也不漏提醒。",
      "f4.title": "双端小组件",
      "f4.desc": "电脑悬浮多开、Android 4 款主屏小组件，不进主界面也能看日程、勾待办。",
      "f5.title": "搜索与笔记",
      "f5.desc": "支持中文全拼与首字母搜索，<code>Ctrl+F</code> 随手呼出，备注支持 Markdown 排版。",
      "f6.title": "随时带走",
      "f6.desc": "开放数据格式，随时一键导出完整 JSON 或 CSV，不被任何平台绑定。",

      "dl.title": "支持所有主流平台",
      "dl.dark": "免费开源，开箱即用",
      "dl.win": "NSIS 安装包与绿色压缩包",
      "dl.macArm": "Apple Silicon 原生 .dmg",
      "dl.macIntel": "Intel 机型 x64 .dmg",
      "dl.linux": "通用 AppImage 与 .deb",
      "dl.android": "独立 APK（默认 arm64-v8a，另含分架构包）",
      "dl.ios": "iOS 16.4+ 未签名 IPA（AltStore / Sideloadly）",
      "dl.get": "立即下载",
      "dl.note":
        "个人开源项目暂未购买商业签名，首次打开在 Windows SmartScreen 或 macOS 隐私设置里放行即可，可用 <code>SHA256SUMS.txt</code> 核对文件。",

      "guide.install": "安装指南",
      "guide.ios": "iOS 侧载教程",
      "guide.docs": "完整文档中心",
      "guide.notes": "更新日志",
      "guide.sync": "查看 WebDAV 配置教程",

      "faq.title": "常见问题",
      "faq.account": "需要付费或注册账号吗？",
      "faq.local": "完全免费开源（MIT 许可），无需注册账号，安装后即可离线使用。",
      "faq.devices": "如何在电脑和手机之间同步？",
      "faq.sync":
        "在各设备的设置中填入同一个 WebDAV 账号和目录即可自动合并同步。首次配置时建议先同步已有待办的设备。",
      "faq.apple": "iPhone 怎么安装？",
      "faq.sign":
        "下载未签名 IPA 后，在电脑上用 Sideloadly 或 AltStore 签名安装（需 iOS 16.4+）。使用免费 Apple ID 通常每 7 天需续签一次。",
      "faq.ai": "必须接入 AI 才能使用吗？",
      "faq.optional":
        "不需要。AI 桥接（MCP / CLI）完全是可选扩展，只有希望让 Claude Code 或 Cursor 读写你的待办时才需要配置。",
      "faq.backup": "怎么备份和导出我的待办？",
      "faq.export":
        "桌面端会自动保留最近 21 天每日快照，也可随时在设置中一键导出完整 JSON 或 CSV（本地附件可按存储指南一并备份）。",

      "footer.mit": "MIT 开源 · 独立开源项目",
      "footer.releases": "历史版本",
      "footer.changelog": "更新日志",
      "footer.docs": "使用文档",
      "footer.aiDocs": "MCP 文档",
      "os.windows": "下载 Windows 版",
      "os.macos": "下载 macOS 版",
      "os.linux": "下载 Linux 版",
      "os.android": "下载 Android 版",
      "os.ios": "下载 iOS 版",
    },
  };

  const CODE_SNIPPETS = {
    mcp: `{
  "mcpServers": {
    "macrohard-todo": {
      "command": "npx",
      "args": ["-y", "macrohard-todo-mcp"],
      "env": {
        "TODO_WEBDAV_URL": "https://dav.jianguoyun.com/dav/Todo",
        "TODO_WEBDAV_USER": "you@example.com",
        "TODO_WEBDAV_PASSWORD": "<YOUR_WEBDAV_APP_PASSWORD>",
        "TODO_AGENT_ID": "agent:claude-code"
      }
    }
  }
}`,
    cli: `# Install globally (registers \`todo\` and \`todo-mcp\`)
npm install -g macrohard-todo-mcp

export TODO_WEBDAV_URL='https://dav.jianguoyun.com/dav/Todo'
export TODO_WEBDAV_USER='you@example.com'
export TODO_WEBDAV_PASSWORD='<YOUR_WEBDAV_APP_PASSWORD>'

todo tasks --myday --json
todo add "Review Q4 roadmap" --due tomorrow --importance high --myday
todo add "Call Mom" --remind-in 30m`,
  };

  let currentLang = (() => {
    try {
      const saved = localStorage.getItem("mht-site-lang");
      if (saved === "en" || saved === "zh") return saved;
    } catch {}
    return (navigator.language || "").toLowerCase().startsWith("zh") ? "zh" : "en";
  })();

  let currentCodeTab = "mcp";
  let currentWp = "alpine";
  let currentCalMode = "month";
  let currentWidMode = "month";
  let liveLoadedLang = null;

  function detectOS() {
    const ua = navigator.userAgent.toLowerCase();
    if (ua.includes("android")) return "android";
    if (/iphone|ipad|ipod/.test(ua)) return "ios";
    if (ua.includes("mac os") || ua.includes("macintosh")) return "macos";
    if (ua.includes("win")) return "windows";
    if (ua.includes("linux")) return "linux";
    return null;
  }

  function demoUrl(reset = false) {
    const langParam = currentLang === "zh" ? "zh" : "en";
    return `./demo/?lang=${langParam}${reset ? "&reset=1" : ""}`;
  }

  function updateLiveDemo(forceReset = false) {
    const iframe = document.getElementById("live-demo-frame");
    const fsLink = document.getElementById("live-fullscreen-link");
    if (fsLink) fsLink.setAttribute("href", demoUrl(false));
    if (!iframe) return;
    if (forceReset || liveLoadedLang !== currentLang) {
      iframe.src = demoUrl(forceReset);
      liveLoadedLang = currentLang;
    }
  }

  function applyHighlightShots(lang, dict) {
    const calLink = document.getElementById("hl-calendar-link");
    const calMonthImg = document.getElementById("hl-calendar-img-month");
    const calWeekImg = document.getElementById("hl-calendar-img-week");
    const monthSrc = `./screenshots/calendar-${lang}.png`;
    const weekSrc = `./screenshots/calendar-week-${lang}.png`;
    const isWeek = currentCalMode === "week";

    if (calMonthImg) {
      calMonthImg.src = monthSrc;
      calMonthImg.alt = dict["hl.calAlt"];
      calMonthImg.hidden = isWeek;
    }
    if (calWeekImg) {
      calWeekImg.src = weekSrc;
      calWeekImg.alt = dict["hl.calWeekAlt"];
      calWeekImg.hidden = !isWeek;
    }
    if (calLink) {
      calLink.href = isWeek ? weekSrc : monthSrc;
    }

    const widLink = document.getElementById("hl-widget-link");
    const widMonthImg = document.getElementById("hl-widget-img-month");
    const widListImg = document.getElementById("hl-widget-img-list");
    const widMonthSrc = `./screenshots/widget-month-${lang}.png`;
    const widListSrc = `./screenshots/widget-${lang}.png`;
    const isWidList = currentWidMode === "list";

    if (widMonthImg) {
      widMonthImg.src = widMonthSrc;
      widMonthImg.alt = dict["hl.widMonthAlt"];
      widMonthImg.hidden = isWidList;
    }
    if (widListImg) {
      widListImg.src = widListSrc;
      widListImg.alt = dict["hl.widListAlt"];
      widListImg.hidden = !isWidList;
    }
    if (widLink) {
      widLink.href = isWidList ? widListSrc : widMonthSrc;
    }
  }

  function applyLanguage(lang) {
    currentLang = lang;
    try {
      localStorage.setItem("mht-site-lang", lang);
    } catch {}
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    document.title =
      lang === "zh"
        ? "MacroHard Todo — 本地优先的跨平台待办"
        : "MacroHard Todo — Local-First To-Do App";

    const dict = I18N[lang];
    applyHighlightShots(lang, dict);

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (!key || !(key in dict)) return;
      if (dict[key].includes("<code>")) el.innerHTML = dict[key];
      else el.textContent = dict[key];
    });

    document.querySelectorAll("[data-href-en][data-href-zh]").forEach((el) => {
      const targetHref = el.getAttribute(lang === "zh" ? "data-href-zh" : "data-href-en");
      if (targetHref) el.setAttribute("href", targetHref);
    });

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-lang") === lang);
    });

    const os = detectOS();
    const dlLabel = document.getElementById("primary-download-label");
    if (dlLabel && os && dict[`os.${os}`]) {
      dlLabel.textContent = dict[`os.${os}`];
    }

    applyHighlightShots(lang, dict);
    applyWallpaperShots();
    requestAnimationFrame(centerActiveWallpaperTab);

    if (typeof refreshMigUI === "function") refreshMigUI();
    updateLiveDemo(false);
  }

  // Language switcher
  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lang = btn.getAttribute("data-lang");
      if (lang === "en" || lang === "zh") applyLanguage(lang);
    });
  });

  // Mobile navigation menu
  const navToggle = document.getElementById("nav-toggle");
  const mobileMenu = document.getElementById("mobile-menu");
  const setMobileMenu = (open) => {
    if (!navToggle || !mobileMenu) return;
    mobileMenu.classList.toggle("open", open);
    navToggle.setAttribute("aria-expanded", String(open));
  };
  if (navToggle && mobileMenu) {
    navToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      setMobileMenu(!mobileMenu.classList.contains("open"));
    });
    mobileMenu.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setMobileMenu(false));
    });
    document.addEventListener("click", (e) => {
      if (!mobileMenu.classList.contains("open")) return;
      if (mobileMenu.contains(e.target) || navToggle.contains(e.target)) return;
      setMobileMenu(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setMobileMenu(false);
    });
    window.addEventListener("resize", () => {
      if (getComputedStyle(navToggle).display === "none") setMobileMenu(false);
    });
  }

  // Reset interactive Hero demo
  const resetLiveBtn = document.getElementById("live-reset-btn");
  if (resetLiveBtn) {
    resetLiveBtn.addEventListener("click", () => {
      updateLiveDemo(true);
    });
  }

  // Highlights section tabs (Calendar / Widgets / Sync)
  const sceneTabs = [...document.querySelectorAll(".scene-tab[aria-controls]")];
  function selectSceneTab(selected) {
    sceneTabs.forEach((tab) => {
      const active = tab === selected;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
      const panelId = tab.getAttribute("aria-controls");
      const panel = panelId ? document.getElementById(panelId) : null;
      if (panel) {
        panel.hidden = !active;
        panel.classList.toggle("active", active);
      }
    });
  }
  sceneTabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => selectSceneTab(tab));
    tab.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const nextIdx = (idx + (e.key === "ArrowRight" ? 1 : -1) + sceneTabs.length) % sceneTabs.length;
      sceneTabs[nextIdx].focus();
      selectSceneTab(sceneTabs[nextIdx]);
    });
  });

  // Panel 1: Calendar Month / Week Timeblocking switcher
  const calModeBtns = [...document.querySelectorAll("[data-cal-mode]")];
  const calStage = document.getElementById("cal-stage");
  calModeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.getAttribute("data-cal-mode") || "month";
      currentCalMode = mode;
      if (calStage) calStage.dataset.calView = mode;
      calModeBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      applyHighlightShots(currentLang, I18N[currentLang]);
    });
  });

  // Panel 2: Real DesktopWidget Month / List switcher
  const widModeBtns = [...document.querySelectorAll("[data-wid-mode]")];
  const widStage = document.getElementById("widget-stage");
  widModeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.getAttribute("data-wid-mode") || "month";
      currentWidMode = mode;
      if (widStage) widStage.dataset.widMode = mode;
      widModeBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      applyHighlightShots(currentLang, I18N[currentLang]);
    });
  });

  // Interactive WebDAV Sync topology demo
  const syncCanvas = document.getElementById("sync-canvas");
  const syncDesktopNode = document.getElementById("sync-node-desktop");
  const syncMobileNode = document.getElementById("sync-node-mobile");
  const syncDesktopStatus = document.getElementById("sync-status-desktop");
  const syncMobileStatus = document.getElementById("sync-status-mobile");
  const syncTriggerBtn = document.getElementById("sync-trigger-btn");
  let syncTimer = null;
  let syncSettleTimer = null;

  function runSyncDemo(taskKey, checked, source) {
    if (!syncCanvas) return;
    const dict = I18N[currentLang];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = source === "desktop" ? "mobile" : "desktop";
    const srcNode = source === "desktop" ? syncDesktopNode : syncMobileNode;
    const dstNode = target === "desktop" ? syncDesktopNode : syncMobileNode;
    const srcStatus = source === "desktop" ? syncDesktopStatus : syncMobileStatus;
    const dstStatus = target === "desktop" ? syncDesktopStatus : syncMobileStatus;

    clearTimeout(syncTimer);
    clearTimeout(syncSettleTimer);

    syncDesktopNode?.classList.remove("is-active", "is-merged");
    syncMobileNode?.classList.remove("is-active", "is-merged");
    syncDesktopStatus?.classList.remove("is-syncing");
    syncMobileStatus?.classList.remove("is-syncing");

    // Restart CSS SVG pulse cleanly
    syncCanvas.dataset.syncState = "idle";
    void syncCanvas.offsetWidth;
    syncCanvas.dataset.syncState = "syncing";

    srcNode?.classList.add("is-active");
    if (srcStatus) {
      srcStatus.textContent = dict["hl.syncSyncing"];
      srcStatus.classList.add("is-syncing");
    }

    syncTimer = setTimeout(() => {
      document
        .querySelectorAll(`input[data-sync-task="${taskKey}"][data-sync-source="${target}"]`)
        .forEach((cb) => {
          cb.checked = checked;
        });

      syncCanvas.dataset.syncState = "idle";
      srcNode?.classList.remove("is-active");
      dstNode?.classList.add("is-merged");

      if (srcStatus) {
        srcStatus.textContent = dict["hl.syncReady"];
        srcStatus.classList.remove("is-syncing");
      }
      if (dstStatus) {
        dstStatus.textContent = dict["hl.syncMerged"];
        dstStatus.classList.remove("is-syncing");
      }

      syncSettleTimer = setTimeout(() => {
        dstNode?.classList.remove("is-merged");
        if (dstStatus) dstStatus.textContent = I18N[currentLang]["hl.syncReady"];
      }, 2000);
    }, reduced ? 40 : 540);
  }

  if (syncCanvas) {
    syncCanvas.querySelectorAll('input[type="checkbox"][data-sync-task]').forEach((cb) => {
      cb.addEventListener("change", () => {
        const key = cb.getAttribute("data-sync-task");
        const source = cb.getAttribute("data-sync-source") || "desktop";
        if (key) runSyncDemo(key, cb.checked, source);
      });
    });

    if (syncTriggerBtn) {
      syncTriggerBtn.addEventListener("click", () => {
        const desktopDemoCb = syncCanvas.querySelector(
          'input[data-sync-task="demo"][data-sync-source="desktop"]',
        );
        if (!desktopDemoCb) return;
        desktopDemoCb.checked = !desktopDemoCb.checked;
        runSyncDemo("demo", desktopDemoCb.checked, "desktop");
      });
    }
  }

  // Wallpapers: real PC & mobile screenshots
  function wallpaperShotSrc(preset, device) {
    const lang = currentLang === "en" ? "en" : "zh";
    return `./screenshots/wallpapers/${preset}-${lang}-${device}.webp`;
  }

  function applyWallpaperShots() {
    const pc = document.getElementById("wp-shot-pc");
    const mob = document.getElementById("wp-shot-mob");
    if (pc) pc.src = wallpaperShotSrc(currentWp, "pc");
    if (mob) mob.src = wallpaperShotSrc(currentWp, "mobile");
    const name = document.querySelector(".wp-tab.active")?.textContent.trim() || currentWp;
    if (pc) pc.alt = currentLang === "zh" ? `电脑清单 · ${name}壁纸` : `Desktop list with ${name} wallpaper`;
    if (mob) mob.alt = currentLang === "zh" ? `手机清单 · ${name}壁纸` : `Phone list with ${name} wallpaper`;
  }

  const wpDeviceBtns = document.querySelectorAll(".wp-devices button");
  const wpStage = document.querySelector(".wp-shot-stage");
  wpDeviceBtns.forEach((button) => {
    button.addEventListener("click", () => {
      if (wpStage) wpStage.dataset.device = button.dataset.device;
      wpDeviceBtns.forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    });
  });

  function preloadWallpaperShot(preset) {
    const pc = new Image();
    pc.src = wallpaperShotSrc(preset, "pc");
    const mob = new Image();
    mob.src = wallpaperShotSrc(preset, "mobile");
  }

  function centerActiveWallpaperTab() {
    const tabs = document.getElementById("wallpaper-picker");
    const active = tabs?.querySelector(".wp-tab.active");
    if (!tabs || !active) return;
    const box = tabs.getBoundingClientRect();
    const tab = active.getBoundingClientRect();
    const target = tabs.scrollLeft + (tab.left - box.left) - (tabs.clientWidth - tab.width) / 2;
    tabs.scrollTo({ left: Math.max(0, target), behavior: "auto" });
  }

  document.querySelectorAll(".wp-tab[data-wp]").forEach((tab) => {
    const preset = tab.getAttribute("data-wp") || "alpine";
    tab.addEventListener("click", () => {
      currentWp = preset;
      document.querySelectorAll(".wp-tab").forEach((t) => t.classList.toggle("active", t === tab));
      applyWallpaperShots();
      centerActiveWallpaperTab();
    });
    tab.addEventListener("mouseenter", () => preloadWallpaperShot(preset), { passive: true });
    tab.addEventListener("focus", () => preloadWallpaperShot(preset), { passive: true });
  });

  // Code tabs (MCP / CLI / Chat example) & Copy
  const codePre = document.getElementById("ai-code-block");
  const codeBlock = codePre?.querySelector("code");
  const chatPreview = document.getElementById("ai-chat-preview");
  const copyBtn = document.getElementById("copy-code-btn");

  document.querySelectorAll(".code-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      currentCodeTab = tab.getAttribute("data-code-tab") || "mcp";
      document.querySelectorAll(".code-tab").forEach((t) => t.classList.toggle("active", t === tab));
      const isChat = currentCodeTab === "chat";
      if (codePre) codePre.hidden = isChat;
      if (chatPreview) chatPreview.hidden = !isChat;
      if (copyBtn) copyBtn.hidden = isChat;
      if (!isChat && codeBlock && CODE_SNIPPETS[currentCodeTab]) {
        codeBlock.textContent = CODE_SNIPPETS[currentCodeTab];
      }
    });
  });

  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const snippet = CODE_SNIPPETS[currentCodeTab];
      if (!snippet) return;
      try {
        await navigator.clipboard.writeText(snippet);
        copyBtn.textContent = I18N[currentLang]["ai.copied"];
        setTimeout(() => {
          copyBtn.textContent = I18N[currentLang]["ai.copy"];
        }, 1800);
      } catch {}
    });
  }

  // Hydrate latest GitHub Release links dynamically (gracefully falls back to /releases/latest)
  fetch("https://api.github.com/repos/lei-ctyh/MacroHardTodo/releases/latest")
    .then((r) => (r.ok ? r.json() : null))
    .then((rel) => {
      if (!rel || !Array.isArray(rel.assets)) return;
      const badge = document.getElementById("release-badge");
      if (badge && rel.tag_name) badge.textContent = rel.tag_name;

      const findAsset = (re) => rel.assets.find((a) => re.test(a.name))?.browser_download_url;
      const map = {
        windows: findAsset(/_x64-setup\.exe$/i),
        "macos-arm": findAsset(/_aarch64\.dmg$/i),
        "macos-x64": findAsset(/_x64\.dmg$/i),
        linux: findAsset(/\.AppImage$/i),
        android:
          findAsset(/_android-arm64-v8a\.apk$/i) || findAsset(/_android\.apk$/i),
        ios: findAsset(/_ios_unsigned\.ipa$/i),
      };

      document.querySelectorAll(".dl-card[data-platform]").forEach((card) => {
        const key = card.getAttribute("data-platform");
        if (key && map[key]) card.setAttribute("href", map[key]);
      });

      const os = detectOS();
      const primary = document.getElementById("primary-download");
      if (primary && os) {
        const direct =
          os === "windows"
            ? map.windows
            : os === "macos"
              ? map["macos-arm"]
              : os === "linux"
                ? map.linux
                : os === "android"
                  ? map.android
                  : os === "ios"
                    ? map.ios
                    : null;
        if (direct) primary.setAttribute("href", direct);
      }
    })
    .catch(() => {});

  // =========================================
  // NATIVE INTERACTIVE MIGRATION WIZARD DEMO
  // =========================================
  const HAND_OPEN_SVG = `<svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M11 3.5C11 2.4 11.9 1.5 13 1.5C14.1 1.5 15 2.4 15 3.5V12.2C15.5 11.7 16.2 11.4 17 11.4C18.1 11.4 19 12.2 19.1 13.2C19.6 12.7 20.3 12.4 21.1 12.4C22.2 12.4 23.1 13.2 23.2 14.3C23.7 14 24.3 13.8 25 13.8C26.2 13.8 27.1 14.8 27.1 16V20.8C27.1 25.3 23.8 28.8 19.3 28.8H14.8C12 28.8 9.6 27.2 8.2 24.7L5.1 19.1C4.5 18 4.8 16.6 5.8 15.9C6.8 15.2 8.2 15.5 9 16.5L11 19V3.5Z" fill="#FFFFFF" stroke="#111827" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M15 12.2V16.8M19.1 13.2V17.4M23.2 14.3V18" stroke="#111827" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`;

  const HAND_CLICK_SVG = `<svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M11.2 7.2C11.2 5.9 12.2 4.9 13.4 4.9C14.6 4.9 15.5 5.9 15.5 7.2V13.2C16 12.7 16.7 12.4 17.5 12.4C18.6 12.4 19.4 13.2 19.6 14.2C20.1 13.7 20.8 13.4 21.5 13.4C22.6 13.4 23.4 14.2 23.6 15.2C24.1 14.9 24.6 14.8 25.2 14.8C26.4 14.8 27.3 15.7 27.3 16.9V21.2C27.3 25.5 24 28.8 19.6 28.8H15.2C12.4 28.8 10 27.3 8.6 24.9L5.6 19.6C5 18.5 5.3 17.2 6.3 16.5C7.3 15.9 8.6 16.2 9.4 17.1L11.2 19.3V7.2Z" fill="#FFFFFF" stroke="#111827" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M12.2 9.4C13 9 13.9 9 14.6 9.4" stroke="#111827" stroke-width="1.45" stroke-linecap="round"/>
    <path d="M15.5 13.2V17.4M19.6 14.2V18M23.6 15.2V18.6" stroke="#111827" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`;

  const CHECK_SMALL_SVG = `<svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="2.2 6.2 4.8 8.8 9.8 3.5"/></svg>`;

  const migStage = document.getElementById("mig-stage");
  const migCursor = document.getElementById("mig-cursor");
  const migRipple = document.getElementById("mig-ripple");
  const migPrevBtn = document.getElementById("mig-prev-btn");
  const migCancelBtn = document.getElementById("mig-cancel-btn");
  const migPrimaryBtn = document.getElementById("mig-primary-btn");
  const migCopyBtn = document.getElementById("mig-copy-btn");
  const migCopyLabel = document.getElementById("mig-copy-label");
  const migSummary = document.getElementById("mig-summary-text");
  const migStatLists = document.getElementById("mig-stat-lists");
  const migStatTasks = document.getElementById("mig-stat-tasks");

  let migStep = 0;
  let migCopied = false;
  let migPausedUntil = 0;
  let migLoopToken = 0;
  let migVisible = false;
  let cursorPos = { x: 240, y: 200 };

  function getMigSelection() {
    const boxes = [...document.querySelectorAll('#mig-list-picker input[type="checkbox"]')];
    let selectedLists = 0;
    let customLists = 0;
    let totalTasks = 0;
    boxes.forEach((cb, i) => {
      if (cb.checked) {
        selectedLists += 1;
        if (i > 0) customLists += 1;
        totalTasks += Number(cb.getAttribute("data-count") || 0);
      }
    });
    return { selectedLists, totalLists: boxes.length, customLists, totalTasks };
  }

  function refreshMigUI() {
    if (!migStage) return;
    const dict = I18N[currentLang];
    const sel = getMigSelection();

    document.querySelectorAll(".mig-step").forEach((el) => {
      const idx = Number(el.getAttribute("data-mig-step"));
      const isDone = idx < migStep;
      const isActive = idx === migStep;
      el.classList.toggle("done", isDone);
      el.classList.toggle("active", isActive);
      const dot = el.querySelector(".mig-step-dot");
      if (dot) dot.innerHTML = isDone ? CHECK_SMALL_SVG : String(idx + 1);
    });

    document.querySelectorAll(".mig-panel").forEach((panel) => {
      panel.classList.toggle("active", Number(panel.getAttribute("data-mig-panel")) === migStep);
    });

    if (migSummary) {
      migSummary.textContent =
        currentLang === "zh"
          ? `已选 ${sel.selectedLists} / ${sel.totalLists} 个列表 · ${sel.totalTasks} 条任务`
          : `${sel.selectedLists} / ${sel.totalLists} lists · ${sel.totalTasks} tasks`;
    }

    if (migCopyLabel) {
      migCopyLabel.textContent = migCopied ? dict["migSim.copied"] : dict["migSim.copyCode"];
    }

    if (migStatLists) migStatLists.textContent = String(sel.customLists);
    if (migStatTasks) migStatTasks.textContent = String(sel.totalTasks);

    if (migPrevBtn && migCancelBtn && migPrimaryBtn) {
      if (migStep === 0) {
        migPrevBtn.style.display = "none";
        migCancelBtn.style.display = "";
        migPrimaryBtn.style.display = "";
        migPrimaryBtn.textContent = dict["migSim.signIn"];
      } else if (migStep === 1) {
        migPrevBtn.style.display = "none";
        migCancelBtn.style.display = "";
        migPrimaryBtn.style.display = "none";
      } else if (migStep === 2) {
        migPrevBtn.style.display = "";
        migCancelBtn.style.display = "none";
        migPrimaryBtn.style.display = "";
        migPrimaryBtn.textContent =
          currentLang === "zh"
            ? `导入所选 (${sel.totalTasks})`
            : `Import selected (${sel.totalTasks})`;
      } else {
        migPrevBtn.style.display = "none";
        migCancelBtn.style.display = "none";
        migPrimaryBtn.style.display = "";
        migPrimaryBtn.textContent = dict["migSim.doneBtn"];
      }
    }
  }

  function setMigStep(nextStep) {
    migStep = nextStep;
    if (migStep !== 1) migCopied = false;
    refreshMigUI();
  }

  function resetMigLists() {
    document.querySelectorAll('#mig-list-picker input[type="checkbox"]').forEach((cb) => {
      cb.checked = true;
    });
  }

  function moveCursorTo(targetEl, offsetX = 0, offsetY = 0) {
    if (!migStage || !migCursor || !targetEl) return null;
    const sr = migStage.getBoundingClientRect();
    const tr = targetEl.getBoundingClientRect();
    if (tr.width === 0 || tr.height === 0) return null;
    const x = Math.round(tr.left - sr.left + tr.width * 0.5 + offsetX);
    const y = Math.round(tr.top - sr.top + tr.height * 0.5 + offsetY);
    cursorPos = { x, y };
    migCursor.classList.remove("is-pressing");
    migCursor.innerHTML = HAND_OPEN_SVG;
    migCursor.style.opacity = "1";
    migCursor.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(0deg) scale(1)`;
    return cursorPos;
  }

  const waitMs = (ms) => new Promise((r) => setTimeout(r, ms));

  async function animateClick(targetEl, token, onClickAction, offsetX = 0, offsetY = 0) {
    if (token !== migLoopToken) return false;
    const pos = moveCursorTo(targetEl, offsetX, offsetY);
    if (!pos) return false;
    await waitMs(680);
    if (token !== migLoopToken) return false;

    targetEl.classList.add("is-hover");
    await waitMs(130);
    if (token !== migLoopToken) return false;

    migCursor.classList.add("is-pressing");
    migCursor.innerHTML = HAND_CLICK_SVG;
    migCursor.style.transform = `translate3d(${pos.x}px, ${pos.y + 2}px, 0) rotate(-7deg) scale(0.95)`;
    targetEl.classList.add("is-pressed");

    if (migRipple) {
      migRipple.style.setProperty("--rx", `${pos.x}px`);
      migRipple.style.setProperty("--ry", `${pos.y}px`);
      migRipple.classList.remove("play");
      void migRipple.offsetWidth;
      migRipple.classList.add("play");
    }

    await waitMs(150);
    if (token !== migLoopToken) return false;

    if (onClickAction) onClickAction();
    targetEl.classList.remove("is-pressed");
    targetEl.classList.remove("is-hover");

    migCursor.classList.remove("is-pressing");
    migCursor.innerHTML = HAND_OPEN_SVG;
    migCursor.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) rotate(0deg) scale(1)`;
    return true;
  }

  async function runMigAutoplay() {
    if (!migStage || !migCursor) return;
    const token = ++migLoopToken;
    migCursor.innerHTML = HAND_OPEN_SVG;

    while (token === migLoopToken) {
      if (!migVisible || Date.now() < migPausedUntil) {
        if (migCursor) migCursor.style.opacity = "0";
        await waitMs(400);
        continue;
      }

      resetMigLists();
      setMigStep(0);
      await waitMs(900);
      if (token !== migLoopToken || Date.now() < migPausedUntil) continue;

      const ok1 = await animateClick(migPrimaryBtn, token, () => setMigStep(1));
      if (!ok1 || token !== migLoopToken || Date.now() < migPausedUntil) continue;

      await waitMs(650);
      if (token !== migLoopToken || Date.now() < migPausedUntil) continue;
      const ok2 = await animateClick(migCopyBtn, token, () => {
        migCopied = true;
        refreshMigUI();
      });
      if (!ok2 || token !== migLoopToken || Date.now() < migPausedUntil) continue;

      await waitMs(1250);
      if (token !== migLoopToken || Date.now() < migPausedUntil) continue;
      setMigStep(2);

      await waitMs(800);
      if (token !== migLoopToken || Date.now() < migPausedUntil) continue;
      const rowToggle = document.getElementById("mig-row-toggle");
      const cbToggle = document.getElementById("mig-cb-toggle");
      const ok3 = await animateClick(
        rowToggle,
        token,
        () => {
          if (cbToggle) cbToggle.checked = false;
          refreshMigUI();
        },
        -80,
        0,
      );
      if (!ok3 || token !== migLoopToken || Date.now() < migPausedUntil) continue;

      await waitMs(650);
      if (token !== migLoopToken || Date.now() < migPausedUntil) continue;
      const ok4 = await animateClick(migPrimaryBtn, token, () => setMigStep(3));
      if (!ok4 || token !== migLoopToken || Date.now() < migPausedUntil) continue;

      await waitMs(2200);
      if (token !== migLoopToken || Date.now() < migPausedUntil) continue;
      await animateClick(migPrimaryBtn, token, () => {
        resetMigLists();
        setMigStep(0);
      });
      await waitMs(600);
    }
  }

  function pauseMigAutoplay(ms = 6000) {
    migPausedUntil = Date.now() + ms;
    if (migCursor) migCursor.style.opacity = "0";
  }

  if (migStage) {
    document.querySelectorAll(".mig-step").forEach((btn) => {
      btn.addEventListener("click", () => {
        pauseMigAutoplay();
        setMigStep(Number(btn.getAttribute("data-mig-step")));
      });
    });

    if (migCopyBtn) {
      migCopyBtn.addEventListener("click", () => {
        pauseMigAutoplay();
        migCopied = true;
        refreshMigUI();
      });
    }

    if (migPrevBtn) {
      migPrevBtn.addEventListener("click", () => {
        pauseMigAutoplay();
        setMigStep(0);
      });
    }

    if (migPrimaryBtn) {
      migPrimaryBtn.addEventListener("click", () => {
        pauseMigAutoplay();
        if (migStep === 0) setMigStep(1);
        else if (migStep === 2) setMigStep(3);
        else if (migStep === 3) {
          resetMigLists();
          setMigStep(0);
        }
      });
    }

    document.querySelectorAll('#mig-list-picker input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener("change", () => {
        pauseMigAutoplay();
        refreshMigUI();
      });
    });

    if ("IntersectionObserver" in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          migVisible = entries.some((e) => e.isIntersecting);
        },
        { threshold: 0.25 },
      );
      obs.observe(migStage);
    }
  }

  applyLanguage(currentLang);
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) runMigAutoplay();
})();
