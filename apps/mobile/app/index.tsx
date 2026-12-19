import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ScrollView } from "react-native-gesture-handler";
import { router, useFocusEffect, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Cloud,
  Edit3,
  FolderMinus,
  FolderPlus,
  Home,
  Infinity as InfinityIcon,
  Plus,
  RefreshCw,
  Search,
  Star,
  Sun,
  Sunrise,
  Trash2,
  X,
} from "lucide-react-native";
import {
  DEFAULT_LIST_ID,
  activeGroups,
  activeLists,
  displayListName,
  isSmartViewVisible,
  listAccentColor,
  listCounts,
  listSections,
  moveGroupId,
  profileDisplay,
  smartCounts,
  type ListSection,
  type MessageKey,
  type SmartViewId,
  type TaskGroup,
  type ToggleableSmartViewId,
} from "@macrohard-todo/core";
import { ActionSheet } from "../src/components/ActionSheet";
import { DraggableListSection } from "../src/components/DraggableListSection";
import { NameCard } from "../src/components/NameCard";
import { useI18n } from "../src/hooks/useI18n";
import { useMobileStore } from "../src/store/useMobileStore";
import { useAvatar } from "../src/hooks/useAvatar";
import { APP_LOGO } from "../src/theme/backgrounds";
import { usePalette } from "../src/theme/colors";

const SMART_ITEMS: {
  id: SmartViewId;
  labelKey: MessageKey;
  color: string;
  toggleable?: ToggleableSmartViewId;
}[] = [
  { id: "myday", labelKey: "view.myday", color: "#d9534f" },
  { id: "tomorrow", labelKey: "view.tomorrow", color: "#2564cf", toggleable: "tomorrow" },
  { id: "important", labelKey: "view.important", color: "#c239b3", toggleable: "important" },
  { id: "planned", labelKey: "view.planned", color: "#0f766e", toggleable: "planned" },
  { id: "calendar", labelKey: "view.calendar", color: "#2564cf", toggleable: "calendar" },
  { id: "all", labelKey: "view.all", color: "#4f46e5", toggleable: "all" },
  { id: "completed", labelKey: "view.completed", color: "#64748b", toggleable: "completed" },
];

function SmartIcon({ id, color }: { id: SmartViewId; color: string }) {
  switch (id) {
    case "myday":
      return <Sun size={21} color={color} />;
    case "tomorrow":
      return <Sunrise size={21} color={color} />;
    case "important":
      return <Star size={21} color={color} />;
    case "planned":
      return <Calendar size={21} color={color} />;
    case "calendar":
      return <CalendarDays size={21} color={color} />;
    case "all":
      return <InfinityIcon size={21} color={color} />;
    case "completed":
      return <CheckCircle2 size={21} color={color} />;
  }
}

