package com.macrohardtodo.app.widget

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.RadioGroup
import android.widget.SeekBar
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import com.macrohardtodo.app.R
import kotlin.math.roundToInt

/** 第六版小组件添加 / 配置页：类型、来源、显示项、主题、不透明度。 */
class TodoV6WidgetConfigActivity : Activity() {

    private var appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID
    private val themeValues = arrayOf("system", "light", "dark")
    private val sourceChecks = LinkedHashMap<String, CheckBox>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.WHITE
        window.navigationBarColor = Color.WHITE
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility =
                window.decorView.systemUiVisibility or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
        }
        setResult(RESULT_CANCELED)
        setContentView(R.layout.widget_v6_config)

        appWidgetId = intent?.extras?.getInt(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID,
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID
        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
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

        val typeGroup = findViewById<RadioGroup>(R.id.config_v6_type_group)
        val preview = findViewById<TextView>(R.id.config_v6_type_preview)
        val radioIds = mapOf(
            WidgetV6Type.DAY to R.id.config_v6_type_day,
            WidgetV6Type.WEEK to R.id.config_v6_type_week,
            WidgetV6Type.MONTH to R.id.config_v6_type_month,
            WidgetV6Type.LIST to R.id.config_v6_type_list,
        )
        val previewStrings = mapOf(
            WidgetV6Type.DAY to R.string.widget_v6_type_preview_day,
            WidgetV6Type.WEEK to R.string.widget_v6_type_preview_week,
            WidgetV6Type.MONTH to R.string.widget_v6_type_preview_month,
            WidgetV6Type.LIST to R.string.widget_v6_type_preview_list,
        )
        fun currentType(): WidgetV6Type =
            radioIds.entries.firstOrNull { typeGroup.checkedRadioButtonId == it.value }?.key
                ?: WidgetV6Type.DAY
        fun updatePreview() {
            preview.setText(previewStrings[currentType()] ?: R.string.widget_v6_type_preview_day)
        }

        val providerClass = AppWidgetManager.getInstance(this)
            .getAppWidgetInfo(appWidgetId)?.provider?.className
        val presetType = TodoV6WidgetProvider.presetTypeForProviderClass(providerClass)
        val initialType = if (existing) saved.type else (presetType ?: WidgetV6Type.DAY)
        typeGroup.check(radioIds[initialType] ?: R.id.config_v6_type_day)
        updatePreview()

        val sourcesSection = findViewById<LinearLayout>(R.id.config_v6_sources_section)
        val sourcesContainer = findViewById<LinearLayout>(R.id.config_v6_sources)
        val viewSection = findViewById<LinearLayout>(R.id.config_v6_view_section)
        val viewSpinner = findViewById<Spinner>(R.id.config_v6_view_spinner)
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
        viewSpinner.adapter = ArrayAdapter(
            this,
            android.R.layout.simple_spinner_item,
            viewOptions.map { it.label },
        ).also {
            it.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item)
        }
        val savedViewKey = WidgetV6Model.normalizeListViewKey(saved.viewKey)
        val initialViewIdx = viewOptions.indexOfFirst { it.viewKey == savedViewKey }.coerceAtLeast(0)
        viewSpinner.setSelection(initialViewIdx)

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
            sourceChecks[source.id] = check
            sourcesContainer.addView(check)
        }

        val showCompleted = findViewById<CheckBox>(R.id.config_v6_show_completed)
        val showBlocks = findViewById<CheckBox>(R.id.config_v6_show_blocks)
        val opacityValue = findViewById<TextView>(R.id.config_v6_opacity_label)
        val opacityBar = findViewById<SeekBar>(R.id.config_v6_opacity)
        showCompleted.isChecked = saved.includeCompleted
        showBlocks.isChecked = saved.includeTimeblocks
        val initialOpacity = (saved.opacity * 100f).roundToInt().coerceIn(50, 100)
        opacityBar.progress = initialOpacity - 50
        fun updateOpacityLabel() {
            opacityValue.text =
                "${getString(R.string.widget_v6_config_opacity)} ${opacityBar.progress + 50}%"
        }
        updateOpacityLabel()
        opacityBar.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                updateOpacityLabel()
            }
            override fun onStartTrackingTouch(seekBar: SeekBar?) {}
            override fun onStopTrackingTouch(seekBar: SeekBar?) {}
        })

        fun updateModeSections() {
            val isList = currentType() == WidgetV6Type.LIST
            sourcesSection.visibility = if (isList) View.GONE else View.VISIBLE
            viewSection.visibility = if (isList) View.VISIBLE else View.GONE
            showBlocks.visibility = if (isList) View.GONE else View.VISIBLE
        }
        typeGroup.setOnCheckedChangeListener { _, _ ->
            updatePreview()
            updateModeSections()
        }
        updateModeSections()

        val themeSpinner = findViewById<Spinner>(R.id.config_v6_theme_spinner)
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

        findViewById<Button>(R.id.config_v6_cancel).setOnClickListener { finish() }
        findViewById<Button>(R.id.config_v6_save).setOnClickListener {
            val type = currentType()
            val checked = sourceChecks.filterValues { it.isChecked }.keys.toList()
            if (type != WidgetV6Type.LIST && checked.isEmpty()) {
                Toast.makeText(
                    this,
                    R.string.widget_v6_config_sources_required,
                    Toast.LENGTH_SHORT,
                ).show()
                return@setOnClickListener
            }
            val allChecked = checked.size == sources.size
            val selectedViewKey = viewOptions.getOrNull(viewSpinner.selectedItemPosition)?.viewKey
                ?: WidgetV6Model.DEFAULT_LIST_VIEW_KEY
            val theme = themeValues.getOrElse(themeSpinner.selectedItemPosition) { "system" }
            val config = WidgetV6Config(
                widgetId = appWidgetId,
                type = type,
                autoToday = if (existing) saved.autoToday else true,
                dateISO = if (existing) saved.dateISO else WidgetV6Date.todayISO(),
                sourceIds = if (type == WidgetV6Type.LIST || allChecked) null else checked.toSet(),
                viewKey = selectedViewKey,
                includeCompleted = showCompleted.isChecked,
                includeTimeblocks = showBlocks.isChecked,
                themeMode = theme,
                opacity = (opacityBar.progress + 50) / 100f,
            )
            WidgetPrefs.saveV6Config(this, config)
            TodoV6WidgetProvider.refresh(this)
            setResult(
                RESULT_OK,
                Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId),
            )
            finish()
        }
    }
}
