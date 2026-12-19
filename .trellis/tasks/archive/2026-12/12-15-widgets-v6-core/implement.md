# 共享层实施顺序

- [x] 本项先行，开工前核对主日历及两端消费字段，固定日期与时钟测试样例。
- [x] 增加跨月、跨天、时段重叠、重复日程、同任务不同展示、超过八项和已删除来源的失败用例。
- [x] 实现共享选择与快照适配，检查旧统计、我的一天及任务完成入口无回归。保留原有导出以便单独回退。
- [x] 执行 `npm test -- packages/core/tests/widget-snapshot.test.ts packages/core/tests/desktop-widget.test.ts`，再运行 `npm test -- packages/core/tests`，向两端提供示例输入与预期输出。

## 交付说明

- 共用样例与预期语义：`packages/core/tests/fixtures/widget-v6-sample.ts`、`packages/core/tests/widget-calendar-snapshot.test.ts`。
- 共享入口：`buildWidgetCalendarSnapshot`（`version: 2`、`loaded: true`、`rangeStart/rangeEnd/updatedAt`、按日 `items/totalCount/overflowCount/overlaps`、去重 `list`、来源 `sources` 与 `selectedSourceIds`）及 `widgetCompletionTarget`。
- 旧版 `buildMyDayWidgetSnapshot`（`version: 1`）与统计输出保持不变。
