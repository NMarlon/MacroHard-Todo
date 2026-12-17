package com.macrohardtodo.app.widget

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

private const val TAG = "TodoWidget"

data class SnapshotItem(
    val id: String,
    val title: String,
    val listName: String,
    val dueLabel: String?,
    val overdue: Boolean,
    val important: Boolean,
)

data class WidgetListOption(
    val id: String,
    val name: String,
)

data class StatsDay(
    val iso: String,
    val count: Int,
)

data class WidgetSnapshot(
    val dateISO: String,
    val locale: String,
    val myDayCount: Int,
    val overdueCount: Int,
    val accentColor: String,
    val items: List<SnapshotItem>,
    val lists: List<WidgetListOption>,
    val statsTotal: Int,
    val statsToday: Int,
    val statsAverage: Double,
    val statsDays: List<StatsDay>,
)

data class V6Source(
    val id: String,
    val name: String,
    val colorLight: String,
    val colorDark: String,
)

data class V6Timeblock(
    val date: String,
    val startTime: String,
    val endTime: String,
)

data class V6Item(
    val key: String,
    val taskId: String,
    val occurrenceId: String,
    val date: String,
    val kind: String,
    val display: String,
    val status: String,
    val checkable: Boolean,
    val title: String,
    val listId: String,
    val listName: String,
    val color: String,
    val important: Boolean,
    val completed: Boolean,
    val overdue: Boolean,
    val ended: Boolean,
    val allDay: Boolean,
    val startDate: String,
    val endDate: String,
    val startTime: String?,
    val endTime: String?,
    val dueDate: String?,
    val dueTime: String?,
    val live: Boolean,
    val spanDayIndex: Int?,
    val spanDays: Int?,
    val stepsTotal: Int,
    val stepsDone: Int,
)

data class V6Overlap(
    val startTime: String,
    val endTime: String,
    val minutes: Int,
    val maxConcurrent: Int,
    val itemKeys: List<String>,
)

data class V6Day(
    val date: String,
    val items: List<V6Item>,
    val totalCount: Int,
    val overflowCount: Int,
    val overlaps: List<V6Overlap>,
)

data class V6ListEntry(
    val taskId: String,
    val occurrenceId: String,
    val title: String,
    val listId: String,
    val listName: String,
    val color: String,
    val important: Boolean,
    val completed: Boolean,
    val overdue: Boolean,
    val status: String,
    val dueDate: String?,
    val dueTime: String?,
    val timeblock: V6Timeblock?,
    val stepsTotal: Int,
    val stepsDone: Int,
)

data class V6ListViewOption(
    val viewKey: String,
    val label: String,
    val kind: String,
    val colorLight: String?,
    val colorDark: String?,
)

data class V6ListViewSnapshot(
    val viewKey: String,
    val title: String,
    val kind: String,
    val missing: Boolean,
    val supportsCompletedToggle: Boolean,
    val canQuickAdd: Boolean,
    val events: List<V6Item>,
    val entries: List<V6ListEntry>,
)

data class V6Snapshot(
    val version: Int,
    val rangeStart: String,
    val rangeEnd: String,
    val today: String,
    val weekStartsOn: Int,
    val locale: String,
    val updatedAt: Long,
    val sources: List<V6Source>,
    val hasValidSource: Boolean,
    val emptyReason: String,
    val days: List<V6Day>,
    val listEntries: List<V6ListEntry>,
    val listOpenCount: Int,
    val listViewOptions: List<V6ListViewOption> = emptyList(),
    val listViews: List<V6ListViewSnapshot> = emptyList(),
) {
    fun day(date: String): V6Day? = days.firstOrNull { it.date == date }
}

/**
 * 读取 JS 侧写入的 `files/macrohard-todo/widget-snapshot.json`。
 * 小组件与主应用同进程，可直接访问应用私有目录，无需额外 SharedPreferences 桥。
 */
object WidgetSnapshotStore {
    private const val RELATIVE_PATH = "macrohard-todo/widget-snapshot.json"

