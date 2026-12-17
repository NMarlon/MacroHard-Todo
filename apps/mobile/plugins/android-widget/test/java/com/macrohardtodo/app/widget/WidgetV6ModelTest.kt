package com.macrohardtodo.app.widget

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.json.JSONObject
import org.junit.Test

class WidgetV6ModelTest {

    private fun item(
        key: String,
        listId: String = "list_work",
        display: String = "due",
        completed: Boolean = false,
        kind: String = "todo",
        title: String = key,
    ) = V6Item(
        key = key,
        taskId = "task_$key",
        occurrenceId = "task_$key",
        date = "2026-12-15",
        kind = kind,
        display = display,
        status = if (completed) "completed" else "open",
        checkable = kind != "event",
        title = title,
        listId = listId,
        listName = "Work",
        color = "#2564cf",
        important = false,
        completed = completed,
        overdue = false,
        ended = false,
        allDay = false,
        startDate = "2026-12-15",
        endDate = "2026-12-15",
        startTime = null,
        endTime = null,
        dueDate = "2026-12-15",
        dueTime = null,
        live = false,
        spanDayIndex = null,
        spanDays = null,
        stepsTotal = 0,
        stepsDone = 0,
    )

    @Test
    fun dateMathShiftsByTypeAndAlignsWeekAndMonthGrid() {
        assertEquals("2026-12-16", WidgetV6Date.shift("2026-12-15", WidgetV6Type.DAY, 1))
        assertEquals("2026-12-22", WidgetV6Date.shift("2026-12-15", WidgetV6Type.WEEK, 1))
        assertEquals("2027-01-15", WidgetV6Date.addMonths("2026-12-15", 1))
        assertEquals("2026-12-15", WidgetV6Date.shift("2026-12-15", WidgetV6Type.LIST, 3))
        // 2026-12-15 is Tuesday (2 with Sunday=0); week starting Monday -> Dec 14..20
        val mondayWeek = WidgetV6Date.weekDates("2026-12-15", 1)
        assertEquals(7, mondayWeek.size)
        assertEquals("2026-12-14", mondayWeek.first())
        assertEquals("2026-12-20", mondayWeek.last())
        // week starting Sunday -> Dec 13..19
        val sundayWeek = WidgetV6Date.weekDates("2026-12-15", 0)
        assertEquals("2026-12-13", sundayWeek.first())
        var grid = WidgetV6Date.monthGrid("2026-12-15", 1)
        assertEquals(35, grid.size)
        assertEquals("2026-11-30", grid.first().iso)
        assertFalse(grid.first().inMonth)
        assertEquals("2026-12-01", grid[1].iso)
        assertTrue(grid[1].inMonth)
        assertEquals("2027-01-03", grid.last().iso)
        // cross-month anchor
        grid = WidgetV6Date.monthGrid("2027-01-02", 1)
        assertTrue(grid.any { it.iso == "2027-01-01" && it.inMonth })
    }

    @Test
    fun filtersBySourcesCompletionAndTimeblocksWithoutLeaking() {
        val items = listOf(
            item("a", listId = "work", display = "timeblock"),
            item("b", listId = "work", display = "due"),
            item("c", listId = "work", completed = true),
            item("d", listId = "client"),
        )
        val workOnly = WidgetV6Model.filterDayItems(
            items,
            sourceIds = setOf("work"),
            includeCompleted = true,
            includeTimeblocks = true,
        )
        assertEquals(listOf("a", "b", "c"), workOnly.map { it.key })
        val noBlocks = WidgetV6Model.filterDayItems(
            items,
            sourceIds = setOf("work"),
            includeCompleted = true,
            includeTimeblocks = false,
        )
        assertEquals(listOf("b", "c"), noBlocks.map { it.key })
        val openOnly = WidgetV6Model.filterDayItems(
            items,
            sourceIds = setOf("work"),
            includeCompleted = false,
            includeTimeblocks = true,
        )
        assertEquals(listOf("a", "b"), openOnly.map { it.key })
        // 显式空来源不泄漏其他清单
        assertTrue(
            WidgetV6Model.filterDayItems(
                items,
                sourceIds = emptySet(),
                includeCompleted = true,
                includeTimeblocks = true,
            ).isEmpty(),
        )
    }

    @Test
    fun monthCellShowsTwoWhenOverThreeAndReportsOverflow() {
        val three = listOf(item("1"), item("2"), item("3"))
        val (visible3, overflow3) = WidgetV6Model.monthVisible(three)
        assertEquals(3, visible3.size)
        assertEquals(0, overflow3)

        val four = listOf(item("1"), item("2"), item("3"), item("4"))
        val (visible4, overflow4) = WidgetV6Model.monthVisible(four)
        assertEquals(2, visible4.size)
        assertEquals(2, overflow4)

        val nine = (1..9).map { item(it.toString()) }
        val (visible9, overflow9) = WidgetV6Model.monthVisible(nine)
        assertEquals(2, visible9.size)
        assertEquals(7, overflow9)
    }

