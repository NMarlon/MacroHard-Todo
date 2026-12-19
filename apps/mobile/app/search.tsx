import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
} from "react-native";
import { AppTextInput } from "../src/components/AppTextInput";
import { FlatList } from "react-native-gesture-handler";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Search,
  X,
} from "lucide-react-native";
import {
  DEFAULT_LIST_ID,
  activeLists,
  activeTasks,
  displayListName,
  isEventTask,
  searchTasksGrouped,
  shiftEventStartDate,
  todayISO,
  tomorrowISO,
  type MessageKey,
  type SearchFilter,
  type SearchHit,
  type Task,
} from "@macrohard-todo/core";
import { DatePickerSheet } from "../src/components/DatePickerSheet";
import { EmptyStateView } from "../src/components/EmptyStateView";
import { MoveToListSheet } from "../src/components/MoveToListSheet";
import { SwipeableTaskCard } from "../src/components/SwipeableTaskCard";
import { TaskActionSheet } from "../src/components/TaskActionSheet";
import { useI18n } from "../src/hooks/useI18n";
import { useMobileStore } from "../src/store/useMobileStore";
import { usePalette } from "../src/theme/colors";

const FILTER_OPTIONS: ReadonlyArray<{ id: SearchFilter; labelKey: MessageKey }> = [
  { id: "all", labelKey: "search.filterAll" },
  { id: "todo", labelKey: "search.filterTodo" },
  { id: "event", labelKey: "search.filterEvent" },
  { id: "important", labelKey: "search.filterImportant" },
  { id: "attachment", labelKey: "search.filterAttachment" },
  { id: "overdue", labelKey: "search.filterOverdue" },
  { id: "completed", labelKey: "search.filterCompleted" },
];

