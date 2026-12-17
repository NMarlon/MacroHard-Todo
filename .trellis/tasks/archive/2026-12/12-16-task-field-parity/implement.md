# 实施顺序

- [x] 核对 PC 基准与移动端字段矩阵：记录每个 `Task` 字段在 PC / 移动端 / AI 的实现位置与差异；确认移动端与 PC 不存在真实缺口。
- [x] 先补 AI 桥接回归测试：mutations 字段校验/归一化（tags、recurrence、timeblock、reminders、日程限制、重复锚点、update 清空）、CLI 新参数与互斥、MCP 新 schema 与 `todo_update_step`、列表 `kind`/`tag` 筛选、settings 保真（含旧 `desktopWidget`）。
- [x] 实现 `apps/agent-bridge/src/mutations.ts` 字段扩展与校验，保持 `kind` 不可变与 `normalizeTaskSchedule` / `sanitizeTaskTimeblock` 语义。
- [x] 实现 `apps/agent-bridge/src/cli-args.ts`、`cli.ts` 参数/命令/帮助与 `formatTaskDetail` 摘要更新。
- [x] 实现 `apps/agent-bridge/src/mcp-tools.ts` schema、`todo_update_step`、筛选参数与工具描述。
- [x] 修复 `apps/agent-bridge/src/remote.ts` / `agent.ts` 的 settings 上传保真。
- [x] 移动端/PC 核对未发现真实缺口（仅平台既有例外），记录证据见下方核对矩阵。
- [x] 更新 `docs/mcp-setup.md`、`docs/mcp-setup.zh-CN.md`、`apps/agent-bridge/README.md`、CLI help，并同步 `docs/ai-*` 的工具数量引用。
- [x] 验证：`npm run agent:typecheck`、`npm run agent:test`、`npm run mobile:typecheck`、`npm run agent:build`（未改动 core/desktop，无需补跑其测试）。

## 交付说明（实施后填写）

### 变更文件

- `apps/agent-bridge/src/mutations.ts`
  - `CreateTaskInput` / `TaskPatch` / `MUTABLE_TASK_FIELDS` 增加 `tags`、`recurrence`、`timeblock`。
  - 新增 `validateRecurrenceRule`、`validateTaskReminders`、`normalizeTags`、`requireTimeblock`；复用 core `normalizeTaskSchedule` / `sanitizeTaskTimeblock`。
  - 待办设置 `recurrence` 且无 `dueDate` 时补 `todayISO()`（与 PC 一致）；日程创建/更新拒绝 `recurrence`/`timeblock`；`kind` 创建后不可变。
  - `update` 支持 `tags`/`recurrence`/`timeblock`/`reminders` 的 `null` / `[]` 清空；`notes` 传 `null` / `""` 清空；`reminders` 数组走严格形状校验。
  - `TaskFilters` 增加 `kind`、`tag`（trim 后不区分大小写精确匹配），`listTasks` 实现过滤。
- `apps/agent-bridge/src/remote.ts` / `apps/agent-bridge/src/agent.ts`
  - `RemoteDocument` 保留归一化前的 `rawSettings` 深拷贝；`mutateRemote` 上传时用原始 `settings` 覆盖 `outcome.db.settings`，避免 `normalizeDb` 迁移旧 `desktopWidget` → `desktopWidgets` 改写远端设置。
- `apps/agent-bridge/src/cli-args.ts` / `apps/agent-bridge/src/cli.ts`
  - 新增 `--tag`（可重复）/`--no-tags`、`--repeat`/`--repeat-interval`/`--repeat-weekday`/`--repeat-end`/`--repeat-basis`/`--no-repeat`、`--timeblock-date`/`--timeblock-start`/`--timeblock-end`/`--no-timeblock`、`--reminders <json>`（与 `--remind`/`--remind-in`/`--no-remind` 互斥）。
  - `todo tasks` 支持 `--kind` / `--tag` 筛选；`todo step rename`；`--no-remind` 同时清空多提醒数组；`HELP_TEXT` 与 `formatTaskLine` / `formatTaskDetail` 摘要更新。
- `apps/agent-bridge/src/mcp-tools.ts`
  - `todo_create_task` / `todo_update_task` schema 增加 `tags`、`recurrence`、`timeblock`（严格对象校验）；`kind`/`tag` 加入 `todo_list_tasks`；新增 `todo_update_step`（共 16 个工具）；`clearReminder` 同时清空多提醒。
- 测试：
  - `apps/agent-bridge/tests/mutations.test.ts`（+7）
  - `apps/agent-bridge/tests/cli.test.ts`（+10）
  - `apps/agent-bridge/tests/mcp-tools.test.ts`（+8 且更新工具清单/缺失配置用例）
  - `apps/agent-bridge/tests/mcp-http.test.ts`（工具数量 15 → 16）
  - `apps/agent-bridge/tests/transport.test.ts`（+2：旧 `desktopWidget` settings 保真 + 无变化不上传）
  - `apps/agent-bridge/tests/e2e.test.ts`（新增 3 个端到端用例：真实本地 WebDAV HTTP 服务 + 构建后的 CLI/MCP 子进程 + 共享 PC/移动端 store 同步回环）
