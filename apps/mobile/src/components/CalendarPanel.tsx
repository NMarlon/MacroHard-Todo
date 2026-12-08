import { useCallback, useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
} from "react-native";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react-native";

const EN_MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;
import {
  addDaysISO,
  calendarMonthGrid,
  calendarWeekDays,
  dateToISO,
  formatCalendarWeekRange,
  formatDateHeader,
  formatYearMonth,
  getChineseDayBadge,
  getChineseDaySubLabel,
  groupTasksByCalendarDate,
  isoToDate,
  resolveWeekStartsOn,
  todayISO,
  type MessageKey,
  type Task,
} from "@macrohard-todo/core";
import { useI18n } from "../hooks/useI18n";
import { useMobileStore } from "../store/useMobileStore";
import { usePalette } from "../theme/colors";
import { SwipeableTaskCard } from "./SwipeableTaskCard";

interface CalendarPanelProps {
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  accentColor: string;
  headerFg: string;
  pillBg: string;
  listNames: Map<string, string>;
  includeDueToday: boolean;
  includeOverdue: boolean;
  onOpenTask: (task: Task) => void;
  onLongPressTask: (task: Task) => void;
  onToggleComplete: (taskId: string) => void;
  onToggleStar: (taskId: string) => void;
  onToggleMyDay: (task: Task) => void;
  onMoveToList: (task: Task) => void;
  onDelete: (task: Task) => void;
}

