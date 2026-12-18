package com.macrohardtodo.app.widget

import android.content.Context
import android.content.res.Configuration
import com.macrohardtodo.app.R
import org.json.JSONArray

/** 每个小组件实例的独立配置（按 appWidgetId 存储）。 */
object WidgetPrefs {
    private const val PREFS = "todo_widget_prefs"

    fun theme(context: Context, widgetId: Int): String =
        prefs(context).getString("${widgetId}_theme", "system") ?: "system"

    fun listId(context: Context, widgetId: Int): String =
        prefs(context).getString("${widgetId}_listId", "") ?: ""

    fun showMeta(context: Context, widgetId: Int): Boolean =
        prefs(context).getBoolean("${widgetId}_showMeta", true)

    fun save(
        context: Context,
        widgetId: Int,
        theme: String,
        listId: String,
        showMeta: Boolean,
    ) {
        prefs(context).edit()
            .putString("${widgetId}_theme", theme)
            .putString("${widgetId}_listId", listId)
            .putBoolean("${widgetId}_showMeta", showMeta)
            .apply()
    }

    fun delete(context: Context, widgetId: Int) {
        prefs(context).edit()
            .remove("${widgetId}_theme")
            .remove("${widgetId}_listId")
            .remove("${widgetId}_showMeta")
            .remove("${widgetId}_v6_type")
            .remove("${widgetId}_v6_auto_today")
            .remove("${widgetId}_v6_date_iso")
            .remove("${widgetId}_v6_source_ids")
            .remove("${widgetId}_v6_view_key")
            .remove("${widgetId}_v6_show_completed")
            .remove("${widgetId}_v6_show_blocks")
            .remove("${widgetId}_v6_opacity")
            .apply()
    }

    // ---- 第六版小组件实例配置（与旧版键隔离，旧实例偏好保持不变） ----

    fun isV6Configured(context: Context, widgetId: Int): Boolean =
        prefs(context).contains("${widgetId}_v6_type")

    fun readV6Config(context: Context, widgetId: Int): WidgetV6Config {
        val p = prefs(context)
        val rawSources = p.getString("${widgetId}_v6_source_ids", null)
        val sourceIds: Set<String>? = if (rawSources == null) {
            null
        } else {
            runCatching {
                val arr = JSONArray(rawSources)
                val set = LinkedHashSet<String>()
                for (i in 0 until arr.length()) {
                    val id = arr.optString(i)
                    if (id.isNotBlank()) set.add(id)
                }
                set
            }.getOrDefault(emptySet())
        }
        return WidgetV6Config(
            widgetId = widgetId,
            type = WidgetV6Type.parse(p.getString("${widgetId}_v6_type", null)),
            autoToday = p.getBoolean("${widgetId}_v6_auto_today", true),
            dateISO = p.getString("${widgetId}_v6_date_iso", null),
            sourceIds = sourceIds,
            viewKey = WidgetV6Model.normalizeListViewKey(
                p.getString("${widgetId}_v6_view_key", null),
            ),
            includeCompleted = p.getBoolean("${widgetId}_v6_show_completed", false),
            includeTimeblocks = p.getBoolean("${widgetId}_v6_show_blocks", true),
            themeMode = theme(context, widgetId),
            opacity = p.getFloat("${widgetId}_v6_opacity", 0.78f),
        )
    }

    fun saveV6Config(context: Context, config: WidgetV6Config) {
        val editor = prefs(context).edit()
            .putString("${config.widgetId}_v6_type", config.type.key)
            .putString(
                "${config.widgetId}_v6_view_key",
                WidgetV6Model.normalizeListViewKey(config.viewKey),
            )
            .putBoolean("${config.widgetId}_v6_auto_today", config.autoToday)
            .putBoolean("${config.widgetId}_v6_show_completed", config.includeCompleted)
            .putBoolean("${config.widgetId}_v6_show_blocks", config.includeTimeblocks)
            .putFloat("${config.widgetId}_v6_opacity", config.opacity.coerceIn(0f, 1f))
            .putString("${config.widgetId}_theme", config.themeMode)
        if (config.dateISO.isNullOrBlank()) {
            editor.remove("${config.widgetId}_v6_date_iso")
        } else {
            editor.putString("${config.widgetId}_v6_date_iso", config.dateISO)
        }
        if (config.sourceIds == null) {
            editor.remove("${config.widgetId}_v6_source_ids")
        } else {
            editor.putString(
                "${config.widgetId}_v6_source_ids",
                JSONArray(config.sourceIds.toList()).toString(),
            )
        }
        editor.apply()
    }

    fun saveV6Date(
        context: Context,
        widgetId: Int,
        dateISO: String,
        autoToday: Boolean,
    ) {
        prefs(context).edit()
            .putBoolean("${widgetId}_v6_auto_today", autoToday)
            .putString("${widgetId}_v6_date_iso", dateISO)
            .apply()
    }

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}

data class WidgetPalette(
    val bgDrawable: Int,
    val headerBgDrawable: Int,
    val bodyBgDrawable: Int,
    val rowBgDrawable: Int,
    val dividerColor: Int,
    val text: Int,
    val secondary: Int,
    val danger: Int,
    val accent: Int,
)

/** 解析组件最终主题并给出调色板；`system` 跟随系统深色模式。 */
fun resolveWidgetPalette(context: Context, widgetId: Int): WidgetPalette {
    val theme = WidgetPrefs.theme(context, widgetId)
    val dark = when (theme) {
        "light" -> false
        "dark" -> true
        else -> (context.resources.configuration.uiMode and
            Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    }
    return if (dark) {
        WidgetPalette(
            bgDrawable = R.drawable.widget_bg_dark,
            headerBgDrawable = R.drawable.widget_v6_header_bg_dark,
            bodyBgDrawable = R.drawable.widget_v6_body_bg_dark,
            rowBgDrawable = R.drawable.widget_row_bg_dark,
            dividerColor = 0x24FFFFFF,
            text = context.getColor(R.color.widget_text_dark),
            secondary = context.getColor(R.color.widget_text_secondary_dark),
            danger = context.getColor(R.color.widget_danger_dark),
            accent = context.getColor(R.color.widget_accent_dark),
        )
    } else {
        WidgetPalette(
            bgDrawable = R.drawable.widget_bg_light,
            headerBgDrawable = R.drawable.widget_v6_header_bg_light,
            bodyBgDrawable = R.drawable.widget_v6_body_bg_light,
            rowBgDrawable = R.drawable.widget_row_bg_light,
            dividerColor = 0x18000000,
            text = context.getColor(R.color.widget_text_light),
            secondary = context.getColor(R.color.widget_text_secondary_light),
            danger = context.getColor(R.color.widget_danger_light),
            accent = context.getColor(R.color.widget_accent_light),
        )
    }
}
