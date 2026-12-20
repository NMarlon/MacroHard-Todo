import { createLogger, formatLogError } from "../logging/logger";

type Mode = "active" | "background" | "paused";
const log = createLogger("sync.scheduler");
const ACTIVE_INTERVAL = 15_000;

/** Each app owns one scheduler. Mobile suspends it when the OS takes over. */
export function createSyncScheduler(
  check: () => Promise<void>,
  initial: Mode = "active",
) {
  let mode = initial;
  let disposed = false;
  let running = false;
  let lastActivity = Date.now();
  let lastCheck = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function interval() {
    if (mode === "background") return 60_000;
    const idle = Date.now() - lastActivity;
    if (idle >= 600_000) return 60_000;
    if (idle >= 120_000) return 30_000;
    return ACTIVE_INTERVAL;
  }

  function schedule(delay: number) {
    clearTimeout(timer);
    if (!disposed && mode !== "paused") timer = setTimeout(tick, delay);
  }

  function tick() {
    if (disposed || mode === "paused") return;
    // Measure from request start so normal network latency doesn't stretch polling.
    schedule(interval());
    if (running) return;
    lastCheck = Date.now();
    running = true;
    void runCheck();
  }

  async function runCheck() {
    try {
      await check();
    } catch (error) {
      log.warn("Remote check failed", { error: formatLogError(error) });
    } finally {
      running = false;
    }
  }

  function wake() {
    lastActivity = Date.now();
    // Focus, visibility and online events can arrive together.
    const elapsed = lastActivity - lastCheck;
    if (elapsed >= 0 && elapsed < 1000) schedule(interval() - elapsed);
    else tick();
  }

  schedule(6000);
  return {
    wake,
    activity() {
      if (mode !== "active" || disposed) return;
      const wasIdle = interval() > ACTIVE_INTERVAL;
      lastActivity = Date.now();
      if (wasIdle) schedule(Math.max(0, ACTIVE_INTERVAL - (lastActivity - lastCheck)));
    },
    setMode(next: Mode) {
      mode = next;
      if (mode === "active") wake();
      else schedule(interval());
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
    },
  };
}
