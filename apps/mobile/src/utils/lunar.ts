import { dateToISO, getChineseDaySubLabel } from "@macrohard-todo/core";

export function getLunarDayLabel(d: Date): string {
  return getChineseDaySubLabel(dateToISO(d))?.text ?? "";
}
