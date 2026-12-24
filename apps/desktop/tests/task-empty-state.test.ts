import { expect, it } from "vitest";
import { taskEmptyState } from "../src/components/layout/taskEmptyState";

it("keeps completed results visible after the last active task is checked", () => {
  expect(taskEmptyState(false, 1, 0, false, "")).toBeNull();
  expect(taskEmptyState(false, 0, 1, false, "")).toBeNull();
  expect(taskEmptyState(false, 0, 1, true, "")).toBeNull();
  expect(taskEmptyState(false, 0, 1, false, "match")).toBeNull();
});

it("keeps empty lists, My Day, searches and events distinct", () => {
  expect(taskEmptyState(false, 0, 0, false, "")).toBe("empty");
  expect(taskEmptyState(false, 0, 0, true, " ")).toBe("welcome");
  expect(taskEmptyState(false, 0, 0, true, "missing")).toBe("empty");
  expect(taskEmptyState(true, 0, 0, false, "")).toBeNull();
});
