export function taskEmptyState(
  isEventTab: boolean,
  displayedCount: number,
  completedCount: number,
  isMyDay: boolean,
  query: string,
) {
  // A collapsed completed section still needs its header in the viewport.
  if (isEventTab || displayedCount || completedCount) return null;
  return isMyDay && !query.trim() ? "welcome" : "empty";
}