export function CalendarPanel({
  selectedDate,
  onSelectDate,
  accentColor,
  headerFg,
  pillBg,
  listNames,
  includeDueToday,
  includeOverdue,
  onOpenTask,
  onLongPressTask,
  onToggleComplete,
  onToggleStar,
  onToggleMyDay,
  onMoveToList,
  onDelete,
}: CalendarPanelProps) {
  const palette = usePalette();
  const { locale, t } = useI18n();
  const db = useMobileStore((s) => s.db);
  const today = todayISO();
  const isZh = locale === "zh-CN";

  const [mode, setMode] = useState<"month" | "week">("month");
  const [cursorISO, setCursorISO] = useState(today);
  const [showCompleted, setShowCompleted] = useState(true);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => isoToDate(today).getFullYear());

  const weekStartsOn = useMemo(
    () => resolveWeekStartsOn(db.settings.weekStartsOn),
    [db.settings.weekStartsOn],
  );

  const weekdayLabels = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        t(`weekday.full.${(weekStartsOn + i) % 7}` as MessageKey),
      ),
    [weekStartsOn, t],
  );

  const cursorDate = useMemo(() => isoToDate(cursorISO), [cursorISO]);

  const monthCells = useMemo(
    () =>
      calendarMonthGrid(
        cursorDate.getFullYear(),
        cursorDate.getMonth(),
        weekStartsOn,
      ),
    [cursorDate, weekStartsOn],
  );

  const weekCells = useMemo(
    () => calendarWeekDays(cursorISO, weekStartsOn),
    [cursorISO, weekStartsOn],
  );

  const tasksByDate = useMemo(
    () => groupTasksByCalendarDate(db, { includeCompleted: showCompleted }),
    [db, showCompleted],
  );

  const selectedTasks = useMemo(
    () => tasksByDate.get(selectedDate) ?? [],
    [tasksByDate, selectedDate],
  );

  const periodTitle = useMemo(() => {
    if (mode === "month") {
      return formatYearMonth(
        cursorDate.getFullYear(),
        cursorDate.getMonth(),
        locale,
      );
    }
    return formatCalendarWeekRange(
      isoToDate(weekCells[0].iso),
      isoToDate(weekCells[6].iso),
      locale,
    );
  }, [mode, cursorDate, weekCells, locale]);

  const stepPeriod = (delta: number) => {
    if (mode === "month") {
      const next = new Date(
        cursorDate.getFullYear(),
        cursorDate.getMonth() + delta,
        1,
      );
      setCursorISO(dateToISO(next));
    } else {
      const next = addDaysISO(cursorISO, delta * 7);
      setCursorISO(next);
      onSelectDate(next);
    }
  };

  const jumpToday = () => {
    setCursorISO(today);
    onSelectDate(today);
  };

  const renderTask = useCallback(
    ({ item }: ListRenderItemInfo<Task>) => (
      <SwipeableTaskCard
        task={item}
        accentColor={accentColor}
        today={today}
        listName={listNames.get(item.listId)}
        showListName
        showMyDay
        includeDueToday={includeDueToday}
        includeOverdue={includeOverdue}
        onPress={onOpenTask}
        onLongPress={onLongPressTask}
        onToggleComplete={onToggleComplete}
        onToggleStar={onToggleStar}
        onToggleMyDay={onToggleMyDay}
        onMoveToList={onMoveToList}
        onDelete={onDelete}
      />
    ),
    [
      accentColor,
      today,
      listNames,
      includeDueToday,
      includeOverdue,
      onOpenTask,
      onLongPressTask,
      onToggleComplete,
      onToggleStar,
      onToggleMyDay,
      onMoveToList,
      onDelete,
    ],
  );

  const keyExtractor = useCallback((item: Task) => item.id, []);

  const cells = mode === "month" ? monthCells : weekCells;

  return (
    <View style={styles.root}>
      {/* 日历控制栏 */}
      <View style={styles.toolbar}>
        <View style={styles.navGroup}>
          <Pressable
            style={[styles.navBtn, { backgroundColor: pillBg }]}
            onPress={() => stepPeriod(-1)}
            hitSlop={6}
            accessibilityLabel={t("calendar.prev")}
          >
            <ChevronLeft size={16} color={headerFg} />
          </Pressable>
          <Pressable
            style={[styles.todayBtn, { backgroundColor: pillBg }]}
            onPress={jumpToday}
          >
            <Text style={[styles.todayText, { color: headerFg }]}>
              {t("calendar.today")}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.navBtn, { backgroundColor: pillBg }]}
            onPress={() => stepPeriod(1)}
            hitSlop={6}
            accessibilityLabel={t("calendar.next")}
          >
            <ChevronRight size={16} color={headerFg} />
          </Pressable>
          <Pressable
            style={styles.periodBtn}
            onPress={() => {
              if (!monthPickerOpen) {
                setPickerYear(cursorDate.getFullYear());
              }
              setMonthPickerOpen((v) => !v);
            }}
            hitSlop={6}
          >
            <Text
              numberOfLines={1}
              style={[styles.periodText, { color: headerFg }]}
            >
              {periodTitle}
            </Text>
            <ChevronDown size={14} color={headerFg} />
          </Pressable>
        </View>

        <View style={[styles.modeSwitch, { backgroundColor: pillBg }]}>
          <Pressable
            style={[
              styles.modeTab,
              mode === "month" && { backgroundColor: palette.card },
            ]}
            onPress={() => setMode("month")}
          >
            <Text
              style={[
                styles.modeTabText,
                { color: mode === "month" ? palette.text : headerFg },
              ]}
            >
              {t("calendar.month")}
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.modeTab,
              mode === "week" && { backgroundColor: palette.card },
            ]}
            onPress={() => {
              setCursorISO(selectedDate);
              setMode("week");
            }}
          >
            <Text
              style={[
                styles.modeTabText,
                { color: mode === "week" ? palette.text : headerFg },
              ]}
            >
              {t("calendar.week")}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* 年月快速选择器 */}
      {monthPickerOpen ? (
        <View
          style={[
            styles.monthPickerCard,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <View style={styles.mpHead}>
            <Pressable
              style={styles.mpNavBtn}
              onPress={() => setPickerYear((y) => y - 1)}
              hitSlop={8}
            >
              <ChevronLeft size={16} color={palette.textSecondary} />
            </Pressable>
            <Text style={[styles.mpYearText, { color: palette.text }]}>
              {isZh ? `${pickerYear}年` : String(pickerYear)}
            </Text>
            <Pressable
              style={styles.mpNavBtn}
              onPress={() => setPickerYear((y) => y + 1)}
              hitSlop={8}
            >
              <ChevronRight size={16} color={palette.textSecondary} />
            </Pressable>
          </View>
          <View style={styles.mpGrid}>
            {Array.from({ length: 12 }, (_, m) => {
              const isActive =
                pickerYear === cursorDate.getFullYear() &&
                m === cursorDate.getMonth();
              return (
                <Pressable
                  key={m}
                  style={[
                    styles.mpItem,
                    isActive && { backgroundColor: accentColor },
                  ]}
                  onPress={() => {
                    const target = dateToISO(new Date(pickerYear, m, 1));
                    setCursorISO(target);
                    if (mode === "week") onSelectDate(target);
                    setMonthPickerOpen(false);
                  }}
                >
                  <Text
                    style={[
                      styles.mpItemText,
                      { color: isActive ? "#ffffff" : palette.text },
                    ]}
                  >
                    {isZh ? `${m + 1}月` : EN_MONTH_SHORT[m]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* 月历 / 周条卡片 */}
      <View
        style={[
          styles.calendarCard,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        <View style={styles.weekdayRow}>
          {weekdayLabels.map((label) => (
            <Text
              key={label}
              style={[styles.weekdayText, { color: palette.textSecondary }]}
            >
              {label}
            </Text>
          ))}
        </View>

        <View style={styles.grid}>
          {cells.map((cell) => {
            const items = tasksByDate.get(cell.iso) ?? [];
            const isSelected = cell.iso === selectedDate;
            const isToday = cell.iso === today;
            const badge = isZh ? getChineseDayBadge(cell.iso) : null;
            const hasOverdue = items.some(
              (item) => !item.completed && item.dueDate && item.dueDate < today,
            );
            const hasActive = items.some((item) => !item.completed);
            const hasDone = items.some((item) => item.completed);
            const subLabel =
              mode === "month" && isZh ? getChineseDaySubLabel(cell.iso) : null;

            return (
              <Pressable
                key={cell.iso}
                style={[
                  styles.cell,
                  mode === "week" && styles.weekCell,
                  isSelected && {
                    backgroundColor: accentColor,
                    borderRadius: 10,
                  },
                ]}
                onPress={() => {
                  onSelectDate(cell.iso);
                  if (!cell.inMonth) setCursorISO(cell.iso);
                }}
              >
                <View style={styles.dayTopRow}>
                  <Text
                    style={[
                      styles.dayNum,
                      {
                        color: isSelected
                          ? "#ffffff"
                          : isToday
                            ? accentColor
                            : cell.inMonth
                              ? palette.text
                              : palette.textMuted,
                      },
                      isToday && !isSelected && styles.dayTodayBold,
                    ]}
                  >
                    {cell.day}
                  </Text>
                  {badge ? (
                    <Text
                      style={[
                        styles.cnBadge,
                        {
                          color: isSelected
                            ? "rgba(255,255,255,0.9)"
                            : badge === "holiday"
                              ? "#059669"
                              : "#dc2626",
                        },
                      ]}
                    >
                      {badge === "holiday"
                        ? t("calendar.holidayBadge")
                        : t("calendar.makeupBadge")}
                    </Text>
                  ) : null}
                </View>

                {subLabel ? (
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.lunarText,
                      {
                        color: isSelected
                          ? "rgba(255,255,255,0.9)"
                          : subLabel.kind === "festival"
                            ? accentColor
                            : palette.textMuted,
                      },
                    ]}
                  >
                    {subLabel.text}
                  </Text>
                ) : null}

                <View style={styles.dotsRow}>
                  {hasOverdue ? (
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: isSelected ? "#ffffff" : "#d13438" },
                      ]}
                    />
                  ) : hasActive ? (
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: isSelected ? "#ffffff" : accentColor },
                      ]}
                    />
                  ) : hasDone ? (
                    <View
                      style={[
                        styles.dot,
                        {
                          backgroundColor: isSelected
                            ? "rgba(255,255,255,0.65)"
                            : palette.textMuted,
                        },
                      ]}
                    />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* 当日标题与已完成开关 */}
      <View style={styles.agendaHead}>
        <Text style={[styles.agendaTitle, { color: headerFg }]}>
          {formatDateHeader(isoToDate(selectedDate), locale)}
        </Text>
        <Pressable
          style={[styles.toggleDoneBtn, { backgroundColor: pillBg }]}
          onPress={() => setShowCompleted((v) => !v)}
        >
          <Text
            style={[
              styles.toggleDoneText,
              { color: headerFg, opacity: showCompleted ? 1 : 0.65 },
            ]}
          >
            {t("calendar.showCompleted")}
          </Text>
        </Pressable>
      </View>

      {/* 当日任务列表 */}
      <FlatList
        data={selectedTasks}
        keyExtractor={keyExtractor}
        renderItem={renderTask}
        style={styles.agendaList}
        contentContainerStyle={styles.agendaContent}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={[styles.emptyText, { color: headerFg }]}>
              {t("calendar.noTasksOnDay")}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: 10,
    gap: 8,
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 4,
  },
  navGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  navBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  todayBtn: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  todayText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  periodText: {
    fontSize: 14,
    fontWeight: "600",
    marginLeft: 2,
    flexShrink: 1,
  },
  modeSwitch: {
    flexDirection: "row",
    padding: 2,
    borderRadius: 8,
    gap: 2,
  },
  modeTab: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  modeTabText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  calendarCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  weekdayRow: {
    flexDirection: "row",
    marginBottom: 4,
  },
  weekdayText: {
    flex: 1,
    textAlign: "center",
    fontSize: 11.5,
    fontWeight: "600",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  cell: {
    width: "14.2857%",
    alignItems: "center",
    paddingVertical: 4,
    minHeight: 46,
    justifyContent: "space-between",
  },
  weekCell: {
    minHeight: 42,
    paddingVertical: 6,
  },
  dayTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  dayNum: {
    fontSize: 14,
    fontWeight: "500",
  },
  dayTodayBold: {
    fontWeight: "800",
  },
  cnBadge: {
    fontSize: 9,
    fontWeight: "700",
  },
  lunarText: {
    fontSize: 9.5,
    marginTop: -1,
  },
  dotsRow: {
    height: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 999,
  },
  agendaHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 6,
  },
  agendaTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  toggleDoneBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 7,
  },
  toggleDoneText: {
    fontSize: 12,
    fontWeight: "500",
  },
  agendaList: {
    flex: 1,
  },
  agendaContent: {
    paddingBottom: 24,
    flexGrow: 1,
  },
  emptyWrap: {
    paddingVertical: 28,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 14,
    opacity: 0.78,
  },
  periodBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    flexShrink: 1,
  },
  monthPickerCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
  },
  mpHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  mpNavBtn: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  mpYearText: {
    fontSize: 14,
    fontWeight: "600",
  },
  mpGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  mpItem: {
    width: "25%",
    height: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  mpItemText: {
    fontSize: 13,
    fontWeight: "500",
  },
});
