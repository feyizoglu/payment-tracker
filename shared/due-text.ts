import type { Lang, Translations } from "./i18n";
import { dueStatus } from "./month-view";
import type { Occurrence } from "./types";
import { fillTemplate } from "./word-game";

import { formatDayWithWeekday } from "./calendar";

// "Today", "7 days overdue", else the date itself.
export function dueText(o: Occurrence, today: Date, t: Translations, lang: Lang): string {
  const due = dueStatus(o, today);
  if (due.kind === "late") return fillTemplate(t.dueLate, { n: String(due.days) });
  if (due.kind === "today") return t.dueToday;
  if (due.kind === "tomorrow") return t.dueTomorrow;
  return formatDayWithWeekday(o.dueDate, lang);
}