- 文档：
  - `apps/agent-bridge/README.md`、`docs/mcp-setup.md`、`docs/mcp-setup.zh-CN.md`
  - `docs/ai-agent-bridge.md`、`docs/ai-setup.md`、`docs/ai-setup.zh-CN.md`（15 → 16 工具引用）

### 移动端 / PC 字段核对矩阵

基准字段来自 `packages/core/src/domain/model.ts` 的 `Task` / `Step`。系统托管字段（`id`、`createdAt`、`updatedAt`、`updatedBy`、`deletedAt`、`completedAt`、`seriesId`、`occurrenceKey`、`order`、`sourceId`）由 store 自动维护，不在用户编辑范围。

| 字段 / 能力 | PC 基准 | 移动端 | AI 桥接 | 结论 |
| --- | --- | --- | --- | --- |
| 标题 | `TaskDetail.tsx:529-530`；`QuickAdd.tsx:54-65` | `app/task/[id].tsx:545-546`；`QuickAddBar.tsx:253-285` | create/update `title` | 一致 |
| 类型 `kind`（创建后不可变） | `QuickAdd.tsx` kind/allowKindSwitch；`store.ts:826-845` | `QuickAddBar.tsx` `quickKind` + `allowKindSwitch`；详情按 `isEventTask` 隐藏完成/重复/时间块 | 仅创建接受 `kind`，update 在 `MUTABLE_TASK_FIELDS` 外拒绝 | 一致；移动小组件 `add.tsx:44-52` 仅标题输入为已文档化平台例外 |
| 备注 | `TaskDetail.tsx:1806-1809`（`MarkdownNotes`） | `app/task/[id].tsx:1040-1068` + `NotesSheetModal:1343-1346` | create/update `notes`（`null`/`""` 清空） | 一致 |
| 标签 | `TaskDetail.tsx:1736-1795`（去空白、Set 去重） | `app/task/[id].tsx:977-1040` + 标签选择抽屉 `1226` | create/update `tags`（trim/去空/去重，`null`/`[]` 清空）+ `--tag`/`kind` 筛选 | 一致 |
| 步骤 | `TaskDetail.tsx:555-628`（增删改、重命名、排序、完成） | `app/task/[id].tsx:584-607` + `DraggableStepList:584-594` | add/update(rename)/toggle/delete 步骤 | 一致；已补 `todo_update_step` 与 `todo step rename` |
| 附件 | `TaskDetail.tsx:1691-1722`（添加/打开/删除） | `app/task/[id].tsx:910-962`（选文件/打开/删除） | 只读返回已有 `attachments` | 已有文档化平台例外：AI 桥接不提供二进制上传 |
| 开始/结束日期时间、全天 | `TaskDetail.tsx:700-1100`（复用 `normalizeTaskSchedule`） | `app/task/[id].tsx:663-800` + `SchedulePickerSheet` | create/update 复用 `normalizeTaskSchedule`；日程必须有开始日期、待办禁 start 字段、全天清空时间 | 一致 |
| 时间块 | `TaskDetail.tsx:1222-1285`（`sanitizeTaskTimeblock`） | `app/task/[id].tsx:733-760` + `TimeblockPickerSheet:1097-1105` | create/update 校验并复用 `sanitizeTaskTimeblock`；仅待办；日程拒绝 | 一致 |
| 多提醒与 `reminderAt` | `TaskDetail.tsx:385-460,1290-1400`（多规则 + 锚定时间） | `app/task/[id].tsx:780-800,1132-1165`（`ReminderPickerSheet`） | create/update `reminders` + `reminderAt`；`--no-remind` / `clearReminder` 清空全部 | 一致 |
| 重复规则 | `TaskDetail.tsx:280-296,1560-1600`（`setRecurrence` 无 dueDate 补今天；`withRecurrenceAnchor`） | `app/task/[id].tsx:806-840,1171-1205`（无 dueDate 补今天、`occurrenceIndex` 默认 1、仅待办显示） | create/update 完整校验 `freq/interval/byWeekday/endDate/basis/totalOccurrences/anchorDay/anchorMonth/occurrenceIndex`；无锚点补今天；日程拒绝 | 一致 |
| 重要 | `TaskDetail.tsx:538-548` | `app/task/[id].tsx:560-578` | create/update `importance` | 一致 |
| 我的一天 | `TaskDetail.tsx:645-690` | `app/task/[id].tsx:615-655` | create `myDay` / update / `setMyDay` | 一致 |
| 完成状态 | `TaskDetail.tsx:516-518`（`toggleComplete`；日程 no-op） | `app/task/[id].tsx:518-540`（仅待办显示） | `completeTask`（日程 no-op，重复任务生成下一实例） | 一致 |
| 删除（软删除） | `TaskDetail.tsx` 删除确认 → `deleteTask` | `app/task/[id].tsx:247-260` 确认 → `deleteTask` | `deleteTask`，须 `--yes` / `confirm: true` | 一致 |
| 移动列表 `listId` | 列表/侧栏拖拽与菜单（既有能力） | `app/task/[id].tsx` `MoveToListSheet` | `moveTask` / `--list` | 一致 |

