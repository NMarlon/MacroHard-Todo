import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Briefcase,
  Calendar,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  Sparkles,
  SlidersHorizontal,
} from "lucide-react-native";
import {
  type MessageKey,
  type RecurrenceBasis,
  type RecurrenceFreq,
  type RecurrenceRule,
} from "@macrohard-todo/core";
import { useI18n } from "../hooks/useI18n";
import { usePalette } from "../theme/colors";
import { BottomSheetOverlay } from "./BottomSheetOverlay";
import {
  WheelColumn,
  WheelPickerContainer,
  type WheelOption,
} from "./WheelPicker";

interface RepeatPickerSheetProps {
  visible: boolean;
  value?: RecurrenceRule;
  hideCompletionBasis?: boolean;
  onClose: () => void;
  onDismiss?: () => void;
  onConfirm: (rule: RecurrenceRule | undefined) => void;
}

type SheetMode = "presets" | "custom";

const PRESETS: {
  key: string;
  labelKey: MessageKey;
  rule: RecurrenceRule;
}[] = [
  { key: "daily", labelKey: "repeat.daily", rule: { freq: "daily", interval: 1 } },
  { key: "weekly", labelKey: "repeat.weekly", rule: { freq: "weekly", interval: 1 } },
  {
    key: "workdays",
    labelKey: "repeat.workdays",
    rule: { freq: "weekly", interval: 1, byWeekday: [1, 2, 3, 4, 5] },
  },
  {
    key: "cn_workdays",
    labelKey: "repeat.cnWorkdays",
    rule: { freq: "cn_workday", interval: 1 },
  },
  { key: "monthly", labelKey: "repeat.monthly", rule: { freq: "monthly", interval: 1 } },
  { key: "yearly", labelKey: "repeat.yearly", rule: { freq: "yearly", interval: 1 } },
];

function PresetIcon({ id, color }: { id: string; color: string }) {
  switch (id) {
    case "daily":
      return <Grid2x2 size={20} color={color} />;
    case "weekly":
      return <CalendarRange size={20} color={color} />;
    case "workdays":
    case "cn_workdays":
      return <Briefcase size={20} color={color} />;
    case "monthly":
      return <CalendarDays size={20} color={color} />;
    case "yearly":
      return <Sparkles size={20} color={color} />;
    default:
      return <Calendar size={20} color={color} />;
  }
}