type SearchRowItem =
  | { type: "header"; key: string; group: "events" | "todos" | "completed"; title: string; count: number; collapsed: boolean }
  | { type: "hit"; key: string; hit: SearchHit };

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  const { locale, t } = useI18n();
  const db = useMobileStore((s) => s.db);
  const recentSearches = useMobileStore((s) => s.recentSearches);
  const addRecentSearch = useMobileStore((s) => s.addRecentSearch);
  const removeRecentSearch = useMobileStore((s) => s.removeRecentSearch);
  const clearRecentSearches = useMobileStore((s) => s.clearRecentSearches);
  const addTask = useMobileStore((s) => s.addTask);
  const toggleComplete = useMobileStore((s) => s.toggleComplete);
  const toggleImportance = useMobileStore((s) => s.toggleImportance);
  const setMyDay = useMobileStore((s) => s.setMyDay);
  const updateTask = useMobileStore((s) => s.updateTask);
  const setTaskTimeblock = useMobileStore((s) => s.setTaskTimeblock);
  const duplicateTask = useMobileStore((s) => s.duplicateTask);
  const deleteTask = useMobileStore((s) => s.deleteTask);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SearchFilter>("all");
  const [eventsCollapsed, setEventsCollapsed] = useState(false);
  const [todosCollapsed, setTodosCollapsed] = useState(false);
  const [completedToggle, setCompletedToggle] = useState<boolean | null>(null);
  const [moveTarget, setMoveTarget] = useState<Task | null>(null);
  const [menuTask, setMenuTask] = useState<Task | null>(null);
  const [dueEditTask, setDueEditTask] = useState<Task | null>(null);

  const today = todayISO();
  const trimmed = query.trim();
  const includeDueToday = db.settings.showDueTodayInMyDay ?? true;
  const includeOverdue = db.settings.showOverdueInMyDay ?? false;

  useEffect(() => {
    setCompletedToggle(null);
    setEventsCollapsed(false);
    setTodosCollapsed(false);
  }, [trimmed, filter]);

  const handleDelete = useCallback(
    (task: Task) => {
      if (!useMobileStore.getState().db.settings.confirmBeforeDelete) {
        deleteTask(task.id);
        return;
      }
      const targetIsEvent = isEventTask(task);
      Alert.alert(
        t(targetIsEvent ? "event.deleteConfirmTitle" : "task.deleteConfirmTitle"),
        t(
          targetIsEvent
            ? "event.deleteConfirmMessage"
            : "task.deleteConfirmMessage",
          { title: task.title },
        ),
        [
          { text: t("common.cancel"), style: "cancel" },
          {
            text: t("common.delete"),
            style: "destructive",
            onPress: () => deleteTask(task.id),
          },
        ],
      );
    },
    [deleteTask, t],
  );

  const handlePressTask = useCallback(
    (task: Task) => {
      if (trimmed) addRecentSearch(trimmed);
      router.push({
        pathname: "/task/[id]",
        params: { id: task.id, from: t("common.search") },
      });
    },
    [addRecentSearch, t, trimmed],
  );

  const handleToggleMyDay = useCallback(
    (task: Task) => {
      const curToday = todayISO();
      setMyDay(task.id, task.myDay === curToday ? null : curToday);
    },
    [setMyDay],
  );

  const handleToggleTomorrow = useCallback(
    (task: Task) => {
      const curTomorrow = tomorrowISO(todayISO());
      setMyDay(task.id, task.myDay === curTomorrow ? null : curTomorrow);
    },
    [setMyDay],
  );

  const listNames = useMemo(
    () =>
      new Map(
        activeLists(db).map((l) => [l.id, displayListName(l, locale)]),
      ),
    [db, locale],
  );

  const filterCounts = useMemo(() => {
    const map = new Map<SearchFilter, number>();
    const all = activeTasks(db);
    for (const opt of FILTER_OPTIONS) {
      map.set(
        opt.id,
        searchTasksGrouped(all, trimmed, { listNames, filter: opt.id, today }).total,
      );
    }
    return map;
  }, [db, trimmed, listNames, today]);

  const rawTotal = filterCounts.get("all") ?? 0;

  const grouped = useMemo(
    () => searchTasksGrouped(activeTasks(db), trimmed, { listNames, filter, today }),
    [db, trimmed, listNames, filter, today],
  );

  const visibleFilters = useMemo(
    () =>
      FILTER_OPTIONS.filter(
        (opt) =>
          opt.id === "all" ||
          opt.id === filter ||
          (filterCounts.get(opt.id) ?? 0) > 0,
      ),
    [filter, filterCounts],
  );

  const onlyCompletedMatched =
    grouped.completed.length > 0 &&
    grouped.events.length === 0 &&
    grouped.todos.length === 0;
  const completedCollapsed =
    completedToggle !== null
      ? completedToggle
      : !(onlyCompletedMatched || filter === "completed");

  const rows = useMemo<SearchRowItem[]>(() => {
    if (!trimmed) return [];
    const out: SearchRowItem[] = [];
    if (grouped.events.length > 0) {
      out.push({
        type: "header",
        key: "h:events",
        group: "events",
        title: t("task.kind.event"),
        count: grouped.events.length,
        collapsed: eventsCollapsed,
      });
      if (!eventsCollapsed) {
        grouped.events.forEach((hit) =>
          out.push({ type: "hit", key: hit.task.id, hit }),
        );
      }
    }
    if (grouped.todos.length > 0) {
      out.push({
        type: "header",
        key: "h:todos",
        group: "todos",
        title: t("task.kind.todo"),
        count: grouped.todos.length,
        collapsed: todosCollapsed,
      });
      if (!todosCollapsed) {
        grouped.todos.forEach((hit) =>
          out.push({ type: "hit", key: hit.task.id, hit }),
        );
      }
    }
    if (grouped.completed.length > 0) {
      out.push({
        type: "header",
        key: "h:completed",
        group: "completed",
        title: t("section.completed"),
        count: grouped.completed.length,
        collapsed: completedCollapsed,
      });
      if (!completedCollapsed) {
        grouped.completed.forEach((hit) =>
          out.push({ type: "hit", key: hit.task.id, hit }),
        );
      }
    }
    return out;
  }, [trimmed, grouped, eventsCollapsed, todosCollapsed, completedCollapsed, t]);

  const toggleGroup = useCallback(
    (group: "events" | "todos" | "completed") => {
      if (group === "events") setEventsCollapsed((v) => !v);
      else if (group === "todos") setTodosCollapsed((v) => !v);
      else setCompletedToggle(!completedCollapsed);
    },
    [completedCollapsed],
  );

  const quickCreate = useCallback(
    (kind: "todo" | "event") => {
      if (!trimmed) return;
      const createdId = addTask({
        listId: DEFAULT_LIST_ID,
        title: trimmed,
        kind,
        startDate: kind === "event" ? today : undefined,
        dueDate: kind === "event" ? today : undefined,
        isAllDay: kind === "event" ? true : undefined,
      });
      if (createdId) {
        addRecentSearch(trimmed);
        setFilter("all");
        router.push({
          pathname: "/task/[id]",
          params: { id: createdId, from: t("common.search") },
        });
      }
    },
    [addRecentSearch, addTask, t, today, trimmed],
  );

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<SearchRowItem>) => {
      if (item.type === "header") {
        return (
          <Pressable
            style={styles.sectionHeader}
            onPress={() => toggleGroup(item.group)}
          >
            {item.collapsed ? (
              <ChevronRight size={15} color={palette.textSecondary} />
            ) : (
              <ChevronDown size={15} color={palette.textSecondary} />
            )}
            <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
              {item.title}
            </Text>
            <Text style={[styles.sectionCount, { color: palette.textMuted }]}>
              {item.count}
            </Text>
          </Pressable>
        );
      }
      const { task, snippet } = item.hit;
      return (
        <SwipeableTaskCard
          task={task}
          accentColor={palette.accent}
          today={today}
          listName={listNames.get(task.listId)}
          showListName
          showMyDay
          includeDueToday={includeDueToday}
          includeOverdue={includeOverdue}
          highlightQuery={trimmed}
          matchSnippet={snippet}
          onPress={handlePressTask}
          onLongPress={setMenuTask}
          onToggleComplete={toggleComplete}
          onToggleStar={toggleImportance}
          onToggleMyDay={handleToggleMyDay}
          onMoveToList={setMoveTarget}
          onDelete={handleDelete}
        />
      );
    },
    [
      toggleGroup,
      palette.textSecondary,
      palette.textMuted,
      palette.accent,
      today,
      listNames,
      includeDueToday,
      includeOverdue,
      trimmed,
      handlePressTask,
      toggleComplete,
      toggleImportance,
      handleToggleMyDay,
      handleDelete,
    ],
  );

  const keyExtractor = useCallback((item: SearchRowItem) => item.key, []);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.bgGrouped, paddingTop: insets.top },
      ]}
    >
      <View
        style={[
          styles.searchBar,
          { backgroundColor: palette.card, borderBottomColor: palette.border },
        ]}
      >
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <ChevronLeft size={24} color={palette.accent} />
        </Pressable>
        <View style={[styles.inputBox, { backgroundColor: palette.bgGrouped }]}>
          <Search size={17} color={palette.textMuted} />
          <AppTextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => {
              if (trimmed) addRecentSearch(trimmed);
            }}
            returnKeyType="search"
            placeholder={t("task.searchPlaceholder")}
            placeholderTextColor={palette.textMuted}
            style={[styles.input, { color: palette.text }]}
          />
          {query ? (
            <Pressable
              onPress={() => setQuery("")}
              hitSlop={8}
              accessibilityLabel={t("search.clear")}
            >
              <X size={16} color={palette.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {trimmed ? (
        <>
          {rawTotal > 0 || filter !== "all" ? (
            <View
              style={[
                styles.filterBar,
                { backgroundColor: palette.card, borderBottomColor: palette.border },
              ]}
            >
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterScroll}
                keyboardShouldPersistTaps="handled"
              >
                {visibleFilters.map((opt) => {
                  const active = filter === opt.id;
                  const count = filterCounts.get(opt.id) ?? 0;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => setFilter(opt.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active
                            ? palette.dark
                              ? "rgba(90, 167, 242, 0.2)"
                              : "rgba(37, 100, 207, 0.12)"
                            : palette.bgGrouped,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          {
                            color: active ? palette.accent : palette.textSecondary,
                            fontWeight: active ? "600" : "400",
                          },
                        ]}
                      >
                        {t(opt.labelKey)}
                        {opt.id !== "all" && count > 0 ? ` ${count}` : ""}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          <FlatList
            data={rows}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            initialNumToRender={16}
            maxToRenderPerBatch={12}
            windowSize={7}
            updateCellsBatchingPeriod={30}
            removeClippedSubviews={Platform.OS === "android"}
            ListHeaderComponent={
              grouped.total > 0 ? (
                <Text style={[styles.countText, { color: palette.textMuted }]}>
                  {t("search.resultsCount", { count: grouped.total })}
                </Text>
              ) : undefined
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <EmptyStateView
                  kind="search"
                  variant="inline"
                  title={t("search.emptyTitle", { query: trimmed })}
                  description={t("search.emptyHint")}
                />
                <View style={styles.emptyActions}>
                  <Pressable
                    style={[
                      styles.emptyBtn,
                      { backgroundColor: palette.accent, borderColor: palette.accent },
                    ]}
                    onPress={() => quickCreate("todo")}
                  >
                    <Plus size={15} color="#ffffff" />
                    <Text style={[styles.emptyBtnText, { color: "#ffffff" }]}>
                      {t("search.addAsTodo", { query: trimmed })}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.emptyBtn,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                    onPress={() => quickCreate("event")}
                  >
                    <CalendarPlus size={15} color={palette.accent} />
                    <Text style={[styles.emptyBtnText, { color: palette.text }]}>
                      {t("search.addAsEvent", { query: trimmed })}
                    </Text>
                  </Pressable>
                </View>
              </View>
            }
          />
        </>
      ) : (
        <ScrollView
          contentContainerStyle={styles.recentContainer}
          keyboardShouldPersistTaps="handled"
        >
          {recentSearches.length > 0 ? (
            <>
              <View style={styles.recentHeader}>
                <Text style={[styles.recentTitle, { color: palette.textSecondary }]}>
                  {t("search.recent")}
                </Text>
                <Pressable onPress={() => clearRecentSearches()} hitSlop={8}>
                  <Text style={[styles.recentClear, { color: palette.accent }]}>
                    {t("search.clearRecent")}
                  </Text>
                </Pressable>
              </View>
              <View
                style={[
                  styles.recentCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                {recentSearches.map((item, idx) => (
                  <View
                    key={item}
                    style={[
                      styles.recentRow,
                      idx > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: palette.border,
                      },
                    ]}
                  >
                    <Pressable
                      style={styles.recentItem}
                      onPress={() => {
                        setQuery(item);
                        addRecentSearch(item);
                      }}
                    >
                      <Clock size={15} color={palette.textMuted} />
                      <Text
                        numberOfLines={1}
                        style={[styles.recentItemText, { color: palette.text }]}
                      >
                        {item}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => removeRecentSearch(item)}
                      hitSlop={10}
                      accessibilityLabel={t("search.removeRecent")}
                    >
                      <X size={15} color={palette.textMuted} />
                    </Pressable>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </ScrollView>
      )}

      <MoveToListSheet task={moveTarget} onClose={() => setMoveTarget(null)} />
      <TaskActionSheet
        task={menuTask}
        listName={menuTask ? listNames.get(menuTask.listId) : undefined}
        onClose={() => setMenuTask(null)}
        onToggleMyDay={handleToggleMyDay}
        onToggleTomorrow={handleToggleTomorrow}
        onToggleStar={(target) => toggleImportance(target.id)}
        onToggleComplete={(target) => toggleComplete(target.id)}
        onSetDueDate={(target, dueDate) =>
          updateTask(
            target.id,
            isEventTask(target)
              ? shiftEventStartDate(target, dueDate)
              : { dueDate },
          )
        }
        onPickDueDate={(target) => setDueEditTask(target)}
        onClearDueDate={(target) =>
          updateTask(target.id, { dueDate: undefined, dueTime: undefined })
        }
        onClearTimeblock={
          db.settings.timeblocksEnabled !== false
            ? (target) => setTaskTimeblock(target.id, null)
            : undefined
        }
        onMoveToList={(target) => setMoveTarget(target)}
        onDuplicate={(target) => duplicateTask(target.id)}
        onDelete={handleDelete}
      />
      <DatePickerSheet
        visible={Boolean(dueEditTask)}
        value={
          dueEditTask
            ? isEventTask(dueEditTask)
              ? (dueEditTask.startDate ?? dueEditTask.dueDate)
              : dueEditTask.dueDate
            : undefined
        }
        timeValue={
          dueEditTask && !isEventTask(dueEditTask)
            ? dueEditTask.dueTime
            : undefined
        }
        weekStartsOn={db.settings.weekStartsOn}
        onClose={() => setDueEditTask(null)}
        onConfirm={(dueDate, dueTime) => {
          if (!dueEditTask) return;
          if (isEventTask(dueEditTask)) {
            if (dueDate) {
              updateTask(dueEditTask.id, shiftEventStartDate(dueEditTask, dueDate));
            }
          } else {
            updateTask(dueEditTask.id, { dueDate, dueTime });
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  inputBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  input: {
    flex: 1,
    fontSize: 15.5,
    padding: 0,
  },
  filterBar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  filterScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chip: {
    height: 30,
    paddingHorizontal: 13,
    borderRadius: 6,
    justifyContent: "center",
  },
  chipText: {
    fontSize: 13,
  },
  list: {
    padding: 10,
  },
  countText: {
    fontSize: 12,
    marginLeft: 4,
    marginBottom: 4,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 4,
    paddingTop: 10,
    paddingBottom: 6,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "600",
  },
  sectionCount: {
    fontSize: 12,
  },
  emptyBox: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 28,
  },
  emptyActions: {
    marginTop: 12,
    gap: 8,
    width: "100%",
    maxWidth: 320,
  },
  emptyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 40,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
  },
  emptyBtnText: {
    fontSize: 14,
    fontWeight: "500",
  },
  recentContainer: {
    padding: 14,
  },
  recentHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  recentTitle: {
    fontSize: 13,
    fontWeight: "600",
  },
  recentClear: {
    fontSize: 13,
  },
  recentCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  recentRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    height: 44,
    gap: 10,
  },
  recentItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  recentItemText: {
    flex: 1,
    fontSize: 15,
  },
});
