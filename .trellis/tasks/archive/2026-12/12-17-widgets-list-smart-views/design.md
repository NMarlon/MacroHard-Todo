# 清单视图设计

- `DesktopWidgetInstance.viewKey` 保存智能列表或清单 key；清单实例统一默认 `smart:myday`，缺失或无效配置直接使用默认值。当前 `0.3.x` 未发布，不读取旧 `legacyViewKey` 或 `sourceIds` 做清单选择迁移。
- 核心新增 `desktopWidgetListViewOptions` 与 `buildDesktopWidgetTaskListSnapshot`。复用 `tasksForView`、`completedTasksForView` 和 `sortTasks`，允许注入今天/当前时间，避免组件时钟与系统时钟不一致。
- 清单快照同时返回 `entries`（待办）和 `events`（只读日程）：待办复用 `WidgetCalendarListEntry`，日程复用 `WidgetCalendarItem` 与现有 `AgendaEntry`。我的日和明天按活跃日期过滤；其余视图沿用 `eventsForView`，已完成视图展示过去日程。视图层不维护内容类型开关状态，始终按日程、待办分组渲染全部条目。
- 分组折叠状态属于组件窗口本地 UI 状态，日程和待办分别保存布尔值，默认展开；数据广播不会重置状态，切换所选视图会重新展开两组。
- 下拉是组件窗口内的可滚动弹出菜单；清单标题为 13px（窄窗 12px），标题后不显示总数或内容类型开关，数量只出现在日程、待办分组标题中。设置页编辑清单类型时使用相同选项。任务增删仍走现有 `updatePrefs` / `addTask` / `toggleComplete` 主写者通道。
