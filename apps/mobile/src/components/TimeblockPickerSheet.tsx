import { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Hourglass,
} from "lucide-react-native";
import {
  buildTaskTimeblock,
  calendarMonthGrid,
  formatYearMonth,
  hhmmToMinutes,
  isoToDate,
  minutesToHHmm,
  resolveWeekStartsOn,
  sanitizeTaskTimeblock,
  todayISO,
  type MessageKey,
  type TaskTimeblock,
  type WeekStartsOnSetting,
} from "@macrohard-todo/core";
import { useI18n } from "../hooks/useI18n";
import { usePalette } from "../theme/colors";
import { getLunarDayLabel } from "../utils/lunar";
import { TimeWheelPicker, YearMonthWheelPicker } from "./TimeWheelPicker";

interface TimeblockPickerSheetProps {
  visible: boolean;
  value?: TaskTimeblock;
  /** 无已有专注时段时的默认参考日期（如待办截止日） */
  defaultDate?: string;
  weekStartsOn: WeekStartsOnSetting;
  onClose: () => void;
  onConfirm: (next: TaskTimeblock | null) => void;
}

const DURATION_OPTIONS = [30, 60, 90, 120] as const;

function formatDurationLabel(mins: number, isZh: boolean): string {
  if (mins < 60) return isZh ? `${mins} 分钟` : `${mins} min`;
  const hrs = mins / 60;
  return isZh ? `${hrs} 小时` : `${hrs} hr`;
}

