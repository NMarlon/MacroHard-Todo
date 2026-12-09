import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Bell,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  Clock,
  FileText,
  FolderInput,
  FolderOpen,
  Image as ImageIcon,
  Paperclip,
  Plus,
  Repeat,
  Share2,
  Star,
  Sun,
  Sunrise,
  Trash2,
  X,
} from "lucide-react-native";
import {
  addDaysISO,
  clearTaskDueDate,
  clearTaskSchedule,
  describeRecurrence,
  describeTaskReminder,
  displayListName,
  formatShortMonthDayWeekday,
  formatSpanProgressLabel,
  formatTaskScheduleLabel,
  getTaskSpanDays,
  isSpanTask,
  isTaskAllDay,
  isTaskInMyDay,
  isTaskInTomorrow,
  isTaskOverdueOnDate,
  isEventTask,
  listById,
  myDayOptionsFromSettings,
  nextOccurrenceOnOrAfter,
  reminderLabel,
  switchScheduleMode,
  taskById,
  taskToScheduleFields,
  todayISO,
  toggleScheduleAllDay,
  tomorrowISO,
  type Attachment,
} from "@macrohard-todo/core";
import {
  mobileAdapter,
  resolveAttachmentUri,
  setPendingAttachmentMeta,
} from "../../src/adapter/mobileAdapter";
import { ActionSheet } from "../../src/components/ActionSheet";
import { SchedulePickerSheet } from "../../src/components/SchedulePickerSheet";
import { DraggableStepList } from "../../src/components/DraggableStepList";
import { MarkdownView } from "../../src/components/MarkdownView";
import { MoveToListSheet } from "../../src/components/MoveToListSheet";
import { NotesSheetModal } from "../../src/components/NotesSheetModal";
import { ReminderPickerSheet } from "../../src/components/ReminderPickerSheet";
import {
  ensureNotificationPermissionWithAlert,
  syncNotificationsAndBadgeNow,
} from "../../src/notifications/scheduler";
import { RepeatPickerSheet } from "../../src/components/RepeatPickerSheet";
import { useI18n } from "../../src/hooks/useI18n";
import { useMobileStore } from "../../src/store/useMobileStore";
import { usePalette } from "../../src/theme/colors";

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function TaskDetailScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  const { locale, t } = useI18n();
  const db = useMobileStore((s) => s.db);
  const toggleComplete = useMobileStore((s) => s.toggleComplete);
  const toggleImportance = useMobileStore((s) => s.toggleImportance);
  const updateTask = useMobileStore((s) => s.updateTask);
  const setMyDay = useMobileStore((s) => s.setMyDay);
  const deleteTask = useMobileStore((s) => s.deleteTask);
  const addTask = useMobileStore((s) => s.addTask);
  const addStep = useMobileStore((s) => s.addStep);
  const toggleStep = useMobileStore((s) => s.toggleStep);
  const deleteStep = useMobileStore((s) => s.deleteStep);
  const reorderSteps = useMobileStore((s) => s.reorderSteps);
  const addAttachment = useMobileStore((s) => s.addAttachment);
  const removeAttachment = useMobileStore((s) => s.removeAttachment);
  const ensureAttachment = useMobileStore((s) => s.ensureAttachment);

  const [stepDraft, setStepDraft] = useState("");
  const [isDraggingStep, setIsDraggingStep] = useState(false);
  const [dueSheetOpen, setDueSheetOpen] = useState(false);
  const [reminderSheetOpen, setReminderSheetOpen] = useState(false);
  const [repeatSheetOpen, setRepeatSheetOpen] = useState(false);
  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const [notesSheetOpen, setNotesSheetOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [openingAttId, setOpeningAttId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{
    uri: string;
    name: string;
    relPath: string;
  } | null>(null);

  const task = useMemo(() => taskById(db, id ?? null), [db, id]);
  const ownerList = useMemo(
    () => (task ? listById(db, task.listId) : undefined),
    [db, task],
  );

  if (!task || task.deletedAt) {
    return (
      <View
        style={[
          styles.container,
          { backgroundColor: palette.bg, paddingTop: insets.top + 16 },
        ]}
      >
        <Pressable style={styles.backRow} onPress={() => router.back()}>
          <ChevronLeft size={24} color={palette.accent} />
          <Text style={[styles.backText, { color: palette.accent }]}>
            {t("common.back")}
          </Text>
        </Pressable>
        <View style={styles.emptyWrap}>
          <Text style={{ color: palette.textSecondary }}>
            {t("task.notFound")}
          </Text>
        </View>
      </View>
    );
  }

  const today = todayISO();
  const tomorrow = tomorrowISO(today);
  const manuallyInMyDay = task.myDay === today;
  const inMyDay = isTaskInMyDay(
    task,
    today,
    myDayOptionsFromSettings(db.settings),
  );
  const manuallyInTomorrow = task.myDay === tomorrow;
  const inTomorrow = isTaskInTomorrow(
    task,
    tomorrow,
    db.settings.showDueTodayInMyDay ?? true,
  );
  const overdue = !task.completed && isTaskOverdueOnDate(task, today);
  const isEvent = isEventTask(task);
  const isSpan = isSpanTask(task);
  const allDay = isTaskAllDay(task);
  const scheduleSummary = formatTaskScheduleLabel(task, locale, today);
  const spanProgress = !task.completed ? formatSpanProgressLabel(task, today, locale) : null;
  const activeReminders = task.reminders ?? [];
  const activeSteps = task.steps
    .filter((s) => !s.deletedAt)
    .sort((a, b) => a.order - b.order);

  const jumpAnchor = task.startDate ?? task.dueDate;
  const jumpTarget =
    overdue && task.recurrence && jumpAnchor
      ? nextOccurrenceOnOrAfter(jumpAnchor, task.recurrence, today)
      : null;

  const ownerListName = ownerList
    ? displayListName(ownerList, locale)
    : t("list.defaultName");
  const createdLabel = t("date.createdOn", {
    date: formatShortMonthDayWeekday(task.createdAt, locale),
  });

  const handleDelete = () => {
    const perform = () => {
      deleteTask(task.id);
      router.back();
    };
    if (!db.settings.confirmBeforeDelete) {
      perform();
      return;
    }
    Alert.alert(
      t("task.deleteConfirmTitle"),
      t("task.deleteConfirmMessage", { title: task.title }),
      [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("common.delete"), style: "destructive", onPress: perform },
      ],
    );
  };

  const handleSubmitStep = () => {
    const trimmed = stepDraft.trim();
    if (!trimmed) return;
    addStep(task.id, trimmed);
    setStepDraft("");
  };

  const handlePromoteStep = (stepId: string, title: string) => {
    Alert.alert(
      t("task.promoteStep"),
      t("task.promoteStepConfirm", { title, list: ownerListName }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("task.promote"),
          onPress: () => {
            addTask({ listId: task.listId, title });
            deleteStep(task.id, stepId);
          },
        },
      ],
    );
  };

  const activeAttachments = (task.attachments ?? []).filter(
    (a) => !a.deletedAt,
  );

  const savePickedAttachment = async (
    uri: string,
    preferredName?: string | null,
    preferredMime?: string | null,
  ) => {
    setAttaching(true);
    try {
      setPendingAttachmentMeta(uri, preferredName, preferredMime);
      await addAttachment(task.id, uri);
    } catch (err) {
      Alert.alert(
        t("task.attachFailed"),
        err instanceof Error ? err.message : String(err),
      );
    } finally {
      setAttaching(false);
    }
  };

  const handlePickFromCamera = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(t("task.cameraPermTitle"), t("task.cameraPermBody"));
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        quality: 0.85,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const fallbackName = `${t("task.photoPrefix")}_${Date.now()}.jpg`;
      await savePickedAttachment(
        asset.uri,
        asset.fileName || fallbackName,
        asset.mimeType,
      );
    } catch (err) {
      Alert.alert(
        t("task.cameraFailed"),
        err instanceof Error ? err.message : String(err),
      );
    }
  };

  const handlePickFromLibrary = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(t("task.libraryPermTitle"), t("task.libraryPermBody"));
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images", "videos"],
        quality: 0.9,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      await savePickedAttachment(asset.uri, asset.fileName, asset.mimeType);
    } catch (err) {
      Alert.alert(
        t("task.libraryFailed"),
        err instanceof Error ? err.message : String(err),
      );
    }
  };

  const handlePickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      await savePickedAttachment(asset.uri, asset.name, asset.mimeType);
    } catch (err) {
      Alert.alert(
        t("task.filePickFailed"),
        err instanceof Error ? err.message : String(err),
      );
    }
  };

  const handleOpenAttachment = async (att: Attachment) => {
    setOpeningAttId(att.id);
    try {
      const ok = await ensureAttachment(att.relPath);
      if (!ok) {
        Alert.alert(
          t("task.openAttachmentFailed"),
          t("task.attachmentNotSynced"),
        );
        return;
      }
      if (att.mime.startsWith("image/")) {
        setPreviewImage({
          uri: resolveAttachmentUri(att.relPath),
          name: att.name,
          relPath: att.relPath,
        });
        return;
      }
      await mobileAdapter.attachmentReveal(att.relPath);
    } catch (err) {
      Alert.alert(
        t("task.openAttachmentFailed"),
        err instanceof Error ? err.message : String(err),
      );
    } finally {
      setOpeningAttId(null);
    }
  };

  const handleRemoveAttachment = (att: Attachment) => {
    if (!db.settings.confirmBeforeDelete) {
      removeAttachment(task.id, att.id);
      return;
    }
    Alert.alert(
      t("task.removeAttachment"),
      t("task.removeAttachmentConfirm", { name: att.name }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.remove"),
          style: "destructive",
          onPress: () => removeAttachment(task.id, att.id),
        },
      ],
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
      {/* 顶部返回 */}
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Pressable style={styles.backRow} onPress={() => router.back()} hitSlop={10}>
          <ChevronLeft size={24} color={palette.accent} />
          <Text style={[styles.backText, { color: palette.accent }]}>
            {from || ownerListName || t("common.back")}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        scrollEnabled={!isDraggingStep}
        keyboardShouldPersistTaps="handled"
      >
        {/* 标题行 */}
        <View style={styles.titleRow}>
          {isEvent ? (
            <View style={styles.eventIcon}>
              <Calendar size={20} color={palette.textMuted} />
            </View>
          ) : (
            <Pressable
              style={[
                styles.checkCircle,
                {
                  borderColor: task.completed ? palette.accent : palette.textMuted,
                  backgroundColor: task.completed ? palette.accent : "transparent",
                },
              ]}
              onPress={() => toggleComplete(task.id)}
              hitSlop={10}
            >
              {task.completed ? (
                <Check size={15} color="#ffffff" strokeWidth={3} />
              ) : null}
            </Pressable>
          )}

          <TextInput
            value={task.title}
            onChangeText={(text) => updateTask(task.id, { title: text })}
            multiline
            style={[
              styles.titleInput,
              { color: task.completed ? palette.textMuted : palette.text },
              task.completed && styles.titleDone,
            ]}
          />

          {!isEvent ? (
            <Pressable onPress={() => toggleImportance(task.id)} hitSlop={10}>
              <Star
                size={22}
                color={
                  task.importance === "high" ? palette.accent : palette.textMuted
                }
                fill={
                  task.importance === "high" ? palette.accent : "transparent"
                }
              />
            </Pressable>
          ) : null}
        </View>

        {/* 步骤列表（支持勾选、拖拽调序、提升为任务、删除） */}
        {activeSteps.length > 0 ? (
          <DraggableStepList
            steps={activeSteps}
            onToggle={(stepId) => toggleStep(task.id, stepId)}
            onPromote={handlePromoteStep}
            onDelete={(stepId) => deleteStep(task.id, stepId)}
            onDragStateChange={setIsDraggingStep}
            onReorder={(nextIds) => reorderSteps(task.id, nextIds)}
          />
        ) : null}

        {/* 添加步骤 */}
        <View style={[styles.attrRow, { borderBottomColor: palette.border }]}>
          <Plus size={20} color={palette.accent} />
          <TextInput
            value={stepDraft}
            onChangeText={setStepDraft}
            placeholder={t("task.addStep")}
            placeholderTextColor={palette.accent}
            returnKeyType="done"
            onSubmitEditing={handleSubmitStep}
            style={[styles.stepInput, { color: palette.text }]}
          />
        </View>

        {/* 待办 / 日程模式切换 */}
        <View style={styles.modeSwitchWrap}>
          <View
            style={[
              styles.modeSwitch,
              {
                backgroundColor: palette.bgGrouped,
                borderColor: palette.border,
              },
            ]}
          >
            <Pressable
              style={[
                styles.modeTab,
                !isSpan && { backgroundColor: palette.card },
              ]}
              onPress={() => {
                if (!isSpan) return;
                updateTask(
                  task.id,
                  switchScheduleMode(taskToScheduleFields(task), "date", today),
                );
              }}
            >
              <Text
                style={[
                  styles.modeTabText,
                  {
                    color: !isSpan ? palette.accent : palette.textSecondary,
                    fontWeight: !isSpan ? "600" : "400",
                  },
                ]}
              >
                {t("schedule.modeTodo")}
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.modeTab,
                isSpan && { backgroundColor: palette.card },
              ]}
              onPress={() => {
                if (isSpan) return;
                updateTask(task.id, {
                  ...switchScheduleMode(taskToScheduleFields(task), "span", today),
                  myDay: null,
                });
              }}
            >
              <Text
                style={[
                  styles.modeTabText,
                  {
                    color: isSpan ? palette.accent : palette.textSecondary,
                    fontWeight: isSpan ? "600" : "400",
                  },
                ]}
              >
                {t("schedule.modeEvent")}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* 仅待办模式显示「添加到我的一天 / 明天」，日程完全由起止日期驱动 */}
        {!isSpan ? (
          <>
            <Pressable
              style={[styles.attrRow, { borderBottomColor: palette.border }]}
              onPress={() => setMyDay(task.id, manuallyInMyDay ? null : today)}
            >
              <Sun size={20} color={inMyDay ? palette.accent : palette.textSecondary} />
              <Text
                style={[
                  styles.attrText,
                  { color: inMyDay ? palette.accent : palette.textSecondary },
                ]}
              >
                {inMyDay ? t("task.addedToMyDay") : t("task.addToMyDay")}
              </Text>
              {manuallyInMyDay ? (
                <Pressable onPress={() => setMyDay(task.id, null)} hitSlop={10}>
                  <X size={17} color={palette.textMuted} />
                </Pressable>
              ) : null}
            </Pressable>

            <Pressable
              style={[styles.attrRow, { borderBottomColor: palette.border }]}
              onPress={() => setMyDay(task.id, manuallyInTomorrow ? null : tomorrow)}
            >
              <Sunrise
                size={20}
                color={inTomorrow ? palette.accent : palette.textSecondary}
              />
              <Text
                style={[
                  styles.attrText,
                  { color: inTomorrow ? palette.accent : palette.textSecondary },
                ]}
              >
                {inTomorrow ? t("task.addedToTomorrow") : t("task.addToTomorrow")}
              </Text>
              {manuallyInTomorrow ? (
                <Pressable onPress={() => setMyDay(task.id, null)} hitSlop={10}>
                  <X size={17} color={palette.textMuted} />
                </Pressable>
              ) : null}
            </Pressable>
          </>
        ) : null}

        {/* 日程全天行（与「我的一天」交互一致：开启高亮+×，关闭置灰点击开启） */}
        {isSpan ? (
          <Pressable
            style={[styles.attrRow, { borderBottomColor: palette.border }]}
            onPress={() =>
              updateTask(
                task.id,
                toggleScheduleAllDay(taskToScheduleFields(task), !allDay, today),
              )
            }
          >
            <Clock
              size={20}
              color={allDay ? palette.accent : palette.textSecondary}
            />
            <Text
              style={[
                styles.attrText,
                { color: allDay ? palette.accent : palette.textSecondary },
              ]}
            >
              {allDay ? t("schedule.allDay") : t("schedule.setAllDay")}
            </Text>
            {allDay ? (
              <Pressable
                onPress={() =>
                  updateTask(
                    task.id,
                    toggleScheduleAllDay(taskToScheduleFields(task), false, today),
                  )
                }
                hitSlop={10}
              >
                <X size={17} color={palette.textMuted} />
              </Pressable>
            ) : null}
          </Pressable>
        ) : null}

        {/* 日期与时间段 */}
        <Pressable
          style={[styles.attrRow, { borderBottomColor: palette.border }]}
          onPress={() => setDueSheetOpen(true)}
        >
          <Calendar
            size={20}
            color={
              overdue
                ? palette.danger
                : scheduleSummary
                  ? palette.accent
                  : palette.textSecondary
            }
          />
          <Text
            style={[
              styles.attrText,
              {
                color: overdue
                  ? palette.danger
                  : scheduleSummary
                    ? palette.accent
                    : palette.textSecondary,
              },
            ]}
          >
            {scheduleSummary
              ? `${
                  isSpanTask(task)
                    ? scheduleSummary
                    : t("date.dueSuffix", { date: scheduleSummary })
                }${spanProgress ? ` · ${spanProgress}` : ""}`
              : t("schedule.add")}
          </Text>
          {scheduleSummary ? (
            <Pressable
              onPress={() =>
                updateTask(
                  task.id,
                  isSpanTask(task)
                    ? clearTaskSchedule()
                    : clearTaskDueDate(taskToScheduleFields(task)),
                )
              }
              hitSlop={10}
            >
              <X size={17} color={palette.textMuted} />
            </Pressable>
          ) : null}
        </Pressable>

        {/* 提醒 */}
        <Pressable
          style={[styles.attrRow, { borderBottomColor: palette.border }]}
          onPress={() => {
            if (task.startDate || task.dueDate) {
              setDueSheetOpen(true);
            } else {
              setReminderSheetOpen(true);
            }
          }}
        >
          <Bell
            size={20}
            color={task.reminderAt || activeReminders.length > 0 ? palette.accent : palette.textSecondary}
          />
          <Text
            style={[
              styles.attrText,
              { color: task.reminderAt || activeReminders.length > 0 ? palette.accent : palette.textSecondary },
            ]}
          >
            {activeReminders.length > 1
              ? t("schedule.reminderCount", { count: activeReminders.length })
              : activeReminders.length === 1 && activeReminders[0].kind !== "absolute"
                ? describeTaskReminder(activeReminders[0], locale)
                : task.reminderAt
                  ? reminderLabel(task.reminderAt, locale)
                  : t("date.remindMe")}
          </Text>
          {task.reminderAt || activeReminders.length > 0 ? (
            <Pressable
              onPress={() =>
                updateTask(task.id, { reminderAt: undefined, reminders: undefined })
              }
              hitSlop={10}
            >
              <X size={17} color={palette.textMuted} />
            </Pressable>
          ) : null}
        </Pressable>

        {/* 类型切换 */}
        <View style={[styles.attrRow, { borderBottomColor: palette.border }]}>
          <Calendar size={20} color={palette.textSecondary} />
          <View style={styles.kindSwitch}>
            <Pressable
              style={[
                styles.kindTab,
                !isEvent && { backgroundColor: palette.card },
              ]}
              onPress={() => updateTask(task.id, { kind: "todo" })}
              accessibilityRole="tab"
              accessibilityState={{ selected: !isEvent }}
              accessibilityLabel={t("task.kind.todo")}
            >
              <Text
                style={[
                  styles.kindTabText,
                  { color: !isEvent ? palette.text : palette.textSecondary },
                ]}
              >
                {t("task.kind.todo")}
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.kindTab,
                isEvent && { backgroundColor: palette.card },
              ]}
              onPress={() =>
                updateTask(task.id, {
                  kind: "event",
                  completed: false,
                  completedAt: undefined,
                  recurrence: undefined,
                })
              }
              accessibilityRole="tab"
              accessibilityState={{ selected: isEvent }}
              accessibilityLabel={t("task.kind.event")}
            >
              <Text
                style={[
                  styles.kindTabText,
                  { color: isEvent ? palette.text : palette.textSecondary },
                ]}
              >
                {t("task.kind.event")}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* 重复 */}
        {!isEvent ? (
        <Pressable
          style={[styles.attrRow, { borderBottomColor: palette.border }]}
          onPress={() => setRepeatSheetOpen(true)}
        >
          <Repeat
            size={20}
            color={task.recurrence ? palette.accent : palette.textSecondary}
          />
          <Text
            style={[
              styles.attrText,
              { color: task.recurrence ? palette.accent : palette.textSecondary },
            ]}
          >
            {task.recurrence
              ? `${describeRecurrence(task.recurrence, locale)}${
                  task.recurrence.basis === "completion"
                    ? ` · ${t("repeat.basisCompletion")}`
                    : ""
                }`
              : t("repeat.label")}
          </Text>
          {task.recurrence ? (
            <Pressable
              onPress={() => updateTask(task.id, { recurrence: undefined })}
              hitSlop={10}
            >
              <X size={17} color={palette.textMuted} />
            </Pressable>
          ) : null}
        </Pressable>
        ) : null}

        {/* 逾期定期任务提示卡 */}
        {jumpTarget ? (
          <View style={[styles.warnCard, { backgroundColor: palette.warnBg }]}>
            <Text style={[styles.warnTitle, { color: palette.warnText }]}>
              {t("repeat.overdueTitle")}
            </Text>
            <Text style={[styles.warnBody, { color: palette.warnText }]}>
              {t("repeat.overdueBody", { date: jumpTarget })}
            </Text>
            <Pressable
              style={styles.warnBtn}
              onPress={() => {
                if (isSpanTask(task)) {
                  const spanDays = getTaskSpanDays(task);
                  updateTask(task.id, {
                    startDate: jumpTarget,
                    dueDate: addDaysISO(jumpTarget, spanDays),
                  });
                } else {
                  updateTask(task.id, { dueDate: jumpTarget });
                }
              }}
            >
              <Text style={[styles.warnBtnText, { color: palette.warnText }]}>
                {t("repeat.jumpToCurrent")}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* 所属清单（点击可移动到其他清单） */}
        <Pressable
          style={[styles.attrRow, { borderBottomColor: palette.border }]}
          onPress={() => setMoveSheetOpen(true)}
        >
          <FolderInput size={20} color={palette.textSecondary} />
          <Text style={[styles.attrText, { color: palette.textSecondary }]}>
            {t("task.belongsToList", { name: ownerListName })}
          </Text>
        </Pressable>

        {/* 附件列表 */}
        {activeAttachments.map((att) => {
          const isImg = att.mime.startsWith("image/");
          const sizeText = formatFileSize(att.size);
          return (
            <Pressable
              key={att.id}
              style={[styles.attRow, { borderBottomColor: palette.border }]}
              onPress={() => void handleOpenAttachment(att)}
            >
              <View
                style={[styles.attIconBox, { backgroundColor: palette.bgGrouped }]}
              >
                {openingAttId === att.id ? (
                  <ActivityIndicator size="small" color={palette.accent} />
                ) : isImg ? (
                  <ImageIcon size={18} color={palette.accent} />
                ) : (
                  <FileText size={18} color={palette.accent} />
                )}
              </View>
              <View style={styles.attMeta}>
                <Text
                  numberOfLines={1}
                  style={[styles.attName, { color: palette.text }]}
                >
                  {att.name}
                </Text>
                {sizeText ? (
                  <Text
                    style={[styles.attSize, { color: palette.textMuted }]}
                  >
                    {sizeText}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  handleRemoveAttachment(att);
                }}
                hitSlop={10}
                accessibilityLabel={t("task.removeAttachment")}
              >
                <X size={17} color={palette.textMuted} />
              </Pressable>
            </Pressable>
          );
        })}

        {/* 添加文件入口 */}
        <Pressable
          style={[styles.attrRow, { borderBottomColor: palette.border }]}
          onPress={() => setAttachMenuOpen(true)}
          disabled={attaching}
        >
          {attaching ? (
            <ActivityIndicator size="small" color={palette.accent} />
          ) : (
            <Paperclip size={20} color={palette.textSecondary} />
          )}
          <Text style={[styles.attrText, { color: palette.textSecondary }]}>
            {attaching ? t("task.savingFile") : t("task.addFile")}
          </Text>
        </Pressable>

        {/* 备注预览卡片（点击或点「打开」进入独立备注抽屉页） */}
        <Pressable
          style={({ pressed }) => [
            styles.notesPreviewBox,
            pressed && { opacity: 0.78 },
          ]}
          onPress={() => setNotesSheetOpen(true)}
        >
          {task.notes?.trim() ? (
            <>
              <MarkdownView content={task.notes} compact />
              <View style={styles.notesOpenRow}>
                <Text style={[styles.notesOpenText, { color: palette.accent }]}>
                  {t("common.open")}
                </Text>
              </View>
            </>
          ) : (
            <Text style={[styles.notesPlaceholder, { color: palette.textMuted }]}>
              {t("task.addNotes")}
            </Text>
          )}
        </Pressable>
      </ScrollView>

      {/* 固定底部创建日期 + 删除 */}
      <View
        style={[
          styles.footer,
          {
            borderTopColor: palette.border,
            backgroundColor: palette.bg,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <View style={{ width: 24 }} />
        <Text style={[styles.createdText, { color: palette.textMuted }]}>
          {createdLabel}
        </Text>
        <Pressable
          onPress={handleDelete}
          hitSlop={10}
          accessibilityLabel={t("task.delete")}
        >
          <Trash2 size={20} color={palette.textSecondary} />
        </Pressable>
      </View>

      </KeyboardAvoidingView>

      <SchedulePickerSheet
        visible={dueSheetOpen}
        value={taskToScheduleFields(task)}
        weekStartsOn={db.settings.weekStartsOn}
        onClose={() => setDueSheetOpen(false)}
        onOpenRepeat={() => setRepeatSheetOpen(true)}
        onConfirm={(next) => {
          updateTask(task.id, next);
          if (next.reminderAt && db.settings.reminderEnabled) {
            void ensureNotificationPermissionWithAlert(t).then((st) => {
              if (st === "granted") {
                void syncNotificationsAndBadgeNow(useMobileStore.getState().db);
              }
            });
          }
        }}
      />
      <ReminderPickerSheet
        visible={reminderSheetOpen}
        value={task.reminderAt}
        weekStartsOn={db.settings.weekStartsOn}
        onClose={() => setReminderSheetOpen(false)}
        onConfirm={(reminderAt) => {
          updateTask(task.id, {
            reminderAt,
            reminders: reminderAt
              ? [{ kind: "absolute", at: reminderAt }]
              : undefined,
          });
          if (reminderAt && db.settings.reminderEnabled) {
            void ensureNotificationPermissionWithAlert(t).then((st) => {
              if (st === "granted") {
                void syncNotificationsAndBadgeNow(useMobileStore.getState().db);
              }
            });
          }
        }}
      />
      <RepeatPickerSheet
        visible={repeatSheetOpen}
        value={task.recurrence}
        hideCompletionBasis={isSpanTask(task)}
        onClose={() => setRepeatSheetOpen(false)}
        onConfirm={(recurrence) =>
          updateTask(task.id, {
            recurrence,
            dueDate: recurrence ? (task.dueDate ?? today) : task.dueDate,
          })
        }
      />
      <MoveToListSheet
        task={moveSheetOpen ? task : null}
        onClose={() => setMoveSheetOpen(false)}
      />
      <NotesSheetModal
        visible={notesSheetOpen}
        taskTitle={task.title}
        value={task.notes ?? ""}
        onSave={(notes) => updateTask(task.id, { notes })}
        onClose={() => setNotesSheetOpen(false)}
      />
      <ActionSheet
        visible={attachMenuOpen}
        title={t("task.addFile")}
        onClose={() => setAttachMenuOpen(false)}
        items={[
          {
            key: "camera",
            label: t("task.attachFromCamera"),
            icon: <Camera size={20} color={palette.textSecondary} />,
            onPress: () => void handlePickFromCamera(),
          },
          {
            key: "library",
            label: t("task.attachFromLibrary"),
            icon: <ImageIcon size={20} color={palette.textSecondary} />,
            onPress: () => void handlePickFromLibrary(),
          },
          {
            key: "document",
            label: t("task.attachFromFiles"),
            icon: <FolderOpen size={20} color={palette.textSecondary} />,
            onPress: () => void handlePickDocument(),
          },
        ]}
      />
      <Modal
        visible={Boolean(previewImage)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewImage(null)}
      >
        <View style={styles.previewOverlay}>
          <View
            style={[
              styles.previewTopBar,
              { paddingTop: Math.max(insets.top, 16) + 6 },
            ]}
          >
            <Pressable
              onPress={() => setPreviewImage(null)}
              hitSlop={12}
              style={styles.previewBtn}
            >
              <X size={24} color="#ffffff" />
            </Pressable>
            <Text
              numberOfLines={1}
              style={styles.previewTitle}
            >
              {previewImage?.name ?? ""}
            </Text>
            <Pressable
              onPress={() => {
                if (!previewImage) return;
                void mobileAdapter
                  .attachmentReveal(previewImage.relPath)
                  .catch((err) =>
                    Alert.alert(
                      t("task.shareFailed"),
                      err instanceof Error ? err.message : String(err),
                    ),
                  );
              }}
              hitSlop={12}
              style={styles.previewBtn}
            >
              <Share2 size={21} color="#ffffff" />
            </Pressable>
          </View>
          {previewImage ? (
            <Image
              source={{ uri: previewImage.uri }}
              style={styles.previewImage}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  backText: {
    fontSize: 17,
    fontWeight: "500",
  },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 32,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
  },
  checkCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  eventIcon: {
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  titleInput: {
    flex: 1,
    fontSize: 20,
    fontWeight: "600",
    padding: 0,
  },
  titleDone: {
    textDecorationLine: "line-through",
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
    paddingLeft: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stepCheck: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.8,
    alignItems: "center",
    justifyContent: "center",
  },
  stepTitle: {
    flex: 1,
    fontSize: 15,
  },
  stepInput: {
    flex: 1,
    fontSize: 15.5,
    padding: 0,
  },
  attrRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  kindSwitch: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    padding: 2,
    borderRadius: 8,
    backgroundColor: "rgba(128,128,128,0.12)",
  },
  kindTab: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 6,
  },
  kindTabText: {
    fontSize: 13,
    fontWeight: "600",
  },
  modeSwitchWrap: {
    paddingTop: 12,
    paddingBottom: 6,
  },
  modeSwitch: {
    flexDirection: "row",
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 3,
    gap: 3,
  },
  modeTab: {
    flex: 1,
    height: 32,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  modeTabText: {
    fontSize: 14,
  },
  attrText: {
    flex: 1,
    fontSize: 15.5,
  },
  warnCard: {
    borderRadius: 12,
    padding: 16,
    marginVertical: 14,
    gap: 8,
  },
  warnTitle: {
    fontSize: 15.5,
    fontWeight: "600",
  },
  warnBody: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  warnBtn: {
    alignSelf: "flex-end",
    paddingTop: 4,
  },
  warnBtnText: {
    fontSize: 14.5,
    fontWeight: "600",
  },
  notesPreviewBox: {
    paddingVertical: 16,
    gap: 10,
  },
  notesPreviewText: {
    fontSize: 15.5,
    lineHeight: 24,
  },
  notesOpenRow: {
    alignItems: "flex-end",
  },
  notesOpenText: {
    fontSize: 15,
    fontWeight: "500",
  },
  notesPlaceholder: {
    fontSize: 15.5,
    paddingVertical: 4,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  createdText: {
    fontSize: 13.5,
  },
  attRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  attIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  attMeta: {
    flex: 1,
    gap: 2,
  },
  attName: {
    fontSize: 15,
    fontWeight: "500",
  },
  attSize: {
    fontSize: 12.5,
  },
  previewOverlay: {
    flex: 1,
    backgroundColor: "#000000",
  },
  previewTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 12,
  },
  previewBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  previewTitle: {
    flex: 1,
    color: "#ffffff",
    fontSize: 15.5,
    fontWeight: "500",
    textAlign: "center",
  },
  previewImage: {
    flex: 1,
    width: "100%",
  },
});
