import { useCallback, useEffect, useRef } from "react";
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

export type WidgetResizeDirection =
  | "North"
  | "East"
  | "South"
  | "West"
  | "NorthWest"
  | "NorthEast"
  | "SouthWest"
  | "SouthEast";

export interface WidgetRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const WIDGET_RESIZE_LIMITS = {
  minWidth: 240,
  maxWidth: 800,
  minHeight: 120,
  maxHeight: 1000,
} as const;

/** 计算 8 方向缩放后的逻辑边界，北/西侧触达最值时锚定对边防止窗口漂移。 */
export function computeResizedWidgetBounds(
  start: WidgetRect,
  direction: WidgetResizeDirection,
  dx: number,
  dy: number,
  limits: {
    minWidth: number;
    maxWidth: number;
    minHeight: number;
    maxHeight: number;
  } = WIDGET_RESIZE_LIMITS,
): WidgetRect {
  let x = start.x;
  let y = start.y;
  let width = start.width;
  let height = start.height;

  if (direction.includes("East")) {
    width = Math.min(limits.maxWidth, Math.max(limits.minWidth, start.width + dx));
  } else if (direction.includes("West")) {
    const right = start.x + start.width;
    width = Math.min(limits.maxWidth, Math.max(limits.minWidth, start.width - dx));
    x = right - width;
  }

  if (direction.includes("South")) {
    height = Math.min(limits.maxHeight, Math.max(limits.minHeight, start.height + dy));
  } else if (direction.includes("North")) {
    const bottom = start.y + start.height;
    height = Math.min(limits.maxHeight, Math.max(limits.minHeight, start.height - dy));
    y = bottom - height;
  }

  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  };
}

const INTERACTIVE_DRAG_BLOCK_SELECTOR =
  'button, a, input, textarea, select, [role="button"], [role="menuitem"], [role="menuitemradio"], [role="menu"], [data-no-widget-drag]';

/** 判断标题栏指针按下是否应启动小组件拖动（排除按钮、下拉菜单等交互控件）。 */
export function shouldStartWidgetDrag(
  target: EventTarget | null,
  locked: boolean,
  clickThrough: boolean,
): boolean {
  if (locked || clickThrough) return false;
  if (target && typeof (target as Element).closest === "function") {
    if ((target as Element).closest(INTERACTIVE_DRAG_BLOCK_SELECTOR)) {
      return false;
    }
  }
  return true;
}

/** 计算标题栏拖动后的逻辑窗口边界，保持宽高不变。 */
export function computeDraggedWidgetBounds(
  start: WidgetRect,
  dx: number,
  dy: number,
): WidgetRect {
  return {
    x: Math.round(start.x + dx),
    y: Math.round(start.y + dy),
    width: Math.round(start.width),
    height: Math.round(start.height),
  };
}

/**
 * 绕过 Win10 无边框/贴桌面工具窗下原生 `WM_NCLBUTTONDOWN(HTCAPTION)` 间歇失效问题，
 * 使用 PointerEvent 捕获 + 原子 `setWidgetWindowBounds` 实现全标题栏稳定拖动，松手后边缘吸附。
 */
export function useWidgetHeaderDrag(
  instance: Pick<DesktopWidgetInstance, "locked" | "clickThrough"> | null | undefined,
) {
  const activeCleanupRef = useRef<(() => void) | null>(null);
  const locked = instance?.locked ?? true;
  const clickThrough = instance?.clickThrough ?? false;

  useEffect(() => {
    return () => {
      activeCleanupRef.current?.();
    };
  }, []);

  return useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      if (!shouldStartWidgetDrag(event.target, locked, clickThrough)) return;
      event.preventDefault();
      activeCleanupRef.current?.();

      const target = event.currentTarget;
      const pointerId = event.pointerId;
      const startScreenX = event.screenX;
      const startScreenY = event.screenY;
      let latestScreenX = startScreenX;
      let latestScreenY = startScreenY;
      let startBounds: WidgetRect | null = null;
      let rafId: number | null = null;
      let disposed = false;
      let moved = false;
      let lastApplied: WidgetRect | null = null;

      try {
        target.setPointerCapture(pointerId);
      } catch {
        /* synthetic / unsupported environments */
      }

      const applyBounds = (snap: boolean) => {
        if (!startBounds) return;
        const dx = latestScreenX - startScreenX;
        const dy = latestScreenY - startScreenY;
        if (!moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
        moved = true;
        const next = computeDraggedWidgetBounds(startBounds, dx, dy);
        if (
          !snap &&
          lastApplied &&
          lastApplied.x === next.x &&
          lastApplied.y === next.y
        ) {
          return;
        }
        lastApplied = next;
        void api.setWidgetWindowBounds({ ...next, snap }).catch((error) => {
          log.warn("Failed to set widget bounds during drag", {
            snap,
            error: formatLogError(error),
          });
        });
      };

      const flush = () => {
        rafId = null;
        if (disposed) return;
        applyBounds(false);
      };

      const scheduleFlush = () => {
        if (disposed || !startBounds || rafId !== null) return;
        rafId = requestAnimationFrame(flush);
      };

      const handleMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        latestScreenX = moveEvent.screenX;
        latestScreenY = moveEvent.screenY;
        scheduleFlush();
      };

      const cleanup = () => {
        if (disposed) return;
        disposed = true;
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        window.removeEventListener("pointermove", handleMove);
        window.removeEventListener("pointerup", handleEnd);
        window.removeEventListener("pointercancel", handleEnd);
        try {
          if (target.hasPointerCapture(pointerId)) {
            target.releasePointerCapture(pointerId);
          }
        } catch {
          /* ignore */
        }
        if (activeCleanupRef.current === cleanup) {
          activeCleanupRef.current = null;
        }
      };

      const handleEnd = (endEvent: PointerEvent) => {
        if (endEvent.pointerId !== pointerId) return;
        latestScreenX = endEvent.screenX;
        latestScreenY = endEvent.screenY;
        if (startBounds) applyBounds(true);
        cleanup();
      };

      activeCleanupRef.current = cleanup;
      window.addEventListener("pointermove", handleMove);
      window.addEventListener("pointerup", handleEnd);
      window.addEventListener("pointercancel", handleEnd);

      void api
        .getWidgetWindowBounds()
        .then((bounds) => {
          if (disposed) return;
          startBounds = {
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height,
          };
          if (latestScreenX !== startScreenX || latestScreenY !== startScreenY) {
            applyBounds(false);
          }
        })
        .catch((error) => {
          if (disposed) return;
          cleanup();
          log.warn("Failed to read widget bounds for drag", {
            error: formatLogError(error),
          });
        });
    },
    [locked, clickThrough],
  );
}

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

