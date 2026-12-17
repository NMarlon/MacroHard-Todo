import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  t,
  type Locale,
  type WidgetTaskListViewOption,
} from "@macrohard-todo/core";
import {
  AllIcon,
  CalendarIcon,
  CheckIcon,
  ChevronDownIcon,
  CompletedIcon,
  StarOutlineIcon,
  SunIcon,
  SunriseIcon,
} from "../ui/icons";

function SmartViewIcon({ viewKey, size = 14 }: { viewKey: string; size?: number }) {
  const props = { size, strokeWidth: 1.7, "aria-hidden": true as const };
  switch (viewKey) {
    case "smart:myday": return <SunIcon {...props} />;
    case "smart:tomorrow": return <SunriseIcon {...props} />;
    case "smart:important": return <StarOutlineIcon {...props} />;
    case "smart:planned": return <CalendarIcon {...props} />;
    case "smart:completed": return <CompletedIcon {...props} />;
    case "smart:all": return <AllIcon {...props} />;
    default: return null;
  }
}

export function WidgetListViewPicker({
  options,
  value,
  locale,
  onSelect,
}: {
  options: readonly WidgetTaskListViewOption[];
  value: string;
  locale: Locale;
  onSelect: (viewKey: WidgetTaskListViewOption["key"]) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = options.find((option) => option.key === value);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const renderOptions = (kind: WidgetTaskListViewOption["kind"]) => {
    const matching = options.filter((option) => option.kind === kind);
    if (matching.length === 0) return null;
    return (
      <div className="w6-view-section" role="group" aria-label={t(kind === "smart" ? "widget.smartLists" : "widget.customLists", undefined, locale)}>
        <div className="w6-view-group" aria-hidden="true">
          {t(kind === "smart" ? "widget.smartLists" : "widget.customLists", undefined, locale)}
        </div>
        {matching.map((option) => {
          const selected = option.key === value;
          return (
            <button
              key={option.key}
              type="button"
              role="menuitemradio"
              aria-checked={selected}
              className={`w6-view-option ${selected ? "selected" : ""}`}
              onClick={() => {
                setOpen(false);
                if (!selected) onSelect(option.key);
              }}
            >
              {option.kind === "list" ? (
                <i className="w6-view-list-dot" style={{ "--w6-view-color": option.color } as CSSProperties} />
              ) : (
                <SmartViewIcon viewKey={option.key} />
              )}
              <span>{option.label}</span>
              {selected ? <CheckIcon size={14} strokeWidth={2} /> : null}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="w6-view-picker" ref={rootRef}>
      <button
        type="button"
        className="w6-view-trigger"
        aria-label={t("widget.chooseView", undefined, locale)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={current?.label ?? value}
        onClick={() => setOpen((expanded) => !expanded)}
      >
        {current?.kind === "list" ? (
          <i className="w6-view-list-dot" style={{ "--w6-view-color": current.color } as CSSProperties} />
        ) : (
          <SmartViewIcon viewKey={value} />
        )}
        <span className="w6-view-label">{current?.label ?? t("widget.listUnavailable", undefined, locale)}</span>
        <ChevronDownIcon size={13} strokeWidth={1.8} aria-hidden="true" />
      </button>
      {open ? (
        <div className="w6-view-menu" role="menu" aria-label={t("widget.chooseView", undefined, locale)}>
          {renderOptions("smart")}
          {renderOptions("list")}
        </div>
      ) : null}
    </div>
  );
}
