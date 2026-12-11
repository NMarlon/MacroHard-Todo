import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Calendar, ChevronDown, ChevronRight } from "lucide-react-native";
import {
  formatSpanProgressLabel,
  isTaskAllDay,
  type Task,
} from "@macrohard-todo/core";
import { useI18n } from "../hooks/useI18n";
import { usePalette } from "../theme/colors";

interface DayEventsCardProps {
  title: string;
  events: Task[];
  anchorDate: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onPressEvent: (task: Task) => void;
  onLongPressEvent: (task: Task) => void;
}

export function DayEventsCard({
  title,
  events,
  anchorDate,
  collapsed,
  onToggleCollapse,
  onPressEvent,
  onLongPressEvent,
}: DayEventsCardProps) {
  const palette = usePalette();
  const { locale, t } = useI18n();

  const sorted = useMemo(
    () =>
      [...events].sort((a, b) => {
        const aAll = isTaskAllDay(a) ? 0 : 1;
        const bAll = isTaskAllDay(b) ? 0 : 1;
        if (aAll !== bAll) return aAll - bAll;
        const aTime = a.startTime ?? a.dueTime ?? "";
        const bTime = b.startTime ?? b.dueTime ?? "";
        if (aTime !== bTime) return aTime.localeCompare(bTime);
        return a.order - b.order;
      }),
    [events],
  );

  const hasTimed = useMemo(
    () => sorted.some((item) => !isTaskAllDay(item)),
    [sorted],
  );

  const cardBg = palette.dark ? "#1d2b3a" : "#f3f8fe";
  const cardBorder = palette.dark
    ? "rgba(71, 158, 245, 0.24)"
    : "rgba(15, 108, 189, 0.16)";
  const rowSep = palette.dark
    ? "rgba(71, 158, 245, 0.16)"
    : "rgba(15, 108, 189, 0.10)";
  const pressedBg = palette.dark
    ? "rgba(71, 158, 245, 0.14)"
    : "rgba(15, 108, 189, 0.08)";

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: cardBg,
          borderColor: cardBorder,
        },
      ]}
    >
      <View style={[styles.leftBar, { backgroundColor: palette.accent }]} />
      <View style={styles.inner}>
        <Pressable
          style={({ pressed }) => [
            styles.header,
            pressed && { backgroundColor: pressedBg },
          ]}
          onPress={onToggleCollapse}
          accessibilityRole="button"
          accessibilityState={{ expanded: !collapsed }}
          accessibilityLabel={title}
        >
          <View style={styles.headerLeft}>
            <Calendar size={13.5} color={palette.accent} />
            <Text style={[styles.headerTitle, { color: palette.accent }]}>
              {title}
            </Text>
            <Text style={[styles.headerCount, { color: palette.textMuted }]}>
              · {sorted.length}
            </Text>
          </View>
          {collapsed ? (
            <ChevronRight size={15} color={palette.textMuted} />
          ) : (
            <ChevronDown size={15} color={palette.textMuted} />
          )}
        </Pressable>

        {!collapsed
          ? sorted.map((task) => {
              const allDay = isTaskAllDay(task);
              const timeText = allDay
                ? t("calendar.allDay")
                : task.startTime && task.dueTime
                  ? `${task.startTime}–${task.dueTime}`
                  : (task.startTime ?? task.dueTime ?? t("calendar.allDay"));
              const spanProgress = formatSpanProgressLabel(
                task,
                anchorDate,
                locale,
              );
              return (
                <Pressable
                  key={task.id}
                  style={({ pressed }) => [
                    styles.row,
                    { borderTopColor: rowSep },
                    pressed && { backgroundColor: pressedBg },
                  ]}
                  onPress={() => onPressEvent(task)}
                  onLongPress={() => onLongPressEvent(task)}
                  delayLongPress={320}
                  accessibilityRole="button"
                  accessibilityLabel={task.title}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.timeText,
                      {
                        width: hasTimed ? 82 : 42,
                        color: palette.accent,
                      },
                    ]}
                  >
                    {timeText}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.titleText, { color: palette.text }]}
                  >
                    {task.title}
                  </Text>
                  {spanProgress ? (
                    <Text
                      numberOfLines={1}
                      style={[styles.metaText, { color: palette.textMuted }]}
                    >
                      {spanProgress}
                    </Text>
                  ) : null}
                  <ChevronRight size={14} color={palette.textMuted} />
                </Pressable>
              );
            })
          : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    marginBottom: 14,
  },
  leftBar: {
    width: 3,
  },
  inner: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: 36,
    paddingHorizontal: 12,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerTitle: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  headerCount: {
    fontSize: 12,
    fontWeight: "500",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 42,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  timeText: {
    width: 82,
    fontSize: 12.5,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  titleText: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
  },
  metaText: {
    fontSize: 12,
  },
});
