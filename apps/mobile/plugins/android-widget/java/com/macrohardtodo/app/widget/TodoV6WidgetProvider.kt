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
import android.os.Build
import android.view.View
import android.widget.RemoteViews
import com.macrohardtodo.app.MainActivity
import com.macrohardtodo.app.R

/**
 * 第六版主屏小组件基类：日 / 周 / 月 / 清单四类独立组件按 appWidgetId 隔离配置。
 * 所有数据来自 JS 侧写入的共享日历快照；列表内容交由 TodoV6WidgetService（ListView）原生滚动渲染。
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
                        opacity = 0.78f,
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
        handleNavigationAction(context, intent)
    }

    companion object {
        const val ACTION_NAV = "com.macrohardtodo.app.widget.V6_NAV"
        const val ACTION_TODAY = "com.macrohardtodo.app.widget.V6_TODAY"
        const val ACTION_SELECT_DAY = "com.macrohardtodo.app.widget.V6_SELECT_DAY"
        const val EXTRA_DELTA = "delta"
        const val EXTRA_DATE = "date"
        const val ACTION_TOGGLE = "com.macrohardtodo.app.widget.V6_TOGGLE"
        const val ACTION_ROW_CLICK = "com.macrohardtodo.app.widget.V6_ROW_CLICK"
        const val EXTRA_ROW_ACTION = "rowAction"
        const val ROW_ACTION_OPEN = "open"
        const val ROW_ACTION_TOGGLE = "toggle"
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

        private fun rowClickTemplate(context: Context, widgetId: Int): PendingIntent {
            val intent = Intent(context, TodoV6ActionReceiver::class.java)
                .setAction(ACTION_ROW_CLICK)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    PendingIntent.FLAG_MUTABLE
                } else {
                    0
                }
            return PendingIntent.getBroadcast(context, widgetId * 1000 + 7, intent, flags)
        }

        private fun bindScrollableList(
            context: Context,
            views: RemoteViews,
            listViewId: Int,
            emptyViewId: Int,
            widgetId: Int,
            compactTimeInMeta: Boolean,
        ) {
            val serviceIntent = Intent(context, TodoV6WidgetService::class.java).apply {
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                putExtra(TodoV6WidgetService.EXTRA_COMPACT_TIME_IN_META, compactTimeInMeta)
                data = Uri.parse("macrohardtodo://widget-list/$widgetId/$compactTimeInMeta")
            }
            @Suppress("DEPRECATION")
            views.setRemoteAdapter(listViewId, serviceIntent)
            views.setEmptyView(listViewId, emptyViewId)
            views.setPendingIntentTemplate(listViewId, rowClickTemplate(context, widgetId))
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
            views.setImageViewResource(R.id.v6_header_bg, palette.headerBgDrawable)
            views.setImageViewResource(R.id.v6_body_bg, palette.bodyBgDrawable)
            views.setInt(
                R.id.v6_body_bg,
                "setImageAlpha",
                (config.opacity.coerceIn(0f, 1f) * 255f).toInt().coerceIn(0, 255),
            )
            views.setInt(R.id.v6_header_divider, "setBackgroundColor", palette.dividerColor)
            views.setInt(R.id.v6_month_divider, "setBackgroundColor", palette.dividerColor)
            views.setTextColor(R.id.v6_title, palette.text)
            views.setInt(R.id.v6_prev, "setColorFilter", palette.secondary)
            views.setInt(R.id.v6_next, "setColorFilter", palette.secondary)
            views.setTextColor(R.id.v6_today, palette.accent)
            views.setInt(R.id.v6_add, "setColorFilter", palette.accent)
            views.setInt(R.id.v6_more, "setColorFilter", palette.accent)
            views.setTextColor(R.id.v6_empty, palette.secondary)
            views.setTextColor(R.id.v6_list_empty, palette.secondary)
            views.setTextColor(R.id.v6_month_agenda_title, palette.secondary)
            views.setTextColor(R.id.v6_month_agenda_empty, palette.secondary)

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

            fun buildSectionHeader(label: String): RemoteViews {
                val header = RemoteViews(context.packageName, R.layout.widget_v6_section_header)
                header.setTextViewText(R.id.v6_section_header, label)
                header.setTextColor(R.id.v6_section_header, palette.secondary)
                header.setViewVisibility(R.id.v6_section_count, View.GONE)
                return header
            }

            when (config.type) {
                WidgetV6Type.DAY -> {
                    views.setTextViewText(R.id.v6_list_empty, context.getString(R.string.widget_v6_empty_day))
                    bindScrollableList(context, views, R.id.v6_list_view, R.id.v6_list_empty, widgetId, false)
                    showContent(views)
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
                    views.addView(R.id.v6_rows, buildSectionHeader(WidgetV6Date.formatDayTitle(selectedDate, locale)))
                    views.setTextViewText(R.id.v6_list_empty, context.getString(R.string.widget_v6_empty_day))
                    bindScrollableList(context, views, R.id.v6_list_view, R.id.v6_list_empty, widgetId, false)
                    showContent(views)
                }
                WidgetV6Type.MONTH -> {
                    val weekStartsOn = snapshot.weekStartsOn
                    val grid = WidgetV6Date.monthGrid(selectedDate, weekStartsOn)
                    val splitMode = minWidthDp == 0 || minWidthDp >= WidgetV6Model.MONTH_SPLIT_MIN_WIDTH_DP
                    val gridContainerId = if (splitMode) R.id.v6_month_grid else R.id.v6_rows
                    val rowLayoutId = if (splitMode) {
                        R.layout.widget_v6_month_row_weighted
                    } else {
                        R.layout.widget_v6_month_row
                    }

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

                    // 月历网格（日期数字 + 底部最多 3 个彩点，宽屏按 weight=1 均匀撑满左侧高度）
                    grid.chunked(7).forEachIndexed { rowIndex, week ->
                        val row = RemoteViews(context.packageName, rowLayoutId)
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

                    if (splitMode) {
                        views.setTextViewText(
                            R.id.v6_month_agenda_title,
                            WidgetV6Date.formatDayTitle(selectedDate, locale),
                        )
                        views.setTextViewText(
                            R.id.v6_month_agenda_empty,
                            context.getString(R.string.widget_v6_empty_day),
                        )
                        bindScrollableList(
                            context,
                            views,
                            R.id.v6_month_list_view,
                            R.id.v6_month_agenda_empty,
                            widgetId,
                            compactTimeInMeta = true,
                        )
                        showMonthSplit(views)
                    } else {
                        views.addView(
                            R.id.v6_rows,
                            buildSectionHeader(WidgetV6Date.formatDayTitle(selectedDate, locale)),
                        )
                        views.setTextViewText(
                            R.id.v6_list_empty,
                            context.getString(R.string.widget_v6_empty_day),
                        )
                        bindScrollableList(
                            context,
                            views,
                            R.id.v6_list_view,
                            R.id.v6_list_empty,
                            widgetId,
                            compactTimeInMeta = false,
                        )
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
                            views.setTextViewText(
                                R.id.v6_list_empty,
                                context.getString(R.string.widget_v6_empty_list),
                            )
                            bindScrollableList(
                                context,
                                views,
                                R.id.v6_list_view,
                                R.id.v6_list_empty,
                                widgetId,
                                compactTimeInMeta = false,
                            )
                            showContent(views)
                        }
                    } else {
                        views.setTextViewText(
                            R.id.v6_title,
                            context.getString(R.string.widget_v6_my_todos),
                        )
                        views.setTextViewText(
                            R.id.v6_list_empty,
                            context.getString(R.string.widget_v6_empty_list),
                        )
                        bindScrollableList(
                            context,
                            views,
                            R.id.v6_list_view,
                            R.id.v6_list_empty,
                            widgetId,
                            compactTimeInMeta = false,
                        )
                        showContent(views)
                    }
                }
            }

            manager.updateAppWidget(widgetId, views)
            manager.notifyAppWidgetViewDataChanged(widgetId, R.id.v6_list_view)
            manager.notifyAppWidgetViewDataChanged(widgetId, R.id.v6_month_list_view)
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
    }
}
