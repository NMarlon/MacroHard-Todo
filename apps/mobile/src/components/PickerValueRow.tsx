import type { ReactNode } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { usePalette } from "../theme/colors";

type RowProps = {
  label: string;
  icon?: ReactNode;
};

type PickerProps = RowProps & {
  value: string;
  onPress: () => void;
} & (
  | { mode: "navigate"; divider?: "top" | "bottom" | "none"; trailingAction?: ReactNode }
  | { mode: "inline"; expanded: boolean; hint?: string }
  | { mode: "range"; dateSelected: boolean; time?: string; onTimePress: () => void; expanded: boolean }
);

export function PickerValueRow(props: PickerProps) {
  const palette = usePalette();
  const navigate = props.mode === "navigate";
  const divider = navigate ? props.divider ?? "bottom" : "bottom";
  const active = !navigate && (props.expanded || (props.mode === "range" && props.dateSelected));
  const valueStyle = [styles.value, { color: palette.accent }];
  return (
    <View style={[
      styles.container,
      divider === "top" && styles.top,
      divider === "bottom" && styles.bottom,
      { borderColor: palette.border },
      active && { backgroundColor: palette.dark ? "#1c3144" : "#f0f6fc" },
    ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={props.mode === "inline" ? { expanded: props.expanded } : undefined}
        onPress={props.onPress}
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: palette.bgGrouped },
          props.mode === "range" && !!props.time && styles.beforeAction,
          navigate && !!props.trailingAction && styles.beforeAction,
        ]}
      >
        {props.icon}
        <Text style={[styles.label, { color: palette.text }]}>{props.label}</Text>
        {props.mode === "inline" && props.hint ? (
          <Text style={[styles.hint, { color: palette.textSecondary }]}>{props.hint}</Text>
        ) : null}
        <Text style={valueStyle}>{props.value}</Text>
        {navigate && <ChevronRight size={18} color={palette.textMuted} />}
      </Pressable>
      {props.mode === "range" && props.time ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${props.label} ${props.time}`}
          accessibilityState={{ expanded: props.expanded }}
          style={styles.timeTarget}
          onPress={props.onTimePress}
        >
          <Text style={valueStyle}>{props.time}</Text>
        </Pressable>
      ) : null}
      {navigate && props.trailingAction}
    </View>
  );
}

export function SwitchRow({
  icon, label, description, value, onValueChange, last, inset, badge,
}: RowProps & {
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  last?: boolean;
  inset?: boolean;
  badge?: ReactNode;
}) {
  const palette = usePalette();
  return (
    <View style={[styles.container, !last && styles.bottom, { borderColor: palette.border }]}>
      <View style={[styles.row, description && styles.rowWithDesc, inset && styles.inset]}>
        {icon}
        <View style={styles.labelWrap}>
          <Text style={[styles.label, styles.labelInline, { color: palette.text }]}>{label}</Text>
          {description ? (
            <Text style={[styles.description, { color: palette.textSecondary }]}>
              {description}
            </Text>
          ) : null}
        </View>
        {badge}
        <Switch
          accessibilityLabel={label}
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: palette.dark ? "#48484c" : "#c7c7cc", true: palette.accent }}
          thumbColor="#ffffff"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: "row", alignItems: "center" },
  top: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 8 },
  bottom: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: {
    flex: 1,
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 6,
    gap: 12,
  },
  rowWithDesc: {
    paddingVertical: 10,
  },
  labelWrap: {
    flex: 1,
    minWidth: 64,
    gap: 2,
  },
  labelInline: {
    flex: 0,
  },
  description: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  inset: { paddingHorizontal: 0 },
  beforeAction: { paddingRight: 6 },
  timeTarget: {
    paddingLeft: 6,
    paddingRight: 20,
    minHeight: 52,
    justifyContent: "center",
  },
  label: { flex: 1, minWidth: 64, fontSize: 16, fontWeight: "400" },
  hint: { flexShrink: 1, fontSize: 14, fontVariant: ["tabular-nums"] },
  value: { flexShrink: 1, textAlign: "right", fontSize: 16, fontWeight: "400", fontVariant: ["tabular-nums"] },
});