    @Test
    fun dedupesListEntriesAndFiltersHiddenCompletedAndSources() {
        val entries = listOf(
            V6ListEntry(
                taskId = "t1", occurrenceId = "t1", title = "A", listId = "work",
                listName = "Work", color = "#2564cf", important = false,
                completed = false, overdue = false, status = "open",
                dueDate = "2026-12-15", dueTime = "11:00",
                timeblock = V6Timeblock("2026-12-15", "13:30", "14:30"),
                stepsTotal = 0, stepsDone = 0,
            ),
            V6ListEntry(
                taskId = "t2", occurrenceId = "t2", title = "B", listId = "work",
                listName = "Work", color = "#2564cf", important = false,
                completed = true, overdue = false, status = "completed",
                dueDate = "2026-12-16", dueTime = null,
                timeblock = null, stepsTotal = 0, stepsDone = 0,
            ),
            V6ListEntry(
                taskId = "t3", occurrenceId = "t3", title = "C", listId = "life",
                listName = "Life", color = "#7a68c8", important = false,
                completed = false, overdue = false, status = "open",
                dueDate = "2026-12-15", dueTime = null,
                timeblock = null, stepsTotal = 0, stepsDone = 0,
            ),
        )
        assertEquals(
            listOf("t1"),
            WidgetV6Model.filterListEntries(entries, setOf("work"), false).map { it.taskId },
        )
        assertEquals(
            listOf("t1", "t2"),
            WidgetV6Model.filterListEntries(entries, setOf("work"), true).map { it.taskId },
        )
        val sources = listOf(
            V6Source("work", "Work", "#2564cf", "#739ce0"),
            V6Source("life", "Life", "#7a68c8", "#aa9edc"),
        )
        assertEquals("#2564cf", WidgetV6Model.colorFor("work", "#000000", sources, false))
        assertEquals("#739ce0", WidgetV6Model.colorFor("work", "#000000", sources, true))
        assertEquals("#000000", WidgetV6Model.colorFor("deleted", "#000000", sources, true))
        assertEquals("Work 1", WidgetV6Model.titleForList(setOf("work"), sources, 1, "My todos"))
        assertEquals("My todos 2", WidgetV6Model.titleForList(null, sources, 2, "My todos"))
    }

    @Test
    fun resolvesAutoTodayAndThemeAndClampsOpacity() {
        val auto = WidgetV6Config(
            widgetId = 1,
            type = WidgetV6Type.DAY,
            autoToday = true,
            dateISO = "2026-12-01",
            sourceIds = null,
            includeCompleted = false,
            includeTimeblocks = true,
            themeMode = "system",
            opacity = 0.88f,
        )
        assertEquals("2026-12-15", WidgetV6Model.resolveDate(auto, "2026-12-15"))
        val pinned = auto.copy(autoToday = false, dateISO = "2026-12-08")
        assertEquals("2026-12-08", WidgetV6Model.resolveDate(pinned, "2026-12-15"))
        assertTrue(WidgetV6Model.resolveDark("dark", false))
        assertFalse(WidgetV6Model.resolveDark("light", true))
        assertTrue(WidgetV6Model.resolveDark("system", true))
        assertEquals(88, WidgetV6Model.opacityPercent(0.88f))
        assertEquals(50, WidgetV6Model.opacityPercent(0.1f))
        assertEquals(100, WidgetV6Model.opacityPercent(1.5f))
    }

