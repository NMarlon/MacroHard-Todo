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
import { YearMonthWheelPicker } from "./TimeWheelPicker";
import {
  WheelColumn,
  WheelPickerContainer,
  type WheelOption,
} from "./WheelPicker";

interface TimeblockPickerSheetProps {
  visible: boolean;
  value?: TaskTimeblock;
  /** 无已有专注时段时的默认参考日期（如待办截止日） */
  defaultDate?: string;
  weekStartsOn: WeekStartsOnSetting;
  onClose: () => void;
  onConfirm: (next: TaskTimeblock | null) => void;
}

/** 与 PC 端 TimeblockPicker 完全对齐的时长档位（15 分钟 ~ 4 小时） */
const DURATION_PRESET_MINUTES = [15, 30, 45, 60, 90, 120, 150, 180, 240] as const;
const MAX_START_MINUTES = 23 * 60 + 30;
const END_OF_DAY_MINUTES = 23 * 60 + 59;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDurationShort(mins: number, isZh: boolean): string {
  if (mins >= 60) {
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    if (rem === 0) return isZh ? `${hours} 小时` : `${hours}h`;
    if (rem === 30) return isZh ? `${hours}.5 小时` : `${hours}.5h`;
    return isZh ? `${hours} 小时 ${rem} 分` : `${hours}h ${rem}m`;
  }
  return isZh ? `${mins} 分钟` : `${mins}m`;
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
  const [openPanel, setOpenPanel] = useState<"start" | "duration" | null>(null);

  useEffect(() => {
    if (!visible) return;
    const tb = sanitizeTaskTimeblock(value);
    const anchor = tb?.date ?? (defaultDate && defaultDate >= today ? defaultDate : today);
    setSelectedDate(anchor);
    if (tb) {
      const s = Math.min(MAX_START_MINUTES, hhmmToMinutes(tb.startTime));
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
    setOpenPanel(null);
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

  // 与 PC 端 TimeblockPicker 完全一致的开始时间 / 时长联动约束
  const startHour = Math.floor(startMin / 60);
  const startMinute = startMin % 60;
  const maxAllowedDuration = Math.max(15, END_OF_DAY_MINUTES - startMin);
  const effectiveDuration = Math.min(duration, maxAllowedDuration);
  const startLabel = minutesToHHmm(startMin);
  const endLabel = minutesToHHmm(
    Math.min(END_OF_DAY_MINUTES, startMin + effectiveDuration),
  );

  const hourOptions = useMemo<WheelOption<number>[]>(
    () => Array.from({ length: 24 }, (_, i) => ({ value: i, label: pad2(i) })),
    [],
  );

  const minuteOptions = useMemo<WheelOption<number>[]>(() => {
    const base = startHour >= 23 ? [0, 15, 30] : [0, 15, 30, 45];
    const values = base.includes(startMinute)
      ? base
      : [...base, startMinute].sort((a, b) => a - b);
    return values.map((m) => ({ value: m, label: pad2(m) }));
  }, [startHour, startMinute]);

  const durationOptions = useMemo<WheelOption<number>[]>(() => {
    const filtered: number[] = DURATION_PRESET_MINUTES.filter(
      (m) => m <= maxAllowedDuration,
    );
    const values = filtered.includes(effectiveDuration)
      ? filtered
      : [...filtered, effectiveDuration].sort((a, b) => a - b);
    return values.map((mins) => {
      const endPreview = minutesToHHmm(
        Math.min(END_OF_DAY_MINUTES, startMin + mins),
      );
      return {
        value: mins,
        label: `${formatDurationShort(mins, isZh)}  ·  ${endPreview}`,
      };
    });
  }, [effectiveDuration, isZh, maxAllowedDuration, startMin]);

  const handleChangeHour = (nextHour: number) => {
    const maxMinuteForHour = nextHour >= 23 ? 30 : 45;
    const clampedMinute =
      nextHour >= 23 && startMinute > maxMinuteForHour ? 30 : startMinute;
    setStartMin(Math.min(MAX_START_MINUTES, nextHour * 60 + clampedMinute));
  };

  const handleChangeMinute = (nextMinute: number) => {
    setStartMin(Math.min(MAX_START_MINUTES, startHour * 60 + nextMinute));
  };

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
              onConfirm({
                date: selectedDate || today,
                startTime: startLabel,
                endTime: endLabel,
              });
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
                setOpenPanel(null);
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
                          setOpenPanel(null);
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

          {/* 与 SchedulePickerSheet 视觉一致、与 PC TimeblockPicker 逻辑与下拉控件一致的表单区 */}
          <View style={[styles.formSection, { borderTopColor: palette.border }]}>
            <Pressable
              style={[
                styles.row,
                { borderBottomColor: palette.border },
                openPanel === "start" && {
                  backgroundColor: palette.dark ? "#1c3144" : "#f0f6fc",
                },
              ]}
              onPress={() => {
                setYearMonthOpen(false);
                setOpenPanel((v) => (v === "start" ? null : "start"));
              }}
            >
              {openPanel === "start" ? (
                <View
                  style={[
                    styles.activeBar,
                    { backgroundColor: palette.accent },
                  ]}
                />
              ) : null}
              <View style={styles.rowIconLabel}>
                <Clock
                  size={18}
                  color={
                    openPanel === "start" ? palette.accent : palette.textSecondary
                  }
                />
                <Text
                  style={[
                    styles.rowLabel,
                    {
                      color: openPanel === "start" ? palette.accent : palette.text,
                      fontWeight: openPanel === "start" ? "600" : "400",
                    },
                  ]}
                >
                  {t("calendar.timeblockStartTime")}
                </Text>
              </View>
              <View style={styles.rowRightGroup}>
                <Text style={[styles.rowVal, { color: palette.textSecondary }]}>
                  {selectedDate}
                </Text>
                <View
                  style={[
                    styles.selectBox,
                    {
                      backgroundColor:
                        openPanel === "start" ? palette.accent : palette.bgGrouped,
                      borderColor:
                        openPanel === "start" ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.selectBoxText,
                      { color: openPanel === "start" ? "#ffffff" : palette.text },
                    ]}
                  >
                    {startLabel}
                  </Text>
                  {openPanel === "start" ? (
                    <ChevronUp size={13} color="#ffffff" />
                  ) : (
                    <ChevronDown size={13} color={palette.textSecondary} />
                  )}
                </View>
              </View>
            </Pressable>

            {openPanel === "start" ? (
              <View
                style={[
                  styles.wheelWrap,
                  {
                    borderBottomColor: palette.border,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <WheelPickerContainer gap={18}>
                  <WheelColumn
                    options={hourOptions}
                    value={startHour}
                    onChange={handleChangeHour}
                    loop
                    width={68}
                  />
                  <WheelColumn
                    options={minuteOptions}
                    value={startMinute}
                    onChange={handleChangeMinute}
                    width={68}
                  />
                </WheelPickerContainer>
              </View>
            ) : null}

            <Pressable
              style={[
                styles.row,
                { borderBottomColor: palette.border },
                openPanel === "duration" && {
                  backgroundColor: palette.dark ? "#1c3144" : "#f0f6fc",
                },
              ]}
              onPress={() => {
                setYearMonthOpen(false);
                setOpenPanel((v) => (v === "duration" ? null : "duration"));
              }}
            >
              {openPanel === "duration" ? (
                <View
                  style={[
                    styles.activeBar,
                    { backgroundColor: palette.accent },
                  ]}
                />
              ) : null}
              <View style={styles.rowIconLabel}>
                <Hourglass
                  size={18}
                  color={
                    openPanel === "duration"
                      ? palette.accent
                      : palette.textSecondary
                  }
                />
                <Text
                  style={[
                    styles.rowLabel,
                    {
                      color:
                        openPanel === "duration" ? palette.accent : palette.text,
                      fontWeight: openPanel === "duration" ? "600" : "400",
                    },
                  ]}
                >
                  {t("calendar.timeblockFocusDuration")}
                </Text>
              </View>
              <View style={styles.rowRightGroup}>
                <Text style={[styles.rowVal, { color: palette.textSecondary }]}>
                  {startLabel} – {endLabel}
                </Text>
                <View
                  style={[
                    styles.selectBox,
                    {
                      backgroundColor:
                        openPanel === "duration"
                          ? palette.accent
                          : palette.bgGrouped,
                      borderColor:
                        openPanel === "duration" ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.selectBoxText,
                      {
                        color:
                          openPanel === "duration" ? "#ffffff" : palette.text,
                      },
                    ]}
                  >
                    {formatDurationShort(effectiveDuration, isZh)}
                  </Text>
                  {openPanel === "duration" ? (
                    <ChevronUp size={13} color="#ffffff" />
                  ) : (
                    <ChevronDown size={13} color={palette.textSecondary} />
                  )}
                </View>
              </View>
            </Pressable>

            {openPanel === "duration" ? (
              <View
                style={[
                  styles.wheelWrap,
                  {
                    borderBottomColor: palette.border,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <WheelPickerContainer>
                  <WheelColumn
                    options={durationOptions}
                    value={effectiveDuration}
                    onChange={setDuration}
                    width={220}
                  />
                </WheelPickerContainer>
              </View>
            ) : null}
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
    position: "relative",
    height: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  activeBar: {
    position: "absolute",
    left: 0,
    top: 8,
    bottom: 8,
    width: 3,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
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
    fontSize: 13.5,
    fontVariant: ["tabular-nums"],
  },
  selectBox: {
    width: 98,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
  },
  selectBoxText: {
    fontSize: 13.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  wheelWrap: {
    paddingVertical: 4,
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
