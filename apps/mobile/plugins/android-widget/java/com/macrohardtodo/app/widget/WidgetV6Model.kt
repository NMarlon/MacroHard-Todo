package com.macrohardtodo.app.widget

import java.util.Calendar
import java.util.Locale
import kotlin.math.roundToInt

enum class WidgetV6Type(val key: String) {
    DAY("day"),
    WEEK("week"),
    MONTH("month"),
    LIST("list");

    companion object {
        fun parse(raw: String?): WidgetV6Type =
            entries.firstOrNull { it.key == raw } ?: DAY
    }
}

data class WidgetV6Config(
    val widgetId: Int,
    val type: WidgetV6Type,
    val autoToday: Boolean,
    val dateISO: String?,
    val sourceIds: Set<String>?,
    val viewKey: String = WidgetV6Model.DEFAULT_LIST_VIEW_KEY,
    val includeCompleted: Boolean,
    val includeTimeblocks: Boolean,
    val themeMode: String,
    val opacity: Float,
)

object WidgetV6Date {
    private fun calendarFor(iso: String): Calendar? {
        val parts = iso.split("-")
        if (parts.size != 3) return null
        val y = parts[0].toIntOrNull() ?: return null
        val m = parts[1].toIntOrNull() ?: return null
        val d = parts[2].toIntOrNull() ?: return null
        if (m !in 1..12 || d !in 1..31) return null
        return Calendar.getInstance().apply {
            isLenient = false
            clear()
            set(y, m - 1, d, 12, 0, 0)
        }
    }

    fun isValidISO(iso: String?): Boolean {
        if (iso == null) return false
        return runCatching { calendarFor(iso) }.getOrNull() != null
    }

    fun toISO(cal: Calendar): String = String.format(
        Locale.US,
        "%04d-%02d-%02d",
        cal.get(Calendar.YEAR),
        cal.get(Calendar.MONTH) + 1,
        cal.get(Calendar.DAY_OF_MONTH),
    )

    fun todayISO(): String = toISO(Calendar.getInstance())

    fun addDays(iso: String, delta: Int): String {
        val cal = calendarFor(iso) ?: return iso
        cal.add(Calendar.DAY_OF_MONTH, delta)
        return toISO(cal)
    }

    fun addMonths(iso: String, delta: Int): String {
        val cal = calendarFor(iso) ?: return iso
        cal.add(Calendar.MONTH, delta)
        return toISO(cal)
    }

    fun shift(iso: String, type: WidgetV6Type, delta: Int): String = when (type) {
        WidgetV6Type.DAY -> addDays(iso, delta)
        WidgetV6Type.WEEK -> addDays(iso, delta * 7)
        WidgetV6Type.MONTH -> addMonths(iso, delta)
        WidgetV6Type.LIST -> iso
    }

    /** 0 = 周日 … 6 = 周六 */
    fun dayOfWeek(iso: String): Int {
        val cal = calendarFor(iso) ?: return 0
        return cal.get(Calendar.DAY_OF_WEEK) - 1
    }

    fun year(iso: String): Int = calendarFor(iso)?.get(Calendar.YEAR) ?: 1970
    fun month0(iso: String): Int = calendarFor(iso)?.get(Calendar.MONTH) ?: 0
    fun day(iso: String): Int = calendarFor(iso)?.get(Calendar.DAY_OF_MONTH) ?: 1