    @Test
    fun parsesV6SnapshotAndRejectsOtherVersions() {
        val json = """
            {
              "version": 2,
              "loaded": true,
              "rangeStart": "2026-12-01",
              "rangeEnd": "2027-01-31",
              "today": "2026-12-15",
              "weekStartsOn": 1,
              "locale": "zh-CN",
              "updatedAt": 123,
              "sources": [
                {"id": "work", "name": "产品研发", "color": "#2564cf", "colorLight": "#2564cf", "colorDark": "#739ce0"}
              ],
              "selectedSourceIds": ["work"],
              "hasValidSource": true,
              "emptyReason": "none",
              "days": [
                {
                  "date": "2026-12-15",
                  "items": [
                    {
                      "key": "todo:t1:due:2026-12-15",
                      "taskId": "t1",
                      "occurrenceId": "t1",
                      "date": "2026-12-15",
                      "kind": "todo",
                      "display": "due",
                      "status": "open",
                      "checkable": true,
                      "title": "发出评审纪要",
                      "listId": "work",
                      "listName": "产品研发",
                      "color": "#2564cf",
                      "important": false,
                      "completed": false,
                      "overdue": false,
                      "ended": false,
                      "allDay": false,
                      "startDate": "2026-12-15",
                      "endDate": "2026-12-15",
                      "dueDate": "2026-12-15",
                      "dueTime": "17:00",
                      "spanDays": 2,
                      "spanDayIndex": 1,
                      "stepsTotal": 1,
                      "stepsDone": 0
                    }
                  ],
                  "totalCount": 1,
                  "overflowCount": 0,
                  "overlaps": [
                    {"startTime": "14:00", "endTime": "14:20", "minutes": 20, "maxConcurrent": 2, "itemKeys": ["a", "b"]}
                  ]
                }
              ],
              "list": {
                "entries": [
                  {
                    "taskId": "t1", "occurrenceId": "t1", "title": "发出评审纪要",
                    "listId": "work", "listName": "产品研发", "color": "#2564cf",
                    "important": false, "checkable": true, "completed": false,
                    "overdue": false, "status": "open", "dueDate": "2026-12-15",
                    "dueTime": "17:00", "timeblock": {"date": "2026-12-15", "startTime": "13:30", "endTime": "14:30"},
                    "stepsTotal": 1, "stepsDone": 0
                  }
                ],
                "totalCount": 1,
                "overflowCount": 0,
                "openCount": 1
              }
            }
        """.trimIndent()
        val parsed = WidgetSnapshotStore.parseV6Json(json)
        assertEquals(2, parsed?.version)
        assertEquals("work", parsed?.sources?.first()?.id)
        assertEquals("739ce0", parsed?.sources?.first()?.colorDark?.removePrefix("#"))
        val item = parsed!!.day("2026-12-15")!!.items.single()
        assertEquals("due", item.display)
        assertEquals("17:00", item.dueTime)
        assertEquals(2, item.spanDays)
        assertEquals(20, parsed.day("2026-12-15")!!.overlaps.single().minutes)
        assertEquals("13:30", parsed.listEntries.single().timeblock!!.startTime)
        assertEquals(1, parsed.listOpenCount)
        // 错误版本或损坏内容返回 null（原生回退最后有效快照 / 显示加载态）
        assertEquals(null, WidgetSnapshotStore.parseV6Json("""{"version":1,"days":[]}"""))
        assertEquals(null, WidgetSnapshotStore.parseV6Json("not json"))
    }

    @Test
    fun normalizesListViewKeyFormatsDateOnlyAndDedupesMonthItems() {
        assertEquals("smart:myday", WidgetV6Model.normalizeListViewKey(null))
        assertEquals("smart:myday", WidgetV6Model.normalizeListViewKey("invalid"))
        assertEquals("smart:completed", WidgetV6Model.normalizeListViewKey("smart:completed"))
        assertEquals("list:work", WidgetV6Model.normalizeListViewKey("list:work"))

        assertEquals("12月15日", WidgetV6Date.formatDayDateOnly("2026-12-15", "zh-CN"))
        assertEquals("Dec 15", WidgetV6Date.formatDayDateOnly("2026-12-15", "en"))

        val tb = item("same", display = "timeblock").copy(taskId = "t1")
        val due = item("same_due", display = "due").copy(taskId = "t1")
        val other = item("other", display = "due").copy(taskId = "t2")
        val deduped = WidgetV6Model.monthDayItems(listOf(tb, due, other), "2026-12-15")
        assertEquals(listOf("same", "other"), deduped.map { it.key })

        val openEntry = V6ListEntry(
            taskId = "t1", occurrenceId = "t1", title = "Open", listId = "work",
            listName = "Work", color = "#2564cf", important = false,
            completed = false, overdue = false, status = "open",
            dueDate = null, dueTime = null, timeblock = null, stepsTotal = 0, stepsDone = 0,
        )
        val doneEntry = openEntry.copy(taskId = "t2", occurrenceId = "t2", title = "Done", completed = true, status = "completed")
        val myDayView = V6ListViewSnapshot(
            viewKey = "smart:myday", title = "我的一天", kind = "smart",
            missing = false, supportsCompletedToggle = true, canQuickAdd = true,
            events = listOf(item("ev1", kind = "event", display = "allDayEvent")),
            entries = listOf(openEntry, doneEntry),
        )
        val completedView = myDayView.copy(
            viewKey = "smart:completed", title = "已完成", canQuickAdd = false,
            entries = listOf(doneEntry),
        )
        assertEquals(listOf("t1"), WidgetV6Model.filterListViewEntries(myDayView, false).map { it.taskId })
        assertEquals(listOf("t1", "t2"), WidgetV6Model.filterListViewEntries(myDayView, true).map { it.taskId })
        assertEquals(listOf("t2"), WidgetV6Model.filterListViewEntries(completedView, false).map { it.taskId })
    }

    @Test
    fun showsSectionHeadersOnlyWhenBothEventsAndTodosExist() {
        assertFalse(WidgetV6Model.shouldShowSectionHeaders(0, 0))
        assertFalse(WidgetV6Model.shouldShowSectionHeaders(2, 0))
        assertFalse(WidgetV6Model.shouldShowSectionHeaders(0, 3))
        assertTrue(WidgetV6Model.shouldShowSectionHeaders(1, 1))
    }
}
