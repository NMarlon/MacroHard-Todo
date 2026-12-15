import { useMemo } from "react";
import { useI18n } from "../hooks/useI18n";
import {
  WheelColumn,
  WheelPickerContainer,
  type WheelOption,
} from "./WheelPicker";

const EN_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

interface TimeWheelPickerProps {
  hour: number;
  minute: number;
  minuteOptions?: WheelOption<number>[];
  onChangeHour: (hour: number) => void;
  onChangeMinute: (minute: number) => void;
}

export function TimeWheelPicker({
  hour,
  minute,
  minuteOptions,
  onChangeHour,
  onChangeMinute,
}: TimeWheelPickerProps) {
  const hourOptions = useMemo<WheelOption<number>[]>(
    () => Array.from({ length: 24 }, (_, i) => ({ value: i, label: pad2(i) })),
    [],
  );
  const allMinutes = useMemo<WheelOption<number>[]>(
    () => Array.from({ length: 60 }, (_, i) => ({ value: i, label: pad2(i) })),
    [],
  );

  return (
    <WheelPickerContainer gap={18}>
      <WheelColumn
        options={hourOptions}
        value={hour}
        onChange={onChangeHour}
        loop
        width={68}
      />
      <WheelColumn
        options={minuteOptions ?? allMinutes}
        value={minute}
        onChange={onChangeMinute}
        loop={!minuteOptions}
        width={68}
      />
    </WheelPickerContainer>
  );
}

interface YearMonthWheelPickerProps {
  year: number;
  month: number; // 0-11
  minYear?: number;
  maxYear?: number;
  onChangeYear: (year: number) => void;
  onChangeMonth: (month: number) => void;
}

export function YearMonthWheelPicker({
  year,
  month,
  minYear = 2000,
  maxYear = 2060,
  onChangeYear,
  onChangeMonth,
}: YearMonthWheelPickerProps) {
  const { locale } = useI18n();
  const isZh = locale === "zh-CN";

  const yearOptions = useMemo<WheelOption<number>[]>(() => {
    const start = Math.min(minYear, year);
    const end = Math.max(maxYear, year);
    const out: WheelOption<number>[] = [];
    for (let y = start; y <= end; y++) {
      out.push({ value: y, label: isZh ? `${y}年` : String(y) });
    }
    return out;
  }, [minYear, maxYear, year, isZh]);

  const monthOptions = useMemo<WheelOption<number>[]>(
    () =>
      Array.from({ length: 12 }, (_, m) => ({
        value: m,
        label: isZh ? `${m + 1}月` : EN_MONTHS_SHORT[m],
      })),
    [isZh],
  );

  return (
    <WheelPickerContainer gap={24}>
      <WheelColumn
        options={yearOptions}
        value={year}
        onChange={onChangeYear}
        width={116}
      />
      <WheelColumn
        options={monthOptions}
        value={month}
        onChange={onChangeMonth}
        loop
        width={88}
      />
    </WheelPickerContainer>
  );
}
