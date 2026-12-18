package com.macrohardtodo.app.widget

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Paint
import android.view.View
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import com.macrohardtodo.app.R

/**
 * 原生可滚动列表服务：为日 / 周 / 月（右侧或下方） / 清单四类小组件提供 ListView 行视图。
 * 复用统一的数据快照、固定「日程 / 待办」分组头以及行内点击（打开任务 / 勾选完成）事件。
 */
class TodoV6WidgetService : RemoteViewsService() {

    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory {
        val widgetId = intent.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID,
        )
        val compactTimeInMeta = intent.getBooleanExtra(EXTRA_COMPACT_TIME_IN_META, false)
        return TodoV6RemoteViewsFactory(applicationContext, widgetId, compactTimeInMeta)
    }

    companion object {
        const val EXTRA_COMPACT_TIME_IN_META = "compactTimeInMeta"
    }
}

private sealed class WidgetListRow {
    data class Section(val label: String, val count: Int) : WidgetListRow()
    data class DayItem(val item: V6Item) : WidgetListRow()
    data class ListEntry(val entry: V6ListEntry) : WidgetListRow()
}

private class TodoV6RemoteViewsFactory(
    private val context: Context,
    private val widgetId: Int,
    private val compactTimeInMeta: Boolean,
) : RemoteViewsService.RemoteViewsFactory {

    private var rows: List<WidgetListRow> = emptyList()
    private var snapshot: V6Snapshot? = null
    private var config: WidgetV6Config? = null
    private var dark: Boolean = false
    private var palette: WidgetPalette? = null

    override fun onCreate() {
        loadData()
    }

    override fun onDataSetChanged() {
        loadData()
    }

    override fun onDestroy() {
        rows = emptyList()
        snapshot = null
    }

    override fun getCount(): Int = rows.size

    override fun getViewTypeCount(): Int = 2

    override fun getItemId(position: Int): Long = position.toLong()

    override fun hasStableIds(): Boolean = false

    override fun getLoadingView(): RemoteViews? = null

    override fun getViewAt(position: Int): RemoteViews {
        val row = rows.getOrNull(position)
            ?: return RemoteViews(context.packageName, R.layout.widget_v6_section_header)
        val snap = snapshot
        val cfg = config
        val pal = palette ?: resolveWidgetPalette(context, widgetId)
        return when (row) {
            is WidgetListRow.Section -> buildSectionHeader(row.label, row.count, pal)
            is WidgetListRow.DayItem -> buildDayItemRow(row.item, snap, pal)
            is WidgetListRow.ListEntry -> buildListEntryRow(row.entry, snap, cfg, pal)
        }
    }

    private fun isSystemDark(): Boolean =
        (context.resources.configuration.uiMode and
            Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

    private fun parseColor(hex: String?, fallback: Int): Int =
        runCatching { Color.parseColor(hex) }.getOrDefault(fallback)

    private fun loadData() {
        if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            rows = emptyList()
            return
        }
        val cfg = WidgetPrefs.readV6Config(context, widgetId)
        val snap = WidgetSnapshotStore.readV6(context)
        config = cfg
        snapshot = snap
        dark = WidgetV6Model.resolveDark(cfg.themeMode, isSystemDark())
        palette = resolveWidgetPalette(context, widgetId)
        if (snap == null) {
            rows = emptyList()
            return
        }
        val built = ArrayList<WidgetListRow>()
        val today = WidgetV6Date.todayISO()
        val selectedDate = WidgetV6Model.resolveDate(cfg, today)

        if (cfg.type == WidgetV6Type.LIST) {
            val viewKey = WidgetV6Model.normalizeListViewKey(cfg.viewKey)
            if (snap.listViews.isNotEmpty()) {
                val listView = WidgetV6Model.resolveListView(snap, viewKey)
                if (listView != null && !listView.missing) {
                    val events = listView.events
                    val entries = WidgetV6Model.filterListViewEntries(listView, cfg.includeCompleted)
                    if (events.isNotEmpty()) {
                        built.add(
                            WidgetListRow.Section(
                                context.getString(R.string.widget_v6_section_events),
                                events.size,
                            ),
                        )
                        events.forEach { built.add(WidgetListRow.DayItem(it)) }
                    }
                    if (entries.isNotEmpty()) {
                        built.add(
                            WidgetListRow.Section(
                                context.getString(R.string.widget_v6_section_todos),
                                entries.size,
                            ),
                        )
                        entries.forEach { built.add(WidgetListRow.ListEntry(it)) }
                    }
                }
            } else {
                val entries = WidgetV6Model.filterListEntries(
                    snap.listEntries,
                    cfg.sourceIds,
                    cfg.includeCompleted,
                )
                if (entries.isNotEmpty()) {
                    built.add(
                        WidgetListRow.Section(
                            context.getString(R.string.widget_v6_section_todos),
                            entries.size,
                        ),
                    )
                    entries.forEach { built.add(WidgetListRow.ListEntry(it)) }
                }
            }
        } else {
            val day = snap.day(selectedDate)
            val filtered = WidgetV6Model.filterDayItems(
                day?.items ?: emptyList(),
                cfg.sourceIds,
                cfg.includeCompleted,
                cfg.includeTimeblocks,
            )
            val items = WidgetV6Model.monthDayItems(filtered, selectedDate)
            val events = items.filter { it.kind == "event" }
            val todos = items.filter { it.kind != "event" }
            if (events.isNotEmpty()) {
                built.add(
                    WidgetListRow.Section(
                        context.getString(R.string.widget_v6_section_events),
                        events.size,
                    ),
                )
                events.forEach { built.add(WidgetListRow.DayItem(it)) }
            }
            if (todos.isNotEmpty()) {
                built.add(
                    WidgetListRow.Section(
                        context.getString(R.string.widget_v6_section_todos),
                        todos.size,
                    ),
                )
                todos.forEach { built.add(WidgetListRow.DayItem(it)) }
            }
        }
        rows = built
    }

    private fun buildSectionHeader(label: String, count: Int, pal: WidgetPalette): RemoteViews {
        val header = RemoteViews(context.packageName, R.layout.widget_v6_section_header)
        header.setTextViewText(R.id.v6_section_header, label)
        header.setTextColor(R.id.v6_section_header, pal.secondary)
        header.setViewVisibility(R.id.v6_section_count, View.VISIBLE)
        header.setTextViewText(R.id.v6_section_count, count.toString())
        header.setTextColor(R.id.v6_section_count, pal.secondary)
        return header
    }

    private fun buildDayItemRow(
        item: V6Item,
        snap: V6Snapshot?,
        pal: WidgetPalette,
    ): RemoteViews {
        val row = RemoteViews(context.packageName, R.layout.widget_v6_row)
        val color = parseColor(
            WidgetV6Model.colorFor(item.listId, item.color, snap?.sources ?: emptyList(), dark),
            pal.accent,
        )
        row.setTextColor(
            R.id.v6_row_title,
            if (item.completed || item.ended) pal.secondary else pal.text,
        )
        row.setInt(
            R.id.v6_row_title,
            "setPaintFlags",
            if (item.completed) {
                Paint.ANTI_ALIAS_FLAG or Paint.STRIKE_THRU_TEXT_FLAG
            } else {
                Paint.ANTI_ALIAS_FLAG
            },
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
            if (compactTimeInMeta && item.overdue) pal.danger else pal.secondary,
        )

        val openIntent = Intent()
            .putExtra(TodoV6WidgetProvider.EXTRA_ROW_ACTION, TodoV6WidgetProvider.ROW_ACTION_OPEN)
            .putExtra(TodoV6WidgetProvider.EXTRA_TASK_ID, item.taskId)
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
            row.setOnClickFillInIntent(R.id.v6_row_icon, openIntent)
            row.setOnClickFillInIntent(R.id.v6_row_check, Intent())
        } else {
            row.setViewVisibility(R.id.v6_row_check, View.VISIBLE)
            row.setViewVisibility(R.id.v6_row_icon, View.GONE)
            bindCheckIcon(row, item.completed, color)
            row.setOnClickFillInIntent(
                R.id.v6_row_check,
                if (item.checkable) {
                    Intent()
                        .putExtra(TodoV6WidgetProvider.EXTRA_ROW_ACTION, TodoV6WidgetProvider.ROW_ACTION_TOGGLE)
                        .putExtra(TodoV6WidgetProvider.EXTRA_TASK_ID, item.taskId)
                        .putExtra(TodoV6WidgetProvider.EXTRA_COMPLETED, !item.completed)
                } else {
                    Intent()
                },
            )
            row.setOnClickFillInIntent(R.id.v6_row_icon, Intent())
        }

        if (compactTimeInMeta) {
            row.setViewVisibility(R.id.v6_row_time, View.GONE)
        } else {
            row.setViewVisibility(R.id.v6_row_time, View.VISIBLE)
            row.setTextViewText(R.id.v6_row_time, timeLabel)
            row.setTextColor(
                R.id.v6_row_time,
                if (item.overdue) pal.danger else pal.secondary,
            )
        }
        row.setOnClickFillInIntent(R.id.v6_row_content, openIntent)
        return row
    }

    private fun bindCheckIcon(row: RemoteViews, completed: Boolean, color: Int) {
        row.setImageViewResource(
            R.id.v6_row_check_circle,
            if (completed) {
                R.drawable.ic_widget_check_filled
            } else {
                R.drawable.ic_widget_check_unchecked
            },
        )
        row.setInt(R.id.v6_row_check_circle, "setColorFilter", color)
        row.setViewVisibility(
            R.id.v6_row_check_mark,
            if (completed) View.VISIBLE else View.GONE,
        )
    }

    private fun buildListEntryRow(
        entry: V6ListEntry,
        snap: V6Snapshot?,
        cfg: WidgetV6Config?,
        pal: WidgetPalette,
    ): RemoteViews {
        val row = RemoteViews(context.packageName, R.layout.widget_v6_row)
        val color = parseColor(
            WidgetV6Model.colorFor(entry.listId, entry.color, snap?.sources ?: emptyList(), dark),
            pal.accent,
        )
        row.setViewVisibility(R.id.v6_row_icon, View.GONE)
        row.setViewVisibility(R.id.v6_row_check, View.VISIBLE)
        bindCheckIcon(row, entry.completed, color)
        row.setOnClickFillInIntent(
            R.id.v6_row_check,
            Intent()
                .putExtra(TodoV6WidgetProvider.EXTRA_ROW_ACTION, TodoV6WidgetProvider.ROW_ACTION_TOGGLE)
                .putExtra(TodoV6WidgetProvider.EXTRA_TASK_ID, entry.taskId)
                .putExtra(TodoV6WidgetProvider.EXTRA_COMPLETED, !entry.completed),
        )
        row.setOnClickFillInIntent(R.id.v6_row_icon, Intent())
        row.setTextViewText(R.id.v6_row_title, entry.title)
        row.setTextColor(
            R.id.v6_row_title,
            if (entry.completed) pal.secondary else pal.text,
        )
        row.setInt(
            R.id.v6_row_title,
            "setPaintFlags",
            if (entry.completed) {
                Paint.ANTI_ALIAS_FLAG or Paint.STRIKE_THRU_TEXT_FLAG
            } else {
                Paint.ANTI_ALIAS_FLAG
            },
        )
        val metaParts = ArrayList<String>()
        if (entry.listName.isNotBlank()) metaParts.add(entry.listName)
        if ((cfg?.includeTimeblocks ?: true) && entry.timeblock != null) {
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
        row.setTextColor(R.id.v6_row_meta, pal.secondary)
        val timeLabel = when {
            entry.completed -> ""
            entry.overdue -> entry.dueTime ?: context.getString(R.string.widget_v6_overdue)
            entry.dueTime != null -> entry.dueTime
            else -> ""
        }
        row.setViewVisibility(R.id.v6_row_time, View.VISIBLE)
        row.setTextViewText(R.id.v6_row_time, timeLabel)
        row.setTextColor(
            R.id.v6_row_time,
            if (entry.overdue) pal.danger else pal.secondary,
        )
        row.setOnClickFillInIntent(
            R.id.v6_row_content,
            Intent()
                .putExtra(TodoV6WidgetProvider.EXTRA_ROW_ACTION, TodoV6WidgetProvider.ROW_ACTION_OPEN)
                .putExtra(TodoV6WidgetProvider.EXTRA_TASK_ID, entry.taskId),
        )
        return row
    }
}
