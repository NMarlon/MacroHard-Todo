# 任务字段三端能力对齐（PC 基准）

## Goal

以 PC 端的任务创建与编辑能力为基准，让移动端和 AI CLI / MCP 对 `Task` 模型字段的创建、读取、修改与筛选语义保持一致；各端只允许在平台确实做不到的地方存在显式、有文档的例外。

## 背景与范围

当前 `Task` 模型已经包含待办/日程类型、起止日期时间与全天、专注时间块、多提醒规则、重复规则、标签、步骤、备注、附件、重要、我的一天等字段。PC 与移动端详情编辑基本覆盖这些字段，但 `apps/agent-bridge` 的 `todo` CLI 与 MCP 工具仍停留在较早的子集：

- 缺少 `recurrence`、`timeblock`、`tags` 的创建与修改；
- CLI 无法表达多提醒规则，也无法重命名步骤；
- 任务列表不能按 `kind` / 标签筛选；
- 文档与帮助未同步字段；

另外 `apps/agent-bridge` 读远端文档时调用 `normalizeDb`，可能把旧 `settings.desktopWidget` 迁移出的 `desktopWidgets` 写回远端 `settings`，与「不修改 `settings`」约束冲突。

本任务聚焦任务数据本身（`Task` / `Step` / 标签 / 时间块 / 重复 / 提醒）的字段能力。不涉及列表与分组管理、主题、桌面/主屏小组件配置、同步协议。

## 需求

- **R1 PC 基准**：保持 PC 端现有任务创建/编辑语义为唯一基准，不新增模型字段，不改变既有不变量：`kind` 创建后不可变；待办不允许 `startDate/startTime`；日程必须有开始日期且不参与完成、不携带 `recurrence` / `timeblock`；全天模式清空时间；重复规则需要日期锚点。
- **R2 AI CLI / MCP 字段对齐**：
  - 创建与修改支持 `kind`（仅创建）、起止日期时间、`isAllDay`、`reminders`（`offset` / `dayOffset` / `absolute` 数组）、`reminderAt` 便利项、`importance`、`myDay`、`notes`、`tags`、`recurrence`、`timeblock`、`steps`。
  - `update` 支持修改 `recurrence`、`timeblock`、`tags`、`reminders` 并按 PC 语义清空（`null` / 空值）。
  - 校验与归一化结果与 PC 一致：非法日期/时间、非法重复规则、非法时间块、日程设置重复/时间块等返回明确 `INVALID_INPUT`；重复规则缺少日期锚点时按 PC 行为补齐当天日期。
  - 暴露步骤重命名能力（`updateStep`），与 PC/移动端详情一致。
  - 任务列表支持按 `kind`（todo/event）与标签筛选，与 PC 的待办/日程视图及标签能力对齐。
  - CLI 提供与 MCP 对等的参数（帮助文本与示例同步）。
- **R3 移动端核对与对齐**：逐项核对移动端任务创建与详情编辑对上述模型字段的支持；若发现与 PC 的缺口或语义差异，按最小改动补齐并加回归测试；小组件快捷添加页等平台专属轻量入口可保留极简，但创建后的字段维护必须完整。
- **R4 数据保真**：AI 桥接写回远端时不得修改 `settings`、`deviceId`、`lastSyncAt`；对含旧 `settings.desktopWidget` 的远端文档也必须原样保留 settings。删除仍要求确认，列表/分组创建仍要求确认，既有安全约束不变。
- **R5 文档**：更新 `docs/mcp-setup.md`、`docs/mcp-setup.zh-CN.md`、`apps/agent-bridge/README.md` 及 CLI `HELP_TEXT`，准确列出新增字段、工具、筛选和平台例外（例如 AI 桥接不支持附件文件上传）。

## 验收标准

- [x] AI 创建/修改待办与日程可设置和清除标签、重复规则、时间块、多提醒；结果与 `normalizeTaskSchedule` / `sanitizeTaskTimeblock` 语义一致。
- [x] 日程设置 `recurrence` / `timeblock` 被明确拒绝；创建后修改 `kind` 被拒绝或保持不可变；待办设置 `startDate/startTime` 被拒绝。
- [x] 重复规则覆盖 `daily/weekly/monthly/yearly/cn_workday`、`interval`、`byWeekday`、`endDate`、`basis`，非法输入返回 `INVALID_INPUT`；无日期锚点时按 PC 行为设置 `dueDate` 为当天。
- [x] MCP 提供 `todo_update_step`，CLI 可重命名步骤；任务查询支持 `kind` / 标签筛选。
- [x] 含旧 `desktopWidget` 的远端文档经 AI 写操作后，上传的 `settings` 与原始远端逐字段一致，不出现新增 `desktopWidgets`。
- [x] 移动端与 PC 字段核对清单完成：每个基准字段都有实现位置与验证结论，如无缺口则记录证据，如有缺口则修复并有回归测试。
- [x] `npm run agent:typecheck`、`npm run agent:test`、`npm run mobile:typecheck` 及相关 core/desktop 测试通过；CLI/MCP 文档更新完成。

## 平台例外（允许差异）

- AI 桥接**不提供附件文件和二进制上传**（需要访问本地文件系统与 app 附件目录），仅保持读取已有 `attachments` 数据；在文档中明确说明。
- 小组件快捷添加落地页保持轻量标题输入（平台快捷入口），完整字段在移动端任务详情维护，与 PC 基准一致。
- `kind` 转换、日程重复/时间块/完成、附件是本地 UI 行为，不在 AI 侧扩展成新语义。
