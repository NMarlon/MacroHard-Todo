import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../hooks/useI18n";
import { useStore } from "../../store/useStore";
import { todayISO, type TaskKind } from "@macrohard-todo/core";
import { PlusIcon } from "../ui/icons";

export function QuickAdd({
  listId,
  myDay,
  important,
  dueToday,
  defaultDueDate,
  placeholder,
}: {
  listId?: string;
  myDay?: boolean | string;
  important?: boolean;
  dueToday?: boolean;
  defaultDueDate?: string;
  placeholder?: string;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState(false);
  const [kind, setKind] = useState<TaskKind>("todo");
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

  const submit = () => {
    if (!listId) return;
    const date = defaultDueDate ?? (dueToday ? todayISO() : undefined);
    const isEvent = kind === "event";
    const id = addTask({
      listId,
      title: value,
      kind,
      myDay: isEvent ? false : myDay,
      importance: isEvent ? "normal" : important ? "high" : "normal",
      startDate: isEvent ? (date ?? todayISO()) : undefined,
      dueDate: isEvent ? undefined : date,
    });
    if (id) {
      setValue("");
      setKind("todo");
      ref.current?.focus();
    }
  };

  const cancel = () => {
    setValue("");
    setKind("todo");
    setEditing(false);
  };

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
          <span className="checkbox add-task-checkbox" aria-hidden />
          <input
            ref={ref}
            value={value}
            placeholder={
              listId
                ? (placeholder ?? t("task.addPlaceholder"))
                : t("quickAdd.noList")
            }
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
          <button
            type="button"
            className={`quick-add-kind ${kind === "event" ? "active" : ""}`}
            onClick={() => setKind((k) => (k === "event" ? "todo" : "event"))}
            aria-label={t("task.kind")}
            aria-pressed={kind === "event"}
            title={t("task.kind")}
          >
            {t(kind === "event" ? "task.kind.event" : "task.kind.todo")}
          </button>
          <span className="hint">{t("quickAdd.enterHint")}</span>
        </div>
      ) : (
        <button
          type="button"
          className="quick-add-trigger"
          disabled={!listId}
          onClick={() => setEditing(true)}
        >
          <span className="plus">
            <PlusIcon />
          </span>
          <span className="quick-add-label">
            {listId
              ? (placeholder ?? t("task.addPlaceholder"))
              : t("quickAdd.noList")}
          </span>
        </button>
      )}
    </div>
  );
}
