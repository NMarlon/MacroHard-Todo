import { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Repeat,
} from "lucide-react-native";
import {
  ALL_DAY_REMINDER_PRESETS,
  TIMED_REMINDER_PRESETS,
  calendarMonthGrid,
  clearTaskSchedule,
  describeRecurrence,
  describeTaskReminder,
  formatYearMonth,
  getTaskScheduleMode,
  isTaskAllDay,
  isoToDate,
  normalizeTaskSchedule,
  reminderKey,
  resolveWeekStartsOn,
  switchScheduleMode,
  todayISO,
  toggleScheduleAllDay,
  type MessageKey,
  type TaskReminder,
  type TaskScheduleFields,
  type WeekStartsOnSetting,
} from "@macrohard-todo/core";
import { useI18n } from "../hooks/useI18n";
import { usePalette } from "../theme/colors";
import { getLunarDayLabel } from "../utils/lunar";
import { BottomSheetOverlay } from "./BottomSheetOverlay";
import { TimeWheelPicker, YearMonthWheelPicker } from "./TimeWheelPicker";

interface SchedulePickerSheetProps {
  visible: boolean;
  value: TaskScheduleFields;
  weekStartsOn: WeekStartsOnSetting;
  onClose: () => void;
  onConfirm: (next: TaskScheduleFields) => void;
  onOpenRepeat?: () => void;
}

function parseTime(t?: string): { hour: number; minute: number } {
  const [h, m] = (t ?? "09:00").split(":").map(Number);
  return {
    hour: Number.isFinite(h) ? h : 9,
    minute: Number.isFinite(m) ? m : 0,
  };
}

