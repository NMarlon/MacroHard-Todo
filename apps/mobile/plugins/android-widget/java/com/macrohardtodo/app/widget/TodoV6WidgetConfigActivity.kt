package com.macrohardtodo.app.widget

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.SeekBar
import android.widget.Spinner
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import com.macrohardtodo.app.R
import kotlin.math.roundToInt

/** 第六版小组件底部弹窗设置页：无标题栏，每项改动实时保存并刷新桌面小组件。 */
class TodoV6WidgetConfigActivity : Activity() {

    private var appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID
    private val themeValues = arrayOf("system", "light", "dark")
    private val sourceChecks = LinkedHashMap<String, CheckBox>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.widget_v6_config)

        appWidgetId = intent?.extras?.getInt(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID,
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID
        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            setResult(RESULT_CANCELED)
            finish()
            return
        }

        val existing = WidgetPrefs.isV6Configured(this, appWidgetId)
        val saved = WidgetPrefs.readV6Config(this, appWidgetId)
        val snapshot = WidgetSnapshotStore.readV6(this)
        val sources = snapshot?.sources?.takeIf { it.isNotEmpty() }
            ?: listOf(
                V6Source(
                    "list_default",
                    getString(R.string.widget_default_list),
                    "#2564cf",
                    "#6ea8fe",
                )
            )

        val providerClass = AppWidgetManager.getInstance(this)
            .getAppWidgetInfo(appWidgetId)?.provider?.className
        val presetType = TodoV6WidgetProvider.presetTypeForProviderClass(providerClass)
        val widgetType = presetType ?: if (existing) saved.type else WidgetV6Type.DAY
        val isList = widgetType == WidgetV6Type.LIST

        findViewById<View>(R.id.config_v6_backdrop).setOnClickListener { finish() }

        val opacityValue = findViewById<TextView>(R.id.config_v6_opacity_value)
        val opacityBar = findViewById<SeekBar>(R.id.config_v6_opacity)
        val themeSpinner = findViewById<Spinner>(R.id.config_v6_theme_spinner)
        val viewSection = findViewById<View>(R.id.config_v6_view_section)
        val viewSpinner = findViewById<Spinner>(R.id.config_v6_view_spinner)
        val sourcesSection = findViewById<View>(R.id.config_v6_sources_section)
        val sourcesContainer = findViewById<LinearLayout>(R.id.config_v6_sources)
        val blocksRow = findViewById<View>(R.id.config_v6_blocks_row)
        val showCompleted = findViewById<Switch>(R.id.config_v6_show_completed)
        val showBlocks = findViewById<Switch>(R.id.config_v6_show_blocks)

        val viewOptions: List<V6ListViewOption> = snapshot?.listViewOptions?.takeIf { it.isNotEmpty() }
            ?: (
                listOf(
                    V6ListViewOption("smart:myday", getString(R.string.widget_v6_view_myday), "smart", null, null),
                    V6ListViewOption("smart:tomorrow", getString(R.string.widget_v6_view_tomorrow), "smart", null, null),
                    V6ListViewOption("smart:important", getString(R.string.widget_v6_view_important), "smart", null, null),
                    V6ListViewOption("smart:planned", getString(R.string.widget_v6_view_planned), "smart", null, null),
                    V6ListViewOption("smart:all", getString(R.string.widget_v6_view_all), "smart", null, null),
                    V6ListViewOption("smart:completed", getString(R.string.widget_v6_view_completed), "smart", null, null),
                ) + sources.map {
                    V6ListViewOption("list:${it.id}", it.name, "list", it.colorLight, it.colorDark)
                }
            )

        var ready = false
        fun persistAndRefresh() {
            if (!ready) return
            val checked = sourceChecks.filterValues { it.isChecked }.keys.toList()
            val allChecked = checked.size == sources.size
            val selectedViewKey = viewOptions.getOrNull(viewSpinner.selectedItemPosition)?.viewKey
                ?: WidgetV6Model.DEFAULT_LIST_VIEW_KEY
            val theme = themeValues.getOrElse(themeSpinner.selectedItemPosition) { "system" }
            val config = WidgetV6Config(
                widgetId = appWidgetId,
                type = widgetType,
                autoToday = if (existing) saved.autoToday else true,
                dateISO = if (existing) saved.dateISO else WidgetV6Date.todayISO(),
                sourceIds = if (isList || allChecked || checked.isEmpty()) null else checked.toSet(),
                viewKey = selectedViewKey,
                includeCompleted = showCompleted.isChecked,
                includeTimeblocks = showBlocks.isChecked,
                themeMode = theme,
                opacity = opacityBar.progress / 100f,
            )
            WidgetPrefs.saveV6Config(this, config)
            TodoV6WidgetProvider.refresh(this)
            setResult(
                RESULT_OK,
                Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId),
            )
        }

        // 不透明度（0% - 100%，实时生效）
        val initialOpacity = (saved.opacity * 100f).roundToInt().coerceIn(0, 100)
        opacityBar.progress = initialOpacity
        opacityValue.text = "$initialOpacity%"
        opacityBar.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                opacityValue.text = "$progress%"
                if (fromUser) persistAndRefresh()
            }
            override fun onStartTrackingTouch(seekBar: SeekBar?) {}
            override fun onStopTrackingTouch(seekBar: SeekBar?) {}
        })

        // 主题
        themeSpinner.adapter = ArrayAdapter(
            this,
            android.R.layout.simple_spinner_item,
            listOf(
                getString(R.string.widget_theme_system),
                getString(R.string.widget_theme_light),
                getString(R.string.widget_theme_dark),
            ),
        ).also {
            it.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item)
        }
        themeSpinner.setSelection(themeValues.indexOf(saved.themeMode).coerceAtLeast(0))
        themeSpinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                persistAndRefresh()
            }
            override fun onNothingSelected(parent: AdapterView<*>?) {}
        }

        // 清单视图单选
        viewSpinner.adapter = ArrayAdapter(
            this,
            android.R.layout.simple_spinner_item,
            viewOptions.map { it.label },
        ).also {
            it.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item)
        }
        val savedViewKey = WidgetV6Model.normalizeListViewKey(saved.viewKey)
        viewSpinner.setSelection(viewOptions.indexOfFirst { it.viewKey == savedViewKey }.coerceAtLeast(0))
        viewSpinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                persistAndRefresh()
            }
            override fun onNothingSelected(parent: AdapterView<*>?) {}
        }

        // 来源多选（至少保留 1 项）
        val savedSources = if (existing) saved.sourceIds else null
        sources.forEach { source ->
            val check = CheckBox(this)
            check.text = source.name
            check.textSize = 14f
            check.isChecked = savedSources == null || savedSources.contains(source.id)
            check.layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            )
            check.setOnCheckedChangeListener { buttonView, isChecked ->
                if (!ready) return@setOnCheckedChangeListener
                if (!isChecked && sourceChecks.values.none { it.isChecked }) {
                    buttonView.isChecked = true
                    Toast.makeText(
                        this,
                        R.string.widget_v6_config_sources_required,
                        Toast.LENGTH_SHORT,
                    ).show()
                    return@setOnCheckedChangeListener
                }
                persistAndRefresh()
            }
            sourceChecks[source.id] = check
            sourcesContainer.addView(check)
        }

        viewSection.visibility = if (isList) View.VISIBLE else View.GONE
        sourcesSection.visibility = if (isList) View.GONE else View.VISIBLE
        blocksRow.visibility = if (isList) View.GONE else View.VISIBLE

        showCompleted.isChecked = saved.includeCompleted
        showBlocks.isChecked = saved.includeTimeblocks
        showCompleted.setOnCheckedChangeListener { _, _ -> persistAndRefresh() }
        showBlocks.setOnCheckedChangeListener { _, _ -> persistAndRefresh() }

        ready = true
        // 首次添加小组件时立即写入默认配置并标记 RESULT_OK，点遮罩或返回键即可生效
        persistAndRefresh()
    }
}
