import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppTextInput } from "./AppTextInput";
import { usePalette } from "../theme/colors";

interface NameCardProps {
  title: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  cancelLabel: string;
  confirmLabel: string;
  onSubmit: () => void;
  onCancel: () => void;
}

/**
 * 居中的「名称输入」卡片：新建/重命名列表或分组共用，
 * 保证首页弹窗与列表详情菜单里的重命名样式一致。
 */
export function NameCard({
  title,
  value,
  onChangeText,
  placeholder,
  cancelLabel,
  confirmLabel,
  onSubmit,
  onCancel,
}: NameCardProps) {
  const palette = usePalette();

  return (
    <Pressable
      style={[styles.card, { backgroundColor: palette.card }]}
      onPress={(e) => e.stopPropagation()}
    >
      <Text style={[styles.title, { color: palette.text }]}>{title}</Text>
      <AppTextInput
        autoFocus
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.textMuted}
        onSubmitEditing={onSubmit}
        style={[
          styles.input,
          { color: palette.text, borderColor: palette.border },
        ]}
      />
      <View style={styles.actions}>
        <Pressable onPress={onCancel}>
          <Text style={{ color: palette.textSecondary, fontSize: 15 }}>
            {cancelLabel}
          </Text>
        </Pressable>
        <Pressable onPress={onSubmit}>
          <Text
            style={{
              color: palette.accent,
              fontSize: 15,
              fontWeight: "600",
            }}
          >
            {confirmLabel}
          </Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 28,
    borderRadius: 14,
    padding: 20,
    gap: 14,
  },
  title: {
    fontSize: 17,
    fontWeight: "600",
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 20,
  },
});