const directions: readonly WidgetResizeDirection[] = [
  "North", "East", "South", "West",
  "NorthWest", "NorthEast", "SouthWest", "SouthEast",
];

export function WidgetResizeHandles({
  instance,
}: {
  instance: Pick<DesktopWidgetInstance, "locked" | "clickThrough">;
}) {
  const activeCleanupRef = useRef<(() => void) | null>(null);
  if (instance.locked || instance.clickThrough) return null;

  const beginPointerResize = (
    event: React.PointerEvent<HTMLSpanElement>,
    direction: WidgetResizeDirection,
  ) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    activeCleanupRef.current?.();

    const target = event.currentTarget;
    const pointerId = event.pointerId;
    const startScreenX = event.screenX;
    const startScreenY = event.screenY;
    let latestScreenX = startScreenX;
    let latestScreenY = startScreenY;
    let startBounds: WidgetRect | null = null;
    let rafId: number | null = null;
    let disposed = false;
    let lastApplied: WidgetRect | null = null;

    try {
      target.setPointerCapture(pointerId);
    } catch {
      /* synthetic / unsupported environments */
    }

    const flush = () => {
      rafId = null;
      if (disposed || !startBounds) return;
      const next = computeResizedWidgetBounds(
        startBounds,
        direction,
        latestScreenX - startScreenX,
        latestScreenY - startScreenY,
      );
      if (
        lastApplied &&
        lastApplied.x === next.x &&
        lastApplied.y === next.y &&
        lastApplied.width === next.width &&
        lastApplied.height === next.height
      ) {
        return;
      }
      lastApplied = next;
      void api.setWidgetWindowBounds(next).catch((error) => {
        log.warn("Failed to set widget bounds during resize", {
          direction,
          error: formatLogError(error),
        });
      });
    };

    const scheduleFlush = () => {
      if (disposed || !startBounds || rafId !== null) return;
      rafId = requestAnimationFrame(flush);
    };

    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      latestScreenX = moveEvent.screenX;
      latestScreenY = moveEvent.screenY;
      scheduleFlush();
    };

    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleEnd);
      window.removeEventListener("pointercancel", handleEnd);
      try {
        if (target.hasPointerCapture(pointerId)) {
          target.releasePointerCapture(pointerId);
        }
      } catch {
        /* ignore */
      }
      if (activeCleanupRef.current === cleanup) {
        activeCleanupRef.current = null;
      }
    };

    const handleEnd = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== pointerId) return;
      latestScreenX = endEvent.screenX;
      latestScreenY = endEvent.screenY;
      if (startBounds) flush();
      cleanup();
    };

    activeCleanupRef.current = cleanup;
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleEnd);
    window.addEventListener("pointercancel", handleEnd);

    void api
      .getWidgetWindowBounds()
      .then((bounds) => {
        if (disposed) return;
        startBounds = {
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
        };
        if (latestScreenX !== startScreenX || latestScreenY !== startScreenY) {
          flush();
        }
      })
      .catch((error) => {
        if (disposed) return;
        cleanup();
        log.warn("Falling back to native resize dragging", {
          direction,
          error: formatLogError(error),
        });
        void api.resizeWidget(direction).catch((fallbackErr) => {
          log.warn("Failed to resize widget", {
            direction,
            error: formatLogError(fallbackErr),
          });
        });
      });
  };

  return (
    <div className="w6-resize" aria-hidden="true">
      {directions.map((direction) => (
        <span
          key={direction}
          data-resize={direction}
          style={{ touchAction: "none" }}
          onPointerDown={(event) => beginPointerResize(event, direction)}
        />
      ))}
    </div>
  );
}
