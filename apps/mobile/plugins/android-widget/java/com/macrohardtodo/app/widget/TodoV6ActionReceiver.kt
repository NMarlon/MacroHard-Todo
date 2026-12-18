package com.macrohardtodo.app.widget

import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import com.macrohardtodo.app.MainActivity
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

/**
 * 小组件交互广播接收器：
 * - 导航（翻页/今天/选日）直接刷新对应小组件；
 * - 勾选完成 / 恢复：排队到应用私有文件 + 乐观更新快照 + 即时刷新小组件，不拉起主应用；
 * - 点击行内容：打开主应用对应任务详情（若是尚未落盘的临时快速添加任务，先经 widget-action 消费队列再跳转）。
 */
class TodoV6ActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            TodoV6WidgetProvider.ACTION_NAV,
            TodoV6WidgetProvider.ACTION_TODAY,
            TodoV6WidgetProvider.ACTION_SELECT_DAY -> {
                TodoV6WidgetProvider.handleNavigationAction(context, intent)
                return
            }
            TodoV6WidgetProvider.ACTION_ROW_CLICK -> {
                val rowAction = intent.getStringExtra(TodoV6WidgetProvider.EXTRA_ROW_ACTION)
                val taskId = intent.getStringExtra(TodoV6WidgetProvider.EXTRA_TASK_ID) ?: return
                if (rowAction == TodoV6WidgetProvider.ROW_ACTION_OPEN) {
                    val targetUri = if (taskId.startsWith(TEMP_TASK_ID_PREFIX)) {
                        Uri.parse("macrohardtodo://widget-action?taskId=${Uri.encode(taskId)}")
                    } else {
                        Uri.parse("macrohardtodo://task/${Uri.encode(taskId)}")
                    }
                    runCatching {
                        val open = Intent(
                            Intent.ACTION_VIEW,
                            targetUri,
                            context,
                            MainActivity::class.java,
                        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                        context.startActivity(open)
                    }.onFailure {
                        Log.e(TAG, "Failed to open task from widget list", it)
                    }
                    return
                }
                if (rowAction != TodoV6WidgetProvider.ROW_ACTION_TOGGLE) return
            }
            TodoV6WidgetProvider.ACTION_TOGGLE -> {}
            else -> return
        }
        val taskId = intent.getStringExtra(TodoV6WidgetProvider.EXTRA_TASK_ID) ?: return
        val completed = intent.getBooleanExtra(TodoV6WidgetProvider.EXTRA_COMPLETED, false)
        val widgetId = intent.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID,
        )
        runCatching {
            enqueueAction(context, taskId, completed, widgetId)
        }.onFailure {
            Log.e(TAG, "Failed to enqueue widget toggle action", it)
        }
        WidgetSnapshotStore.applyOptimisticToggle(context, taskId, completed)
        TodoV6WidgetProvider.refresh(context)
    }

    companion object {
        private const val TAG = "TodoWidgetAction"
        private const val PENDING_RELATIVE_PATH = "macrohard-todo/widget-pending-actions.json"
        const val TEMP_TASK_ID_PREFIX = "widget_tmp_"
        private val queueLock = Any()

        fun pendingFile(context: Context): File =
            File(context.filesDir, PENDING_RELATIVE_PATH)

        private fun readQueueLocked(file: File): MutableList<JSONObject> {
            val existing = ArrayList<JSONObject>()
            if (!file.exists()) return existing
            runCatching {
                val array = JSONArray(file.readText(Charsets.UTF_8))
                for (i in 0 until array.length()) {
                    array.optJSONObject(i)?.let { existing.add(it) }
                }
            }.onFailure {
                Log.w(TAG, "Ignoring corrupt pending action file", it)
            }
            return existing
        }

        private fun writeQueueLocked(file: File, items: List<JSONObject>) {
            file.parentFile?.mkdirs()
            val output = JSONArray()
            items.forEach { output.put(it) }
            val tmp = File(file.parentFile, "widget-pending-actions.json.tmp")
            tmp.writeText(output.toString(), Charsets.UTF_8)
            if (!tmp.renameTo(file)) {
                file.writeText(output.toString(), Charsets.UTF_8)
                tmp.delete()
            }
        }

        fun enqueueAction(
            context: Context,
            taskId: String,
            completed: Boolean,
            widgetId: Int,
        ) = synchronized(queueLock) {
            val file = pendingFile(context)
            // 仅去重同一任务的旧 complete/restore，保留可能先入队的 add 动作
            val existing = readQueueLocked(file).filterNot { obj ->
                val type = obj.optString("type")
                obj.optString("taskId") == taskId && (type == "complete" || type == "restore")
            }.toMutableList()
            val entry = JSONObject()
                .put("id", UUID.randomUUID().toString())
                .put("type", if (completed) "complete" else "restore")
                .put("taskId", taskId)
                .put("completed", completed)
                .put("widgetId", widgetId)
                .put("createdAt", System.currentTimeMillis())
            existing.add(entry)
            writeQueueLocked(file, existing)
        }

        fun enqueueAdd(
            context: Context,
            taskId: String,
            title: String,
            listId: String,
            dueDate: String?,
            myDay: String?,
            important: Boolean,
            widgetId: Int,
            kind: String = "todo",
            startDate: String? = null,
            startTime: String? = null,
            dueTime: String? = null,
            isAllDay: Boolean? = null,
        ) = synchronized(queueLock) {
            val file = pendingFile(context)
            val existing = readQueueLocked(file)
            val entry = JSONObject()
                .put("id", UUID.randomUUID().toString())
                .put("type", "add")
                .put("kind", kind)
                .put("taskId", taskId)
                .put("title", title)
                .put("listId", listId)
                .put("important", important)
                .put("widgetId", widgetId)
                .put("createdAt", System.currentTimeMillis())
                .apply {
                    if (!startDate.isNullOrBlank()) put("startDate", startDate)
                    if (!startTime.isNullOrBlank()) put("startTime", startTime)
                    if (!dueDate.isNullOrBlank()) put("dueDate", dueDate)
                    if (!dueTime.isNullOrBlank()) put("dueTime", dueTime)
                    if (isAllDay != null) put("isAllDay", isAllDay)
                    if (!myDay.isNullOrBlank()) put("myDay", myDay)
                }
            existing.add(entry)
            writeQueueLocked(file, existing)
        }
    }
}
