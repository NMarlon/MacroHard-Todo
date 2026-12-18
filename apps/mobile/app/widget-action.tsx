import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useI18n } from "../src/hooks/useI18n";
import { usePalette } from "../src/theme/colors";
import { useMobileStore } from "../src/store/useMobileStore";
import { drainPendingWidgetActions } from "../src/adapter/widgetActions";

/** 处理主屏小组件排队的待办操作；若携带 taskId，则在落盘后跳转对应任务详情。 */
export default function WidgetActionScreen() {
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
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
      let resolvedId: string | undefined;
      try {
        const tempIdMap = await drainPendingWidgetActions();
        if (taskId) {
          resolvedId = tempIdMap.get(taskId) ?? taskId;
        }
      } catch {
        if (alive) setError(true);
      }
      if (!alive) return;
      if (resolvedId) {
        const exists = useMobileStore
          .getState()
          .db.tasks.some((item) => item.id === resolvedId && !item.deletedAt);
        if (exists) {
          router.replace(`/task/${resolvedId}`);
          return;
        }
      }
      if (router.canGoBack()) router.back();
      else router.replace("/");
    })();
    return () => {
      alive = false;
    };
  }, [ready, taskId]);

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