    fun daysBetween(fromISO: String, toISO: String): Int {
        val a = calendarFor(fromISO) ?: return 0
        val b = calendarFor(toISO) ?: return 0
        // 使用 UTC 日期差避免夏令时导致 ±1 小时误差
        val utc = Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC")).apply {
            clear()
        }
        utc.set(a.get(Calendar.YEAR), a.get(Calendar.MONTH), a.get(Calendar.DAY_OF_MONTH), 0, 0, 0)
        val aMillis = utc.timeInMillis
        utc.set(b.get(Calendar.YEAR), b.get(Calendar.MONTH), b.get(Calendar.DAY_OF_MONTH), 0, 0, 0)
        val bMillis = utc.timeInMillis
        return ((bMillis - aMillis) / 86_400_000L).toInt()
    }

    fun weekDates(anchorISO: String, weekStartsOn: Int): List<String> {
        val startOffset = (dayOfWeek(anchorISO) - weekStartsOn + 7) % 7
        val start = addDays(anchorISO, -startOffset)
        return (0 until 7).map { addDays(start, it) }
    }

    data class MonthCell(val iso: String, val inMonth: Boolean, val day: Int)

    fun monthGrid(anchorISO: String, weekStartsOn: Int): List<MonthCell> {
        val year = year(anchorISO)
        val month = month0(anchorISO)
        val firstISO = String.format(Locale.US, "%04d-%02d-01", year, month + 1)
        val offset = (dayOfWeek(firstISO) - weekStartsOn + 7) % 7
        val lastDay = Calendar.getInstance().apply {
            clear()
            set(year, month, 1, 12, 0, 0)
        }.let { cal ->
            cal.getActualMaximum(Calendar.DAY_OF_MONTH)
        }
        val total = ((offset + lastDay + 6) / 7) * 7
        return (0 until total).map { index ->
            val iso = addDays(firstISO, index - offset)
            MonthCell(
                iso = iso,
                inMonth = year(iso) == year && month0(iso) == month,
                day = day(iso),
            )
        }
    }

    fun monthRange(anchorISO: String, weekStartsOn: Int): Pair<String, String> {
        val grid = monthGrid(anchorISO, weekStartsOn)
        return Pair(grid.first().iso, grid.last().iso)
    }

    fun formatDayTitle(iso: String, locale: String): String {
        val dow = dayOfWeek(iso)
        val m = month0(iso) + 1
        val d = day(iso)
        return if (locale.startsWith("zh")) {
            "${m}月${d}日 周${"日一二三四五六"[dow]}"
        } else {
            val week = listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")[dow]
            val month = listOf(
                "Jan", "Feb", "Mar", "Apr", "May", "Jun",
                "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
            )[m - 1]
            "$week $month $d"
        }
    }

    fun formatDayDateOnly(iso: String, locale: String): String {
        val m = month0(iso) + 1
        val d = day(iso)
        return if (locale.startsWith("zh")) {
            "${m}月${d}日"
        } else {
            val month = listOf(
                "Jan", "Feb", "Mar", "Apr", "May", "Jun",
                "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
            )[m - 1]
            "$month $d"
        }
    }

    fun formatMonthTitle(iso: String, locale: String): String {
        val y = year(iso)
        val m = month0(iso) + 1
        return if (locale.startsWith("zh")) {
            "${y}年${m}月"
        } else {
            val month = listOf(
                "January", "February", "March", "April", "May", "June",
                "July", "August", "September", "October", "November", "December",
            )[m - 1]
            "$month $y"
        }
    }
}

object WidgetV6Model {
    const val DEFAULT_LIST_VIEW_KEY = "smart:myday"
    const val MONTH_SPLIT_MIN_WIDTH_DP = 240
    const val DAY_HIDE_WEEKDAY_MIN_WIDTH_DP = 280

    private val SMART_LIST_VIEW_KEYS = setOf(
        "smart:myday",
        "smart:tomorrow",
        "smart:important",
        "smart:planned",
        "smart:all",
        "smart:completed",
    )

    fun normalizeListViewKey(raw: String?): String {
        val key = raw?.trim().orEmpty()
        if (key in SMART_LIST_VIEW_KEYS) return key
        if (key.startsWith("list:") && key.length > 5) return key
        return DEFAULT_LIST_VIEW_KEY
    }

