import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../hooks/useI18n";
import { useStore } from "../../store/useStore";
import { todayISO, type TaskKind } from "@macrohard-todo/core";
import { CalendarIcon, PlusIcon } from "../ui/icons";

export function QuickAdd({
  listId,
  kind = "todo",
  allowKindSwitch = false,
  onKindChange,
  myDay,
  important,
  dueToday,
  defaultDueDate,
  placeholder,
}: {
  listId?: string;
  kind?: TaskKind;
  allowKindSwitch?: boolean;
  onKindChange?: (next: TaskKind) => void;
  myDay?: boolean | string;
  important?: boolean;
  dueToday?: boolean;
  defaultDueDate?: string;
  placeholder?: string;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState(false);
  const addTask = useStore((s) => s.addTask);
  const nonce = useStore((s) => s.quickAddNonce);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (nonce > 0) setEditing(true);
  }, [nonce]);

  useEffect(() => {
    if (!editing) return;
    ref.current?.focus();
    if (nonce > 0) ref.current?.select();
  }, [editing, nonce]);

  const isEvent = kind === "event";

  const submit = () => {
    if (!listId) return;
    const date = defaultDueDate ?? (dueToday ? todayISO() : undefined);
    const id = addTask({
      listId,
      title: value,
      kind,
      myDay: isEvent ? false : myDay,
      importance: important ? "high" : "normal",
      startDate: isEvent ? (date ?? todayISO()) : undefined,
      dueDate: isEvent ? undefined : date,
    });
    if (id) {
      setValue("");
      ref.current?.focus();
    }
  };

  const cancel = () => {
    setValue("");
    setEditing(false);
  };

  const labelText = listId
    ? (placeholder ??
      (isEvent ? t("task.addEventPlaceholder") : t("task.addPlaceholder")))
    : t("quickAdd.noList");

  const kindSwitcher =
    allowKindSwitch && onKindChange ? (
      <div
        className="quick-add-kind-switch"
        role="tablist"
        aria-label={t("task.kind.event")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          role="tab"
          aria-selected={isEvent}
          className={`quick-add-kind-tab ${isEvent ? "active" : ""}`}
          onClick={() => onKindChange("event")}
        >
          {t("task.kind.event")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isEvent}
          className={`quick-add-kind-tab ${!isEvent ? "active" : ""}`}
          onClick={() => onKindChange("todo")}
        >
          {t("task.kind.todo")}
        </button>
      </div>
    ) : null;

  return (
    <div className={`quick-add ${editing ? "editing" : ""}`}>
      {editing ? (
        <div
          className="quick-add-editing"
          onMouseDown={(e) => {
            if (e.target !== ref.current) {
              e.preventDefault();
              ref.current?.focus();
            }
          }}
        >
          {isEvent ? (
            <span className="task-event-icon quick-add-event-icon" aria-hidden>
              <CalendarIcon strokeWidth={1.6} />
            </span>
          ) : (
            <span className="checkbox add-task-checkbox" aria-hidden />
          )}
          <input
            ref={ref}
            value={value}
            placeholder={labelText}
            disabled={!listId}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              } else if (e.key === "Escape") {
                e.stopPropagation();
                cancel();
              }
            }}
            onBlur={() => {
              if (!value.trim()) setEditing(false);
            }}
          />
          {kindSwitcher}
          <span className="hint">{t("quickAdd.enterHint")}</span>
        </div>
      ) : (
        <>
          <button
            type="button"
            className="quick-add-trigger"
            disabled={!listId}
            onClick={() => setEditing(true)}
          >
            <span className="plus">
              <PlusIcon />
            </span>
            <span className="quick-add-label">{labelText}</span>
          </button>
          {kindSwitcher}
        </>
      )}
    </div>
  );
}
