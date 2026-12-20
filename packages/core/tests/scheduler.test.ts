import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSyncScheduler } from "../src/sync/scheduler";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("WebDAV polling lifecycle", () => {
  it("starts after six seconds and checks every 15s even with constant interaction", async () => {
    const check = vi.fn(async () => {});
    const poll = createSyncScheduler(check);
    await vi.advanceTimersByTimeAsync(5999);
    expect(check).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    for (let i = 0; i < 150; i++) {
      poll.activity();
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(check).toHaveBeenCalledTimes(11);
    poll.dispose();
    poll.wake();
    poll.setMode("active");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("coalesces simultaneous focus and connectivity events, pauses on mobile and slows on desktop", async () => {
    const check = vi.fn(async () => {});
    const poll = createSyncScheduler(check, "paused");
    poll.wake();
    await vi.advanceTimersByTimeAsync(90_000);
    expect(check).not.toHaveBeenCalled();
    poll.setMode("active");
    poll.wake();
    poll.setMode("active");
    expect(check).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2000);
    poll.setMode("active");
    expect(check).toHaveBeenCalledTimes(2);
    poll.setMode("background");
    poll.activity();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(check).toHaveBeenCalledTimes(3);
    poll.setMode("paused");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("backs off after two and ten idle minutes, then restores active cadence", async () => {
    const check = vi.fn(async () => {});
    const poll = createSyncScheduler(check);
    await vi.advanceTimersByTimeAsync(126_000);
    check.mockClear();
    await vi.advanceTimersByTimeAsync(480_000);
    expect(check).toHaveBeenCalledTimes(16);
    await vi.advanceTimersByTimeAsync(45_000);
    expect(check).toHaveBeenCalledTimes(16);
    poll.activity();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(check).toHaveBeenCalledTimes(18);
    poll.dispose();
  });

  it("never overlaps slow checks and recovers after rejection", async () => {
    const check = vi.fn(async () => {}).mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 32_000));
      throw new Error("offline");
    });
    const poll = createSyncScheduler(check);
    await vi.advanceTimersByTimeAsync(36_000);
    expect(check).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(check).toHaveBeenCalledTimes(2);
    poll.dispose();
  });
});
