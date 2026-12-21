import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";
import * as Notifications from "expo-notifications";
import { router, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  createLogger,
  createSyncScheduler,
  formatLogError,
  isVersionSkipped,
  shouldAutoCheckUpdate,
} from "@macrohard-todo/core";
import { drainPendingWidgetActions } from "../src/adapter/widgetActions";
import { applyMobileSystemLocale, useI18n } from "../src/hooks/useI18n";
import {
  extractTaskIdFromResponse,
  syncNotificationsAndBadgeNow,
} from "../src/notifications/scheduler";
import { syncBackgroundRegistration } from "../src/sync/backgroundSync";
import { useMobileStore } from "../src/store/useMobileStore";
import { usePalette } from "../src/theme/colors";
import {
  checkForMobileUpdate,
  showMobileUpdateAlert,
} from "../src/utils/updater";

const mobileUpdaterLog = createLogger("mobile.updater");

export default function RootLayout() {
  const { locale, t } = useI18n();
  const palette = usePalette();
  const ready = useMobileStore((s) => s.ready);
  const webdavUrl = useMobileStore((s) => s.db.settings.webdavUrl);
  const webdavUser = useMobileStore((s) => s.db.settings.webdavUser);
  const handledNotifIdRef = useRef<string | null>(null);
  const schedulerRef = useRef<ReturnType<typeof createSyncScheduler> | null>(null);

  const openTaskFromResponse = useCallback(
    (response: Notifications.NotificationResponse | null | undefined) => {
      if (!response) return;
      const responseId = response.notification.request.identifier;
      if (handledNotifIdRef.current === responseId) return;
      const taskId = extractTaskIdFromResponse(response);
      if (!taskId) return;
      const exists = useMobileStore
        .getState()
        .db.tasks.some((item) => item.id === taskId && !item.deletedAt);
      if (!exists) return;
      handledNotifIdRef.current = responseId;
      router.push(`/task/${taskId}`);
    },
    [],
  );

  useEffect(() => {
    applyMobileSystemLocale();
    void useMobileStore.getState().init();
  }, []);

  // 按 WebDAV 配置注册/注销系统后台同步任务
  useEffect(() => {
    if (!ready) return;
    void syncBackgroundRegistration(Boolean(webdavUrl && webdavUser));
  }, [ready, webdavUrl, webdavUser]);

  // 启动静默检查更新（24 小时节流、离线静默忽略）
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const timer = setTimeout(() => {
      const st = useMobileStore.getState();
      if (!shouldAutoCheckUpdate(st.db.settings)) return;
      void checkForMobileUpdate(Boolean(st.db.settings.includePrereleaseUpdates))
        .then((res) => {
          if (!alive) return;
          const latestState = useMobileStore.getState();
          latestState.updateSettings({ lastUpdateCheckAt: Date.now() });
          if (
            res.hasUpdate &&
            !isVersionSkipped(latestState.db.settings, res.release.version)
          ) {
            showMobileUpdateAlert(res, {
              t,
              locale,
              onSkip: (version) =>
                useMobileStore
                  .getState()
                  .updateSettings({ skippedUpdateVersion: version }),
            });
          }
        })
        .catch((err) => {
          mobileUpdaterLog.warn("Silent startup update check failed", {
            error: formatLogError(err),
          });
        });
    }, 6000);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [ready, t]);

  // 启动就绪后消费小组件排队操作、同步通知/角标，并处理冷启动及运行中点击通知直达任务详情
  useEffect(() => {
    if (!ready) return;
    void drainPendingWidgetActions();
    void syncNotificationsAndBadgeNow(useMobileStore.getState().db, {
      promptIfUndetermined: true,
    });
    void Notifications.getLastNotificationResponseAsync()
      .then((res) => openTaskFromResponse(res))
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((res) => {
      openTaskFromResponse(res);
    });
    return () => sub.remove();
  }, [ready, openTaskFromResponse]);

  // 原生后台同步交给系统调度，回到前台后立即检查。
  useEffect(() => {
    if (!ready) return;
    const scheduler = createSyncScheduler(
      () => useMobileStore.getState().checkRemote(),
      AppState.currentState === "active" ? "active" : "paused",
    );
    schedulerRef.current = scheduler;
    const network = globalThis as {
      addEventListener?: (type: "online", handler: () => void) => void;
      removeEventListener?: (type: "online", handler: () => void) => void;
    };
    network.addEventListener?.("online", scheduler.wake);
    const sub = AppState.addEventListener("change", (state) => {
      scheduler.setMode(state === "active" ? "active" : "paused");
      if (state !== "active") return;
      applyMobileSystemLocale();
      void drainPendingWidgetActions();
      const st = useMobileStore.getState();
      st.checkMyDayRollover();
      void syncNotificationsAndBadgeNow(useMobileStore.getState().db, {
        promptIfUndetermined: true,
      });
    });
    return () => {
      sub.remove();
      network.removeEventListener?.("online", scheduler.wake);
      schedulerRef.current = null;
      scheduler.dispose();
    };
  }, [ready]);

  return (
    <GestureHandlerRootView
      style={{ flex: 1, backgroundColor: palette.bg }}
      onTouchStart={() => schedulerRef.current?.activity()}
    >
      <SafeAreaProvider>
        <StatusBar style={palette.dark ? "light" : "dark"} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: palette.bg },
            animation: "slide_from_right",
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="widget-action" options={{ animation: "fade" }} />
          <Stack.Screen name="list/[id]" />
          <Stack.Screen name="task/[id]" />
          <Stack.Screen name="search" />
          <Stack.Screen
            name="settings"
            options={{
              presentation: "modal",
              animation: "slide_from_bottom",
              gestureEnabled: true,
            }}
          />
          <Stack.Screen
            name="sync"
            options={{
              presentation: "modal",
              animation: "slide_from_bottom",
              gestureEnabled: true,
            }}
          />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