function formatHHmm(hour: number, minute: number): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function SchedulePickerSheet({
  visible,
  value,
  weekStartsOn,
  onClose,
  onConfirm,
  onOpenRepeat,
}: SchedulePickerSheetProps) {
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  const { locale, t } = useI18n();
  const isZh = locale === "zh-CN";
  const today = todayISO();

  const [draft, setDraft] = useState<TaskScheduleFields>(() =>
    normalizeTaskSchedule(value),
  );
  const [cursorYear, setCursorYear] = useState(() => isoToDate(today).getFullYear());
  const [cursorMonth, setCursorMonth] = useState(() => isoToDate(today).getMonth());
  const [yearMonthOpen, setYearMonthOpen] = useState(false);
  const [activeField, setActiveField] = useState<"start" | "end">("start");
  const [editingTime, setEditingTime] = useState<"start" | "end" | "due" | null>(null);
  const [reminderExpanded, setReminderExpanded] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const norm = normalizeTaskSchedule(value);
    setDraft(norm);
    const anchor = norm.startDate ?? norm.dueDate ?? today;
    const d = isoToDate(anchor);
    setCursorYear(d.getFullYear());
    setCursorMonth(d.getMonth());
    setYearMonthOpen(false);
    setActiveField("start");
    setEditingTime(null);
    setReminderExpanded(false);
  }, [visible, value, today]);

  const mode = getTaskScheduleMode(draft);
  const allDay = isTaskAllDay(draft);
  const reminders = draft.reminders ?? [];
  const reminderKeys = useMemo(
    () => new Set(reminders.map(reminderKey)),
    [reminders],
  );
  const presetReminders = allDay ? ALL_DAY_REMINDER_PRESETS : TIMED_REMINDER_PRESETS;

  const firstDay = useMemo(
    () => resolveWeekStartsOn(weekStartsOn),
    [weekStartsOn],
  );

  const weekdayHeaders = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        t(`weekday.short.${(firstDay + i) % 7}` as MessageKey),
      ),
    [firstDay, t],
  );

  const monthCells = useMemo(
    () => calendarMonthGrid(cursorYear, cursorMonth, firstDay),
    [cursorYear, cursorMonth, firstDay],
  );

  const stepMonth = (delta: number) => {
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
  };

  const updateDraft = (
    patch: Partial<TaskScheduleFields>,
    edited?: "start" | "end",
  ) => {
    setDraft((prev) =>
      normalizeTaskSchedule({ ...prev, ...patch }, prev, { edited }),
    );
  };

  const handleSelectDay = (iso: string) => {
    if (mode === "date") {
      updateDraft({ dueDate: iso });
      return;
    }
    if (activeField === "start") {
      updateDraft({ startDate: iso }, "start");
      setActiveField("end");
    } else {
      if (draft.startDate && iso < draft.startDate) {
        updateDraft({ startDate: iso, dueDate: draft.startDate }, "start");
      } else {
        updateDraft({ dueDate: iso }, "end");
      }
      setActiveField("start");
    }
  };

  const toggleReminder = (rem: TaskReminder) => {
    const key = reminderKey(rem);
    const exists = reminders.some((r) => reminderKey(r) === key);
    const nextList = exists
      ? reminders.filter((r) => reminderKey(r) !== key)
      : [...reminders, rem];
    updateDraft({
      reminders: nextList,
      dueDate: draft.dueDate ?? (mode === "date" ? today : draft.startDate ?? today),
      startDate: mode === "span" ? (draft.startDate ?? today) : undefined,
    });
  };

  const timeBeingEdited =
    editingTime === "start"
      ? parseTime(draft.startTime)
      : editingTime === "end"
        ? parseTime(draft.dueTime)
        : editingTime === "due"
          ? parseTime(draft.dueTime)
          : null;

  const setEditedTime = (hour: number, minute: number) => {
    const formatted = formatHHmm(hour, minute);
    if (editingTime === "start") {
      updateDraft({ startTime: formatted }, "start");
    } else if (editingTime === "end") {
      updateDraft({ dueTime: formatted }, "end");
    } else if (editingTime === "due") {
      updateDraft({ dueDate: draft.dueDate ?? today, dueTime: formatted });
    }
  };

  const reminderSummary =
    reminders.length === 0
      ? t("schedule.reminderNone")
      : reminders.length === 1
        ? describeTaskReminder(reminders[0], locale)
        : t("schedule.reminderCount", { count: reminders.length });

  return (
    <BottomSheetOverlay
      visible={visible}
      onClose={onClose}
      sheetStyle={[
        styles.sheet,
        {
          backgroundColor: palette.card,
          paddingBottom: Math.max(insets.bottom, 16),
        },
      ]}
    >
      <View style={[styles.handle, { backgroundColor: palette.border }]} />

      <View style={styles.headerRow}>
        <Pressable
          style={styles.headerSide}
          onPress={() => {
            onConfirm(clearTaskSchedule());
            onClose();
          }}
          hitSlop={10}
        >
          <Text style={{ color: palette.danger, fontSize: 15 }}>
            {t("schedule.clear")}
          </Text>
        </Pressable>
        <Text style={[styles.headerTitle, { color: palette.text }]}>
          {t("schedule.title")}
        </Text>
        <Pressable
          style={[styles.headerSide, styles.headerRight]}
          onPress={() => {
            onConfirm(normalizeTaskSchedule(draft));
            onClose();
          }}
          hitSlop={10}
        >
          <Text style={{ color: palette.accent, fontSize: 15.5, fontWeight: "600" }}>
            {t("common.done")}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.tabs, { backgroundColor: palette.bgGrouped }]}>
          <Pressable
            style={[
              styles.tab,
              mode === "date" && { backgroundColor: palette.card },
            ]}
            onPress={() => {
              setEditingTime(null);
              setDraft((prev) => switchScheduleMode(prev, "date", today));
            }}
          >
            <Text
              style={[
                styles.tabText,
                { color: mode === "date" ? palette.text : palette.textSecondary },
                mode === "date" && styles.tabTextActive,
              ]}
            >
              {t("schedule.modeDate")}
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.tab,
              mode === "span" && { backgroundColor: palette.card },
            ]}
            onPress={() => {
              setEditingTime(null);
              setDraft((prev) => switchScheduleMode(prev, "span", today));
            }}
          >
            <Text
              style={[
                styles.tabText,
                { color: mode === "span" ? palette.text : palette.textSecondary },
                mode === "span" && styles.tabTextActive,
              ]}
            >
              {t("schedule.modeSpan")}
            </Text>
          </Pressable>
        </View>

        <View style={styles.monthHeader}>
          <Pressable
            style={styles.monthTitleBtn}
            onPress={() => setYearMonthOpen((v) => !v)}
            hitSlop={8}
          >
            <Text style={[styles.monthTitle, { color: palette.text }]}>
              {formatYearMonth(cursorYear, cursorMonth, locale)}
            </Text>
            {yearMonthOpen ? (
              <ChevronUp size={16} color={palette.textSecondary} />
            ) : (
              <ChevronDown size={16} color={palette.textSecondary} />
            )}
          </Pressable>
          <View style={styles.monthNavGroup}>
            <Pressable onPress={() => stepMonth(-1)} hitSlop={10} style={styles.navBtn}>
              <ChevronLeft size={18} color={palette.textSecondary} />
            </Pressable>
            <Pressable onPress={() => stepMonth(1)} hitSlop={10} style={styles.navBtn}>
              <ChevronRight size={18} color={palette.textSecondary} />
            </Pressable>
          </View>
        </View>

        {yearMonthOpen ? (
          <View style={styles.wheelWrap}>
            <YearMonthWheelPicker
              year={cursorYear}
              month={cursorMonth}
              onChangeYear={setCursorYear}
              onChangeMonth={setCursorMonth}
            />
          </View>
        ) : (
          <>
            <View style={styles.weekRow}>
              {weekdayHeaders.map((lbl, idx) => (
                <Text
                  key={idx}
                  style={[styles.weekCell, { color: palette.textMuted }]}
                >
                  {lbl}
                </Text>
              ))}
            </View>

            <View style={styles.calGrid}>
              {monthCells.map((cell) => {
                const isStart = mode === "span" && draft.startDate === cell.iso;
                const isEnd =
                  mode === "span"
                    ? (draft.dueDate ?? draft.startDate) === cell.iso
                    : draft.dueDate === cell.iso;
                const inRange =
                  mode === "span" &&
                  Boolean(
                    draft.startDate &&
                      draft.dueDate &&
                      cell.iso > draft.startDate &&
                      cell.iso < draft.dueDate,
                  );
                const selected = isStart || isEnd;
                const isToday = cell.iso === today;
                const lunar = isZh ? getLunarDayLabel(isoToDate(cell.iso)) : "";
                return (
                  <Pressable
                    key={cell.iso}
                    style={[
                      styles.dayCell,
                      inRange && { backgroundColor: `${palette.accent}22` },
                      selected && { backgroundColor: palette.accent, borderRadius: 10 },
                    ]}
                    onPress={() => handleSelectDay(cell.iso)}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        {
                          color: selected
                            ? "#ffffff"
                            : isToday
                              ? palette.accent
                              : cell.inMonth
                                ? palette.text
                                : palette.textMuted,
                        },
                        (selected || isToday) && { fontWeight: "700" },
                      ]}
                    >
                      {cell.day}
                    </Text>
                    {lunar ? (
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.lunarText,
                          {
                            color: selected
                              ? "rgba(255,255,255,0.82)"
                              : palette.textMuted,
                          },
                        ]}
                      >
                        {lunar}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {mode === "span" ? (
          <View style={[styles.cardGroup, { borderColor: palette.border }]}>
            <Pressable
              style={[
                styles.row,
                { borderBottomColor: palette.border, borderBottomWidth: StyleSheet.hairlineWidth },
                activeField === "start" && { backgroundColor: `${palette.accent}12` },
              ]}
              onPress={() => setActiveField("start")}
            >
              <Text style={[styles.rowLabel, { color: palette.textSecondary }]}>
                {t("schedule.start")}
              </Text>
              <View style={styles.rowRightGroup}>
                <Text style={[styles.rowVal, { color: palette.text }]}>
                  {draft.startDate ?? today}
                </Text>
                {!allDay ? (
                  <Pressable
                    style={[
                      styles.timePill,
                      {
                        backgroundColor:
                          editingTime === "start"
                            ? palette.accent
                            : palette.bgGrouped,
                      },
                    ]}
                    onPress={() =>
                      setEditingTime((cur) => (cur === "start" ? null : "start"))
                    }
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "600",
                        color: editingTime === "start" ? "#ffffff" : palette.accent,
                      }}
                    >
                      {draft.startTime ?? "09:00"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </Pressable>
            <Pressable
              style={[
                styles.row,
                activeField === "end" && { backgroundColor: `${palette.accent}12` },
              ]}
              onPress={() => setActiveField("end")}
            >
              <Text style={[styles.rowLabel, { color: palette.textSecondary }]}>
                {t("schedule.end")}
              </Text>
              <View style={styles.rowRightGroup}>
                <Text style={[styles.rowVal, { color: palette.text }]}>
                  {draft.dueDate ?? draft.startDate ?? today}
                </Text>
                {!allDay ? (
                  <Pressable
                    style={[
                      styles.timePill,
                      {
                        backgroundColor:
                          editingTime === "end"
                            ? palette.accent
                            : palette.bgGrouped,
                      },
                    ]}
                    onPress={() =>
                      setEditingTime((cur) => (cur === "end" ? null : "end"))
                    }
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "600",
                        color: editingTime === "end" ? "#ffffff" : palette.accent,
                      }}
                    >
                      {draft.dueTime ?? "10:00"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </Pressable>
          </View>
        ) : !allDay ? (
          <View style={[styles.cardGroup, { borderColor: palette.border }]}>
            <Pressable
              style={styles.row}
              onPress={() =>
                setEditingTime((cur) => (cur === "due" ? null : "due"))
              }
            >
              <View style={styles.rowIconLabel}>
                <Clock size={16} color={palette.textSecondary} />
                <Text style={[styles.rowLabel, { color: palette.textSecondary }]}>
                  {t("schedule.time")}
                </Text>
              </View>
              <View
                style={[
                  styles.timePill,
                  {
                    backgroundColor:
                      editingTime === "due" ? palette.accent : palette.bgGrouped,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: editingTime === "due" ? "#ffffff" : palette.accent,
                  }}
                >
                  {draft.dueTime ?? "09:00"}
                </Text>
              </View>
            </Pressable>
          </View>
        ) : null}

        {timeBeingEdited ? (
          <View style={styles.wheelWrap}>
            <TimeWheelPicker
              hour={timeBeingEdited.hour}
              minute={timeBeingEdited.minute}
              onChangeHour={(h) => setEditedTime(h, timeBeingEdited.minute)}
              onChangeMinute={(m) => setEditedTime(timeBeingEdited.hour, m)}
            />
          </View>
        ) : null}

        <View style={[styles.cardGroup, { borderColor: palette.border }]}>
          <View
            style={[
              styles.row,
              { borderBottomColor: palette.border, borderBottomWidth: StyleSheet.hairlineWidth },
            ]}
          >
            <View style={styles.rowIconLabel}>
              <Clock size={16} color={palette.textSecondary} />
              <Text style={[styles.rowLabel, { color: palette.text }]}>
                {t("schedule.allDay")}
              </Text>
            </View>
            <Switch
              value={allDay}
              trackColor={{ false: palette.border, true: palette.accent }}
              onValueChange={(checked) => {
                setEditingTime(null);
                setDraft((prev) => toggleScheduleAllDay(prev, checked, today));
              }}
            />
          </View>

          <Pressable
            style={[
              styles.row,
              onOpenRepeat && {
                borderBottomColor: palette.border,
                borderBottomWidth: StyleSheet.hairlineWidth,
              },
            ]}
            onPress={() => setReminderExpanded((v) => !v)}
          >
            <View style={styles.rowIconLabel}>
              <Bell size={16} color={palette.textSecondary} />
              <Text style={[styles.rowLabel, { color: palette.text }]}>
                {t("schedule.reminder")}
              </Text>
            </View>
            <Text
              style={{
                fontSize: 13.5,
                color: reminders.length > 0 ? palette.accent : palette.textMuted,
              }}
            >
              {reminderSummary}
            </Text>
          </Pressable>

          {reminderExpanded ? (
            <View style={[styles.presetBox, { backgroundColor: palette.bgGrouped }]}>
              <Text style={[styles.hintText, { color: palette.textMuted }]}>
                {mode === "span"
                  ? t("schedule.reminderAnchorStart")
                  : t("schedule.reminderAnchorDue")}
              </Text>
              {presetReminders.map((rem) => {
                const key = reminderKey(rem);
                const active = reminderKeys.has(key);
                return (
                  <Pressable
                    key={key}
                    style={styles.presetItem}
                    onPress={() => toggleReminder(rem)}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        color: active ? palette.accent : palette.text,
                        fontWeight: active ? "600" : "400",
                      }}
                    >
                      {describeTaskReminder(rem, locale)}
                    </Text>
                    {active ? <Check size={16} color={palette.accent} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {onOpenRepeat ? (
            <Pressable
              style={styles.row}
              onPress={() => {
                onConfirm(normalizeTaskSchedule(draft));
                onClose();
                onOpenRepeat();
              }}
            >
              <View style={styles.rowIconLabel}>
                <Repeat size={16} color={palette.textSecondary} />
                <Text style={[styles.rowLabel, { color: palette.text }]}>
                  {t("repeat.label")}
                </Text>
              </View>
              <Text
                style={{
                  fontSize: 13.5,
                  color: draft.recurrence ? palette.accent : palette.textMuted,
                }}
              >
                {draft.recurrence
                  ? describeRecurrence(draft.recurrence, locale)
                  : t("repeat.none")}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </BottomSheetOverlay>
  );
}

const styles = StyleSheet.create({
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: 10,
    maxHeight: "88%",
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  headerSide: {
    minWidth: 56,
  },
  headerRight: {
    alignItems: "flex-end",
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: "600",
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 12,
    paddingBottom: 8,
  },
  tabs: {
    flexDirection: "row",
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  tab: {
    flex: 1,
    height: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  tabText: {
    fontSize: 14,
  },
  tabTextActive: {
    fontWeight: "600",
  },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  monthTitleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
  },
  monthNavGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  navBtn: {
    padding: 4,
  },
  monthTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  weekRow: {
    flexDirection: "row",
  },
  weekCell: {
    flex: 1,
    textAlign: "center",
    fontSize: 12,
  },
  calGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dayCell: {
    width: "14.2857%",
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  dayText: {
    fontSize: 13.5,
  },
  lunarText: {
    fontSize: 9.5,
    marginTop: 1,
  },
  cardGroup: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  rowIconLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  rowLabel: {
    fontSize: 14.5,
  },
  rowRightGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  rowVal: {
    fontSize: 14,
    fontWeight: "500",
  },
  timePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  wheelWrap: {
    paddingVertical: 4,
  },
  presetBox: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 6,
  },
  hintText: {
    fontSize: 11.5,
    marginBottom: 2,
  },
  presetItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
});
