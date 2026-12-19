import { Fragment, memo, useCallback, useMemo, useRef, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { RectButton } from "react-native-gesture-handler";
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";
import {
  Bell,
  Calendar,
  CalendarCheck,
  Check,
  FileText,
  Hourglass,
  FolderInput,
  Paperclip,
  Repeat,
  Star,
  Sun,
  Sunrise,
  Trash2,
} from "lucide-react-native";
import {
  dateToISO,
  dueDateLabel,
  formatSpanProgressLabel,
  formatTaskScheduleLabel,
  isEventTask,
  isTaskInMyDay,
  isTaskOverdueOnDate,
  primaryReminderAt,
  resolveTaskReminderTimestamps,
  splitHighlightSegments,
  todayISO,
  tomorrowISO,
  type MessageKey,
  type SearchMatchField,
  type SearchMatchSnippet,
  type Task,
} from "@macrohard-todo/core";
import { useI18n } from "../hooks/useI18n";
import { usePalette } from "../theme/colors";

interface SwipeableTaskCardProps {
  task: Task;
  accentColor: string;
  today?: string;
  tomorrow?: string;
  listName?: string;
  showListName?: boolean;
  showMyDay?: boolean;
  includeDueToday?: boolean;
  includeOverdue?: boolean;
  highlightQuery?: string;
  matchSnippet?: SearchMatchSnippet | null;
  onPress: (task: Task) => void;
  onLongPress?: (task: Task) => void;
  onToggleComplete: (taskId: string) => void;
  onToggleStar: (taskId: string) => void;
  onToggleMyDay: (task: Task) => void;
  onMoveToList: (task: Task) => void;
  onDelete: (task: Task) => void;
}

const SNIPPET_LABEL_KEY: Record<SearchMatchField, MessageKey> = {
  title: "common.search",
  note: "search.matchNote",
  step: "search.matchStep",
  tag: "search.matchTag",
  attachment: "search.matchAttachment",
  list: "search.matchList",
};

function renderHighlightedText(text: string, query?: string): ReactNode {
  if (!query?.trim()) return text;
  const segments = splitHighlightSegments(text, query);
  if (segments.length === 1 && !segments[0].match) return text;
  return segments.map((seg, idx) =>
    seg.match ? (
      <Text key={idx} style={styles.highlight}>
        {seg.text}
      </Text>
    ) : (
      <Fragment key={idx}>{seg.text}</Fragment>
    ),
  );
}

export const SwipeableTaskCard = memo(function SwipeableTaskCard({
  task,
  accentColor,
  today: todayProp,
  tomorrow: tomorrowProp,
  listName,
  showListName,
  showMyDay = true,
  includeDueToday = true,
  includeOverdue = false,
  highlightQuery,
  matchSnippet,
  onPress,
  onLongPress,
  onToggleComplete,
  onToggleStar,
  onToggleMyDay,
  onMoveToList,
  onDelete,
}: SwipeableTaskCardProps) {
  const palette = usePalette();
  const { locale, t } = useI18n();
  const swipeRef = useRef<SwipeableMethods | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchMovedRef = useRef(false);
  const today = todayProp ?? todayISO();

  const { activeStepsCount, doneStepsCount } = useMemo(() => {
    let active = 0;
    let done = 0;
    for (const s of task.steps) {
      if (s.deletedAt) continue;
      active++;
      if (s.completed) done++;
    }
    return { activeStepsCount: active, doneStepsCount: done };
  }, [task.steps]);

  const attachmentCount = useMemo(
    () => (task.attachments ?? []).filter((a) => !a.deletedAt).length,
    [task.attachments],
  );
  const { reminderCount, primaryReminderTs } = useMemo(() => {
    const stamps = resolveTaskReminderTimestamps(task);
    return {
      reminderCount: stamps.length,
      primaryReminderTs:
        stamps.length > 0 ? (primaryReminderAt(task) ?? stamps[0]) : undefined,
    };
  }, [task]);
  const dueText = useMemo(
    () => formatTaskScheduleLabel(task, locale, today),
    [task, locale, today],
  );
  const spanProgress = useMemo(
    () =>
      isEventTask(task) || !task.completed
        ? formatSpanProgressLabel(task, today, locale)
        : null,
    [task, today, locale],
  );
  const pastDue = useMemo(
    () => isTaskOverdueOnDate(task, today),
    [task, today],
  );
  const overdue = !task.completed && pastDue;
  const isEvent = isEventTask(task);
  const eventEnd = task.dueDate ?? task.startDate;
  const isPastEvent = isEvent && Boolean(eventEnd && eventEnd < today);
  const isDueToday = !task.completed && !isEvent && task.dueDate === today;
  const recurringOverdue = overdue && Boolean(task.recurrence);
  const manuallyInMyDay = task.myDay === today;
  const inMyDay = isTaskInMyDay(task, today, {
    includeDueToday,
    includeOverdue,
  });
  const tomorrow = useMemo(
    () => tomorrowProp ?? tomorrowISO(today),
    [tomorrowProp, today],
  );
  const inTomorrow = task.myDay === tomorrow;

  const handlePress = useCallback(() => {
    if (touchMovedRef.current) return;
    onPress(task);
  }, [onPress, task]);
  const handleLongPress = useMemo(
    () =>
      onLongPress
        ? () => {
            void Haptics.impactAsync(
              Haptics.ImpactFeedbackStyle.Medium,
            ).catch(() => {});
            onLongPress(task);
          }
        : undefined,
    [onLongPress, task],
  );
  const handleToggleComplete = useCallback(
    () => onToggleComplete(task.id),
    [onToggleComplete, task.id],
  );
  const handleToggleStar = useCallback(
    () => onToggleStar(task.id),
    [onToggleStar, task.id],
  );

  const handleSwipeMyDay = useCallback(() => {
    swipeRef.current?.close();
    onToggleMyDay(task);
  }, [onToggleMyDay, task]);

  const handleSwipeMove = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    swipeRef.current?.close();
    onMoveToList(task);
  }, [onMoveToList, task]);

  const handleSwipeDelete = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    swipeRef.current?.close();
    onDelete(task);
  }, [onDelete, task]);

  const renderLeftActions = useCallback(
    () => (
      <View style={styles.leftActions}>
        {!isEvent ? (
          <RectButton
            style={[
              styles.actionBox,
              { backgroundColor: palette.swipeMyDay },
            ]}
            onPress={handleSwipeMyDay}
            accessibilityLabel={
              manuallyInMyDay ? t("task.removeFromMyDayShort") : t("task.addToMyDay")
            }
          >
            <Sun size={20} color="#ffffff" />
            <Text style={styles.actionLabel}>
              {manuallyInMyDay ? t("task.swipeRemove") : t("view.myday")}
            </Text>
          </RectButton>
        ) : null}
        <RectButton
          style={[
            styles.actionBox,
            { backgroundColor: palette.swipeMove },
          ]}
          onPress={handleSwipeMove}
          accessibilityLabel={t("list.moveToList")}
        >
          <FolderInput size={20} color="#ffffff" />
          <Text style={styles.actionLabel}>{t("task.swipeMove")}</Text>
        </RectButton>
      </View>
    ),
    [
      isEvent,
      palette.swipeMyDay,
      palette.swipeMove,
      manuallyInMyDay,
      handleSwipeMyDay,
      handleSwipeMove,
      t,
    ],
  );

  const renderRightActions = useCallback(
    () => (
      <RectButton
        style={[
          styles.actionBox,
          styles.rightAction,
          { backgroundColor: palette.swipeDelete },
        ]}
        onPress={handleSwipeDelete}
        accessibilityLabel={t(isEvent ? "event.delete" : "task.delete")}
      >
        <Trash2 size={20} color="#ffffff" />
        <Text style={styles.actionLabel}>{t("common.delete")}</Text>
      </RectButton>
    ),
    [isEvent, palette.swipeDelete, handleSwipeDelete, t],
  );

  const metaItems: { key: string; node: ReactNode }[] = [];

  if (!isEvent && showMyDay && inMyDay) {
    metaItems.push({
      key: "myday",
      node: (
        <View style={styles.metaChip}>
          <Sun size={12} color={palette.textSecondary} />
          <Text style={[styles.metaText, { color: palette.textSecondary }]}>
            {t("view.myday")}
          </Text>
        </View>
      ),
    });
  } else if (!isEvent && showMyDay && inTomorrow) {
    metaItems.push({
      key: "tomorrow",
      node: (
        <View style={styles.metaChip}>
          <Sunrise size={12} color={palette.textSecondary} />
          <Text style={[styles.metaText, { color: palette.textSecondary }]}>
            {t("view.tomorrow")}
          </Text>
        </View>
      ),
    });
  }

  if (showListName && listName) {
    metaItems.push({
      key: "list",
      node: (
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[
            styles.metaText,
            styles.metaListName,
            { color: palette.textSecondary },
          ]}
        >
          {listName}
        </Text>
      ),
    });
  }

  if (!isEvent && activeStepsCount > 0) {
    metaItems.push({
      key: "steps",
      node: (
        <View style={styles.metaChip}>
          {doneStepsCount === activeStepsCount ? (
            <Check size={12} color={palette.textSecondary} strokeWidth={2.5} />
          ) : null}
          <Text style={[styles.metaText, { color: palette.textSecondary }]}>
            {doneStepsCount}/{activeStepsCount}
          </Text>
        </View>
      ),
    });
  }

  if (dueText) {
    const dueColor = overdue
      ? palette.danger
      : isDueToday
        ? accentColor
        : palette.textSecondary;
    metaItems.push({
      key: "due",
      node: (
        <View style={styles.metaChip}>
          <Calendar size={12} color={dueColor} />
          <Text style={[styles.metaText, { color: dueColor }]}>{dueText}</Text>
          {task.recurrence && !isEvent ? (
            <Repeat size={11.5} color={dueColor} />
          ) : null}
        </View>
      ),
    });
  } else if (task.recurrence && !isEvent) {
    metaItems.push({
      key: "repeat",
      node: <Repeat size={12} color={palette.textSecondary} />,
    });
  }

  if (spanProgress) {
    metaItems.push({
      key: "spanProgress",
      node: (
        <View style={styles.metaChip}>
          <Hourglass size={12} color={palette.textSecondary} />
          <Text style={[styles.metaText, { color: palette.textSecondary }]}>
            {spanProgress}
          </Text>
        </View>
      ),
    });
  }

  if (reminderCount > 0) {
    const reminderDate =
      !dueText && primaryReminderTs != null
        ? dueDateLabel(dateToISO(new Date(primaryReminderTs)), locale)
        : null;
    metaItems.push({
      key: "reminder",
      node: (
        <View style={styles.metaChip}>
          <Bell size={12} color={palette.textSecondary} />
          {reminderDate ? (
            <Text style={[styles.metaText, { color: palette.textSecondary }]}>
              {reminderDate}
            </Text>
          ) : reminderCount > 1 ? (
            <Text style={[styles.metaText, { color: palette.textSecondary }]}>
              {reminderCount}
            </Text>
          ) : null}
        </View>
      ),
    });
  }

  if (attachmentCount > 0) {
    metaItems.push({
      key: "attachments",
      node: (
        <View style={styles.metaChip}>
          <Paperclip size={12} color={palette.textSecondary} />
          {attachmentCount > 1 ? (
            <Text style={[styles.metaText, { color: palette.textSecondary }]}>
              {attachmentCount}
            </Text>
          ) : null}
        </View>
      ),
    });
  }

  if (task.notes?.trim()) {
    const notesOnly = metaItems.length === 0;
    metaItems.push({
      key: "notes",
      node: (
        <View style={styles.metaChip}>
          <FileText size={12} color={palette.textSecondary} />
          {notesOnly ? (
            <Text style={[styles.metaText, { color: palette.textSecondary }]}>
              {t("task.notes")}
            </Text>
          ) : null}
        </View>
      ),
    });
  }

  const isDone = (!isEvent && task.completed) || isPastEvent;

  return (
    <View style={styles.wrapper}>
      <ReanimatedSwipeable
        ref={swipeRef}
        overshootLeft={false}
        overshootRight={false}
        friction={2}
        dragOffsetFromLeft={28}
        dragOffsetFromRight={-28}
        leftThreshold={52}
        rightThreshold={52}
        renderLeftActions={renderLeftActions}
        renderRightActions={renderRightActions}
      >
        <Pressable
          style={[
            styles.card,
            { backgroundColor: palette.card },
            recurringOverdue && {
              borderBottomWidth: 2,
              borderBottomColor: palette.dark ? "#8b6d1f" : "#d99a1e",
            },
          ]}
          onTouchStart={(e) => {
            const p = e.nativeEvent;
            touchStartRef.current = { x: p.pageX, y: p.pageY };
            touchMovedRef.current = false;
          }}
          onTouchMove={(e) => {
            const start = touchStartRef.current;
            if (!start || touchMovedRef.current) return;
            const p = e.nativeEvent;
            if (Math.abs(p.pageX - start.x) > 8 || Math.abs(p.pageY - start.y) > 8) {
              touchMovedRef.current = true;
            }
          }}
          onPress={handlePress}
          onLongPress={handleLongPress}
          delayLongPress={320}
        >
          {isEvent ? (
            <View style={styles.eventIcon}>
              {isPastEvent ? (
                <CalendarCheck size={20} color={palette.textMuted} />
              ) : (
                <Calendar size={20} color={palette.textMuted} />
              )}
            </View>
          ) : (
            <Pressable
              style={[
                styles.checkCircle,
                {
                  borderColor: task.completed ? accentColor : palette.textMuted,
                  backgroundColor: task.completed ? accentColor : "transparent",
                },
              ]}
              onPress={handleToggleComplete}
              hitSlop={10}
              accessibilityLabel={
                task.completed ? t("task.uncomplete") : t("task.complete")
              }
            >
              {task.completed ? (
                <Check
                  size={14}
                  color={palette.dark ? "#161618" : "#ffffff"}
                  strokeWidth={3}
                />
              ) : null}
            </Pressable>
          )}

          <View style={styles.body}>
            <Text
              numberOfLines={2}
              style={[
                styles.title,
                { color: isDone ? palette.textMuted : palette.text },
                isDone && styles.titleDone,
              ]}
            >
              {renderHighlightedText(task.title, highlightQuery)}
            </Text>

            {metaItems.length > 0 ? (
              <View style={styles.metaRow}>
                {metaItems.map((item) => (
                  <Fragment key={item.key}>{item.node}</Fragment>
                ))}
              </View>
            ) : null}

            {matchSnippet ? (
              <View style={styles.snippetRow}>
                <Text
                  style={[
                    styles.snippetLabel,
                    {
                      backgroundColor: palette.bgGrouped,
                      color: palette.textMuted,
                    },
                  ]}
                >
                  {t(SNIPPET_LABEL_KEY[matchSnippet.field])}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.snippetText, { color: palette.textSecondary }]}
                >
                  {renderHighlightedText(matchSnippet.text, highlightQuery)}
                </Text>
              </View>
            ) : null}
          </View>

          <Pressable
            onPress={handleToggleStar}
            hitSlop={10}
            accessibilityLabel={
              task.importance === "high"
                ? t("task.unmarkImportant")
                : t("task.markImportant")
            }
          >
            <Star
              size={20}
              color={task.importance === "high" ? accentColor : palette.textMuted}
              fill={task.importance === "high" ? accentColor : "transparent"}
            />
          </Pressable>
        </Pressable>
      </ReanimatedSwipeable>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 5,
    borderRadius: 10,
    overflow: "hidden",
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  eventIcon: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 16,
    lineHeight: 22,
  },
  titleDone: {
    textDecorationLine: "line-through",
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 10,
    rowGap: 8,
    maxHeight: 18,
    overflow: "hidden",
  },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 17,
  },
  metaText: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  metaListName: {
    maxWidth: 96,
  },
  leftActions: {
    flexDirection: "row",
  },
  actionBox: {
    width: 72,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  actionLabel: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "600",
  },
  rightAction: {
    width: 74,
  },
  highlight: {
    backgroundColor: "rgba(234, 179, 8, 0.30)",
    borderRadius: 2,
  },
  snippetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 3,
  },
  snippetLabel: {
    fontSize: 10.5,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: "hidden",
  },
  snippetText: {
    flex: 1,
    fontSize: 12,
  },
});
