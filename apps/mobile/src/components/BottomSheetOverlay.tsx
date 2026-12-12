import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  BackHandler,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from "react-native";

interface BottomSheetOverlayProps {
  visible: boolean;
  onClose: () => void;
  onDismiss?: () => void;
  allowFullHeight?: boolean;
  sheetStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}

const SLIDE_DISTANCE = 380;

export function BottomSheetOverlay({
  visible,
  onClose,
  onDismiss,
  allowFullHeight = false,
  sheetStyle,
  children,
}: BottomSheetOverlayProps) {
  const { height: windowHeight } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const mountedRef = useRef(visible);
  const progress = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (visible) {
      Keyboard.dismiss();
      if (!mountedRef.current) {
        mountedRef.current = true;
        setMounted(true);
      }
      progress.stopAnimation();
      const raf = requestAnimationFrame(() => {
        Animated.timing(progress, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      });
      return () => cancelAnimationFrame(raf);
    }

    if (!mountedRef.current) return;
    Keyboard.dismiss();
    progress.stopAnimation();
    Animated.timing(progress, {
      toValue: 0,
      duration: 185,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        mountedRef.current = false;
        setMounted(false);
        onDismissRef.current?.();
      }
    });
  }, [visible, progress]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  if (!mounted) return null;

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [SLIDE_DISTANCE, 0],
  });

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.root]}
      pointerEvents={visible ? "auto" : "none"}
      accessibilityViewIsModal={visible}
    >
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <KeyboardAvoidingView
        behavior="padding"
        style={styles.sheetKbd}
        pointerEvents="box-none"
      >
        <Animated.View
          style={[
            styles.sheetWrap,
            !allowFullHeight && { maxHeight: Math.round(windowHeight * 0.85) },
            { transform: [{ translateY }] },
          ]}
          pointerEvents="box-none"
        >
          <Pressable style={sheetStyle} onPress={(e) => e.stopPropagation()}>
            {children}
          </Pressable>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    zIndex: 60,
    elevation: 60,
    justifyContent: "flex-end",
  },
  backdrop: {
    backgroundColor: "rgba(0,0,0,0.42)",
  },
  sheetKbd: {
    width: "100%",
    justifyContent: "flex-end",
  },
  sheetWrap: {
    width: "100%",
  },
});
