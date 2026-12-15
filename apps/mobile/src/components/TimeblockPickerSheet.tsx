import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Clock, Hourglass } from "lucide-react-native";
import {
  hhmmToMinutes,
  isoToDate,
  minutesToHHmm,
  sanitizeTaskTimeblock,
  todayISO,
  type TaskTimeblock,
  type WeekStartsOnSetting,
} from "@macrohard-todo/core";
import { useI18n } from "../hooks/useI18n";
import { usePalette } from "../theme/colors";
import { PickerValueRow } from "./PickerValueRow";
import { CalendarEditor } from "./CalendarEditor";
import { TimeWheelPicker } from "./TimeWheelPicker";
import {
  WheelColumn,
  WheelPickerContainer,
  type WheelOption,
} from "./WheelPicker";

interface TimeblockPickerSheetProps {
  visible: boolean;
  value?: TaskTimeblock;
  /** 无已有专注时段时的默认参考日期（如待办截止日） */
  defaultDate?: string;
  weekStartsOn: WeekStartsOnSetting;
  onClose: () => void;
  onConfirm: (next: TaskTimeblock | null) => void;
}

/** 与 PC 端 TimeblockPicker 完全对齐的时长档位（15 分钟 ~ 4 小时） */
const DURATION_PRESET_MINUTES = [15, 30, 45, 60, 90, 120, 150, 180, 240] as const;
const MAX_START_MINUTES = 23 * 60 + 30;
const END_OF_DAY_MINUTES = 23 * 60 + 59;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDurationShort(mins: number, isZh: boolean): string {
  if (mins >= 60) {
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    if (rem === 0) return isZh ? `${hours} 小时` : `${hours}h`;
    if (rem === 30) return isZh ? `${hours}.5 小时` : `${hours}.5h`;
    return isZh ? `${hours} 小时 ${rem} 分` : `${hours}h ${rem}m`;
  }
  return isZh ? `${mins} 分钟` : `${mins}m`;
}

