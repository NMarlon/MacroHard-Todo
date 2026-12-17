package com.macrohardtodo.app.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import com.macrohardtodo.app.MainActivity
import com.macrohardtodo.app.R

/**
 * 第六版主屏小组件：日 / 周 / 月 / 清单四类视图，按 appWidgetId 隔离配置。
 * 所有数据来自 JS 侧写入的共享日历快照；原生仅做筛选、布局与转发完成 / 恢复操作。
 */
open class TodoV6WidgetProvider(
    private val presetType: WidgetV6Type? = null,
) : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        appWidgetIds.forEach { widgetId ->
            if (WidgetPrefs.isV6Configured(context, widgetId)) {
                render(context, appWidgetManager, widgetId)
            } else if (presetType != null) {
                WidgetPrefs.saveV6Config(
                    context,
                    WidgetV6Config(
                        widgetId = widgetId,
                        type = presetType,
                        autoToday = true,
                        dateISO = WidgetV6Date.todayISO(),
                        sourceIds = null,
                        viewKey = WidgetV6Model.DEFAULT_LIST_VIEW_KEY,
                        includeCompleted = false,
                        includeTimeblocks = true,
                        themeMode = "system",
                        opacity = 0.88f,
                    ),
                )
                render(context, appWidgetManager, widgetId)
            }
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: android.os.Bundle,
    ) {
        render(context, appWidgetManager, appWidgetId)
    }

    override fun onDeleted(context: Context, appWidgetIds: IntArray) {
        appWidgetIds.forEach { WidgetPrefs.delete(context, it) }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        val widgetId = intent.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID,
        )
        if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return
        when (intent.action) {
            ACTION_NAV -> {
                val delta = intent.getIntExtra(EXTRA_DELTA, 0)
                val config = WidgetPrefs.readV6Config(context, widgetId)
                val today = WidgetV6Date.todayISO()
                val current = WidgetV6Model.resolveDate(config, today)
                val next = WidgetV6Date.shift(current, config.type, delta)
                WidgetPrefs.saveV6Date(context, widgetId, next, autoToday = false)
                renderOne(context, widgetId)
            }
            ACTION_TODAY -> {
                WidgetPrefs.saveV6Date(context, widgetId, WidgetV6Date.todayISO(), autoToday = true)
                renderOne(context, widgetId)
            }
            ACTION_SELECT_DAY -> {
                val date = intent.getStringExtra(EXTRA_DATE)
                if (!date.isNullOrBlank() && WidgetV6Date.isValidISO(date)) {
                    WidgetPrefs.saveV6Date(context, widgetId, date, autoToday = false)
                    renderOne(context, widgetId)
                }
            }
        }
    }

    companion object {
        const val ACTION_NAV = "com.macrohardtodo.app.widget.V6_NAV"
        const val ACTION_TODAY = "com.macrohardtodo.app.widget.V6_TODAY"
        const val ACTION_SELECT_DAY = "com.macrohardtodo.app.widget.V6_SELECT_DAY"
        const val EXTRA_DELTA = "delta"
        const val EXTRA_DATE = "date"
        const val ACTION_TOGGLE = "com.macrohardtodo.app.widget.V6_TOGGLE"
        const val EXTRA_TASK_ID = "taskId"
        const val EXTRA_COMPLETED = "completed"

        private val ALL_PROVIDERS = listOf(
            TodoDayWidgetProvider::class.java,
            TodoWeekWidgetProvider::class.java,
            TodoMonthWidgetProvider::class.java,
            TodoListWidgetProvider::class.java,
        )

        fun presetTypeForProviderClass(className: String?): WidgetV6Type? = when {
            className == null -> null
            className.endsWith("TodoDayWidgetProvider") -> WidgetV6Type.DAY
            className.endsWith("TodoWeekWidgetProvider") -> WidgetV6Type.WEEK
            className.endsWith("TodoMonthWidgetProvider") -> WidgetV6Type.MONTH
            className.endsWith("TodoListWidgetProvider") -> WidgetV6Type.LIST
            else -> null
        }

        fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            ALL_PROVIDERS.forEach { providerClass ->
                val ids = manager.getAppWidgetIds(ComponentName(context, providerClass))
                ids.forEach { widgetId ->
                    if (WidgetPrefs.isV6Configured(context, widgetId)) {
                        render(context, manager, widgetId)
                    }
                }
            }
        }

        fun handleNavigationAction(context: Context, intent: Intent) {
            val widgetId = intent.getIntExtra(
                AppWidgetManager.EXTRA_APPWIDGET_ID,
                AppWidgetManager.INVALID_APPWIDGET_ID,
            )
            if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return
            when (intent.action) {
                ACTION_NAV -> {
                    val delta = intent.getIntExtra(EXTRA_DELTA, 0)
                    val config = WidgetPrefs.readV6Config(context, widgetId)
                    val today = WidgetV6Date.todayISO()
                    val current = WidgetV6Model.resolveDate(config, today)
                    val next = WidgetV6Date.shift(current, config.type, delta)
                    WidgetPrefs.saveV6Date(context, widgetId, next, autoToday = false)
                    renderOne(context, widgetId)
                }
                ACTION_TODAY -> {
                    WidgetPrefs.saveV6Date(context, widgetId, WidgetV6Date.todayISO(), autoToday = true)
                    renderOne(context, widgetId)
                }
                ACTION_SELECT_DAY -> {
                    val date = intent.getStringExtra(EXTRA_DATE)
                    if (!date.isNullOrBlank() && WidgetV6Date.isValidISO(date)) {
                        WidgetPrefs.saveV6Date(context, widgetId, date, autoToday = false)
                        renderOne(context, widgetId)
                    }
                }
            }
        }

        private fun renderOne(context: Context, widgetId: Int) {
            val manager = AppWidgetManager.getInstance(context)
            render(context, manager, widgetId)
        }

        private fun isSystemDark(context: Context): Boolean =
            (context.resources.configuration.uiMode and
                Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

        private fun parseColor(hex: String?, fallback: Int): Int =
            runCatching { Color.parseColor(hex) }.getOrDefault(fallback)

        private fun localeString(snapshot: V6Snapshot?): String =
            snapshot?.locale?.takeIf { it.isNotBlank() }
                ?: if (java.util.Locale.getDefault().language == "zh") "zh-CN" else "en"

        private fun broadcast(
            context: Context,
            widgetId: Int,
            action: String,
            requestCode: Int,
            configure: (Intent) -> Unit = {},
        ): PendingIntent {
            val intent = Intent(context, TodoV6ActionReceiver::class.java)
                .setAction(action)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
            configure(intent)
            return PendingIntent.getBroadcast(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        private fun openTaskIntent(context: Context, taskId: String): PendingIntent {
            val intent = Intent(
                Intent.ACTION_VIEW,
                Uri.parse("macrohardtodo://task/${Uri.encode(taskId)}"),
                context,
                MainActivity::class.java,
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            return PendingIntent.getActivity(
                context,
                taskId.hashCode() and 0x7fffffff,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        private fun openAddIntent(
            context: Context,
            listId: String,
            dueDate: String? = null,
        ): PendingIntent {
            val uri = Uri.Builder()
                .scheme("macrohardtodo")
                .authority("add")
                .appendQueryParameter("listId", listId)
                .apply {
                    if (!dueDate.isNullOrBlank()) {
                        appendQueryParameter("dueDate", dueDate)
                    }
                }
                .build()
            val intent = Intent(
                Intent.ACTION_VIEW,
                uri,
                context,
                MainActivity::class.java,
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            return PendingIntent.getActivity(
                context,
                uri.toString().hashCode() and 0x7fffffff,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        private fun openAddForViewIntent(context: Context, viewKey: String): PendingIntent {
            val uri = Uri.Builder()
                .scheme("macrohardtodo")
                .authority("add")
                .appendQueryParameter("viewKey", viewKey)
                .build()
            val intent = Intent(
                Intent.ACTION_VIEW,
                uri,
                context,
                MainActivity::class.java,
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            return PendingIntent.getActivity(
                context,
                uri.toString().hashCode() and 0x7fffffff,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        private fun openListViewIntent(context: Context, viewKey: String): PendingIntent {
            val uri = Uri.parse("macrohardtodo://list/${Uri.encode(viewKey)}")
            val intent = Intent(
                Intent.ACTION_VIEW,
                uri,
                context,
                MainActivity::class.java,
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            return PendingIntent.getActivity(
                context,
                uri.toString().hashCode() and 0x7fffffff,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        private fun openConfigIntent(context: Context, widgetId: Int): PendingIntent {
            val intent = Intent(context, TodoV6WidgetConfigActivity::class.java)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            return PendingIntent.getActivity(
                context,
                widgetId,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        private fun toggleIntent(
            context: Context,
            widgetId: Int,
            taskId: String,
            completed: Boolean,
        ): PendingIntent {
            val intent = Intent(context, TodoV6ActionReceiver::class.java)
                .setAction(ACTION_TOGGLE)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                .putExtra(EXTRA_TASK_ID, taskId)
                .putExtra(EXTRA_COMPLETED, completed)
            val requestCode = (widgetId * 31 + taskId.hashCode()) and 0x7fffffff
            return PendingIntent.getBroadcast(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        private fun render(
            context: Context,
            manager: AppWidgetManager,
            widgetId: Int,
        ) {
            val config = WidgetPrefs.readV6Config(context, widgetId)
            val snapshot = WidgetSnapshotStore.readV6(context)
            val palette = resolveWidgetPalette(context, widgetId)
            val dark = WidgetV6Model.resolveDark(config.themeMode, isSystemDark(context))
            val views = RemoteViews(context.packageName, R.layout.widget_v6)
            views.setInt(R.id.v6_root, "setBackgroundResource", palette.bgDrawable)
            views.setFloat(
                R.id.v6_root,
                "setAlpha",
                config.opacity.coerceIn(0.5f, 1f),
            )
            views.setTextColor(R.id.v6_title, palette.text)
            views.setTextColor(R.id.v6_prev, palette.text)
            views.setTextColor(R.id.v6_next, palette.text)
            views.setTextColor(R.id.v6_today, palette.secondary)
            views.setTextColor(R.id.v6_add, palette.text)
            views.setTextColor(R.id.v6_more, palette.text)
            views.setTextColor(R.id.v6_empty, palette.secondary)

            val today = WidgetV6Date.todayISO()
            val selectedDate = WidgetV6Model.resolveDate(config, today)
            val locale = localeString(snapshot)
            val minWidthDp = manager.getAppWidgetOptions(widgetId)
                .getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)
            val showNav = config.type != WidgetV6Type.LIST
            views.setViewVisibility(R.id.v6_prev, if (showNav) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.v6_next, if (showNav) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.v6_today, if (showNav) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.v6_add, View.VISIBLE)

            views.setOnClickPendingIntent(
                R.id.v6_prev,
                broadcast(context, widgetId, ACTION_NAV, widgetId * 10 + 1) {
                    it.putExtra(EXTRA_DELTA, -1)
                },
            )
            views.setOnClickPendingIntent(
                R.id.v6_next,
                broadcast(context, widgetId, ACTION_NAV, widgetId * 10 + 2) {
                    it.putExtra(EXTRA_DELTA, 1)
                },
            )
            views.setOnClickPendingIntent(
                R.id.v6_today,
                broadcast(context, widgetId, ACTION_TODAY, widgetId * 10 + 3),
            )
            views.setOnClickPendingIntent(R.id.v6_more, openConfigIntent(context, widgetId))
            val storedIds = config.sourceIds
            val defaultListId = when {
                storedIds != null && storedIds.isNotEmpty() ->
                    storedIds.firstOrNull { id ->
                        snapshot == null || snapshot.sources.any { it.id == id }
                    } ?: storedIds.first()
                else -> snapshot?.sources?.firstOrNull()?.id ?: "list_default"
            }
            views.setOnClickPendingIntent(
                R.id.v6_add,
                openAddIntent(
                    context,
                    defaultListId,
                    dueDate = if (config.type != WidgetV6Type.LIST) selectedDate else null,
                ),
            )

            views.setTextViewText(
                R.id.v6_title,
                when (config.type) {
                    WidgetV6Type.DAY ->
                        if (minWidthDp in 1 until WidgetV6Model.DAY_HIDE_WEEKDAY_MIN_WIDTH_DP) {
                            WidgetV6Date.formatDayDateOnly(selectedDate, locale)
                        } else {
                            WidgetV6Date.formatDayTitle(selectedDate, locale)
                        }
                    WidgetV6Type.WEEK -> {
                        val week = WidgetV6Date.weekDates(selectedDate, snapshot?.weekStartsOn ?: 1)
                        WidgetV6Date.formatMonthTitle(week.first(), locale)
                    }
                    WidgetV6Type.MONTH -> WidgetV6Date.formatMonthTitle(selectedDate, locale)
                    WidgetV6Type.LIST -> context.getString(R.string.widget_v6_title)
                },
            )

            if (snapshot == null) {
                showEmpty(views, context.getString(R.string.widget_v6_loading))
                manager.updateAppWidget(widgetId, views)
                return
            }
            if (config.type != WidgetV6Type.LIST &&
                snapshot.rangeStart.isNotBlank() && snapshot.rangeEnd.isNotBlank() &&
                (selectedDate < snapshot.rangeStart || selectedDate > snapshot.rangeEnd)
            ) {
                showEmpty(views, context.getString(R.string.widget_v6_out_of_range))
                manager.updateAppWidget(widgetId, views)
                return
            }

            views.removeAllViews(R.id.v6_rows)
            views.removeAllViews(R.id.v6_month_grid)
            views.removeAllViews(R.id.v6_month_agenda)
            var rowCount = 0

            fun buildSectionHeader(label: String, count: Int? = null): RemoteViews {
                val header = RemoteViews(context.packageName, R.layout.widget_v6_section_header)
                header.setTextViewText(R.id.v6_section_header, label)
                header.setTextColor(R.id.v6_section_header, palette.secondary)
                if (count != null) {
                    header.setViewVisibility(R.id.v6_section_count, View.VISIBLE)
                    header.setTextViewText(R.id.v6_section_count, count.toString())
                    header.setTextColor(R.id.v6_section_count, palette.secondary)
                } else {
                    header.setViewVisibility(R.id.v6_section_count, View.GONE)
                }
                return header
            }

            fun addGroupedItems(
                containerId: Int,
                items: List<V6Item>,
                compactTimeInMeta: Boolean = false,
            ): Int {
                val events = items.filter { it.kind == "event" }
                val todos = items.filter { it.kind != "event" }
                val showSectionHeaders = WidgetV6Model.shouldShowSectionHeaders(
                    events.size,
                    todos.size,
                )
                if (events.isNotEmpty()) {
                    if (showSectionHeaders) {
                        views.addView(
                            containerId,
                            buildSectionHeader(
                                context.getString(R.string.widget_v6_section_events),
                                events.size,
                            ),
                        )
                    }
                    events.forEach { item ->
                        views.addView(
                            containerId,
                            buildRowViews(
                                context,
                                widgetId,
                                item,
                                snapshot,
                                config,
                                dark,
                                palette,
                                compactTimeInMeta,
                            ),
                        )
                    }
                }
                if (todos.isNotEmpty()) {
                    if (showSectionHeaders) {
                        views.addView(
                            containerId,
                            buildSectionHeader(
                                context.getString(R.string.widget_v6_section_todos),
                                todos.size,
                            ),
                        )
                    }
                    todos.forEach { item ->
                        views.addView(
                            containerId,
                            buildRowViews(
                                context,
                                widgetId,
                                item,
                                snapshot,
                                config,
                                dark,
                                palette,
                                compactTimeInMeta,
                            ),
                        )
                    }
                }
                return events.size + todos.size
            }

            fun addDaySection(
                date: String,
                containerId: Int = R.id.v6_rows,
                dedupeSameDay: Boolean = true,
                compactTimeInMeta: Boolean = false,
            ) {
                val day = snapshot.day(date)
                val filtered = WidgetV6Model.filterDayItems(
                    day?.items ?: emptyList(),
                    config.sourceIds,
                    config.includeCompleted,
                    config.includeTimeblocks,
                )
                val items = if (dedupeSameDay) WidgetV6Model.monthDayItems(filtered, date) else filtered
                rowCount += addGroupedItems(containerId, items, compactTimeInMeta)
            }

            when (config.type) {
                WidgetV6Type.DAY -> {
                    addDaySection(selectedDate)
                    if (rowCount == 0) {
                        showEmpty(views, context.getString(R.string.widget_v6_empty_day))
                    } else {
                        showContent(views)
                    }
                }
                WidgetV6Type.WEEK -> {
                    val weekStartsOn = snapshot.weekStartsOn
                    val weekDates = WidgetV6Date.weekDates(selectedDate, weekStartsOn)
                    val strip = RemoteViews(context.packageName, R.layout.widget_v6_week_strip)
                    val weekLabelParts = context.getString(R.string.widget_v6_weekday_short).split("|")
                    weekDates.forEachIndexed { index, date ->
                        val cell = RemoteViews(context.packageName, R.layout.widget_v6_week_cell)
                        val dow = WidgetV6Date.dayOfWeek(date)
                        val label = if (weekLabelParts.size == 7) {
                            // 资源顺序为 一..日（周一起），转换为周日=0 的索引
                            weekLabelParts[(dow + 6) % 7]
                        } else {
                            listOf("Su", "Mo", "Tu", "We", "Th", "Fr", "Sa")[dow]
                        }
                        cell.setTextViewText(R.id.v6_week_day, label)
                        cell.setTextViewText(R.id.v6_week_date, WidgetV6Date.day(date).toString())
                        cell.setTextColor(R.id.v6_week_day, palette.secondary)
                        cell.setTextColor(
                            R.id.v6_week_date,
                            if (date == selectedDate) palette.accent else palette.text,
                        )
                        if (date == selectedDate) {
                            cell.setInt(
                                R.id.v6_week_cell,
                                "setBackgroundResource",
                                palette.rowBgDrawable,
                            )
                        }
                        val dayItems = WidgetV6Model.filterDayItems(
                            snapshot.day(date)?.items ?: emptyList(),
                            config.sourceIds,
                            config.includeCompleted,
                            config.includeTimeblocks,
                        )
                        cell.setViewVisibility(
                            R.id.v6_week_dot,
                            if (dayItems.isNotEmpty()) View.VISIBLE else View.INVISIBLE,
                        )
                        cell.setTextColor(R.id.v6_week_dot, palette.accent)
                        cell.setOnClickPendingIntent(
                            R.id.v6_week_cell,
                            broadcast(context, widgetId, ACTION_SELECT_DAY, widgetId * 100 + index) {
                                it.putExtra(EXTRA_DATE, date)
                            },
                        )
                        strip.addView(R.id.v6_week_strip, cell)
                    }
                    views.addView(R.id.v6_rows, strip)
                    val header = RemoteViews(context.packageName, R.layout.widget_v6_section_header)
                    header.setTextViewText(
                        R.id.v6_section_header,
                        WidgetV6Date.formatDayTitle(selectedDate, locale),
                    )
                    header.setTextColor(R.id.v6_section_header, palette.secondary)
                    views.addView(R.id.v6_rows, header)
                    addDaySection(selectedDate)
                    if (rowCount == 0) {
                        val empty = RemoteViews(context.packageName, R.layout.widget_v6_section_header)
                        empty.setTextViewText(
                            R.id.v6_section_header,
                            context.getString(R.string.widget_v6_empty_day),
                        )
                        empty.setTextColor(R.id.v6_section_header, palette.secondary)
                        views.addView(R.id.v6_rows, empty)
                    }
                    showContent(views)
                }
                WidgetV6Type.MONTH -> {
                    val weekStartsOn = snapshot.weekStartsOn
                    val grid = WidgetV6Date.monthGrid(selectedDate, weekStartsOn)
                    val splitMode = minWidthDp == 0 || minWidthDp >= WidgetV6Model.MONTH_SPLIT_MIN_WIDTH_DP
                    val gridContainerId = if (splitMode) R.id.v6_month_grid else R.id.v6_rows
                    val agendaContainerId = if (splitMode) R.id.v6_month_agenda else R.id.v6_rows

                    // 星期列头
                    val weekLabelParts = context.getString(R.string.widget_v6_weekday_short).split("|")
                    val weekHeaderRow = RemoteViews(context.packageName, R.layout.widget_v6_month_row)
                    for (colIndex in 0 until 7) {
                        val dow = (weekStartsOn + colIndex) % 7
                        val label = if (weekLabelParts.size == 7) {
                            weekLabelParts[(dow + 6) % 7]
                        } else {
                            listOf("Su", "Mo", "Tu", "We", "Th", "Fr", "Sa")[dow]
                        }
                        val wd = RemoteViews(context.packageName, R.layout.widget_v6_month_weekday)
                        wd.setTextViewText(R.id.v6_month_weekday, label)
                        wd.setTextColor(R.id.v6_month_weekday, palette.secondary)
                        weekHeaderRow.addView(R.id.v6_month_row, wd)
                    }
                    views.addView(gridContainerId, weekHeaderRow)

                    // 月历网格（日期数字 + 底部最多 3 个彩点）
                    grid.chunked(7).forEachIndexed { rowIndex, week ->
                        val row = RemoteViews(context.packageName, R.layout.widget_v6_month_row)
                        week.forEachIndexed { colIndex, cellInfo ->
                            val cell = RemoteViews(context.packageName, R.layout.widget_v6_month_cell)
                            cell.setTextViewText(R.id.v6_month_num, cellInfo.day.toString())
                            cell.setTextColor(
                                R.id.v6_month_num,
                                when {
                                    cellInfo.iso == today -> palette.accent
                                    !cellInfo.inMonth -> palette.secondary
                                    cellInfo.iso == selectedDate -> palette.accent
                                    else -> palette.text
                                },
                            )
                            if (cellInfo.iso == selectedDate) {
                                cell.setInt(
                                    R.id.v6_month_cell,
                                    "setBackgroundResource",
                                    palette.rowBgDrawable,
                                )
                            }
                            val dayItems = WidgetV6Model.monthDayItems(
                                WidgetV6Model.filterDayItems(
                                    snapshot.day(cellInfo.iso)?.items ?: emptyList(),
                                    config.sourceIds,
                                    config.includeCompleted,
                                    config.includeTimeblocks,
                                ),
                                cellInfo.iso,
                            )
                            val dotIds = listOf(
                                R.id.v6_month_dot1,
                                R.id.v6_month_dot2,
                                R.id.v6_month_dot3,
                            )
                            dotIds.forEachIndexed { idx, dotId ->
                                val dotItem = dayItems.getOrNull(idx)
                                if (dotItem != null) {
                                    cell.setViewVisibility(dotId, View.VISIBLE)
                                    val dotColor = if (dotItem.overdue) {
                                        palette.danger
                                    } else {
                                        parseColor(
                                            WidgetV6Model.colorFor(
                                                dotItem.listId,
                                                dotItem.color,
                                                snapshot.sources,
                                                dark,
                                            ),
                                            palette.accent,
                                        )
                                    }
                                    cell.setTextColor(dotId, dotColor)
                                } else {
                                    cell.setViewVisibility(
                                        dotId,
                                        if (idx == 0) View.INVISIBLE else View.GONE,
                                    )
                                }
                            }
                            cell.setOnClickPendingIntent(
                                R.id.v6_month_cell,
                                broadcast(
                                    context,
                                    widgetId,
                                    ACTION_SELECT_DAY,
                                    widgetId * 100 + rowIndex * 7 + colIndex,
                                ) {
                                    it.putExtra(EXTRA_DATE, cellInfo.iso)
                                },
                            )
                            row.addView(R.id.v6_month_row, cell)
                        }
                        views.addView(gridContainerId, row)
                    }

                    // 右侧（或窄宽下方）选中日待办与日程
                    views.addView(
                        agendaContainerId,
                        buildSectionHeader(WidgetV6Date.formatDayTitle(selectedDate, locale)),
                    )
                    addDaySection(
                        selectedDate,
                        containerId = agendaContainerId,
                        compactTimeInMeta = splitMode,
                    )
                    if (rowCount == 0) {
                        views.addView(
                            agendaContainerId,
                            buildSectionHeader(context.getString(R.string.widget_v6_empty_day)),
                        )
                    }
                    if (splitMode) {
                        showMonthSplit(views)
                    } else {
                        showContent(views)
                    }
                }
                WidgetV6Type.LIST -> {
                    val viewKey = WidgetV6Model.normalizeListViewKey(config.viewKey)
                    if (snapshot.listViews.isNotEmpty()) {
                        val listView = WidgetV6Model.resolveListView(snapshot, viewKey)
                        if (listView == null || listView.missing) {
                            views.setTextViewText(
                                R.id.v6_title,
                                context.getString(R.string.widget_v6_title),
                            )
                            views.setViewVisibility(R.id.v6_add, View.GONE)
                            views.setOnClickPendingIntent(
                                R.id.v6_title,
                                openConfigIntent(context, widgetId),
                            )
                            showEmpty(views, context.getString(R.string.widget_v6_list_missing))
                        } else {
                            views.setTextViewText(R.id.v6_title, listView.title)
                            views.setOnClickPendingIntent(
                                R.id.v6_title,
                                openListViewIntent(context, listView.viewKey),
                            )
                            views.setViewVisibility(
                                R.id.v6_add,
                                if (listView.canQuickAdd) View.VISIBLE else View.GONE,
                            )
                            if (listView.canQuickAdd) {
                                views.setOnClickPendingIntent(
                                    R.id.v6_add,
                                    openAddForViewIntent(context, listView.viewKey),
                                )
                            }
                            val events = listView.events
                            val entries = WidgetV6Model.filterListViewEntries(
                                listView,
                                config.includeCompleted,
                            )
                            val showSectionHeaders = WidgetV6Model.shouldShowSectionHeaders(
                                events.size,
                                entries.size,
                            )
                            if (events.isNotEmpty()) {
                                if (showSectionHeaders) {
                                    views.addView(
                                        R.id.v6_rows,
                                        buildSectionHeader(
                                            context.getString(R.string.widget_v6_section_events),
                                            events.size,
                                        ),
                                    )
                                }
                                events.forEach { item ->
                                    views.addView(
                                        R.id.v6_rows,
                                        buildRowViews(context, widgetId, item, snapshot, config, dark, palette),
                                    )
                                }
                            }
                            if (entries.isNotEmpty()) {
                                if (showSectionHeaders) {
                                    views.addView(
                                        R.id.v6_rows,
                                        buildSectionHeader(
                                            context.getString(R.string.widget_v6_section_todos),
                                            entries.size,
                                        ),
                                    )
                                }
                                entries.forEach { entry ->
                                    views.addView(
                                        R.id.v6_rows,
                                        buildListRowViews(context, widgetId, entry, snapshot, config, dark, palette),
                                    )
                                }
                            }
                            rowCount = events.size + entries.size
                            if (rowCount == 0) {
                                showEmpty(views, context.getString(R.string.widget_v6_empty_list))
                            } else {
                                showContent(views)
                            }
                        }
                    } else {
                        // 兜底：兼容未重新同步前的旧版快照
                        val entries = WidgetV6Model.filterListEntries(
                            snapshot.listEntries,
                            config.sourceIds,
                            config.includeCompleted,
                        )
                        views.setTextViewText(
                            R.id.v6_title,
                            context.getString(R.string.widget_v6_my_todos),
                        )
                        if (entries.isNotEmpty()) {
                            entries.forEach { entry ->
                                views.addView(
                                    R.id.v6_rows,
                                    buildListRowViews(context, widgetId, entry, snapshot, config, dark, palette),
                                )
                            }
                        }
                        rowCount = entries.size
                        if (rowCount == 0) {
                            showEmpty(views, context.getString(R.string.widget_v6_empty_list))
                        } else {
                            showContent(views)
                        }
                    }
                }
            }

            manager.updateAppWidget(widgetId, views)
        }

        private fun showEmpty(views: RemoteViews, text: String) {
            views.setViewVisibility(R.id.v6_scroll, View.GONE)
            views.setViewVisibility(R.id.v6_month_split, View.GONE)
            views.setViewVisibility(R.id.v6_empty, View.VISIBLE)
            views.setTextViewText(R.id.v6_empty, text)
        }

        private fun showContent(views: RemoteViews) {
            views.setViewVisibility(R.id.v6_scroll, View.VISIBLE)
            views.setViewVisibility(R.id.v6_month_split, View.GONE)
            views.setViewVisibility(R.id.v6_empty, View.GONE)
        }

        private fun showMonthSplit(views: RemoteViews) {
            views.setViewVisibility(R.id.v6_scroll, View.GONE)
            views.setViewVisibility(R.id.v6_month_split, View.VISIBLE)
            views.setViewVisibility(R.id.v6_empty, View.GONE)
        }

        private fun buildRowViews(
            context: Context,
            widgetId: Int,
            item: V6Item,
            snapshot: V6Snapshot,
            config: WidgetV6Config,
            dark: Boolean,
            palette: WidgetPalette,
            compactTimeInMeta: Boolean = false,
        ): RemoteViews {
            val row = RemoteViews(context.packageName, R.layout.widget_v6_row)
            val color = parseColor(
                WidgetV6Model.colorFor(item.listId, item.color, snapshot.sources, dark),
                palette.accent,
            )
            row.setTextColor(
                R.id.v6_row_title,
                if (item.completed || item.ended) palette.secondary else palette.text,
            )
            row.setTextViewText(R.id.v6_row_title, item.title)

            val timeLabel = when {
                item.completed -> ""
                item.display == "event" || item.display == "timeblock" ->
                    if (item.startTime != null && item.endTime != null) {
                        "${item.startTime}–${item.endTime}"
                    } else {
                        context.getString(R.string.widget_v6_all_day)
                    }
                item.overdue -> item.dueTime ?: context.getString(R.string.widget_v6_overdue)
                item.dueTime != null -> item.dueTime
                else -> context.getString(R.string.widget_v6_all_day)
            }

            val metaParts = ArrayList<String>()
            if (compactTimeInMeta && timeLabel.isNotBlank()) metaParts.add(timeLabel)
            if (item.listName.isNotBlank()) metaParts.add(item.listName)
            if (item.display == "timeblock" && item.live) {
                metaParts.add(context.getString(R.string.widget_v6_timeblock))
            }
            if (item.spanDays != null && item.spanDays > 1) {
                metaParts.add("${item.spanDayIndex ?: 1}/${item.spanDays}")
            }
            row.setTextViewText(R.id.v6_row_meta, metaParts.joinToString(" · "))
            row.setViewVisibility(
                R.id.v6_row_meta,
                if (metaParts.isEmpty()) View.GONE else View.VISIBLE,
            )
            row.setTextColor(
                R.id.v6_row_meta,
                if (compactTimeInMeta && item.overdue) palette.danger else palette.secondary,
            )

            val isEvent = item.kind == "event"
            if (isEvent) {
                row.setViewVisibility(R.id.v6_row_check, View.GONE)
                row.setViewVisibility(R.id.v6_row_icon, View.VISIBLE)
                row.setImageViewResource(
                    R.id.v6_row_icon,
                    if (item.ended) {
                        R.drawable.ic_widget_calendar_check
                    } else {
                        R.drawable.ic_widget_calendar
                    },
                )
                row.setInt(R.id.v6_row_icon, "setColorFilter", color)
            } else {
                row.setViewVisibility(R.id.v6_row_check, View.VISIBLE)
                row.setViewVisibility(R.id.v6_row_icon, View.GONE)
                row.setTextViewText(R.id.v6_row_check, if (item.completed) "✓" else "○")
                row.setTextColor(
                    R.id.v6_row_check,
                    if (item.completed) palette.secondary else color,
                )
                if (item.checkable) {
                    row.setOnClickPendingIntent(
                        R.id.v6_row_check,
                        toggleIntent(context, widgetId, item.taskId, !item.completed),
                    )
                }
            }

            if (compactTimeInMeta) {
                row.setViewVisibility(R.id.v6_row_time, View.GONE)
            } else {
                row.setViewVisibility(R.id.v6_row_time, View.VISIBLE)
                row.setTextViewText(R.id.v6_row_time, timeLabel)
                row.setTextColor(
                    R.id.v6_row_time,
                    if (item.overdue) palette.danger else palette.secondary,
                )
            }
            row.setOnClickPendingIntent(R.id.v6_row_root, openTaskIntent(context, item.taskId))
            return row
        }

        private fun buildListRowViews(
            context: Context,
            widgetId: Int,
            entry: V6ListEntry,
            snapshot: V6Snapshot,
            config: WidgetV6Config,
            dark: Boolean,
            palette: WidgetPalette,
        ): RemoteViews {
            val row = RemoteViews(context.packageName, R.layout.widget_v6_row)
            val color = parseColor(
                WidgetV6Model.colorFor(entry.listId, entry.color, snapshot.sources, dark),
                palette.accent,
            )
            row.setViewVisibility(R.id.v6_row_icon, View.GONE)
            row.setViewVisibility(R.id.v6_row_check, View.VISIBLE)
            row.setTextViewText(R.id.v6_row_check, if (entry.completed) "✓" else "○")
            row.setTextColor(
                R.id.v6_row_check,
                if (entry.completed) palette.secondary else color,
            )
            row.setOnClickPendingIntent(
                R.id.v6_row_check,
                toggleIntent(context, widgetId, entry.taskId, !entry.completed),
            )
            row.setTextViewText(R.id.v6_row_title, entry.title)
            row.setTextColor(
                R.id.v6_row_title,
                if (entry.completed) palette.secondary else palette.text,
            )
            val metaParts = ArrayList<String>()
            if (entry.listName.isNotBlank()) metaParts.add(entry.listName)
            if (config.includeTimeblocks && entry.timeblock != null) {
                metaParts.add(
                    "${context.getString(R.string.widget_v6_timeblock)} " +
                        "${entry.timeblock.startTime}–${entry.timeblock.endTime}",
                )
            }
            entry.dueDate?.let { metaParts.add(it) }
            row.setTextViewText(R.id.v6_row_meta, metaParts.joinToString(" · "))
            row.setViewVisibility(
                R.id.v6_row_meta,
                if (metaParts.isEmpty()) View.GONE else View.VISIBLE,
            )
            row.setTextColor(R.id.v6_row_meta, palette.secondary)
            val timeLabel = when {
                entry.completed -> ""
                entry.overdue -> entry.dueTime ?: context.getString(R.string.widget_v6_overdue)
                entry.dueTime != null -> entry.dueTime
                else -> ""
            }
            row.setTextViewText(R.id.v6_row_time, timeLabel)
            row.setTextColor(
                R.id.v6_row_time,
                if (entry.overdue) palette.danger else palette.secondary,
            )
            row.setOnClickPendingIntent(R.id.v6_row_root, openTaskIntent(context, entry.taskId))
            return row
        }
    }
}