    fun resolveDate(config: WidgetV6Config, todayISO: String): String {
        if (config.autoToday) return todayISO
        return config.dateISO?.takeIf { WidgetV6Date.isValidISO(it) } ?: todayISO
    }

    fun resolveDark(themeMode: String, systemDark: Boolean): Boolean = when (themeMode) {
        "light" -> false
        "dark" -> true
        else -> systemDark
    }

    fun itemAllowed(
        item: V6Item,
        sourceIds: Set<String>?,
        includeCompleted: Boolean,
        includeTimeblocks: Boolean,
    ): Boolean {
        if (sourceIds != null && !sourceIds.contains(item.listId)) return false
        if (!includeCompleted && item.completed) return false
        if (!includeTimeblocks && item.display == "timeblock") return false
        return true
    }

    fun filterDayItems(
        items: List<V6Item>,
        sourceIds: Set<String>?,
        includeCompleted: Boolean,
        includeTimeblocks: Boolean,
    ): List<V6Item> = items.filter {
        itemAllowed(it, sourceIds, includeCompleted, includeTimeblocks)
    }

    fun filterListEntries(
        entries: List<V6ListEntry>,
        sourceIds: Set<String>?,
        includeCompleted: Boolean,
    ): List<V6ListEntry> = entries.filter { entry ->
        if (sourceIds != null && !sourceIds.contains(entry.listId)) return@filter false
        if (!includeCompleted && entry.completed) return@filter false
        true
    }

    /** 月历单元格：最多取 3 个事项用于底部彩点展示，同一天专注块与截止去重。 */
    fun monthDayItems(filteredItems: List<V6Item>, date: String): List<V6Item> {
        val timeblockTaskIds = filteredItems
            .filter { it.display == "timeblock" }
            .map { it.taskId }
            .toSet()
        return filteredItems.filter {
            !(it.display == "due" && it.date == date && timeblockTaskIds.contains(it.taskId))
        }
    }

    /** 月历单元格规则：过滤后总数 > 3 显示 2 条，否则显示 3 条；返回 (可见项, 溢出数量) */
    fun monthVisible(
        filteredItems: List<V6Item>,
    ): Pair<List<V6Item>, Int> {
        val total = filteredItems.size
        val limit = if (total > 3) 2 else 3
        val visible = filteredItems.take(limit)
        return Pair(visible, (total - visible.size).coerceAtLeast(0))
    }

    fun resolveListView(
        snapshot: V6Snapshot,
        rawViewKey: String?,
    ): V6ListViewSnapshot? {
        val viewKey = normalizeListViewKey(rawViewKey)
        return snapshot.listViews.firstOrNull { it.viewKey == viewKey }
    }

    fun filterListViewEntries(
        view: V6ListViewSnapshot,
        includeCompleted: Boolean,
    ): List<V6ListEntry> {
        if (view.viewKey == "smart:completed" || includeCompleted) {
            return view.entries
        }
        return view.entries.filter { !it.completed }
    }

    fun colorFor(
        listId: String,
        fallbackColor: String,
        sources: List<V6Source>,
        dark: Boolean,
    ): String {
        val source = sources.firstOrNull { it.id == listId }
        return source?.let { if (dark) it.colorDark else it.colorLight }
            ?: fallbackColor
    }

    fun titleForList(
        sourceIds: Set<String>?,
        sources: List<V6Source>,
        openCount: Int,
        myTodosLabel: String,
    ): String {
        val selected = if (sourceIds == null) {
            sources
        } else {
            sources.filter { sourceIds.contains(it.id) }
        }
        val base = if (selected.size == 1) selected[0].name else myTodosLabel
        return "$base $openCount"
    }

    fun shouldShowSectionHeaders(
        eventCount: Int,
        todoCount: Int,
    ): Boolean = eventCount > 0 && todoCount > 0

    fun opacityPercent(opacity: Float): Int =
        (opacity * 100f).roundToInt().coerceIn(50, 100)
}
