import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Clock } from "lucide-react-native";
import {
  clearTaskSchedule,
  isTaskAllDay,
  isoToDate,
  normalizeTaskSchedule,
  todayISO,
  toggleScheduleAllDay,
  type TaskKind,
  type TaskScheduleFields,
  type WeekStartsOnSetting,
} from "@macrohard-todo/core";
import { useI18n } from "../hooks/useI18n";
import { usePalette } from "../theme/colors";
import { PickerValueRow, SwitchRow } from "./PickerValueRow";
import { CalendarEditor } from "./CalendarEditor";
import { TimeWheelPicker } from "./TimeWheelPicker";

interface SchedulePickerSheetProps {
  visible: boolean;
  value: TaskScheduleFields;
  kind: TaskKind;
  weekStartsOn: WeekStartsOnSetting;
  onClose: () => void;
  onConfirm: (next: TaskScheduleFields) => void;
  onOpenRepeat?: () => void;
}

function parseTime(t?: string): { hour: number; minute: number } {
  const [h, m] = (t ?? "09:00").split(":").map(Number);
  return {
    hour: Number.isFinite(h) ? h : 9,
    minute: Number.isFinite(m) ? m : 0,
  };
}

function formatHHmm(hour: number, minute: number): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function SchedulePickerSheet({
  visible,
  value,
  kind,
  weekStartsOn,
  onClose,
  onConfirm,
  onOpenRepeat,
}: SchedulePickerSheetProps) {
  const palette = usePalette();
  const { t } = useI18n();
  const today = todayISO();

  const [draft, setDraft] = useState<TaskScheduleFields>(() =>
    normalizeTaskSchedule(value, undefined, { kind }),
  );
  const [cursorYear, setCursorYear] = useState(() => isoToDate(today).getFullYear());
  const [cursorMonth, setCursorMonth] = useState(() => isoToDate(today).getMonth());
  const [yearMonthOpen, setYearMonthOpen] = useState(false);
  const [activeField, setActiveField] = useState<"start" | "end">("start");
  const [editingTime, setEditingTime] = useState<"start" | "end" | "due" | null>(null);

  useEffect(() => {
    if (!visible) return;
    const norm = normalizeTaskSchedule(value, undefined, { kind });
    setDraft(norm);
    const anchor = norm.startDate ?? norm.dueDate ?? today;
    const d = isoToDate(anchor);
    setCursorYear(d.getFullYear());
    setCursorMonth(d.getMonth());
    setYearMonthOpen(false);
    setActiveField("start");
    setEditingTime(null);
  }, [visible, value, kind, today]);

  // 形态由类型决定：日程只有时间段，待办只有日期
  const mode = kind === "event" ? "span" : "date";
  const allDay = isTaskAllDay(draft);

  const updateDraft = (
    patch: Partial<TaskScheduleFields>,
    edited?: "start" | "end",
  ) => {
    setDraft((prev) =>
      normalizeTaskSchedule({ ...prev, ...patch }, prev, { edited, kind }),
    );
  };

  const handleSelectDay = (iso: string) => {
    setEditingTime(null);
    if (mode === "date") {
      updateDraft({ dueDate: iso });
      return;
    }
    if (activeField === "start") {
      // 第一下：直接定新开始日期为单日（不平移旧跨度），焦点切到结束等待第二下
      setDraft((prev) =>
        normalizeTaskSchedule(
          { ...prev, startDate: iso, dueDate: iso },
          undefined,
          { kind },
        ),
      );
      setActiveField("end");
    } else if (draft.startDate && iso < draft.startDate) {
      // 第二下点了更早的日期：直接作为新单日起点，继续等待选结束日期
      setDraft((prev) =>
        normalizeTaskSchedule(
          { ...prev, startDate: iso, dueDate: iso },
          undefined,
          { kind },
        ),
      );
    } else {
      // 第二下：定结束日期，形成 start..end 区间，焦点回开始方便下次重选
      setDraft((prev) =>
        normalizeTaskSchedule({ ...prev, dueDate: iso }, undefined, {
          edited: "end",
          kind,
        }),
      );
      setActiveField("start");
    }
  };

  const focusDateField = (field: "start" | "end") => {
    setActiveField(field);
    setEditingTime(null);
    setYearMonthOpen(false);
    const targetIso =
      field === "start"
        ? (draft.startDate ?? today)
        : (draft.dueDate ?? draft.startDate ?? today);
    const d = isoToDate(targetIso);
    setCursorYear(d.getFullYear());
    setCursorMonth(d.getMonth());
  };

  const timeBeingEdited =
    editingTime === "start"
      ? parseTime(draft.startTime)
      : editingTime === "end"
        ? parseTime(draft.dueTime)
        : editingTime === "due"
          ? parseTime(draft.dueTime)
          : null;

  const setEditedTime = (hour: number, minute: number) => {
    const formatted = formatHHmm(hour, minute);
    if (editingTime === "start") {
      updateDraft({ startTime: formatted }, "start");
    } else if (editingTime === "end") {
      updateDraft({ dueTime: formatted }, "end");
    } else if (editingTime === "due") {
      updateDraft({ dueDate: draft.dueDate ?? today, dueTime: formatted });
    }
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
      title={t("schedule.title")}
      startDate={mode === "span" ? draft.startDate : undefined}
      endDate={draft.dueDate}
      onSelect={handleSelectDay}
      onToggleMonth={() => {
        setEditingTime(null);
        setYearMonthOpen((v) => !v);
      }}
      onDone={() => onConfirm(normalizeTaskSchedule(draft, undefined, { kind }))}
      clearLabel={t("task.removeDueDate")}
      onClear={kind === "todo" && (draft.dueDate || draft.startDate)
        ? () => onConfirm(clearTaskSchedule())
        : undefined}
    >
      <SwitchRow
        icon={<Clock size={20} color={palette.textSecondary} />}
        label={t("schedule.allDay")}
        value={allDay}
        onValueChange={(checked) => {
          setEditingTime(null);
          setDraft((prev) => toggleScheduleAllDay(prev, checked, today));
        }}
      />
      {mode === "span" ? (
        (["start", "end"] as const).map((field) => {
          const start = field === "start";
          const time = start ? draft.startTime ?? "09:00" : draft.dueTime ?? "10:00";
          return (
            <PickerValueRow
              key={field}
              mode="range"
              label={t(start ? "schedule.start" : "schedule.end")}
              value={(start ? draft.startDate : draft.dueDate ?? draft.startDate) ?? today}
              dateSelected={activeField === field && !editingTime}
              time={allDay ? undefined : time}
              expanded={editingTime === field}
              onPress={() => focusDateField(field)}
              onTimePress={() => {
                setYearMonthOpen(false);
                setEditingTime((cur) => cur === field ? null : field);
              }}
            />
          );
        })
      ) : !allDay ? (
        <PickerValueRow
          mode="inline"
          icon={<Clock size={20} color={palette.textSecondary} />}
          label={t("schedule.time")}
          expanded={editingTime === "due"}
          value={draft.dueTime ?? "09:00"}
          onPress={() => {
            setYearMonthOpen(false);
            setEditingTime((cur) => cur === "due" ? null : "due");
          }}
        />
      ) : null}
      {timeBeingEdited ? (
        <View style={styles.wheelWrap}>
          <TimeWheelPicker
            hour={timeBeingEdited.hour}
            minute={timeBeingEdited.minute}
            onChangeHour={(h) => setEditedTime(h, timeBeingEdited.minute)}
            onChangeMinute={(m) => setEditedTime(timeBeingEdited.hour, m)}
          />
        </View>
      ) : null}
    </CalendarEditor>
  );
}

const styles = StyleSheet.create({
  wheelWrap: { paddingVertical: 4 },
});