    fun read(context: Context): WidgetSnapshot? {
        val file = File(context.filesDir, RELATIVE_PATH)
        if (!file.exists()) return null
        return runCatching {
            val root = JSONObject(file.readText(Charsets.UTF_8))

            val itemsJson = root.optJSONArray("items")
            val items = ArrayList<SnapshotItem>()
            if (itemsJson != null) {
                for (index in 0 until itemsJson.length()) {
                    val item = itemsJson.optJSONObject(index) ?: continue
                    val id = item.optString("id")
                    if (id.isBlank()) continue
                    items.add(
                        SnapshotItem(
                            id = id,
                            title = item.optString("title"),
                            listName = item.optString("listName"),
                            dueLabel = item.optString("dueLabel").takeIf { it.isNotBlank() },
                            overdue = item.optBoolean("overdue"),
                            important = item.optBoolean("important"),
                        )
                    )
                }
            }

            val listsJson = root.optJSONArray("lists")
            val lists = ArrayList<WidgetListOption>()
            if (listsJson != null) {
                for (index in 0 until listsJson.length()) {
                    val list = listsJson.optJSONObject(index) ?: continue
                    val id = list.optString("id")
                    if (id.isBlank()) continue
                    lists.add(WidgetListOption(id, list.optString("name")))
                }
            }

            val stats = root.optJSONObject("stats")
            val daysJson = stats?.optJSONArray("days")
            val statsDays = ArrayList<StatsDay>()
            if (daysJson != null) {
                for (index in 0 until daysJson.length()) {
                    val day = daysJson.optJSONObject(index) ?: continue
                    val iso = day.optString("iso")
                    if (iso.isBlank()) continue
                    statsDays.add(StatsDay(iso, day.optInt("count")))
                }
            }

            WidgetSnapshot(
                dateISO = root.optString("dateISO"),
                locale = root.optString("locale", "zh-CN"),
                myDayCount = root.optInt("myDayCount"),
                overdueCount = root.optInt("overdueCount"),
                accentColor = root.optString("accentColor", "#2564cf"),
                items = items,
                lists = lists,
                statsTotal = stats?.optInt("total") ?: 0,
                statsToday = stats?.optInt("today") ?: 0,
                statsAverage = stats?.optDouble("average", 0.0) ?: 0.0,
                statsDays = statsDays,
            )
        }.onFailure {
            Log.w(TAG, "Failed to read widget snapshot", it)
        }.getOrNull()
    }

    private const val V6_RELATIVE_PATH = "macrohard-todo/widget-v6-snapshot.json"

    @Volatile
    private var lastGoodV6: V6Snapshot? = null

    /** 仅用于测试隔离 */
    fun resetV6Cache() {
        lastGoodV6 = null
    }

    private fun optString(obj: JSONObject, name: String): String? =
        obj.optString(name).takeIf { it.isNotBlank() }

    private fun parseTimeblock(obj: JSONObject?): V6Timeblock? {
        if (obj == null) return null
        val date = obj.optString("date")
        val start = obj.optString("startTime")
        val end = obj.optString("endTime")
        if (date.isBlank() || start.isBlank() || end.isBlank()) return null
        return V6Timeblock(date, start, end)
    }

