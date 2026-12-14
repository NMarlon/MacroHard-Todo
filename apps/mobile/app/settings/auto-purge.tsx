import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, ChevronLeft } from "lucide-react-native";
import { useI18n } from "../../src/hooks/useI18n";
import { useMobileStore } from "../../src/store/useMobileStore";
import { usePalette } from "../../src/theme/colors";

const PURGE_DAY_PRESETS = [0, 7, 14, 30, 90, 180, 365] as const;

export default function AutoPurgeScreen() {
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  const { t } = useI18n();
  const currentDays = useMobileStore((s) => s.db.settings.autoPurgeCompletedDays);
  const updateSettings = useMobileStore((s) => s.updateSettings);

  const options = PURGE_DAY_PRESETS.includes(
    currentDays as (typeof PURGE_DAY_PRESETS)[number],
  )
    ? [...PURGE_DAY_PRESETS]
    : [...PURGE_DAY_PRESETS, currentDays].sort((a, b) => a - b);

  return (
    <View style={[styles.container, { backgroundColor: palette.bgGrouped }]}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: palette.card,
            borderBottomColor: palette.border,
            paddingTop: Platform.OS === "ios" ? 16 : insets.top + 12,
          },
        ]}
      >
        <Pressable
          style={styles.leftBtn}
          onPress={() => router.back()}
          hitSlop={10}
          accessibilityLabel={t("settings.backToSettingsAria")}
        >
          <ChevronLeft size={24} color={palette.accent} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: palette.text }]}>
          {t("settings.autoPurge")}
        </Text>
        <Pressable style={styles.rightBtn} onPress={() => router.back()} hitSlop={10}>
          <Text style={[styles.doneText, { color: palette.accent }]}>
            {t("common.done")}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 24 },
        ]}
      >
        <View
          style={[
            styles.listCard,
            {
              backgroundColor: palette.card,
              borderTopColor: palette.border,
              borderBottomColor: palette.border,
            },
          ]}
        >
          {options.map((days, idx) => {
            const selected = currentDays === days;
            const last = idx === options.length - 1;
            return (
              <Pressable
                key={days}
                style={({ pressed }) => [
                  styles.row,
                  !last && {
                    borderBottomColor: palette.border,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                  },
                  pressed && { backgroundColor: palette.bgGrouped },
                ]}
                onPress={() => updateSettings({ autoPurgeCompletedDays: days })}
              >
                <Text style={[styles.rowLabel, { color: palette.text }]}>
                  {days === 0 ? t("common.off") : t("settings.autoPurgeDays", { days })}
                </Text>
                {selected ? (
                  <Check size={20} color={palette.accent} strokeWidth={2.4} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.hintText, { color: palette.textSecondary }]}>
          {t("settings.autoPurgeHint")}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  leftBtn: {
    width: 48,
    alignItems: "flex-start",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "600",
  },
  rightBtn: {
    width: 48,
    alignItems: "flex-end",
  },
  doneText: {
    fontSize: 16,
    fontWeight: "600",
  },
  content: {
    paddingTop: 20,
  },
  listCard: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 15,
  },
  rowLabel: {
    fontSize: 16,
  },
  hintText: {
    fontSize: 13,
    lineHeight: 19,
    paddingHorizontal: 16,
    marginTop: 10,
  },
});
