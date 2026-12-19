import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { AppTextInput } from "../src/components/AppTextInput";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft, Plus } from "lucide-react-native";
import {
  DEFAULT_LIST_ID,
  activeLists,
  addDaysISO,
  displayListName,
  todayISO,
} from "@macrohard-todo/core";
import { useI18n } from "../src/hooks/useI18n";
import { usePalette } from "../src/theme/colors";
import { useMobileStore } from "../src/store/useMobileStore";

/** 桌面「添加任务」与 V6 小组件打开的轻量快速添加页。 */
export default function AddTaskScreen() {
  const { listId, viewKey, dueDate } = useLocalSearchParams<{
    listId?: string;
    viewKey?: string;
    dueDate?: string;
  }>();
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  const { locale, t } = useI18n();
  const db = useMobileStore((s) => s.db);
  const addTask = useMobileStore((s) => s.addTask);

  const lists = activeLists(db);
  const resolvedListId =
    viewKey && viewKey.startsWith("list:") ? viewKey.slice(5) : listId;
  const target =
    lists.find((list) => list.id === resolvedListId) ??
    lists.find((list) => list.id === DEFAULT_LIST_ID) ??
    lists[0] ??
    undefined;
  const [title, setTitle] = useState("");

  const viewHeaderLabel = (() => {
    switch (viewKey) {
      case "smart:myday":
        return t("view.myday");
      case "smart:tomorrow":
        return t("view.tomorrow");
      case "smart:important":
        return t("view.important");
      case "smart:planned":
        return t("view.planned");
      case "smart:all":
        return t("view.all");
      default:
        return target ? displayListName(target, locale) : undefined;
    }
  })();

  const submit = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const today = todayISO();
    const targetListId = target?.id ?? DEFAULT_LIST_ID;
    const validDue =
      dueDate && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : undefined;

    if (viewKey === "smart:myday") {
      addTask({ listId: DEFAULT_LIST_ID, title: trimmed, myDay: today });
      router.replace("/list/smart:myday");
      return;
    }
    if (viewKey === "smart:tomorrow") {
      addTask({
        listId: DEFAULT_LIST_ID,
        title: trimmed,
        dueDate: addDaysISO(today, 1),
      });
      router.replace("/list/smart:tomorrow");
      return;
    }
    if (viewKey === "smart:important") {
      addTask({
        listId: DEFAULT_LIST_ID,
        title: trimmed,
        importance: "high",
      });
      router.replace("/list/smart:important");
      return;
    }
    if (viewKey === "smart:planned") {
      addTask({
        listId: DEFAULT_LIST_ID,
        title: trimmed,
        dueDate: validDue ?? today,
      });
      router.replace("/list/smart:planned");
      return;
    }
    if (viewKey === "smart:all") {
      addTask({ listId: DEFAULT_LIST_ID, title: trimmed });
      router.replace("/list/smart:all");
      return;
    }

    addTask({ listId: targetListId, title: trimmed, dueDate: validDue });
    if (target) {
      router.replace(`/list/list:${target.id}`);
    } else {
      router.back();
    }
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView
        style={[styles.root, { backgroundColor: palette.bg }]}
        behavior="padding"
      >
        <View
          style={[
            styles.header,
            {
              paddingTop: insets.top + 8,
              borderBottomColor: palette.border,
            },
          ]}
        >
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <ChevronLeft size={24} color={palette.text} />
          </Pressable>
          <Text style={[styles.title, { color: palette.text }]}>
            {t("task.addPlaceholder")}
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.body}>
          {viewHeaderLabel ? (
            <Text style={[styles.listName, { color: palette.textSecondary }]}>
              {viewHeaderLabel}
            </Text>
          ) : null}
          <AppTextInput
            autoFocus
            value={title}
            onChangeText={setTitle}
            onSubmitEditing={submit}
            placeholder={t("task.addPlaceholder")}
            placeholderTextColor={palette.textMuted}
            returnKeyType="done"
            style={[
              styles.input,
              {
                backgroundColor: palette.card,
                borderColor: palette.border,
                color: palette.text,
              },
            ]}
          />
          <Pressable
            onPress={submit}
            disabled={!title.trim()}
            style={[
              styles.button,
              {
                backgroundColor: palette.accent,
                opacity: title.trim() ? 1 : 0.5,
              },
            ]}
          >
            <Plus size={16} color="#ffffff" />
            <Text style={styles.buttonText}>{t("common.save")}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 17, fontWeight: "600" },
  headerSpacer: { width: 24 },
  body: { padding: 20, gap: 12 },
  listName: { fontSize: 13 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  button: {
    marginTop: 4,
    height: 44,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  buttonText: { color: "#ffffff", fontSize: 15, fontWeight: "600" },
});
