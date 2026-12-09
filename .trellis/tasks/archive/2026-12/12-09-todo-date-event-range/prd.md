# Todo Date-only vs Event Time-range

## 背景

已引入「日程」语义后，调度形态应当与类型绑定：

- 待办：是一个会被完成的事情，只有截止日期（可选时间点），不应有开始–结束的时间段。
- 日程：是占用时间的事情，只有全天或时间段（开始–结束），没有完成/逾期。

当前仍保留「日期 / 时间段」模式切换，导致待办也能变成长时间段，与日程语义重叠。

## 目标

- 待办只支持日期（`dueDate`，可选 `dueTime`），不允许 `startDate`。
- 日程只支持时间段（`startDate`–`dueDate`，全天或带时刻），必须有 `startDate`。
- 不再有「日期 / 时间段」模式切换：形态由 `kind` 决定。
- `kind` 缺失时按 `startDate` 推导（有开始日期即日程），不做旧数据兼容。
- 桌面、移动端、Agent Bridge 全链路一致。

## 非目标

- 不新增日程重复（recurring events）。
- 不做日程考勤/参与状态。
- 不支持创建后在详情里切换类型（类型在创建时用输入栏切换确定）。

## 验收标准

1. **待办**：调度区只有「截止日期」一项，可选时间；不出现开始日期、结束日期、时间段、全天开关。
2. **日程**：调度区只有「全天」开关 +「开始 / 结束」两行；不出现单一截止日期模式。
3. 新建待办无法写入 `startDate`；新建日程始终写入 `startDate`（未给日期时默认今天）。
4. `normalizeDb`：`kind` 由 `startDate` 推导；带 `startDate` 的旧任务变为日程，无 `startDate` 的为待办。
5. `normalizeTaskSchedule(fields, prev, { kind })` 按类型强制清洗：待办清空 `startDate/startTime`；日程补全 `startDate` 并清空重复。
6. 桌面 `TaskDetail`、移动端详情与 `SchedulePickerSheet`、移动端 `QuickAddBar` 均按上述规则工作。
7. Agent Bridge：创建时接受 `kind`；待办携带 `startDate` 返回 `INVALID_INPUT`；日程缺日期时用 `dueDate` 或报错；更新接口不再接受 `kind`。
8. 既有测试更新并通过，`npm run verify` 通过。

## 约束

- 不做数据迁移/兼容逻辑，按本版本新规则统一。
- 复用现有日期/时间选择器，不新造表单。
