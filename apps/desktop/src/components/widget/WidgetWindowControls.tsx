import {
  createLogger,
  formatLogError,
  t,
  type DesktopWidgetInstance,
  type Locale,
} from "@macrohard-todo/core";
import { api } from "../../adapter/api";
import { LockIcon, PinIcon, UnlockIcon } from "../ui/icons";

const log = createLogger("desktop.widget");

export function WidgetWindowButtons({
  instance,
  locale,
  onChange,
}: {
  instance: Pick<DesktopWidgetInstance, "locked" | "pinMode">;
  locale: Locale;
  onChange: (patch: Partial<Pick<DesktopWidgetInstance, "locked" | "pinMode">>) => void;
}) {
  const { locked, pinMode } = instance;
  const pinned = pinMode === "top";
  const LockStateIcon = locked ? LockIcon : UnlockIcon;
  return (
    <>
      <button
        type="button"
        className="w6-icon-btn"
        aria-label={t("widget.lock", undefined, locale)}
        aria-pressed={locked}
        title={t(locked ? "widget.unlock" : "widget.lock", undefined, locale)}
        onClick={() => onChange({ locked: !locked })}
      >
        <LockStateIcon size={15} strokeWidth={1.6} />
      </button>
      <button
        type="button"
        className="w6-icon-btn"
        aria-label={t("widget.pinTopShort", undefined, locale)}
        aria-pressed={pinned}
        title={t(pinned ? "widget.switchToDesktop" : "widget.switchToTop", undefined, locale)}
        onClick={() => onChange({ pinMode: pinned ? "bottom" : "top" })}
      >
        <PinIcon size={15} strokeWidth={1.6} fill={pinned ? "currentColor" : "none"} />
      </button>
    </>
  );
}

const directions = [
  "North", "East", "South", "West",
  "NorthWest", "NorthEast", "SouthWest", "SouthEast",
] as const;

export function WidgetResizeHandles({
  instance,
}: {
  instance: Pick<DesktopWidgetInstance, "locked" | "clickThrough">;
}) {
  if (instance.locked || instance.clickThrough) return null;
  return (
    <div className="w6-resize" aria-hidden="true">
      {directions.map((direction) => (
        <span
          key={direction}
          data-resize={direction}
          onMouseDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            void api.resizeWidget(direction).catch((error) => {
              log.warn("Failed to resize widget", { direction, error: formatLogError(error) });
            });
          }}
        />
      ))}
    </div>
  );
}
