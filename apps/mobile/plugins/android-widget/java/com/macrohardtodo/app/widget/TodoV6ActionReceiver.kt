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
 * 小组件勾选完成 / 恢复：把操作排队到应用私有文件并拉起应用已有写入路径处理。
 * 同一任务保留最后一次期望状态，避免重复点击导致重复执行。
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
                    runCatching {
                        val open = Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse("macrohardtodo://task/${Uri.encode(taskId)}"),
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
            Log.e(TAG, "Failed to enqueue widget action", it)
        }
        runCatching {
            val launch = Intent(
                Intent.ACTION_VIEW,
                Uri.parse("macrohardtodo://widget-action?widgetId=$widgetId"),
                context,
                MainActivity::class.java,
            ).addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP,
            )
            context.startActivity(launch)
        }.onFailure {
            Log.e(TAG, "Failed to launch app for widget action", it)
        }
    }

    companion object {
        private const val TAG = "TodoWidgetAction"
        private const val PENDING_RELATIVE_PATH = "macrohard-todo/widget-pending-actions.json"

        fun pendingFile(context: Context): File =
            File(context.filesDir, PENDING_RELATIVE_PATH)

        fun enqueueAction(
            context: Context,
            taskId: String,
            completed: Boolean,
            widgetId: Int,
        ) {
            val file = pendingFile(context)
            file.parentFile?.mkdirs()
            val existing = ArrayList<JSONObject>()
            if (file.exists()) {
                runCatching {
                    val array = JSONArray(file.readText(Charsets.UTF_8))
                    for (i in 0 until array.length()) {
                        val obj = array.optJSONObject(i)
                        if (obj != null && obj.optString("taskId") != taskId) {
                            existing.add(obj)
                        }
                    }
                }.onFailure {
                    Log.w(TAG, "Ignoring corrupt pending action file", it)
                }
            }
            val entry = JSONObject()
                .put("id", UUID.randomUUID().toString())
                .put("type", if (completed) "complete" else "restore")
                .put("taskId", taskId)
                .put("completed", completed)
                .put("widgetId", widgetId)
                .put("createdAt", System.currentTimeMillis())
            existing.add(entry)
            val output = JSONArray()
            existing.forEach { output.put(it) }
            file.writeText(output.toString(), Charsets.UTF_8)
        }
    }
}
