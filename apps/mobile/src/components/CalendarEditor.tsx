import { useMemo, type ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react-native";
import {
  calendarMonthGrid, formatYearMonth, isoToDate, resolveWeekStartsOn,
  type MessageKey, type WeekStartsOnSetting,
} from "@macrohard-todo/core";
import { useI18n } from "../hooks/useI18n";
import { usePalette } from "../theme/colors";
import { getLunarDayLabel } from "../utils/lunar";
import { YearMonthWheelPicker } from "./TimeWheelPicker";

interface CalendarEditorProps {
  visible: boolean;
  title: string;
  today: string;
  weekStartsOn: WeekStartsOnSetting;
  cursorYear: number;
  cursorMonth: number;
  setCursorYear: (year: number) => void;
  setCursorMonth: (month: number) => void;
  yearMonthOpen: boolean;
  setYearMonthOpen: (open: boolean) => void;
  startDate?: string;
  endDate?: string;
  onSelect: (iso: string) => void;
  onToggleMonth: () => void;
  onClose: () => void;
  onDone: () => void;
  clearLabel: string;
  onClear?: () => void;
  children: ReactNode;
}

export function CalendarEditor({
  visible, title, today, weekStartsOn, cursorYear, cursorMonth,
  setCursorYear, setCursorMonth, yearMonthOpen, setYearMonthOpen,
  startDate, endDate, onSelect, onToggleMonth, onClose, onDone,
  clearLabel, onClear, children,
}: CalendarEditorProps) {
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  const { locale, t } = useI18n();
  const isZh = locale === "zh-CN";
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
      onSelect(today);
    }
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
            {title}
          </Text>
          <Pressable
            style={[styles.headerSide, styles.headerRight]}
            onPress={() => {
              onDone();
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
              onPress={onToggleMonth}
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
                    const selected = cell.iso === startDate || cell.iso === endDate;
                    const inRange = startDate && endDate && startDate < cell.iso && cell.iso < endDate;
                    const isToday = cell.iso === today;
                    const lunar = isZh ? getLunarDayLabel(isoToDate(cell.iso)) : "";
                    return (
                      <Pressable
                        key={cell.iso}
                        style={[
                          styles.dayCell,
                          inRange && { backgroundColor: `${palette.accent}1A` },
                          selected && {
                            backgroundColor: palette.accent,
                            borderRadius: 6,
                          },
                        ]}
                        onPress={() => onSelect(cell.iso)}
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

          <View style={[styles.formSection, { borderTopColor: palette.border }]}>
            {children}
          </View>
          {onClear ? (
            <Pressable
              style={[
                styles.clearBtn,
                {
                  borderColor: palette.border,
                  backgroundColor: palette.bgGrouped,
                },
              ]}
              onPress={() => {
                onClear();
                onClose();
              }}
            >
              <Text style={{ color: palette.danger, fontSize: 15, fontWeight: "500" }}>
                {clearLabel}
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
  clearBtn: {
    height: 44,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
});
