# 三端任务字段对齐设计

## 1. 基准契约（来自 core）

所有端共用 `packages/core/src/domain` 的语义，AI 桥接不得另起一套规则：

- `createTask` / `normalizeTaskSchedule`（`packages/core/src/domain/model.ts:1114`、`schedule.ts:278`）
  - `kind` 由调用方明确或从 `startDate` 推导；创建后不可变（`store.ts` 更新逻辑与 `mutations.ts` 现有注释）。
  - 待办：无 `startDate/startTime`；日程：必须有 `startDate`，`recurrence` 与 `timeblock` 被清空/拒绝。
  - `isAllDay` 为真时清空 `startTime/dueTime`；段状日程保证 `end >= start`。
  - `recurrence` 需要日期锚点；PC 端在无日期时写入 `dueDate = todayISO()`（`TaskDetail.tsx:282-296`、移动端同类逻辑）。
  - `reminders` 通过 `sanitizeTaskReminders` 去重与过滤；有日期锚点时相对提醒才保留；`reminderAt` 由 `primaryReminderAt` 同步。
- 时间块：`sanitizeTaskTimeblock`（`schedule.ts:901`）要求合法日期、`HH:mm` 且 `endTime > startTime`；仅待办携带。
- 标签：PC/移动端均为去首尾空白、忽略空项的字符串数组；`Task.tags` 为空时置 `undefined`。
- 步骤：`updateStep` 已是 core store 能力，PC/移动端详情用于重命名，AI 桥接目前只暴露 add/toggle/delete。

## 2. AI 桥接字段设计（`apps/agent-bridge`）

### 2.1 mutations.ts

扩展 `CreateTaskInput`、`TaskPatch`、`MUTABLE_TASK_FIELDS`：

- `tags?: string[] | null`：创建时归一化为去空去重数组（空数组 → `undefined`）；更新时 `null` 或 `[]` 清空。
- `recurrence?: RecurrenceRule | null`：仅待办；校验 `freq ∈ {daily,weekly,monthly,yearly,cn_workday}`、`interval >= 1`、`byWeekday ⊆ 0..6`、`endDate` 合法日期、`basis ∈ {schedule,completion}`、`totalOccurrences >= 1`、`anchorDay 1..31`、`anchorMonth 0..11`、`occurrenceIndex >= 1`；无日期锚点时为待办补 `dueDate = todayISO()`。更新 `null` 清除；日程写入/更新 `recurrence` 返回 `INVALID_INPUT`。
- `timeblock?: TaskTimeblock | null`：仅待办；用 `sanitizeTaskTimeblock` 校验，非法返回 `INVALID_INPUT`；更新 `null` 清除；日程返回 `INVALID_INPUT`。
- 修改现有 `updateTask` / `applyTaskPatch`：
  - 保持 `kind` 不可变（继续不在 MUTABLE 字段中）。
  - 调度字段变更时继续走 `normalizeTaskSchedule(..., { kind })`，并把 `recurrence` 纳入 `TaskScheduleFields` 计算。
  - 当 patch 设置 `recurrence` 且任务/待办无 `startDate/dueDate` 时补 `dueDate = todayISO()` 再归一化。
  - `timeblock` 仅在待办路径保留；日程 patch 含非空 `timeblock` 报错。
- `tags`、`recurrence`、`timeblock` 的校验辅助函数留在 `mutations.ts`（bridge 专属输入校验），避免改动 core 既有契约并保持错误码为 `INVALID_INPUT`。

### 2.2 步骤与查询

- MCP 新增 `todo_update_step`，参数 `{ taskId, stepId, title?, completed? }`，调用现有 `updateStep`。
- CLI 新增 `todo step rename <taskId> <stepId> <title...>`，调用 `updateStep(...,{title})`。
- `TaskFilters` 增加 `kind?: TaskKind`、`tag?: string`；`listTasks` 过滤规则：
  - `kind` 过滤：`isEventTask(task)` 对 `event`，否则 `todo`。
  - `tag` 过滤：对 `task.tags` 做 trim 后不区分大小写精确匹配。
- CLI 读取命令复用 `--kind`、新增 `--tag`；MCP `todo_list_tasks` schema 增加 `kind`、`tag`。`--kind` 在写命令中已有语义，在 `tasks` 中作为筛选并校验 `todo|event`。

### 2.3 CLI / MCP 参数

