package com.macrohardtodo.app.widget

import android.app.Activity
import android.app.AlertDialog
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.appwidget.AppWidgetManager
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import com.macrohardtodo.app.R
import java.util.Calendar
import java.util.Locale
import java.util.UUID

/**
 * 桌面小组件悬浮快速添加底部弹窗（支持「待办」与「日程」切换）：
 * 复用透明 BottomSheet 主题，点按小组件 `+` 直接在主屏上方弹出，不跳转完整主应用。
 * 提交后将动作写入 `widget-pending-actions.json` 并乐观更新快照、即时刷新桌面小组件。
 */
class TodoV6QuickAddActivity : Activity() {

    private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID
    private var isEvent = false
    private var selectedListId = "list_default"
    private var selectedDueDate: String? = null
    private var selectedStartTime: String? = null
    private var selectedEndTime: String? = null
    private var inMyDay = false
    private var important = false
    private var sources: List<V6Source> = emptyList()
    private var locale = "zh-CN"
    private var submitted = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setSoftInputMode(
            WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE or
                WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE,
        )
        setContentView(R.layout.widget_v6_quick_add)

        widgetId = intent.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID,
        )
        val viewKey = intent.getStringExtra(EXTRA_VIEW_KEY)
        val initialListId = intent.getStringExtra(EXTRA_LIST_ID)
        val initialDue = intent.getStringExtra(EXTRA_DUE_DATE)
            ?.takeIf { WidgetV6Date.isValidISO(it) }

        val snapshot = WidgetSnapshotStore.readV6(this)
        locale = snapshot?.locale?.takeIf { it.isNotBlank() }
            ?: if (Locale.getDefault().language == "zh") "zh-CN" else "en"
        sources = snapshot?.sources?.takeIf { it.isNotEmpty() }
            ?: listOf(
                V6Source(
                    "list_default",
                    getString(R.string.widget_default_list),
                    "#2564cf",
                    "#6ea8fe",
                ),
            )

        val today = WidgetV6Date.todayISO()
        val tomorrow = WidgetV6Date.addDays(today, 1)

        val resolvedFromView = viewKey?.takeIf { it.startsWith("list:") }?.removePrefix("list:")
        val candidateListId = resolvedFromView ?: initialListId ?: "list_default"
        selectedListId = sources.firstOrNull { it.id == candidateListId }?.id
            ?: sources.firstOrNull { it.id == "list_default" }?.id
            ?: sources.first().id

        when (viewKey) {
            "smart:myday" -> inMyDay = true
            "smart:tomorrow" -> selectedDueDate = tomorrow
            "smart:important" -> important = true
            "smart:planned" -> selectedDueDate = initialDue ?: today
            else -> selectedDueDate = initialDue
        }

        val backdrop = findViewById<View>(R.id.quick_add_backdrop)
        val sheet = findViewById<View>(R.id.quick_add_sheet)
        val tabTodo = findViewById<TextView>(R.id.quick_add_tab_todo)
        val tabEvent = findViewById<TextView>(R.id.quick_add_tab_event)
        val circle = findViewById<ImageView>(R.id.quick_add_circle)
        val input = findViewById<EditText>(R.id.quick_add_input)
        val send = findViewById<ImageView>(R.id.quick_add_send)

        val chipMyDay = findViewById<LinearLayout>(R.id.quick_add_chip_myday)
        val chipMyDayIcon = findViewById<ImageView>(R.id.quick_add_chip_myday_icon)
        val chipMyDayText = findViewById<TextView>(R.id.quick_add_chip_myday_text)

        val chipDue = findViewById<LinearLayout>(R.id.quick_add_chip_due)
        val chipDueIcon = findViewById<ImageView>(R.id.quick_add_chip_due_icon)
        val chipDueText = findViewById<TextView>(R.id.quick_add_chip_due_text)

        val chipTime = findViewById<LinearLayout>(R.id.quick_add_chip_time)
        val chipTimeIcon = findViewById<ImageView>(R.id.quick_add_chip_time_icon)
        val chipTimeText = findViewById<TextView>(R.id.quick_add_chip_time_text)

        val chipImportant = findViewById<LinearLayout>(R.id.quick_add_chip_important)
        val chipImportantIcon = findViewById<ImageView>(R.id.quick_add_chip_important_icon)
        val chipImportantText = findViewById<TextView>(R.id.quick_add_chip_important_text)

        val chipList = findViewById<LinearLayout>(R.id.quick_add_chip_list)
        val chipListIcon = findViewById<ImageView>(R.id.quick_add_chip_list_icon)
        val chipListText = findViewById<TextView>(R.id.quick_add_chip_list_text)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val baseBottom = sheet.paddingBottom
            backdrop.setOnApplyWindowInsetsListener { _, insets ->
                val bottomInset = insets.getInsets(
                    WindowInsets.Type.ime() or WindowInsets.Type.navigationBars(),
                ).bottom
                sheet.setPadding(
                    sheet.paddingLeft,
                    sheet.paddingTop,
                    sheet.paddingRight,
                    baseBottom + bottomInset,
                )
                insets
            }
        }

        val activeTabText = Color.parseColor("#1B1F24")
        val inactiveTabText = Color.parseColor("#5F6368")
        val activeTextColor = Color.WHITE
        val inactiveTextColor = Color.parseColor("#3C4043")
        val inactiveIconColor = Color.parseColor("#5F6368")
        val accentColor = Color.parseColor("#2564CF")

        fun styleTab(tab: TextView, active: Boolean) {
            tab.setBackgroundResource(if (active) R.drawable.widget_seg_active_bg else 0)
            tab.setTextColor(if (active) activeTabText else inactiveTabText)
            tab.setTypeface(null, if (active) Typeface.BOLD else Typeface.NORMAL)
        }

        fun styleChip(container: View, icon: ImageView, text: TextView, active: Boolean) {
            container.setBackgroundResource(
                if (active) R.drawable.widget_chip_selected_bg else R.drawable.widget_chip_bg,
            )
            text.setTextColor(if (active) activeTextColor else inactiveTextColor)
            icon.setColorFilter(if (active) activeTextColor else inactiveIconColor)
        }

        fun refreshUi() {
            styleTab(tabTodo, !isEvent)
            styleTab(tabEvent, isEvent)

            val currentSource = sources.firstOrNull { it.id == selectedListId }
            val sourceColor = runCatching { Color.parseColor(currentSource?.colorLight) }
                .getOrDefault(accentColor)

            circle.setImageResource(
                if (isEvent) R.drawable.ic_widget_calendar else R.drawable.ic_widget_check_unchecked,
            )
            circle.setColorFilter(
                if (isEvent || input.text?.isNotBlank() == true) sourceColor
                else Color.parseColor("#9AA0A6"),
            )
            input.setHint(
                if (isEvent) R.string.widget_add_event_title else R.string.widget_add_title,
            )

            chipMyDay.visibility = if (isEvent) View.GONE else View.VISIBLE
            chipImportant.visibility = if (isEvent) View.GONE else View.VISIBLE
            chipTime.visibility = if (isEvent) View.VISIBLE else View.GONE

            styleChip(chipMyDay, chipMyDayIcon, chipMyDayText, inMyDay)

            val effectiveDue = if (isEvent) (selectedDueDate ?: today) else selectedDueDate
            val dueLabel = when (effectiveDue) {
                null -> getString(R.string.widget_quick_add_due)
                today -> getString(R.string.widget_v6_today)
                tomorrow -> getString(R.string.widget_v6_view_tomorrow)
                else -> WidgetV6Date.formatDayDateOnly(effectiveDue, locale)
            }
            chipDueText.text = dueLabel
            styleChip(chipDue, chipDueIcon, chipDueText, effectiveDue != null)

            if (isEvent) {
                val hasTime = selectedStartTime != null && selectedEndTime != null
                chipTimeText.text = if (hasTime) {
                    "$selectedStartTime–$selectedEndTime"
                } else {
                    getString(R.string.widget_v6_all_day)
                }
                styleChip(chipTime, chipTimeIcon, chipTimeText, hasTime)
            }

            styleChip(chipImportant, chipImportantIcon, chipImportantText, important)

            chipListText.text = currentSource?.name ?: getString(R.string.widget_default_list)
            styleChip(chipList, chipListIcon, chipListText, false)
        }

        fun updateSendState() {
            val enabled = !input.text.isNullOrBlank()
            send.isEnabled = enabled
            send.setBackgroundResource(
                if (enabled) R.drawable.widget_quick_add_send_bg
                else R.drawable.widget_quick_add_send_disabled_bg,
            )
            refreshUi()
        }

        fun hideKeyboard() {
            val imm = getSystemService(INPUT_METHOD_SERVICE) as? InputMethodManager
            imm?.hideSoftInputFromWindow(input.windowToken, 0)
        }

        fun openDatePicker() {
            val baseIso = selectedDueDate ?: WidgetV6Date.todayISO()
            val parts = baseIso.split("-")
            val cal = Calendar.getInstance()
            val year = parts.getOrNull(0)?.toIntOrNull() ?: cal.get(Calendar.YEAR)
            val month0 = (parts.getOrNull(1)?.toIntOrNull() ?: (cal.get(Calendar.MONTH) + 1)) - 1
            val day = parts.getOrNull(2)?.toIntOrNull() ?: cal.get(Calendar.DAY_OF_MONTH)
            DatePickerDialog(this, { _, y, m0, d ->
                selectedDueDate = String.format(Locale.US, "%04d-%02d-%02d", y, m0 + 1, d)
                refreshUi()
            }, year, month0, day).show()
        }

        fun openTimePicker() {
            val cal = Calendar.getInstance()
            val defaultHour = selectedStartTime?.substringBefore(":")?.toIntOrNull()
                ?: ((cal.get(Calendar.HOUR_OF_DAY) + 1) % 24)
            val defaultMinute = selectedStartTime?.substringAfter(":")?.toIntOrNull() ?: 0
            TimePickerDialog(this, { _, hour, minute ->
                selectedStartTime = String.format(Locale.US, "%02d:%02d", hour, minute)
                val endTotal = (hour * 60 + minute + 60).coerceAtMost(23 * 60 + 59)
                selectedEndTime = String.format(Locale.US, "%02d:%02d", endTotal / 60, endTotal % 60)
                refreshUi()
            }, defaultHour, defaultMinute, true).show()
        }

        fun submit() {
            if (submitted) return
            val title = input.text?.toString()?.trim().orEmpty()
            if (title.isEmpty()) return
            submitted = true
            val taskId = "${TodoV6ActionReceiver.TEMP_TASK_ID_PREFIX}${UUID.randomUUID()}"
            val kind = if (isEvent) "event" else "todo"
            val curToday = WidgetV6Date.todayISO()
            val eventDate = if (isEvent) (selectedDueDate ?: curToday) else null
            val dueDate = if (isEvent) eventDate else selectedDueDate
            val isAllDay = isEvent && (selectedStartTime == null || selectedEndTime == null)
            val startTime = if (isEvent && !isAllDay) selectedStartTime else null
            val dueTime = if (isEvent && !isAllDay) selectedEndTime else null
            val myDayValue = if (!isEvent && inMyDay) curToday else null
            val isImportant = !isEvent && important

            TodoV6ActionReceiver.enqueueAdd(
                context = this,
                taskId = taskId,
                title = title,
                listId = selectedListId,
                dueDate = dueDate,
                myDay = myDayValue,
                important = isImportant,
                widgetId = widgetId,
                kind = kind,
                startDate = eventDate,
                startTime = startTime,
                dueTime = dueTime,
                isAllDay = if (isEvent) isAllDay else null,
            )
            WidgetSnapshotStore.applyOptimisticAdd(
                context = this,
                taskId = taskId,
                title = title,
                listId = selectedListId,
                dueDate = dueDate,
                myDay = myDayValue,
                important = isImportant,
                defaultListName = getString(R.string.widget_default_list),
                kind = kind,
                startDate = eventDate,
                startTime = startTime,
                endTime = dueTime,
                isAllDay = if (isEvent) isAllDay else true,
            )
            TodoV6WidgetProvider.refresh(this)
            hideKeyboard()
            finish()
        }

        backdrop.setOnClickListener {
            hideKeyboard()
            finish()
        }

        tabTodo.setOnClickListener {
            if (!isEvent) return@setOnClickListener
            isEvent = false
            refreshUi()
        }

        tabEvent.setOnClickListener {
            if (isEvent) return@setOnClickListener
            isEvent = true
            if (selectedDueDate == null) {
                selectedDueDate = WidgetV6Date.todayISO()
            }
            refreshUi()
        }

        chipMyDay.setOnClickListener {
            inMyDay = !inMyDay
            refreshUi()
        }

        chipDue.setOnClickListener {
            val curToday = WidgetV6Date.todayISO()
            val curTomorrow = WidgetV6Date.addDays(curToday, 1)
            val labels = ArrayList<String>()
            val actions = ArrayList<() -> Unit>()
            labels.add(getString(R.string.widget_v6_today))
            actions.add { selectedDueDate = curToday; refreshUi() }
            labels.add(getString(R.string.widget_v6_view_tomorrow))
            actions.add { selectedDueDate = curTomorrow; refreshUi() }
            labels.add(getString(R.string.widget_quick_add_pick_date))
            actions.add { openDatePicker() }
            if (!isEvent && selectedDueDate != null) {
                labels.add(getString(R.string.widget_quick_add_clear_date))
                actions.add { selectedDueDate = null; refreshUi() }
            }
            AlertDialog.Builder(this)
                .setTitle(R.string.widget_quick_add_date)
                .setItems(labels.toTypedArray()) { _, which -> actions[which]() }
                .show()
        }

        chipTime.setOnClickListener {
            if (selectedStartTime == null) {
                openTimePicker()
                return@setOnClickListener
            }
            val options = arrayOf(
                getString(R.string.widget_v6_all_day),
                getString(R.string.widget_quick_add_pick_time),
            )
            AlertDialog.Builder(this)
                .setItems(options) { _, which ->
                    if (which == 0) {
                        selectedStartTime = null
                        selectedEndTime = null
                        refreshUi()
                    } else {
                        openTimePicker()
                    }
                }
                .show()
        }

        chipImportant.setOnClickListener {
            important = !important
            refreshUi()
        }

        chipList.setOnClickListener {
            if (sources.size <= 1) return@setOnClickListener
            val names = sources.map { it.name }.toTypedArray()
            val checkedIndex = sources.indexOfFirst { it.id == selectedListId }.coerceAtLeast(0)
            AlertDialog.Builder(this)
                .setTitle(R.string.widget_config_list)
                .setSingleChoiceItems(names, checkedIndex) { dialog, which ->
                    sources.getOrNull(which)?.let {
                        selectedListId = it.id
                        refreshUi()
                    }
                    dialog.dismiss()
                }
                .show()
        }

        input.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) {
                updateSendState()
            }
        })

        input.setOnEditorActionListener { _, actionId, event ->
            val isEnter = actionId == EditorInfo.IME_ACTION_DONE ||
                actionId == EditorInfo.IME_ACTION_SEND ||
                (event?.keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_DOWN)
            if (isEnter) {
                submit()
                true
            } else {
                false
            }
        }

        send.setOnClickListener { submit() }

        updateSendState()
        input.requestFocus()
        input.post {
            val imm = getSystemService(INPUT_METHOD_SERVICE) as? InputMethodManager
            imm?.showSoftInput(input, InputMethodManager.SHOW_IMPLICIT)
        }
    }

    override fun finish() {
        super.finish()
        @Suppress("DEPRECATION")
        overridePendingTransition(0, 0)
    }

    companion object {
        const val EXTRA_LIST_ID = "listId"
        const val EXTRA_DUE_DATE = "dueDate"
        const val EXTRA_VIEW_KEY = "viewKey"
    }
}