    private fun parseItem(item: JSONObject): V6Item? {
        val key = item.optString("key")
        val taskId = item.optString("taskId")
        val date = item.optString("date")
        if (key.isBlank() || taskId.isBlank() || date.isBlank()) return null
        return V6Item(
            key = key,
            taskId = taskId,
            occurrenceId = item.optString("occurrenceId", taskId),
            date = date,
            kind = item.optString("kind", "todo"),
            display = item.optString("display", "due"),
            status = item.optString("status", "open"),
            checkable = item.optBoolean("checkable"),
            title = item.optString("title"),
            listId = item.optString("listId"),
            listName = item.optString("listName"),
            color = item.optString("color", "#2564cf"),
            important = item.optBoolean("important"),
            completed = item.optBoolean("completed"),
            overdue = item.optBoolean("overdue"),
            ended = item.optBoolean("ended"),
            allDay = item.optBoolean("allDay"),
            startDate = item.optString("startDate", date),
            endDate = item.optString("endDate", date),
            startTime = optString(item, "startTime"),
            endTime = optString(item, "endTime"),
            dueDate = optString(item, "dueDate"),
            dueTime = optString(item, "dueTime"),
            live = item.optBoolean("live"),
            spanDayIndex = item.optInt("spanDayIndex").takeIf { it > 0 },
            spanDays = item.optInt("spanDays").takeIf { it > 0 },
            stepsTotal = item.optInt("stepsTotal"),
            stepsDone = item.optInt("stepsDone"),
        )
    }

    private fun parseDay(day: JSONObject): V6Day? {
        val date = day.optString("date")
        if (date.isBlank()) return null
        val items = ArrayList<V6Item>()
        val itemsJson = day.optJSONArray("items")
        if (itemsJson != null) {
            for (i in 0 until itemsJson.length()) {
                val obj = itemsJson.optJSONObject(i) ?: continue
                parseItem(obj)?.let { items.add(it) }
            }
        }
        val overlaps = ArrayList<V6Overlap>()
        val overlapsJson = day.optJSONArray("overlaps")
        if (overlapsJson != null) {
            for (i in 0 until overlapsJson.length()) {
                val obj = overlapsJson.optJSONObject(i) ?: continue
                val keys = ArrayList<String>()
                obj.optJSONArray("itemKeys")?.let { arr ->
                    for (k in 0 until arr.length()) {
                        val key = arr.optString(k)
                        if (key.isNotBlank()) keys.add(key)
                    }
                }
                overlaps.add(
                    V6Overlap(
                        startTime = obj.optString("startTime"),
                        endTime = obj.optString("endTime"),
                        minutes = obj.optInt("minutes"),
                        maxConcurrent = obj.optInt("maxConcurrent"),
                        itemKeys = keys,
                    )
                )
            }
        }
        return V6Day(
            date = date,
            items = items,
            totalCount = day.optInt("totalCount", items.size),
            overflowCount = day.optInt("overflowCount"),
            overlaps = overlaps,
        )
    }

    private fun parseListEntry(entry: JSONObject): V6ListEntry? {
        val taskId = entry.optString("taskId")
        if (taskId.isBlank()) return null
        return V6ListEntry(
            taskId = taskId,
            occurrenceId = entry.optString("occurrenceId", taskId),
            title = entry.optString("title"),
            listId = entry.optString("listId"),
            listName = entry.optString("listName"),
            color = entry.optString("color", "#2564cf"),
            important = entry.optBoolean("important"),
            completed = entry.optBoolean("completed"),
            overdue = entry.optBoolean("overdue"),
            status = entry.optString("status", "open"),
            dueDate = optString(entry, "dueDate"),
            dueTime = optString(entry, "dueTime"),
            timeblock = parseTimeblock(entry.optJSONObject("timeblock")),
            stepsTotal = entry.optInt("stepsTotal"),
            stepsDone = entry.optInt("stepsDone"),
        )
    }

    /** 解析第六版快照文本（供读取与原生单测复用） */
    fun parseV6Json(text: String): V6Snapshot? = runCatching {
        parseV6(JSONObject(text))
    }.getOrNull()

