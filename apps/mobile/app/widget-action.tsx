import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useI18n } from "../src/hooks/useI18n";
import { usePalette } from "../src/theme/colors";
import { useMobileStore } from "../src/store/useMobileStore";
import {
  clearPendingWidgetActions,
  readPendingWidgetActions,
} from "../src/adapter/mobileAdapter";

/** 处理主屏小组件排队的完成 / 恢复操作，再交给应用已有写入路径持久化。 */
export default function WidgetActionScreen() {
  const { t } = useI18n();
  const palette = usePalette();
  const ready = useMobileStore((s) => s.ready);
  const handledRef = useRef(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!ready || handledRef.current) return;
    handledRef.current = true;
    let alive = true;
    void (async () => {
      try {
        const actions = await readPendingWidgetActions();
        const consumed: string[] = [];
        for (const action of actions) {
          consumed.push(action.id);
          const st = useMobileStore.getState();
          const task = st.db.tasks.find(
            (item) => item.id === action.taskId && !item.deletedAt,
          );
          if (!task) continue;
          if (action.completed && !task.completed) {
            st.toggleComplete(action.taskId);
          } else if (!action.completed && task.completed) {
            st.toggleComplete(action.taskId);
          }
        }
        if (consumed.length > 0) {
          await clearPendingWidgetActions(consumed);
        }
      } catch {
        if (alive) setError(true);
      }
      if (!alive) return;
      if (router.canGoBack()) router.back();
      else router.replace("/");
    })();
    return () => {
      alive = false;
    };
  }, [ready]);

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <ActivityIndicator color={palette.accent} />
      <Text style={{ color: palette.textSecondary, marginTop: 12 }}>
        {error ? t("common.retry") : t("common.loading")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