export function TimeblockPickerSheet({
  visible,
  value,
  defaultDate,
  weekStartsOn,
  onClose,
  onConfirm,
}: TimeblockPickerSheetProps) {
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  const { locale, t } = useI18n();
  const isZh = locale === "zh-CN";
  const today = todayISO();

  const existing = sanitizeTaskTimeblock(value);
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [startMin, setStartMin] = useState<number>(9 * 60);
  const [duration, setDuration] = useState<number>(60);
  const [cursorYear, setCursorYear] = useState(() => isoToDate(today).getFullYear());
  const [cursorMonth, setCursorMonth] = useState(() => isoToDate(today).getMonth());
  const [yearMonthOpen, setYearMonthOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const tb = sanitizeTaskTimeblock(value);
    const anchor = tb?.date ?? (defaultDate && defaultDate >= today ? defaultDate : today);
    setSelectedDate(anchor);
    if (tb) {
      const s = hhmmToMinutes(tb.startTime);
      const e = hhmmToMinutes(tb.endTime);
      setStartMin(s);
      setDuration(Math.max(15, e - s));
    } else {
      const now = new Date();
      const nextHour = Math.min(22, now.getHours() + 1);
      setStartMin(nextHour * 60);
      setDuration(60);
    }
    const d = isoToDate(anchor);
    setCursorYear(d.getFullYear());
    setCursorMonth(d.getMonth());
    setYearMonthOpen(false);
    setTimeOpen(false);
  }, [visible, value, defaultDate, today]);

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

  const jumpToToday = () => {
    const d = isoToDate(today);
    const alreadyInTodayMonth =
      cursorYear === d.getFullYear() &&
      cursorMonth === d.getMonth() &&
      !yearMonthOpen;
    setCursorYear(d.getFullYear());
    setCursorMonth(d.getMonth());
    setYearMonthOpen(false);
    if (alreadyInTodayMonth) {
      setSelectedDate(today);
    }
  };

  const startHour = Math.floor(startMin / 60);
  const startMinute = startMin % 60;
  const startLabel = minutesToHHmm(startMin);
  const endLabel = minutesToHHmm(Math.min(1439, startMin + duration));

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.fullPage,
          {
            backgroundColor: palette.card,
            paddingTop: Platform.OS === "ios" ? 18 : insets.top + 12,
          },
        ]}
      >
        <View
          style={[
            styles.headerRow,
            {
              borderBottomColor: palette.border,
              borderBottomWidth: StyleSheet.hairlineWidth,
            },
          ]}
        >
          <Pressable style={styles.headerSide} onPress={onClose} hitSlop={10}>
            <Text style={{ color: palette.textSecondary, fontSize: 16 }}>
              {t("common.cancel")}
            </Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: palette.text }]}>
            {t("calendar.timeblockAdd")}
          </Text>
          <Pressable
            style={[styles.headerSide, styles.headerRight]}
            onPress={() => {
              onConfirm(buildTaskTimeblock(selectedDate || today, startMin, duration));
              onClose();
            }}
            hitSlop={10}
          >
            <Text style={{ color: palette.accent, fontSize: 16, fontWeight: "600" }}>
              {t("common.done")}
            </Text>
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 20) + 12 },
          ]}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
        >
          <View style={styles.monthHeader}>
            <Pressable
              style={styles.monthTitleBtn}
              onPress={() => {
                setTimeOpen(false);
                setYearMonthOpen((v) => !v);
              }}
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
              <Pressable
                onPress={jumpToToday}
                hitSlop={8}
                style={styles.todayBtn}
                accessibilityRole="button"
                accessibilityLabel={t("calendar.today")}
              >
                <Text style={[styles.todayBtnText, { color: palette.accent }]}>
                  {t("calendar.today")}
                </Text>
              </Pressable>
              <Pressable onPress={() => stepMonth(1)} hitSlop={10} style={styles.navBtn}>
                <ChevronRight size={18} color={palette.textSecondary} />
              </Pressable>
            </View>
          </View>

          <View style={styles.calendarSlot}>
            {yearMonthOpen ? (
              <View style={styles.wheelCenter}>
                <YearMonthWheelPicker
                  year={cursorYear}
                  month={cursorMonth}
                  onChangeYear={setCursorYear}
                  onChangeMonth={setCursorMonth}
                />
              </View>
            ) : (
              <View style={styles.calBody}>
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
                    const selected = selectedDate === cell.iso;
                    const isToday = cell.iso === today;
                    const lunar = isZh ? getLunarDayLabel(isoToDate(cell.iso)) : "";
                    return (
                      <Pressable
                        key={cell.iso}
                        style={[
                          styles.dayCell,
                          selected && {
                            backgroundColor: palette.accent,
                            borderRadius: 6,
                          },
                        ]}
                        onPress={() => {
                          setTimeOpen(false);
                          setSelectedDate(cell.iso);
                        }}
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
              </View>
            )}
          </View>

          {/* 与 SchedulePickerSheet 完全一致的 Fluent 表单区 */}
          <View style={[styles.formSection, { borderTopColor: palette.border }]}>
            <Pressable
              style={[styles.row, { borderBottomColor: palette.border }]}
              onPress={() => {
                setYearMonthOpen(false);
                setTimeOpen((v) => !v);
              }}
            >
              <View style={styles.rowIconLabel}>
                <Clock size={18} color={palette.textSecondary} />
                <Text style={[styles.rowLabel, { color: palette.text }]}>
                  {t("calendar.timeblockStartTime")}
                </Text>
              </View>
              <View style={styles.rowRightGroup}>
                <Text style={[styles.rowVal, { color: palette.textSecondary }]}>
                  {selectedDate}
                </Text>
                <View
                  style={[
                    styles.timePill,
                    {
                      backgroundColor: timeOpen
                        ? palette.accent
                        : palette.bgGrouped,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.timePillText,
                      { color: timeOpen ? "#ffffff" : palette.accent },
                    ]}
                  >
                    {startLabel}
                  </Text>
                </View>
              </View>
            </Pressable>

            {timeOpen ? (
              <View
                style={[
                  styles.wheelWrap,
                  {
                    borderBottomColor: palette.border,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <TimeWheelPicker
                  hour={startHour}
                  minute={startMinute}
                  onChangeHour={(h) => setStartMin(h * 60 + startMinute)}
                  onChangeMinute={(m) => setStartMin(startHour * 60 + m)}
                />
              </View>
            ) : null}

            <View style={[styles.durationBlock, { borderBottomColor: palette.border }]}>
              <View style={styles.durationHead}>
                <View style={styles.rowIconLabel}>
                  <Hourglass size={18} color={palette.textSecondary} />
                  <Text style={[styles.rowLabel, { color: palette.text }]}>
                    {t("calendar.timeblockFocusDuration")}
                  </Text>
                </View>
                <Text style={[styles.rangePreview, { color: palette.accent }]}>
                  {startLabel} – {endLabel}
                </Text>
              </View>
              <View
                style={[
                  styles.segmentedTrack,
                  { backgroundColor: palette.bgGrouped },
                ]}
              >
                {DURATION_OPTIONS.map((mins) => {
                  const active = duration === mins;
                  return (
                    <Pressable
                      key={mins}
                      style={[
                        styles.segmentedTab,
                        active && {
                          backgroundColor: palette.card,
                          borderColor: palette.border,
                          borderWidth: StyleSheet.hairlineWidth,
                        },
                      ]}
                      onPress={() => setDuration(mins)}
                    >
                      <Text
                        style={[
                          styles.segmentedText,
                          {
                            color: active
                              ? palette.text
                              : palette.textSecondary,
                            fontWeight: active ? "600" : "400",
                          },
                        ]}
                      >
                        {formatDurationLabel(mins, isZh)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {existing ? (
            <Pressable
              style={[
                styles.clearBtn,
                {
                  borderColor: palette.border,
                  backgroundColor: palette.bgGrouped,
                },
              ]}
              onPress={() => {
                onConfirm(null);
                onClose();
              }}
            >
              <Text style={{ color: palette.danger, fontSize: 15, fontWeight: "500" }}>
                {t("calendar.timeblockClear")}
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullPage: {
    flex: 1,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  headerSide: {
    minWidth: 56,
  },
  headerRight: {
    alignItems: "flex-end",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "600",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 12,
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
  todayBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  todayBtnText: {
    fontSize: 13.5,
    fontWeight: "600",
  },
  navBtn: {
    padding: 4,
  },
  monthTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  calendarSlot: {
    height: 292,
  },
  wheelCenter: {
    flex: 1,
    justifyContent: "center",
  },
  calBody: {
    flex: 1,
  },
  weekRow: {
    flexDirection: "row",
    height: 22,
    alignItems: "center",
    marginBottom: 6,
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
    height: 44,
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
  formSection: {
    marginHorizontal: -16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: {
    height: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowIconLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  rowLabel: {
    fontSize: 15,
  },
  rowRightGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  rowVal: {
    fontSize: 14,
    fontVariant: ["tabular-nums"],
  },
  timePill: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  timePillText: {
    fontSize: 13.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  wheelWrap: {
    paddingVertical: 4,
  },
  durationBlock: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  durationHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rangePreview: {
    fontSize: 14,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  segmentedTrack: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 6,
    gap: 3,
  },
  segmentedTab: {
    flex: 1,
    height: 34,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentedText: {
    fontSize: 13,
  },
  clearBtn: {
    height: 44,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
});
