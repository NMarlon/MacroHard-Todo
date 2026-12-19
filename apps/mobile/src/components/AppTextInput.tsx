import { forwardRef, type ComponentRef } from "react";
import {
  Platform,
  StyleSheet,
  TextInput,
  type TextInputProps,
  type TextStyle,
} from "react-native";

/**
 * 移动端统一输入框封装（#31）：
 * 解决小米（MiSans / HyperOS）等 Android 机型下原生 TextInput 默认 fontPadding、
 * 缺失 lineHeight / textAlignVertical 导致的单行文字上漂与多行第二行裁切问题。
 */
export const AppTextInput = forwardRef<
  ComponentRef<typeof TextInput>,
  TextInputProps
>(
  function AppTextInput({ style, multiline, textAlignVertical, ...rest }, ref) {
    const flat = StyleSheet.flatten(style) as TextStyle | undefined;
    const fontSize = typeof flat?.fontSize === "number" ? flat.fontSize : 15;
    const hasLineHeight = typeof flat?.lineHeight === "number";
    const hasVerticalPadding =
      flat?.padding !== undefined ||
      flat?.paddingVertical !== undefined ||
      flat?.paddingTop !== undefined ||
      flat?.paddingBottom !== undefined;

    const androidFixStyle: TextStyle | undefined =
      Platform.OS === "android"
        ? {
            includeFontPadding: false,
            ...(hasLineHeight ? {} : { lineHeight: Math.round(fontSize * 1.38) }),
            ...(!multiline && !hasVerticalPadding ? { paddingVertical: 0 } : {}),
          }
        : undefined;

    return (
      <TextInput
        ref={ref}
        multiline={multiline}
        textAlignVertical={textAlignVertical ?? (multiline ? "top" : "center")}
        style={[androidFixStyle, style]}
        {...rest}
      />
    );
  },
);
