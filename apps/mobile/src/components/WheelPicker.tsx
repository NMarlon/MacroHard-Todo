import { useEffect, useMemo, useRef, type ComponentRef } from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { usePalette } from "../theme/colors";

export const WHEEL_ITEM_HEIGHT = 40;
const HALF_VISIBLE = 3;
export const WHEEL_HEIGHT = WHEEL_ITEM_HEIGHT * (HALF_VISIBLE * 2 + 1);
const LOOP_COPIES = 3;

export interface WheelOption<T extends string | number = string | number> {
  value: T;
  label: string;
}

interface WheelColumnProps<T extends string | number> {
  options: WheelOption<T>[];
  value: T;
  onChange: (next: T) => void;
  loop?: boolean;
  width?: number;
  flex?: number;
  textColor?: string;
}

export function WheelColumn<T extends string | number>({
  options,
  value,
  onChange,
  loop = false,
  width,
  flex,
  textColor,
}: WheelColumnProps<T>) {
  const palette = usePalette();
  const resolvedColor = textColor ?? palette.text;
  const count = options.length;
  const scrollRef = useRef<ComponentRef<typeof Animated.ScrollView>>(null);

  const selectedLogicalIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const initialIndex = loop ? count + selectedLogicalIndex : selectedLogicalIndex;

  const scrollY = useRef(
    new Animated.Value(initialIndex * WHEEL_ITEM_HEIGHT),
  ).current;
  const lastIdxRef = useRef(selectedLogicalIndex);
  const isDraggingRef = useRef(false);

  const renderedItems = useMemo(() => {
    if (!loop) return options;
    const out: WheelOption<T>[] = [];
    for (let c = 0; c < LOOP_COPIES; c++) {
      for (const opt of options) out.push(opt);
    }
    return out;
  }, [options, loop]);

  useEffect(() => {
    lastIdxRef.current = selectedLogicalIndex;
    if (isDraggingRef.current) return;
    const targetIdx = loop ? count + selectedLogicalIndex : selectedLogicalIndex;
    const targetY = targetIdx * WHEEL_ITEM_HEIGHT;
    const raf = requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: targetY, animated: false });
      scrollY.setValue(targetY);
    });
    return () => cancelAnimationFrame(raf);
  }, [count, loop, selectedLogicalIndex, scrollY]);

  const toLogicalIndex = (rawIdx: number) => {
    if (count === 0) return 0;
    if (loop) return ((rawIdx % count) + count) % count;
    return Math.max(0, Math.min(count - 1, rawIdx));
  };

  const commitOffset = (y: number) => {
    const rawIdx = Math.round(y / WHEEL_ITEM_HEIGHT);
    const logicalIdx = toLogicalIndex(rawIdx);
    if (logicalIdx !== lastIdxRef.current) {
      lastIdxRef.current = logicalIdx;
      onChange(options[logicalIdx].value);
    }
    if (loop && (rawIdx < count || rawIdx >= count * 2)) {
      const centerY = (count + logicalIdx) * WHEEL_ITEM_HEIGHT;
      scrollRef.current?.scrollTo({ y: centerY, animated: false });
      scrollY.setValue(centerY);
    }
  };

  const handleScroll = Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
    {
      useNativeDriver: true,
      listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const rawIdx = Math.round(
          e.nativeEvent.contentOffset.y / WHEEL_ITEM_HEIGHT,
        );
        const logicalIdx = toLogicalIndex(rawIdx);
        if (logicalIdx !== lastIdxRef.current) {
          lastIdxRef.current = logicalIdx;
          onChange(options[logicalIdx].value);
          void Haptics.selectionAsync().catch(() => {});
        }
      },
    },
  );

  const colStyle: ViewStyle = {
    height: WHEEL_HEIGHT,
    overflow: "hidden",
    ...(width !== undefined ? { width } : {}),
    ...(flex !== undefined ? { flex } : {}),
  };

  return (
    <View style={colStyle}>
      <Animated.ScrollView
        ref={scrollRef}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={WHEEL_ITEM_HEIGHT}
        decelerationRate="fast"
        bounces={!loop}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingVertical: WHEEL_ITEM_HEIGHT * HALF_VISIBLE,
        }}
        onScrollBeginDrag={() => {
          isDraggingRef.current = true;
        }}
        onScrollEndDrag={(e) => {
          const velocity = Math.abs(e.nativeEvent.velocity?.y ?? 0);
          if (velocity < 0.05) {
            isDraggingRef.current = false;
            commitOffset(e.nativeEvent.contentOffset.y);
          }
        }}
        onMomentumScrollEnd={(e) => {
          isDraggingRef.current = false;
          commitOffset(e.nativeEvent.contentOffset.y);
        }}
        onScroll={handleScroll}
      >
        {renderedItems.map((item, idx) => {
          const center = idx * WHEEL_ITEM_HEIGHT;
          const opacity = scrollY.interpolate({
            inputRange: [
              center - WHEEL_ITEM_HEIGHT * 3.5,
              center - WHEEL_ITEM_HEIGHT * 3,
              center - WHEEL_ITEM_HEIGHT * 2,
              center - WHEEL_ITEM_HEIGHT,
              center,
              center + WHEEL_ITEM_HEIGHT,
              center + WHEEL_ITEM_HEIGHT * 2,
              center + WHEEL_ITEM_HEIGHT * 3,
              center + WHEEL_ITEM_HEIGHT * 3.5,
            ],
            outputRange: [0.05, 0.16, 0.34, 0.58, 1, 0.58, 0.34, 0.16, 0.05],
            extrapolate: "clamp",
          });
          const scale = scrollY.interpolate({
            inputRange: [
              center - WHEEL_ITEM_HEIGHT * 3,
              center - WHEEL_ITEM_HEIGHT * 2,
              center - WHEEL_ITEM_HEIGHT,
              center,
              center + WHEEL_ITEM_HEIGHT,
              center + WHEEL_ITEM_HEIGHT * 2,
              center + WHEEL_ITEM_HEIGHT * 3,
            ],
            outputRange: [0.72, 0.82, 0.91, 1, 0.91, 0.82, 0.72],
            extrapolate: "clamp",
          });

          return (
            <Pressable
              key={idx}
              style={styles.itemCell}
              onPress={() => {
                scrollRef.current?.scrollTo({
                  y: center,
                  animated: true,
                });
              }}
            >
              <Animated.Text
                numberOfLines={1}
                style={[
                  styles.itemText,
                  {
                    color: resolvedColor,
                    opacity,
                    transform: [{ scale }],
                  },
                ]}
              >
                {item.label}
              </Animated.Text>
            </Pressable>
          );
        })}
      </Animated.ScrollView>
    </View>
  );
}

export function WheelPickerContainer({
  children,
  gap = 18,
}: {
  children: React.ReactNode;
  gap?: number;
}) {
  const palette = usePalette();
  return (
    <View style={styles.container}>
      <View
        pointerEvents="none"
        style={[
          styles.selectionBar,
          {
            backgroundColor: palette.dark
              ? "rgba(255,255,255,0.09)"
              : "rgba(0,0,0,0.06)",
          },
        ]}
      />
      <View style={[styles.columns, { gap }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: WHEEL_HEIGHT,
    justifyContent: "center",
    position: "relative",
    marginVertical: 6,
  },
  selectionBar: {
    position: "absolute",
    left: 14,
    right: 14,
    top: WHEEL_ITEM_HEIGHT * HALF_VISIBLE,
    height: WHEEL_ITEM_HEIGHT,
    borderRadius: 10,
  },
  columns: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    height: WHEEL_HEIGHT,
    paddingHorizontal: 14,
  },
  itemCell: {
    height: WHEEL_ITEM_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
  },
  itemText: {
    fontSize: 22,
    fontWeight: "400",
    fontVariant: ["tabular-nums"],
  },
});