- MCP `todo_create_task` / `todo_update_task` schema 增加：
  - `tags: z.array(z.string().min(1)).nullable().optional()`（create 非 null，update 可 null 清除）
  - `recurrence`: 严格对象校验 `freq`、`interval`、可选 `byWeekday/endDate/basis/totalOccurrences/anchorDay/anchorMonth/occurrenceIndex`；update 可 `null` 清除
  - `timeblock`: `{ date, startTime, endTime }`；update 可 `null` 清除
  - 已有 `reminders` 在 update 中传 `null` 清空、`[]` 同样清空。
- CLI 新增选项：
  - `--tag <tag>`（可重复，写入时作为完整标签集合；更新时替换）
  - `--no-tags`（更新清空标签）
  - `--repeat <freq>`、`--repeat-interval <n>`、`--repeat-weekday <0..6>`（可重复/逗号分隔）、`--repeat-end <date>`、`--repeat-basis schedule|completion`；`--no-repeat` 清除；不提供 `--repeat` 但有 `--repeat-interval` 等时基于现有规则或报错，保证语义明确。
  - `--timeblock-date <date> --timeblock-start <HH:mm> --timeblock-end <HH:mm>`（创建三项必填；更新可一次性替换）与 `--no-timeblock` 清除。
  - `--reminders <json>` 接收 `TaskReminder[]` JSON（创建/更新）；`--no-remind` 清空全部提醒（已有，保留）；`--remind` / `--remind-in` 保持现有单条/绝对提醒便利行为。`--reminders` 与 `--remind`/`--remind-in` 互斥。
  - `--kind` 在 `todo tasks` 中作为筛选。
- CLI `--json` 直接输出完整任务对象（自动包含新字段）；人读输出为任务补标签/重复/时间块摘要（保持简洁）。

### 2.4 settings 保真修复

根因：`append remote` 读取时 `normalizeDb` 会对旧 `settings.desktopWidget` 生成 `desktopWidgets`，`mutateRemote` 随后把归一化后的 `outcome.db` 交给 `doSyncWith` 上传，`mergeDB` 使用 `local.settings` 导致远端 `settings` 被改写。

修复：

- `RemoteDocument` 增加原始 settings 快照（从 JSON 解析后的 `raw.settings` 深拷贝；保留原有 JSON 形状）。
- `mutateRemote` 在下载后保留 `rawSettings`，构建给 `doSyncWith` 的 local 文档时使用 `{ ...outcome.db, settings: rawSettings ?? outcome.db.settings }`；dry-run 与无变化分支保持返回归一化文档，不上传。
- mutator 仍读取归一化后的 `db`（保证 `reminderEnabled`、`showDueTodayInMyDay` 等默认值可用），只在上传 payload 上恢复原始 `settings`。
- 回归测试：带旧 `desktopWidget` 与缺省字段的远端文档，执行任意 mutator 后断言上传 JSON 的 `settings` 与原始逐字段相等（无 `desktopWidgets` 注入）。

## 3. 移动端与 PC 核对

基于代码走查（实现阶段复核并记录）：

- PC：`apps/desktop/src/components/task/TaskDetail.tsx` 覆盖 notes、tags、attachments、steps、起止日期时间/全天、timeblock、多提醒、recurrence（仅待办）、myDay、importance、移动列表、完成、删除、重复任务跳转；`QuickAdd.tsx` 提供标题 + 视图/日历上下文默认值。
- 移动端：`apps/mobile/app/task/[id].tsx` 覆盖同等字段；`QuickAddBar.tsx` 支持待办/日程、日期时间、提醒、重复（待办）、重要、我的一天；`add.tsx` 为小组件快捷添加落地页，保持轻量属平台例外。
- 实施阶段逐项填写核对表并检查测试覆盖；若某项缺失或语义不一致，按最小改动修复并加测试。

## 4. 文档与验证

- 更新 CLI `HELP_TEXT`、`apps/agent-bridge/README.md`、`docs/mcp-setup.md`、`docs/mcp-setup.zh-CN.md`（工具数量 15 → 16、参数表、示例、限制说明）。
- 测试：
  - `apps/agent-bridge/tests/mutations.test.ts`：字段校验与归一化、日程限制、重复锚点、标签、时间块、步骤重命名、筛选。
  - `apps/agent-bridge/tests/cli.test.ts` / `mcp-tools.test.ts`：新增 flag/tool、清除语义、错误码、互斥参数。
  - `apps/agent-bridge/tests/transport.test.ts`：settings 保真（含旧 desktopWidget）。
  - 运行 `npm run agent:typecheck`、`npm run agent:test`、`npm run mobile:typecheck`；涉及 core/desktop 时补跑对应测试，最终 `npm run verify`（若环境允许）。