结论：移动端任务创建（QuickAddBar：待办/日程、日期时间、提醒、重复、重要、我的一天）与详情编辑（标题、备注、标签、步骤、附件、起止/全天、时间块、多提醒、重复、重要、我的一天、完成、删除、移动清单）均已覆盖 PC 基准字段，未发现需要修复的真实缺口；无需改动 `apps/mobile` 代码。

### 验证结果

- `npm run agent:typecheck`：通过。
- `npm run agent:test`：9 个测试文件、199 个测试全部通过（含新增 `tests/e2e.test.ts` 3 个端到端用例）。
- `npm run mobile:typecheck`：通过。
- `npm run agent:build`：通过（dist 为未跟踪构建产物）。

### E2E 测试（`apps/agent-bridge/tests/e2e.test.ts`）

- 环境：测试内用 `node:http` 启动带 Basic Auth、ETag/If-Match 与一次 412 重试的真实 WebDAV 服务；用 esbuild 临时构建 `dist` 到 `.test-artifacts/` 下的临时目录，以子进程方式运行真实 `cli.js` 与 `mcp.js --http`。
- 覆盖：
  1. CLI 创建跨天/带时段日程与含标签/重复/时间块/多提醒/步骤的待办，步骤重命名，`--kind`/`--tag` 筛选，日程非法重复/时间块被拒绝且零写入，远端 `settings` 原样保留（含旧 `desktopWidget`、无 `desktopWidgets` 注入）。
  2. MCP HTTP JSON-RPC：工具列表 16 个、创建/更新/清空富字段任务、`todo_update_step`、`kind`/`tag` 筛选、非法日程写入返回 `INVALID_INPUT` 且不写远端。
  3. 共享 PC/移动端 `createTodoStore` 通过内存 `PlatformAdapter` 加载 AI 写入数据，PC 侧新建日程并更新 AI 待办后 `syncNow()` 回写 WebDAV；移动端 store 读取到两端数据；CLI 再读回 PC 写入结果。

### UI E2E（CDP / adb，按项目 `.test-artifacts/` 方式）

脚本与产物位于 `.test-artifacts/task-field-e2e/`（gitignored）：

- **Windows CDP**：`run-win-e2e.ps1` + `seed-win-data.mjs` + `verify-win-task-fields.mjs`
  - 使用 debug 桌面应用（`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9232`，连接本地 Vite 当前源码），备份/恢复 `%APPDATA%\com.macrohardtodo.app\todo-data.json`。
  - 种子数据包含 AI 桥接格式的日程与待办（标签/重复/时间块/多提醒/步骤/备注），验证 PC 详情能完整渲染。
  - 在 PC UI 中通过 QuickAdd 创建待办并编辑标签、步骤、Markdown 备注、时间块、每天重复、当天 09:00 提醒，验证渲染与落盘；通过日历 QuickAdd 创建日程，验证全天/无重复/无时间块/无完成框，切换全天并添加标签后验证落盘；整进程重启后再次验证持久化。
  - 实测：**Phase1 59 checks、Phase2 14 checks 全部通过**，无 JS 异常；截图 `win-01` ~ `win-06`；测试后已恢复原 `todo-data.json`。
- **Android adb**：`android_ui.py` 辅助 + `android-task-fields-e2e.py`
  - MuMu Android 15 实例（`127.0.0.1:16384`），通过 `uiautomator dump` + `input tap/text/keyevent` 驱动已安装的 0.3.0 APK；脚本启动/重启 app 并创建唯一命名的任务。
  - 快速添加待办（今天截止/每天重复/提醒），进入详情添加标签、步骤、保存时间块（安排专注时段）、保存备注；切到日程 tab 快速添加日程，验证全天开关、无重复/时间块/完成框，关闭全天后显示起止时间并添加标签；强制停止重启 app 后验证全部字段持久化。
  - 实测：**38 checks 全部通过**；截图与 UI 层级 `android-04` ~ `android-07`。

## 回归测试与门禁

- 新增字段必须与 PC 语义逐项对照测试；错误路径覆盖 `INVALID_INPUT`。
- 不修改 `settings`/`deviceId`/`lastSyncAt`；删除/创建列表分组确认策略不变。
- 新测试与实现同一提交；完成后运行 `npm run verify`（或记录跳过的环境原因）。