    private fun parseV6(root: JSONObject): V6Snapshot? {
        if (root.optInt("version") != 2) return null
        val sources = ArrayList<V6Source>()
        val sourcesJson = root.optJSONArray("sources")
        if (sourcesJson != null) {
            for (i in 0 until sourcesJson.length()) {
                val obj = sourcesJson.optJSONObject(i) ?: continue
                val id = obj.optString("id")
                if (id.isBlank()) continue
                sources.add(
                    V6Source(
                        id = id,
                        name = obj.optString("name"),
                        colorLight = obj.optString("colorLight", "#2564cf"),
                        colorDark = obj.optString("colorDark", "#6ea8fe"),
                    )
                )
            }
        }
        val days = ArrayList<V6Day>()
        val daysJson = root.optJSONArray("days")
        if (daysJson != null) {
            for (i in 0 until daysJson.length()) {
                val obj = daysJson.optJSONObject(i) ?: continue
                parseDay(obj)?.let { days.add(it) }
            }
        }
        val listEntries = ArrayList<V6ListEntry>()
        val listObj = root.optJSONObject("list")
        listObj?.optJSONArray("entries")?.let { arr ->
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                parseListEntry(obj)?.let { listEntries.add(it) }
            }
        }
        val listViewOptions = ArrayList<V6ListViewOption>()
        root.optJSONArray("listViewOptions")?.let { arr ->
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val viewKey = obj.optString("viewKey")
                if (viewKey.isBlank()) continue
                listViewOptions.add(
                    V6ListViewOption(
                        viewKey = viewKey,
                        label = obj.optString("label", viewKey),
                        kind = obj.optString("kind", "smart"),
                        colorLight = optString(obj, "colorLight"),
                        colorDark = optString(obj, "colorDark"),
                    )
                )
            }
        }
        val listViews = ArrayList<V6ListViewSnapshot>()
        root.optJSONArray("listViews")?.let { arr ->
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val viewKey = obj.optString("viewKey")
                if (viewKey.isBlank()) continue
                val events = ArrayList<V6Item>()
                obj.optJSONArray("events")?.let { evArr ->
                    for (j in 0 until evArr.length()) {
                        val evObj = evArr.optJSONObject(j) ?: continue
                        parseItem(evObj)?.let { events.add(it) }
                    }
                }
                val entries = ArrayList<V6ListEntry>()
                obj.optJSONArray("entries")?.let { enArr ->
                    for (j in 0 until enArr.length()) {
                        val enObj = enArr.optJSONObject(j) ?: continue
                        parseListEntry(enObj)?.let { entries.add(it) }
                    }
                }
                listViews.add(
                    V6ListViewSnapshot(
                        viewKey = viewKey,
                        title = obj.optString("title", viewKey),
                        kind = obj.optString("kind", "smart"),
                        missing = obj.optBoolean("missing", false),
                        supportsCompletedToggle = obj.optBoolean("supportsCompletedToggle", true),
                        canQuickAdd = obj.optBoolean("canQuickAdd", true),
                        events = events,
                        entries = entries,
                    )
                )
            }
        }
        return V6Snapshot(
            version = 2,
            rangeStart = root.optString("rangeStart"),
            rangeEnd = root.optString("rangeEnd"),
            today = root.optString("today"),
            weekStartsOn = root.optInt("weekStartsOn", 1),
            locale = root.optString("locale", "zh-CN"),
            updatedAt = root.optLong("updatedAt"),
            sources = sources,
            hasValidSource = root.optBoolean("hasValidSource", true),
            emptyReason = root.optString("emptyReason", "none"),
            days = days,
            listEntries = listEntries,
            listOpenCount = listObj?.optInt("openCount") ?: 0,
            listViewOptions = listViewOptions,
            listViews = listViews,
        )
    }

    /**
     * 读取 JS 侧写入的第六版共享日历快照 `widget-v6-snapshot.json`。
     * 解析失败时回退到最近一次有效快照；从未成功读取时返回 null 以区分「加载中」与「无内容」。
     */
    fun readV6(context: Context): V6Snapshot? {
        val file = File(context.filesDir, V6_RELATIVE_PATH)
        if (!file.exists()) return lastGoodV6
        return runCatching {
            val root = JSONObject(file.readText(Charsets.UTF_8))
            parseV6(root)?.also { lastGoodV6 = it }
        }.onFailure {
            Log.w(TAG, "Failed to read widget v6 snapshot; falling back to last good data", it)
        }.getOrNull() ?: lastGoodV6
    }
}