export function RepeatPickerSheet({
  visible,
  value,
  hideCompletionBasis,
  onClose,
  onDismiss,
  onConfirm,
}: RepeatPickerSheetProps) {
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  const { t } = useI18n();
  const [mode, setMode] = useState<SheetMode>("presets");
  const [freq, setFreq] = useState<RecurrenceFreq>("weekly");
  const [interval, setInterval] = useState(1);
  const [weekdays, setWeekdays] = useState<number[]>([new Date().getDay()]);
  const [basis, setBasis] = useState<RecurrenceBasis>("schedule");

  const freqOptions = useMemo<WheelOption<RecurrenceFreq>[]>(
    () => [
      { value: "daily", label: t("repeat.unit.daily") },
      { value: "weekly", label: t("repeat.unit.weekly") },
      { value: "monthly", label: t("repeat.unit.monthly") },
      { value: "yearly", label: t("repeat.unit.yearly") },
      { value: "cn_workday", label: t("repeat.unit.cnWorkday") },
    ],
    [t],
  );

  const weekdayButtons = useMemo(
    () =>
      Array.from({ length: 7 }, (_, day) => ({
        day,
        label: t(`weekday.full.${day}` as MessageKey),
      })),
    [t],
  );

  const intervalOptions = useMemo<WheelOption<number>[]>(
    () =>
      Array.from({ length: 99 }, (_, i) => ({
        value: i + 1,
        label: String(i + 1),
      })),
    [],
  );

  useEffect(() => {
    if (!visible) return;
    setMode("presets");
    setFreq(value?.freq ?? "weekly");
    setInterval(Math.max(1, Math.min(99, value?.interval ?? 1)));
    setWeekdays(
      value?.byWeekday && value.byWeekday.length > 0
        ? value.byWeekday
        : [new Date().getDay()],
    );
    setBasis(value?.basis ?? "schedule");
  }, [visible, value]);

  const toggleWeekday = (day: number) => {
    setWeekdays((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day].sort((a, b) => a - b),
    );
  };

  const commitCustom = () => {
    const next: RecurrenceRule = {
      freq,
      interval: Math.max(1, interval),
      basis: hideCompletionBasis ? "schedule" : basis,
      ...(freq === "weekly" && weekdays.length > 0
        ? { byWeekday: weekdays }
        : {}),
    };
    onConfirm(next);
    onClose();
  };

  return (
    <BottomSheetOverlay
      visible={visible}
      onClose={onClose}
      onDismiss={onDismiss}
      sheetStyle={[
        styles.sheet,
        {
          backgroundColor: palette.card,
          paddingBottom: insets.bottom + 24,
        },
      ]}
    >
      <View style={[styles.handle, { backgroundColor: palette.border }]} />

      {mode === "presets" ? (
        <>
          <View style={styles.headerRow}>
            {value ? (
              <Pressable
                style={styles.headerLeft}
                onPress={() => {
                  onConfirm(undefined);
                  onClose();
                }}
                hitSlop={10}
              >
                <Text style={{ color: palette.danger, fontSize: 15.5 }}>
                  {t("common.clear")}
                </Text>
              </Pressable>
            ) : (
              <View style={styles.headerLeft} />
            )}
            <Text style={[styles.headerTitle, { color: palette.text }]}>
              {t("repeat.label")}
            </Text>
            <Pressable
              style={styles.headerRight}
              onPress={onClose}
              hitSlop={10}
            >
              <Text
                style={{
                  color: palette.accent,
                  fontSize: 16,
                  fontWeight: "600",
                }}
              >
                {t("common.done")}
              </Text>
            </Pressable>
          </View>

          <View style={styles.listBody}>
            {PRESETS.map((p) => {
              const selected =
                value?.freq === p.rule.freq &&
                (value.interval ?? 1) === p.rule.interval &&
                JSON.stringify(value.byWeekday ?? []) ===
                  JSON.stringify(p.rule.byWeekday ?? []);
              return (
                <Pressable
                  key={p.key}
                  style={({ pressed }) => [
                    styles.presetRow,
                    pressed && { backgroundColor: palette.bgGrouped },
                  ]}
                  onPress={() => {
                    onConfirm({ ...p.rule, basis });
                    onClose();
                  }}
                >
                  <PresetIcon
                    id={p.key}
                    color={selected ? palette.accent : palette.textSecondary}
                  />
                  <Text
                    style={[
                      styles.presetLabel,
                      { color: selected ? palette.accent : palette.text },
                    ]}
                  >
                    {t(p.labelKey)}
                  </Text>
                  {selected ? (
                    <Check size={19} color={palette.accent} strokeWidth={2.5} />
                  ) : null}
                </Pressable>
              );
            })}

            <Pressable
              style={({ pressed }) => [
                styles.presetRow,
                pressed && { backgroundColor: palette.bgGrouped },
              ]}
              onPress={() => setMode("custom")}
            >
              <SlidersHorizontal size={20} color={palette.textSecondary} />
              <Text style={[styles.presetLabel, { color: palette.text }]}>
                {t("repeat.custom")}
              </Text>
              <ChevronRight size={19} color={palette.textMuted} />
            </Pressable>
          </View>
        </>
      ) : (
        <>
          <View style={styles.headerRow}>
            <Pressable
              style={styles.headerLeft}
              onPress={() => setMode("presets")}
              hitSlop={10}
            >
              <ChevronLeft size={23} color={palette.accent} />
            </Pressable>
            <Text style={[styles.headerTitle, { color: palette.text }]}>
              {t("repeat.customTitle")}
            </Text>
            <Pressable
              style={styles.headerRight}
              onPress={commitCustom}
              hitSlop={10}
            >
              <Text
                style={{
                  color: palette.accent,
                  fontSize: 16,
                  fontWeight: "600",
                }}
              >
                {t("common.set")}
              </Text>
            </Pressable>
          </View>

          <WheelPickerContainer gap={0}>
            <WheelColumn
              options={intervalOptions}
              value={interval}
              onChange={setInterval}
              flex={1}
            />
            <WheelColumn
              options={freqOptions}
              value={freq}
              onChange={setFreq}
              flex={1}
            />
          </WheelPickerContainer>

          {freq === "weekly" ? (
            <View style={styles.weekdayRow}>
              {weekdayButtons.map(({ day, label }) => {
                const active = weekdays.includes(day);
                return (
                  <Pressable
                    key={day}
                    style={[
                      styles.weekdayCircle,
                      active
                        ? {
                            backgroundColor: palette.accent,
                            borderColor: palette.accent,
                          }
                        : {
                            backgroundColor: "transparent",
                            borderColor: palette.textMuted,
                          },
                    ]}
                    onPress={() => toggleWeekday(day)}
                  >
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: active ? "600" : "400",
                        color: active ? "#ffffff" : palette.text,
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {!hideCompletionBasis ? (
            <View style={styles.basisSection}>
              <Text style={[styles.basisLabel, { color: palette.textSecondary }]}>
                {t("repeat.basis")}
              </Text>
              <View style={[styles.basisTabs, { backgroundColor: palette.bgGrouped }]}>
                <Pressable
                  style={[
                    styles.basisTab,
                    basis === "schedule" && { backgroundColor: palette.card },
                  ]}
                  onPress={() => setBasis("schedule")}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: basis === "schedule" ? "600" : "400",
                      color: basis === "schedule" ? palette.text : palette.textSecondary,
                    }}
                  >
                    {t("repeat.basisSchedule")}
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.basisTab,
                    basis === "completion" && { backgroundColor: palette.card },
                  ]}
                  onPress={() => setBasis("completion")}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: basis === "completion" ? "600" : "400",
                      color: basis === "completion" ? palette.text : palette.textSecondary,
                    }}
                  >
                    {t("repeat.basisCompletion")}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </>
      )}
    </BottomSheetOverlay>
  );
}

const styles = StyleSheet.create({
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: 10,
    minHeight: 336,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  headerLeft: {
    width: 48,
    alignItems: "flex-start",
  },
  headerRight: {
    width: 48,
    alignItems: "flex-end",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "600",
  },
  listBody: {
    paddingBottom: 6,
  },
  presetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 20,
    paddingVertical: 15,
  },
  presetLabel: {
    fontSize: 16.5,
    flex: 1,
  },
  weekdayRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
    gap: 6,
  },
  weekdayCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  basisSection: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 14,
    gap: 12,
  },
  basisLabel: {
    fontSize: 14,
  },
  basisTabs: {
    flexDirection: "row",
    borderRadius: 8,
    padding: 2,
    gap: 2,
  },
  basisTab: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
});
