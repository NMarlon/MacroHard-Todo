package com.macrohardtodo.app.widget

/** 日视图主屏小组件（默认 2×3，支持自由缩放）。 */
class TodoDayWidgetProvider : TodoV6WidgetProvider(WidgetV6Type.DAY)

/** 周视图主屏小组件（默认占满整行 4×3，支持自由缩放）。 */
class TodoWeekWidgetProvider : TodoV6WidgetProvider(WidgetV6Type.WEEK)

/** 月视图主屏小组件（默认占满整行 4×3，宽屏左历右日程，窄屏上历下日程）。 */
class TodoMonthWidgetProvider : TodoV6WidgetProvider(WidgetV6Type.MONTH)

/** 清单主屏小组件（默认 2×3，支持选择智能视图或自定义列表）。 */
class TodoListWidgetProvider : TodoV6WidgetProvider(WidgetV6Type.LIST)
