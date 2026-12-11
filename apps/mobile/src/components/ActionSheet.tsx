import type { ReactNode } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useI18n } from "../hooks/useI18n";
import { usePalette } from "../theme/colors";
import { BottomSheetOverlay } from "./BottomSheetOverlay";

export interface ActionSheetItem {
  key: string;
  label: string;
  sublabel?: string;
  icon?: ReactNode;
  danger?: boolean;
  accent?: boolean;
  dividerBefore?: boolean;
  onPress: () => void;
}

interface ActionSheetProps {
  visible: boolean;
  title?: string;
  subtitle?: string;
  items: ActionSheetItem[];
  onClose: () => void;
}

/** 移动端统一自定义底部动作面板（与日期/提醒/重复/列表选项抽屉视觉一致） */
export function ActionSheet({
  visible,
  title,
  subtitle,
  items,
  onClose,
}: ActionSheetProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const palette = usePalette();
  const { t } = useI18n();

  return (
    <BottomSheetOverlay
      visible={visible}
      onClose={onClose}
      sheetStyle={[
        styles.sheet,
        {
          backgroundColor: palette.card,
          maxHeight: Math.round(windowHeight * 0.78),
          paddingBottom: insets.bottom + 24,
        },
      ]}
    >
      <View style={[styles.handle, { backgroundColor: palette.border }]} />

      <View style={styles.headerRow}>
        <View style={styles.headerSide} />
        <View style={styles.headerCenter}>
          {title ? (
            <Text
              numberOfLines={1}
              style={[styles.headerTitle, { color: palette.text }]}
            >
              {title}
            </Text>
          ) : null}
          {subtitle ? (
            <Text
              numberOfLines={1}
              style={[styles.headerSubtitle, { color: palette.textSecondary }]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        <Pressable
          style={styles.headerRight}
          onPress={onClose}
          hitSlop={10}
        >
          <Text style={[styles.doneText, { color: palette.accent }]}>
            {t("common.done")}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listBody}
        bounces={false}
        showsVerticalScrollIndicator={false}
      >
        {items.map((item, idx) => {
          const labelColor = item.danger
            ? palette.danger
            : item.accent
              ? palette.accent
              : palette.text;
          const showDivider = item.dividerBefore && idx > 0;
          return (
            <View key={item.key}>
              {showDivider ? (
                <View
                  style={[
                    styles.sectionDivider,
                    { backgroundColor: palette.border },
                  ]}
                />
              ) : null}
              <Pressable
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: palette.bgGrouped },
                ]}
                onPress={() => {
                  onClose();
                  item.onPress();
                }}
              >
                {item.icon ? <View style={styles.iconBox}>{item.icon}</View> : null}
                <Text style={[styles.rowLabel, { color: labelColor }]}>
                  {item.label}
                </Text>
                {item.sublabel ? (
                  <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
                    {item.sublabel}
                  </Text>
                ) : null}
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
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
  headerSide: {
    width: 48,
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "600",
  },
  headerSubtitle: {
    fontSize: 12.5,
  },
  headerRight: {
    width: 48,
    alignItems: "flex-end",
  },
  doneText: {
    fontSize: 16,
    fontWeight: "600",
  },
  list: {
    flexGrow: 0,
  },
  listBody: {
    paddingBottom: 6,
  },
  sectionDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 6,
    marginHorizontal: 20,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 15,
    gap: 16,
  },
  iconBox: {
    width: 22,
    alignItems: "center",
  },
  rowLabel: {
    flex: 1,
    fontSize: 16.5,
    fontWeight: "400",
  },
  rowSub: {
    fontSize: 14.5,
  },
});