export default function ListsHomeScreen() {
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  const { locale, t } = useI18n();
  const db = useMobileStore((s) => s.db);
  const sync = useMobileStore((s) => s.sync);
  const loadWarning = useMobileStore((s) => s.loadWarning);
  const [warningDismissed, setWarningDismissed] = useState(false);
  const syncNow = useMobileStore((s) => s.syncNow);
  const addList = useMobileStore((s) => s.addList);
  const addGroup = useMobileStore((s) => s.addGroup);
  const renameGroup = useMobileStore((s) => s.renameGroup);
  const deleteGroup = useMobileStore((s) => s.deleteGroup);
  const reorganizeLists = useMobileStore((s) => s.reorganizeLists);
  const reorderGroups = useMobileStore((s) => s.reorderGroups);
  const toggleGroupCollapsed = useMobileStore((s) => s.toggleGroupCollapsed);
  const { avatarUri } = useAvatar();

  const [isDraggingList, setIsDraggingList] = useState(false);
  const [isFocused, setIsFocused] = useState(true);
  const isScrollingRef = useRef(false);
  const scrollResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spinAnim = useRef(new Animated.Value(0)).current;

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, []),
  );

  useEffect(() => {
    return () => {
      if (scrollResetTimerRef.current) clearTimeout(scrollResetTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!sync.running) {
      spinAnim.stopAnimation();
      spinAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [sync.running, spinAnim]);

  const markScrolling = useCallback(() => {
    if (scrollResetTimerRef.current) clearTimeout(scrollResetTimerRef.current);
    isScrollingRef.current = true;
  }, []);

  const clearScrollingSoon = useCallback(() => {
    if (scrollResetTimerRef.current) clearTimeout(scrollResetTimerRef.current);
    scrollResetTimerRef.current = setTimeout(() => {
      isScrollingRef.current = false;
      scrollResetTimerRef.current = null;
    }, 140);
  }, []);

  const openRoute = useCallback((href: Href) => {
    if (isScrollingRef.current) return;
    router.push(href);
  }, []);

  const [createKind, setCreateKind] = useState<"list" | "group" | null>(null);
  const [createInGroupId, setCreateInGroupId] = useState<string | undefined>(
    undefined,
  );
  const [draftName, setDraftName] = useState("");
  const [editingGroup, setEditingGroup] = useState<TaskGroup | null>(null);
  const [manageGroup, setManageGroup] = useState<{
    group: TaskGroup;
    hasLists: boolean;
  } | null>(null);

  const profile = useMemo(() => profileDisplay(db), [db]);
  const countsRef = useRef<ReturnType<typeof smartCounts> | null>(null);
  const listCountsRef = useRef<Map<string, number> | null>(null);
  const counts = useMemo(() => {
    if (!isFocused && countsRef.current) return countsRef.current;
    const next = smartCounts(db);
    countsRef.current = next;
    return next;
  }, [db, isFocused]);

  const listTaskCounts = useMemo(() => {
    if (!isFocused && listCountsRef.current) return listCountsRef.current;
    const next = new Map<string, number>(Object.entries(listCounts(db)));
    listCountsRef.current = next;
    return next;
  }, [db, isFocused]);

  const defaultList = useMemo(
    () => activeLists(db).find((l) => l.id === DEFAULT_LIST_ID),
    [db.lists],
  );
  const customLists = useMemo(
    () => activeLists(db).filter((l) => l.id !== DEFAULT_LIST_ID),
    [db.lists],
  );
  const groups = useMemo(() => activeGroups(db), [db.groups]);
  const listMap = useMemo(
    () => new Map(customLists.map((l) => [l.id, l])),
    [customLists],
  );
  const groupMap = useMemo(
    () => new Map(groups.map((g) => [g.id, g])),
    [groups],
  );
  const sections = useMemo(
    () => listSections(customLists, groups),
    [customLists, groups],
  );
  const collapsed = useMemo(
    () => new Set(db.settings.collapsedGroups ?? []),
    [db.settings.collapsedGroups],
  );

  const handleCreateSubmit = () => {
    const trimmed = draftName.trim();
    if (!trimmed) return;
    if (editingGroup) {
      renameGroup(editingGroup.id, trimmed);
      setEditingGroup(null);
      setDraftName("");
      return;
    }
    if (createKind === "list") {
      const targetGroup = createInGroupId;
      const id = addList(trimmed, targetGroup);
      if (targetGroup && collapsed.has(targetGroup)) {
        toggleGroupCollapsed(targetGroup);
      }
      setCreateKind(null);
      setCreateInGroupId(undefined);
      setDraftName("");
      if (id) router.push(`/list/list:${id}`);
    } else if (createKind === "group") {
      addGroup(trimmed);
      setCreateKind(null);
      setDraftName("");
    }
  };

  const closeNameDialog = () => {
    setCreateKind(null);
    setCreateInGroupId(undefined);
    setEditingGroup(null);
  };

  const handleReorder = (nextSections: ListSection[], expandGroupId?: string) => {
    const entries = nextSections.flatMap((section) =>
      section.ids.map((listId) => ({ id: listId, groupId: section.groupId })),
    );
    reorganizeLists(entries);
    if (expandGroupId && collapsed.has(expandGroupId)) {
      toggleGroupCollapsed(expandGroupId);
    }
  };

  const handleReorderGroups = (activeId: string, overId: string) => {
    const next = moveGroupId(
      groups.map((group) => group.id),
      activeId,
      overId,
    );
    if (next) reorderGroups(next);
  };

  const confirmDeleteGroup = (group: TaskGroup, hasLists: boolean) => {
    // 非空分组「取消分组列表」与 PC 端一致，不破坏任何列表，直接执行
    if (hasLists || !db.settings.confirmBeforeDelete) {
      deleteGroup(group.id);
      return;
    }
    Alert.alert(
      t("group.deleteTitle"),
      t("group.deleteMessage", { name: group.name }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: () => deleteGroup(group.id),
        },
      ],
    );
  };

  const spinRotate = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.bg, paddingTop: insets.top },
      ]}
    >
      {/* 顶部用户栏 + 搜索 */}
      <View style={styles.topBar}>
        <Pressable
          style={styles.profileBtn}
          onPress={() => router.push("/settings")}
          accessibilityLabel={t("settings.openSettingsAria")}
        >
          <View
            style={[
              styles.avatar,
              { borderColor: palette.border, backgroundColor: palette.bgGrouped },
            ]}
          >
            <Image
              source={avatarUri ? { uri: avatarUri } : APP_LOGO}
              style={styles.avatarImg}
              resizeMode="cover"
            />
          </View>
          <View style={styles.profileTextWrap}>
            <Text
              style={[styles.profileName, { color: palette.text }]}
              numberOfLines={1}
            >
              {profile.name}
            </Text>
            {sync.running ? (
              <Text style={[styles.syncHint, { color: palette.accent }]}>
                {t("settings.syncing")}
              </Text>
            ) : sync.error ? (
              <Pressable onPress={() => router.push("/sync")} hitSlop={6}>
                <Text style={[styles.syncHint, { color: palette.danger }]}>
                  {t("settings.syncError")}
                </Text>
              </Pressable>
            ) : profile.subtitle ? (
              <Text
                style={[styles.syncHint, { color: palette.textSecondary }]}
                numberOfLines={1}
              >
                {profile.subtitle}
              </Text>
            ) : null}
          </View>
        </Pressable>

        <View style={styles.topActions}>
          <Pressable
            style={styles.searchBtn}
            onPress={() => {
              if (!db.settings.webdavUrl || !db.settings.webdavUser) {
                router.push("/sync");
              } else if (!sync.running) {
                void syncNow();
              }
            }}
            onLongPress={() => router.push("/sync")}
            hitSlop={10}
            accessibilityLabel={t("sync.openOrSyncAria")}
          >
            {db.settings.webdavUrl && db.settings.webdavUser ? (
              <Animated.View style={{ transform: [{ rotate: spinRotate }] }}>
                <RefreshCw
                  size={20}
                  color={sync.error ? palette.danger : palette.accent}
                />
              </Animated.View>
            ) : (
              <Cloud size={21} color={palette.textSecondary} />
            )}
          </Pressable>

          <Pressable
            style={styles.searchBtn}
            onPress={() => router.push("/search")}
            hitSlop={10}
            accessibilityLabel={t("task.searchAria")}
          >
            <Search size={22} color={palette.accent} />
          </Pressable>
        </View>
      </View>

      {/* 数据文件损坏恢复提示 */}
      {loadWarning && !warningDismissed ? (
        <View
          style={[
            styles.warningBanner,
            { backgroundColor: palette.warnBg, borderColor: palette.border },
          ]}
        >
          <AlertTriangle size={16} color={palette.warnText} />
          <Text style={[styles.warningText, { color: palette.warnText }]}>
            {loadWarning}
          </Text>
          <Pressable
            onPress={() => setWarningDismissed(true)}
            hitSlop={8}
            accessibilityLabel={t("common.close")}
          >
            <X size={15} color={palette.warnText} />
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        style={styles.scroll}
        scrollEnabled={!isDraggingList}
        contentContainerStyle={{ paddingBottom: 24 }}
        onScrollBeginDrag={markScrolling}
        onScrollEndDrag={clearScrollingSoon}
        onMomentumScrollBegin={markScrolling}
        onMomentumScrollEnd={clearScrollingSoon}
      >
        {/* 智能列表 */}
        {SMART_ITEMS.filter((item) =>
          item.toggleable ? isSmartViewVisible(db, item.toggleable, counts) : true,
        ).map((item) => {
          const count = counts[item.id] ?? 0;
          return (
            <Pressable
              key={item.id}
              style={styles.navRow}
              onPress={() => openRoute(`/list/smart:${item.id}` as Href)}
            >
              <View style={styles.navLeft}>
                <SmartIcon id={item.id} color={item.color} />
                <Text style={[styles.navLabel, { color: palette.text }]}>
                  {t(item.labelKey)}
                </Text>
              </View>
              {item.id !== "completed" && item.id !== "calendar" && count > 0 ? (
                <Text style={[styles.countText, { color: palette.textMuted }]}>
                  {count}
                </Text>
              ) : null}
            </Pressable>
          );
        })}

        {/* 固定默认「任务」清单 */}
        {defaultList ? (
          <Pressable
            style={styles.navRow}
            onPress={() => openRoute(`/list/list:${defaultList.id}` as Href)}
          >
            <View style={styles.navLeft}>
              <Home
                size={21}
                color={
                  defaultList.theme?.accent ||
                  defaultList.theme?.color ||
                  defaultList.theme?.preset
                    ? listAccentColor(defaultList.theme, palette.dark)
                    : "#4f6bed"
                }
              />
              <Text style={[styles.navLabel, { color: palette.text }]}>
                {displayListName(defaultList, locale)}
              </Text>
            </View>
            {(listTaskCounts.get(defaultList.id) ?? 0) > 0 ? (
              <Text style={[styles.countText, { color: palette.textMuted }]}>
                {listTaskCounts.get(defaultList.id)}
              </Text>
            ) : null}
          </Pressable>
        ) : null}

        <View style={[styles.divider, { backgroundColor: palette.border }]} />

        {/* 自定义列表与分组（长按列表拖动排序或移入/移出分组） */}
        <DraggableListSection
          sections={sections}
          listMap={listMap}
          groupMap={groupMap}
          collapsed={collapsed}
          listTaskCounts={listTaskCounts}
          showAccentDots={db.settings.showListAccentDots !== false}
          onOpenList={(listId) => openRoute(`/list/list:${listId}` as Href)}
          onToggleGroup={toggleGroupCollapsed}
          onOpenGroupMenu={(group, hasLists) =>
            setManageGroup({ group, hasLists })
          }
          onDragStateChange={setIsDraggingList}
          onReorder={handleReorder}
          onReorderGroups={handleReorderGroups}
        />
      </ScrollView>

      {/* 固定底部操作栏：+ 新建列表 | 新建分组 */}
      <View
        style={[
          styles.bottomBar,
          {
            borderTopColor: palette.border,
            backgroundColor: palette.bg,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <Pressable
          style={styles.newListBtn}
          onPress={() => {
            setDraftName("");
            setCreateInGroupId(undefined);
            setCreateKind("list");
          }}
        >
          <Plus size={22} color={palette.accent} />
          <Text style={[styles.newListText, { color: palette.accent }]}>
            {t("list.new")}
          </Text>
        </Pressable>

        <Pressable
          style={styles.newGroupBtn}
          onPress={() => {
            setDraftName("");
            setCreateInGroupId(undefined);
            setCreateKind("group");
          }}
          hitSlop={10}
          accessibilityLabel={t("group.new")}
        >
          <FolderPlus size={22} color={palette.accent} />
        </Pressable>
      </View>

      {/* 分组右侧 ••• 管理菜单 */}
      <ActionSheet
        visible={Boolean(manageGroup)}
        title={manageGroup?.group.name}
        onClose={() => setManageGroup(null)}
        items={
          manageGroup
            ? [
                {
                  key: "new-list",
                  label: t("group.newListInGroup"),
                  icon: <Plus size={19} color={palette.textSecondary} />,
                  onPress: () => {
                    setDraftName("");
                    setCreateInGroupId(manageGroup.group.id);
                    setCreateKind("list");
                  },
                },
                {
                  key: "rename",
                  label: t("group.rename"),
                  icon: <Edit3 size={19} color={palette.textSecondary} />,
                  onPress: () => {
                    setDraftName(manageGroup.group.name);
                    setEditingGroup(manageGroup.group);
                  },
                },
                {
                  key: "delete",
                  label: manageGroup.hasLists
                    ? t("group.ungroupLists")
                    : t("group.deleteEmpty"),
                  icon: manageGroup.hasLists ? (
                    <FolderMinus size={19} color={palette.textSecondary} />
                  ) : (
                    <Trash2 size={19} color={palette.danger} />
                  ),
                  danger: !manageGroup.hasLists,
                  dividerBefore: true,
                  onPress: () =>
                    confirmDeleteGroup(manageGroup.group, manageGroup.hasLists),
                },
              ]
            : []
        }
      />

      {/* 新建 / 重命名 列表或分组弹窗 */}
      <Modal
        visible={createKind !== null || editingGroup !== null}
        transparent
        animationType="fade"
        onRequestClose={closeNameDialog}
      >
        <Pressable style={styles.modalBackdrop} onPress={closeNameDialog}>
          <NameCard
            title={
              editingGroup
                ? t("group.rename")
                : createKind === "group"
                  ? t("group.new")
                  : t("list.new")
            }
            value={draftName}
            onChangeText={setDraftName}
            placeholder={
              editingGroup || createKind === "group"
                ? t("group.newPlaceholder")
                : t("list.newPlaceholder")
            }
            cancelLabel={t("common.cancel")}
            confirmLabel={editingGroup ? t("common.save") : t("common.create")}
            onSubmit={handleCreateSubmit}
            onCancel={closeNameDialog}
          />
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  profileBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minWidth: 0,
  },
  profileTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  warningBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  warningText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  avatarImg: {
    width: "100%",
    height: "100%",
  },
  profileName: {
    fontSize: 18,
    fontWeight: "600",
  },
  syncHint: {
    fontSize: 11.5,
  },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  searchBtn: {
    padding: 4,
  },
  scroll: { flex: 1 },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 13,
  },
  navLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  navLabel: {
    fontSize: 16.5,
  },
  countText: {
    fontSize: 14,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 18,
    marginVertical: 8,
  },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  newListBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  newListText: {
    fontSize: 16,
    fontWeight: "500",
  },
  newGroupBtn: {
    padding: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
  },
});