export function TimeblockPickerSheet({
  visible,
  value,
  defaultDate,
  weekStartsOn,
  onClose,
  onConfirm,
}: TimeblockPickerSheetProps) {
  const palette = usePalette();
  const { locale, t } = useI18n();
  const isZh = locale === "zh-CN";
  const today = todayISO();

  const existing = sanitizeTaskTimeblock(value);
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [startMin, setStartMin] = useState<number>(9 * 60);
  const [duration, setDuration] = useState<number>(60);
  const [cursorYear, setCursorYear] = useState(() => isoToDate(today).getFullYear());
  const [cursorMonth, setCursorMonth] = useState(() => isoToDate(today).getMonth());
  const [yearMonthOpen, setYearMonthOpen] = useState(false);
  const [openPanel, setOpenPanel] = useState<"start" | "duration" | null>(null);

  useEffect(() => {
    if (!visible) return;
    const tb = sanitizeTaskTimeblock(value);
    const anchor = tb?.date ?? (defaultDate && defaultDate >= today ? defaultDate : today);
    setSelectedDate(anchor);
    if (tb) {
      const s = Math.min(MAX_START_MINUTES, hhmmToMinutes(tb.startTime));
      const e = hhmmToMinutes(tb.endTime);
      setStartMin(s);
      setDuration(Math.max(15, e - s));
    } else {
      const now = new Date();
      const nextHour = Math.min(22, now.getHours() + 1);
      setStartMin(nextHour * 60);
      setDuration(60);
    }
    const d = isoToDate(anchor);
    setCursorYear(d.getFullYear());
    setCursorMonth(d.getMonth());
    setYearMonthOpen(false);
    setOpenPanel(null);
  }, [visible, value, defaultDate, today]);

  // 与 PC 端 TimeblockPicker 完全一致的开始时间 / 时长联动约束
  const startHour = Math.floor(startMin / 60);
  const startMinute = startMin % 60;
  const maxAllowedDuration = Math.max(15, END_OF_DAY_MINUTES - startMin);
  const effectiveDuration = Math.min(duration, maxAllowedDuration);
  const startLabel = minutesToHHmm(startMin);
  const endLabel = minutesToHHmm(
    Math.min(END_OF_DAY_MINUTES, startMin + effectiveDuration),
  );

  const minuteOptions = useMemo<WheelOption<number>[]>(() => {
    const base = startHour >= 23 ? [0, 15, 30] : [0, 15, 30, 45];
    const values = base.includes(startMinute)
      ? base
      : [...base, startMinute].sort((a, b) => a - b);
    return values.map((m) => ({ value: m, label: pad2(m) }));
  }, [startHour, startMinute]);

  const durationOptions = useMemo<WheelOption<number>[]>(() => {
    const filtered: number[] = DURATION_PRESET_MINUTES.filter(
      (m) => m <= maxAllowedDuration,
    );
    const values = filtered.includes(effectiveDuration)
      ? filtered
      : [...filtered, effectiveDuration].sort((a, b) => a - b);
    return values.map((mins) => {
      const endPreview = minutesToHHmm(
        Math.min(END_OF_DAY_MINUTES, startMin + mins),
      );
      return {
        value: mins,
        label: `${formatDurationShort(mins, isZh)}  ·  ${endPreview}`,
      };
    });
  }, [effectiveDuration, isZh, maxAllowedDuration, startMin]);

  const handleChangeHour = (nextHour: number) => {
    const maxMinuteForHour = nextHour >= 23 ? 30 : 45;
    const clampedMinute =
      nextHour >= 23 && startMinute > maxMinuteForHour ? 30 : startMinute;
    setStartMin(Math.min(MAX_START_MINUTES, nextHour * 60 + clampedMinute));
  };

  const handleChangeMinute = (nextMinute: number) => {
    setStartMin(Math.min(MAX_START_MINUTES, startHour * 60 + nextMinute));
  };

  return (
    <CalendarEditor
      visible={visible}
      today={today}
      weekStartsOn={weekStartsOn}
      cursorYear={cursorYear}
      cursorMonth={cursorMonth}
      setCursorYear={setCursorYear}
      setCursorMonth={setCursorMonth}
      yearMonthOpen={yearMonthOpen}
      setYearMonthOpen={setYearMonthOpen}
      onClose={onClose}
      title={t("calendar.timeblockAdd")}
      startDate={selectedDate}
      onSelect={(iso) => {
        setOpenPanel(null);
        setSelectedDate(iso);
      }}
      onToggleMonth={() => {
        setOpenPanel(null);
        setYearMonthOpen((v) => !v);
      }}
      onDone={() => onConfirm({
        date: selectedDate || today,
        startTime: startLabel,
        endTime: endLabel,
      })}
      clearLabel={t("calendar.timeblockClear")}
      onClear={existing ? () => onConfirm(null) : undefined}
    >
      <PickerValueRow
        mode="inline"
        icon={<Clock size={20} color={palette.textSecondary} />}
        label={t("calendar.timeblockStartTime")}
        hint={selectedDate}
        value={startLabel}
        expanded={openPanel === "start"}
        onPress={() => {
          setYearMonthOpen(false);
          setOpenPanel((v) => v === "start" ? null : "start");
        }}
      />
      {openPanel === "start" ? (
        <View style={[styles.wheelWrap, { borderBottomColor: palette.border }]}>
          <TimeWheelPicker
            hour={startHour}
            minute={startMinute}
            minuteOptions={minuteOptions}
            onChangeHour={handleChangeHour}
            onChangeMinute={handleChangeMinute}
          />
        </View>
      ) : null}
      <PickerValueRow
        mode="inline"
        icon={<Hourglass size={20} color={palette.textSecondary} />}
        label={t("calendar.timeblockFocusDuration")}
        hint={`${startLabel} – ${endLabel}`}
        value={formatDurationShort(effectiveDuration, isZh)}
        expanded={openPanel === "duration"}
        onPress={() => {
          setYearMonthOpen(false);
          setOpenPanel((v) => v === "duration" ? null : "duration");
        }}
      />
      {openPanel === "duration" ? (
        <View style={[styles.wheelWrap, { borderBottomColor: palette.border }]}>
          <WheelPickerContainer>
            <WheelColumn
              options={durationOptions}
              value={effectiveDuration}
              onChange={setDuration}
              width={220}
            />
          </WheelPickerContainer>
        </View>
      ) : null}
    </CalendarEditor>
  );
}

const styles = StyleSheet.create({
  wheelWrap: { paddingVertical: 4, borderBottomWidth: StyleSheet.hairlineWidth },
});
