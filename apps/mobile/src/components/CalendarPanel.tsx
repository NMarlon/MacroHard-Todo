import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ListRenderItemInfo,
} from "react-native";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Repeat,
} from "lucide-react-native";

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

const HOUR_HEIGHT = 40;
const GUTTER_WIDTH = 44;
const TIMELINE_HEIGHT = 24 * HOUR_HEIGHT;
const MONTH_CHIP_LIMIT = 3;
const CHIP_BG_ALPHA = "1F";
const CHIP_BORDER_ALPHA = "3D";

import {
  activeTasks,
  addDaysISO,
  buildDayTimeBlocks,
  buildWeekSpanLanes,
  calendarMonthGrid,
  calendarWeekDays,
  dateToISO,
  formatCalendarWeekRange,
  formatDateHeader,
  formatYearMonth,
  getChineseDayBadge,
  getChineseDaySubLabel,
  groupTasksByCalendarDate,
  isSpanTask,
  isTaskAllDay,
  isTaskOverdueOnDate,
  isoToDate,
  resolveWeekStartsOn,
  todayISO,
  type CalendarDayCell,
  type CalendarSpanSegment,
  type CalendarTimeBlock,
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

/** #RRGGBB + 两位 alpha → #RRGGBBAA（React Native 支持 8 位 hex） */
function alpha(hex: string, a: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? `${hex}${a}` : hex;
}

function chipTime(task: Task): string | undefined {
  if (isTaskAllDay(task)) return undefined;
  return task.startTime ?? task.dueTime;
}

function isMultiDaySpan(task: Task): boolean {
  return (
    isSpanTask(task) && Boolean(task.dueDate && task.dueDate > task.startDate!)
  );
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
  const { height: windowHeight } = useWindowDimensions();
  const today = todayISO();
  const isZh = locale === "zh-CN";
  const monthChipLimit = windowHeight < 720 ? 2 : MONTH_CHIP_LIMIT;

  const [mode, setMode] = useState<"month" | "week">("month");
  const [cursorISO, setCursorISO] = useState(today);
  const [showCompleted, setShowCompleted] = useState(true);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => isoToDate(today).getFullYear());
  const [nowMinutes, setNowMinutes] = useState(() => {
    const n = new Date();
    return n.getHours() * 60 + n.getMinutes();
  });
  const timelineRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const timelineScrolled = useRef(false);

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

  const visibleTasks = useMemo(
    () => activeTasks(db).filter((task) => showCompleted || !task.completed),
    [db, showCompleted],
  );

  const weekDates = useMemo(
    () => weekCells.map((cell) => cell.iso),
    [weekCells],
  );

  const allDayLanes = useMemo(
    () =>
      buildWeekSpanLanes(
        visibleTasks.filter(
          (task) => isTaskAllDay(task) || isMultiDaySpan(task),
        ),
        weekDates,
      ),
    [visibleTasks, weekDates],
  );

  const allDayLaneCount = useMemo(
    () =>
      allDayLanes.reduce((max, seg) => Math.max(max, seg.lane + 1), 0),
    [allDayLanes],
  );

  const weekBlocks = useMemo(
    () => weekDates.map((iso) => buildDayTimeBlocks(visibleTasks, iso)),
    [visibleTasks, weekDates],
  );

  const selectedTasks = useMemo(
    () => tasksByDate.get(selectedDate) ?? [],
    [tasksByDate, selectedDate],
  );

  useEffect(() => {
    if (mode !== "week") {
      timelineScrolled.current = false;
      return;
    }
    const updateNow = () => {
      const n = new Date();
      setNowMinutes(n.getHours() * 60 + n.getMinutes());
    };
    // 进入周视图时立即刷新，避免显示上一次进入时的旧时间线
    updateNow();
    const timer = setInterval(updateNow, 60_000);
    return () => clearInterval(timer);
  }, [mode]);

  useEffect(() => {
    if (mode !== "week" || timelineScrolled.current) return;
    timelineScrolled.current = true;
    const id = setTimeout(() => {
      timelineRef.current?.scrollTo({
        y: 8 * HOUR_HEIGHT - 16,
        animated: false,
      });
    }, 0);
    return () => clearTimeout(id);
  }, [mode]);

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

      {mode === "month" ? (
        <>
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
              {monthCells.map((cell) => (
                <MonthCell
                  key={cell.iso}
                  cell={cell}
                  items={tasksByDate.get(cell.iso) ?? []}
                  chipLimit={monthChipLimit}
                  isZh={isZh}
                  isToday={cell.iso === today}
                  isSelected={selectedDate === cell.iso}
                  accentColor={accentColor}
                  today={today}
                  onSelectDate={() => {
                    onSelectDate(cell.iso);
                    if (!cell.inMonth) setCursorISO(cell.iso);
                  }}
                  onOpenTask={onOpenTask}
                  onLongPressTask={onLongPressTask}
                />
              ))}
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
        </>
      ) : (
        <View style={styles.weekRoot}>
          {/* 7 天日期行 */}
          <View style={styles.weekHeaderRow}>
            <View style={{ width: GUTTER_WIDTH }} />
            {weekCells.map((cell) => {
              const isToday = cell.iso === today;
              const isSelected = selectedDate === cell.iso;
              const entry = weekdayLabels[weekCells.indexOf(cell)];
              return (
                <Pressable
                  key={cell.iso}
                  style={styles.weekHeadCell}
                  onPress={() => onSelectDate(cell.iso)}
                  accessibilityRole="button"
                  accessibilityLabel={`${entry} ${cell.day}`}
                >
                  <Text
                    style={[
                      styles.weekHeadWeekday,
                      { color: isSelected ? accentColor : palette.textMuted },
                    ]}
                    numberOfLines={1}
                  >
                    {entry}
                  </Text>
                  <Text
                    style={[
                      styles.weekHeadDay,
                      {
                        color: isSelected
                          ? accentColor
                          : isToday
                            ? palette.danger
                            : palette.text,
                      },
                      (isToday || isSelected) && styles.weekHeadDayBold,
                    ]}
                  >
                    {cell.day}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 全天 / 跨天条 */}
          <View style={styles.allDayRow}>
            <Text style={[styles.allDayLabel, { color: palette.textMuted }]}>
              {t("calendar.allDay")}
            </Text>
            <View
              style={[
                styles.allDayLanes,
                { minHeight: Math.max(24, allDayLaneCount * 20 + 4) },
              ]}
            >
              {allDayLanes.map((segment) => (
                <AllDayBar
                  key={`${segment.task.id}:${segment.startCol}`}
                  segment={segment}
                  accentColor={accentColor}
                  today={today}
                  onOpenTask={onOpenTask}
                  onLongPressTask={onLongPressTask}
                />
              ))}
            </View>
          </View>

          {/* 24 小时时间轴 */}
          <ScrollView
            ref={timelineRef}
            style={styles.timelineScroll}
            contentContainerStyle={styles.timelineContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.timelineInner}>
              <View style={styles.timeGutter}>
                {Array.from({ length: 24 }, (_, hour) => (
                  <View
                    key={hour}
                    style={[styles.hourCell, { height: HOUR_HEIGHT }]}
                  >
                    {hour > 0 ? (
                      <Text
                        style={[styles.hourText, { color: palette.textMuted }]}
                      >
                        {String(hour).padStart(2, "0")}:00
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>

              <View style={styles.dayColumns}>
                {weekCells.map((cell, idx) => (
                  <View
                    key={cell.iso}
                    style={[
                      styles.dayColumn,
                      { borderColor: palette.border },
                      cell.iso === today && {
                        backgroundColor: alpha(accentColor, "08"),
                      },
                    ]}
                  >
                    {Array.from({ length: 24 }, (_, hour) => (
                      <View
                        key={hour}
                        style={[
                          styles.hourSlot,
                          {
                            height: HOUR_HEIGHT,
                            borderColor: palette.border,
                          },
                        ]}
                      />
                    ))}
                    {cell.iso === today ? (
                      <View
                        style={[
                          styles.nowLine,
                          {
                            top: (nowMinutes / 60) * HOUR_HEIGHT,
                            backgroundColor: palette.danger,
                          },
                        ]}
                      />
                    ) : null}
                    {weekBlocks[idx].map((block) => (
                      <TimeBlock
                        key={`${block.task.id}:${block.startMinutes}`}
                        block={block}
                        accentColor={accentColor}
                        today={today}
                        onOpenTask={onOpenTask}
                        onLongPressTask={onLongPressTask}
                        onToggleComplete={onToggleComplete}
                      />
                    ))}
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>
        </View>
      )}
    </View>
  );
}

/* ---------------- 月视图任务卡 ---------------- */

const MonthCell = memo(function MonthCell({
  cell,
  items,
  chipLimit,
  isZh,
  isToday,
  isSelected,
  accentColor,
  today,
  onSelectDate,
  onOpenTask,
  onLongPressTask,
}: {
  cell: CalendarDayCell;
  items: Task[];
  chipLimit: number;
  isZh: boolean;
  isToday: boolean;
  isSelected: boolean;
  accentColor: string;
  today: string;
  onSelectDate: () => void;
  onOpenTask: (task: Task) => void;
  onLongPressTask: (task: Task) => void;
}) {
  const palette = usePalette();
  const { t } = useI18n();
  const badge = isZh ? getChineseDayBadge(cell.iso) : null;
  const subLabel = isZh ? getChineseDaySubLabel(cell.iso) : null;
  const shown = items.slice(0, chipLimit);
  const overflow = items.length - shown.length;

  return (
    <Pressable
      style={[
        styles.cell,
        isSelected && { backgroundColor: accentColor, borderRadius: 10 },
      ]}
      onPress={onSelectDate}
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

      <View style={styles.chips}>
        {shown.map((task) => (
          <TaskChip
            key={task.id}
            task={task}
            isSelected={isSelected}
            accentColor={accentColor}
            today={today}
            onOpenTask={onOpenTask}
            onLongPressTask={onLongPressTask}
          />
        ))}
        {overflow > 0 ? (
          <Text
            style={[
              styles.chipMore,
              {
                color: isSelected
                  ? "rgba(255,255,255,0.85)"
                  : palette.textMuted,
              },
            ]}
          >
            +{overflow}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
});

function TaskChip({
  task,
  isSelected,
  accentColor,
  today,
  onOpenTask,
  onLongPressTask,
}: {
  task: Task;
  isSelected: boolean;
  accentColor: string;
  today: string;
  onOpenTask: (task: Task) => void;
  onLongPressTask: (task: Task) => void;
}) {
  const palette = usePalette();
  const { t } = useI18n();
  const time = chipTime(task);
  const overdue = isTaskOverdueOnDate(task, today);
  const textColor = isSelected
    ? task.completed
      ? "rgba(255,255,255,0.65)"
      : "#ffffff"
    : task.completed
      ? palette.textMuted
      : overdue
        ? palette.danger
        : accentColor;
  const backgroundColor = isSelected
    ? "rgba(255,255,255,0.16)"
    : task.completed
      ? "rgba(128,128,128,0.10)"
      : overdue
        ? "rgba(209,52,56,0.16)"
        : alpha(accentColor, CHIP_BG_ALPHA);
  const borderColor = isSelected
    ? "rgba(255,255,255,0.32)"
    : task.completed
      ? palette.border
      : overdue
        ? "rgba(209,52,56,0.55)"
        : alpha(accentColor, CHIP_BORDER_ALPHA);

  return (
    <Pressable
      style={[
        styles.chip,
        { backgroundColor, borderColor },
        task.completed && styles.chipDone,
      ]}
      onPress={() => onOpenTask(task)}
      onLongPress={() => onLongPressTask(task)}
      delayLongPress={320}
      accessibilityRole="button"
      accessibilityLabel={`${time ? `${time} ` : ""}${task.title}`}
    >
      {time ? (
        <Text style={[styles.chipTime, { color: textColor }]}>{time}</Text>
      ) : null}
      <Text
        numberOfLines={1}
        style={[
          styles.chipTitle,
          { color: textColor },
          task.completed && styles.chipTitleDone,
        ]}
      >
        {task.title}
      </Text>
      {task.recurrence ? (
        <Repeat
          size={9}
          strokeWidth={2.2}
          color={textColor}
          accessibilityLabel={t("task.repeating")}
        />
      ) : null}
    </Pressable>
  );
}

/* ---------------- 周视图 ---------------- */

function AllDayBar({
  segment,
  accentColor,
  today,
  onOpenTask,
  onLongPressTask,
}: {
  segment: CalendarSpanSegment;
  accentColor: string;
  today: string;
  onOpenTask: (task: Task) => void;
  onLongPressTask: (task: Task) => void;
}) {
  const palette = usePalette();
  const { t } = useI18n();
  const { task } = segment;
  const overdue = isTaskOverdueOnDate(task, today);
  const textColor = task.completed
    ? palette.textMuted
    : overdue
      ? palette.danger
      : accentColor;
  const backgroundColor = task.completed
    ? "rgba(128,128,128,0.10)"
    : overdue
      ? "rgba(209,52,56,0.16)"
      : alpha(accentColor, CHIP_BG_ALPHA);
  const borderColor = task.completed
    ? palette.border
    : overdue
      ? "rgba(209,52,56,0.55)"
      : alpha(accentColor, CHIP_BORDER_ALPHA);

  return (
    <Pressable
      style={[
        styles.allDayBar,
        {
          left: `${(segment.startCol / 7) * 100}%`,
          width: `${(segment.spanCols / 7) * 100}%`,
          top: segment.lane * 20,
          backgroundColor,
          borderColor,
        },
        task.completed && styles.chipDone,
      ]}
      onPress={() => onOpenTask(task)}
      onLongPress={() => onLongPressTask(task)}
      delayLongPress={320}
      accessibilityRole="button"
      accessibilityLabel={task.title}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.allDayBarTitle,
          { color: textColor },
          task.completed && styles.chipTitleDone,
        ]}
      >
        {task.title}
      </Text>
      {task.recurrence ? (
        <Repeat
          size={9}
          strokeWidth={2.2}
          color={textColor}
          accessibilityLabel={t("task.repeating")}
        />
      ) : null}
    </Pressable>
  );
}

function TimeBlock({
  block,
  accentColor,
  today,
  onOpenTask,
  onLongPressTask,
  onToggleComplete,
}: {
  block: CalendarTimeBlock;
  accentColor: string;
  today: string;
  onOpenTask: (task: Task) => void;
  onLongPressTask: (task: Task) => void;
  onToggleComplete: (taskId: string) => void;
}) {
  const palette = usePalette();
  const { t } = useI18n();
  const { task } = block;
  const overdue = isTaskOverdueOnDate(task, today);
  const textColor = task.completed
    ? palette.textMuted
    : overdue
      ? palette.danger
      : accentColor;
  const backgroundColor = task.completed
    ? "rgba(128,128,128,0.10)"
    : overdue
      ? "rgba(209,52,56,0.16)"
      : alpha(accentColor, CHIP_BG_ALPHA);
  const borderColor = task.completed
    ? palette.border
    : overdue
      ? "rgba(209,52,56,0.55)"
      : alpha(accentColor, CHIP_BORDER_ALPHA);
  const height = Math.max(
    18,
    ((block.endMinutes - block.startMinutes) / 60) * HOUR_HEIGHT - 1,
  );
  const timeRange =
    task.startTime && task.dueTime
      ? `${task.startTime}–${task.dueTime}`
      : (task.startTime ?? task.dueTime ?? "");

  return (
    <Pressable
      style={[
        styles.timeBlock,
        {
          top: (block.startMinutes / 60) * HOUR_HEIGHT,
          height,
          backgroundColor,
          borderColor,
        },
        task.completed && styles.chipDone,
      ]}
      onPress={() => onOpenTask(task)}
      onLongPress={() => onLongPressTask(task)}
      delayLongPress={320}
      accessibilityRole="button"
      accessibilityLabel={`${timeRange} ${task.title}`}
    >
      <View style={styles.timeBlockHead}>
        <Pressable
          style={[
            styles.blockCheck,
            {
              borderColor: task.completed ? accentColor : textColor,
              backgroundColor: task.completed ? accentColor : "transparent",
            },
          ]}
          onPress={(event) => {
            event.stopPropagation();
            onToggleComplete(task.id);
          }}
          hitSlop={6}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: task.completed }}
          accessibilityLabel={
            task.completed ? t("task.uncomplete") : t("task.complete")
          }
        >
          {task.completed ? (
            <Text style={styles.blockCheckMark}>✓</Text>
          ) : null}
        </Pressable>
        <Text
          numberOfLines={1}
          style={[
            styles.timeBlockTitle,
            { color: textColor },
            task.completed && styles.chipTitleDone,
          ]}
        >
          {task.title}
        </Text>
        {task.recurrence ? (
          <Repeat
            size={9}
            strokeWidth={2.2}
            color={textColor}
            accessibilityLabel={t("task.repeating")}
          />
        ) : null}
      </View>
      {height >= 30 ? (
        <Text
          numberOfLines={1}
          style={[styles.timeBlockTime, { color: textColor }]}
        >
          {timeRange}
        </Text>
      ) : null}
    </Pressable>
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
  periodBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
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
  calendarCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    paddingHorizontal: 4,
    flexShrink: 0,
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
    alignItems: "stretch",
    paddingVertical: 3,
    paddingHorizontal: 2,
    minHeight: 62,
    justifyContent: "flex-start",
  },
  dayTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    minHeight: 14,
  },
  dayNum: {
    fontSize: 12.5,
    fontWeight: "500",
  },
  dayTodayBold: {
    fontWeight: "800",
  },
  cnBadge: {
    fontSize: 8,
    fontWeight: "700",
  },
  lunarText: {
    fontSize: 8,
    textAlign: "center",
    marginTop: -1,
  },
  chips: {
    marginTop: 2,
    gap: 1,
    minWidth: 0,
  },
  chip: {
    height: 15,
    borderRadius: 3,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 3,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    overflow: "hidden",
    minWidth: 0,
  },
  chipTime: {
    fontSize: 7.5,
    fontWeight: "600",
    flexShrink: 0,
  },
  chipTitle: {
    fontSize: 8.5,
    fontWeight: "500",
    flexShrink: 1,
    minWidth: 0,
  },
  chipTitleDone: {
    textDecorationLine: "line-through",
  },
  chipDone: {
    opacity: 0.72,
  },
  chipMore: {
    fontSize: 8,
    fontWeight: "600",
    textAlign: "center",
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
  weekRoot: {
    flex: 1,
    minHeight: 0,
  },
  weekHeaderRow: {
    flexDirection: "row",
    alignItems: "stretch",
    paddingBottom: 4,
  },
  weekHeadCell: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 2,
  },
  weekHeadWeekday: {
    fontSize: 10.5,
    fontWeight: "500",
  },
  weekHeadDay: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 1,
  },
  weekHeadDayBold: {
    fontWeight: "800",
  },
  allDayRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 3,
    minHeight: 28,
  },
  allDayLabel: {
    width: GUTTER_WIDTH,
    fontSize: 9.5,
    textAlign: "left",
    paddingLeft: 2,
    paddingTop: 4,
  },
  allDayLanes: {
    flex: 1,
    position: "relative",
  },
  allDayBar: {
    position: "absolute",
    height: 18,
    borderRadius: 3,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 3,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    overflow: "hidden",
  },
  allDayBarTitle: {
    fontSize: 9,
    fontWeight: "500",
    flexShrink: 1,
    minWidth: 0,
  },
  timelineScroll: {
    flex: 1,
  },
  timelineContent: {
    minHeight: TIMELINE_HEIGHT,
  },
  timelineInner: {
    flexDirection: "row",
    height: TIMELINE_HEIGHT,
  },
  timeGutter: {
    width: GUTTER_WIDTH,
  },
  hourCell: {
    justifyContent: "flex-start",
  },
  hourText: {
    fontSize: 9,
    marginTop: -5,
    paddingLeft: 2,
  },
  dayColumns: {
    flex: 1,
    flexDirection: "row",
  },
  dayColumn: {
    flex: 1,
    position: "relative",
    borderLeftWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  hourSlot: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderStyle: "dashed",
  },
  nowLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1.5,
    zIndex: 5,
  },
  timeBlock: {
    position: "absolute",
    left: 1,
    right: 1,
    zIndex: 3,
    borderRadius: 3,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 2,
    paddingVertical: 1,
    overflow: "hidden",
  },
  timeBlockHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    minWidth: 0,
  },
  blockCheck: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 1.2,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  blockCheckMark: {
    fontSize: 7,
    lineHeight: 9,
    color: "#ffffff",
    fontWeight: "700",
  },
  timeBlockTitle: {
    fontSize: 9,
    fontWeight: "600",
    flexShrink: 1,
    minWidth: 0,
  },
  timeBlockTime: {
    fontSize: 8,
    marginTop: 1,
    opacity: 0.85,
  },
});
