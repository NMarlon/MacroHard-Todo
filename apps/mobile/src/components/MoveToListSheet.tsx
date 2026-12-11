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
import { Check, Home, ListTodo } from "lucide-react-native";
import {
  DEFAULT_LIST_ID,
  activeLists,
  displayListName,
  splitLeadingEmoji,
  type Task,
} from "@macrohard-todo/core";
import { useI18n } from "../hooks/useI18n";
import { useMobileStore } from "../store/useMobileStore";
import { usePalette } from "../theme/colors";

interface MoveToListSheetProps {
  task: Task | null;
  onClose: () => void;
}

export function MoveToListSheet({ task, onClose }: MoveToListSheetProps) {
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  const { locale, t } = useI18n();
  const db = useMobileStore((s) => s.db);
  const moveTask = useMobileStore((s) => s.moveTask);
  const lists = activeLists(db);

  return (
    <Modal
      visible={Boolean(task)}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={onClose}
    >
      <View style={[styles.container, { backgroundColor: palette.card }]}>
        <View
          style={[
            styles.header,
            {
              paddingTop: Platform.OS === "ios" ? 18 : insets.top + 14,
            },
          ]}
        >
          <Pressable style={styles.headerSide} onPress={onClose} hitSlop={10}>
            <Text style={[styles.cancelText, { color: palette.textSecondary }]}>
              {t("common.cancel")}
            </Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: palette.text }]}>
            {t("list.moveTo")}
          </Text>
          <View style={styles.headerSide} />
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 24) },
          ]}
        >
          {lists.map((list) => {
            const selected = task?.listId === list.id;
            const localizedName = displayListName(list, locale);
            const split = splitLeadingEmoji(localizedName);
            const emoji = split.emoji ?? list.theme?.emoji;
            const text = split.text;
            return (
              <Pressable
                key={list.id}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: palette.bgGrouped },
                ]}
                onPress={() => {
                  if (task && !selected) moveTask(task.id, list.id);
                  onClose();
                }}
              >
                <View style={styles.rowLeft}>
                  <View style={styles.iconSlot}>
                    {list.id === DEFAULT_LIST_ID ? (
                      <Home size={21} color={palette.accent} />
                    ) : emoji ? (
                      <Text style={styles.emoji}>{emoji}</Text>
                    ) : (
                      <ListTodo size={20} color={palette.accent} />
                    )}
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[styles.rowLabel, { color: palette.text }]}
                  >
                    {text || localizedName}
                  </Text>
                </View>
                {selected ? (
                  <Check size={20} color={palette.accent} strokeWidth={2.4} />
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  headerSide: {
    width: 52,
    alignItems: "flex-start",
  },
  cancelText: {
    fontSize: 16,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "600",
  },
  listContent: {
    paddingTop: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 15,
  },
  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    flex: 1,
    paddingRight: 12,
  },
  iconSlot: {
    width: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  emoji: {
    fontSize: 21,
  },
  rowLabel: {
    fontSize: 16.5,
    flexShrink: 1,
  },
});
