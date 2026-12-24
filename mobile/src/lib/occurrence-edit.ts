import { isPureDayChange } from "@ptracker/shared/payments";
import type { EditDraft } from "@ptracker/shared/amount-lines";
import type { Occurrence } from "@ptracker/shared/types";

export * from "@ptracker/shared/amount-lines";

// Pure helpers for the occurrence edit screen. The endpoint/body decision itself is
// NOT here — it lives in @ptracker/shared/edit-occurrence (decideEditSubmit), shared
// with the web modal. What is here is everything around it: identifying which
// occurrence the route points at. The amount lines come from @ptracker/shared/amount-lines.

export interface OccurrenceRef {
  kind: "installment" | "recurring";
  sourceId: string;
  installmentIndex?: number;
  period?: string;
}

// Reads the route params back into a reference. Returns null when a param is missing
// or malformed, so the screen can show "could not load" instead of guessing.
export function parseOccurrenceRef(params: {
  kind?: string;
  sourceId?: string;
  installmentIndex?: string;
  period?: string;
}): OccurrenceRef | null {
  if (!params.sourceId) return null;

  if (params.kind === "recurring") {
    if (!params.period) return null;
    return { kind: "recurring", sourceId: params.sourceId, period: params.period };
  }

  if (params.kind === "installment") {
    const index = Number(params.installmentIndex);
    if (!Number.isInteger(index) || index < 0) return null;
    return { kind: "installment", sourceId: params.sourceId, installmentIndex: index };
  }

  return null;
}

// Picks the occurrence the route refers to out of a month's occurrences. A multi-
// currency installment produces one occurrence per currency line; they share a due
// date and are edited together, so the first match is the right one.
export function findOccurrence(occurrences: Occurrence[], ref: OccurrenceRef): Occurrence | null {
  return (
    occurrences.find(
      (o) =>
        o.kind === ref.kind &&
        o.sourceId === ref.sourceId &&
        (ref.kind === "recurring" ? o.period === ref.period : o.installmentIndex === ref.installmentIndex)
    ) ?? null
  );
}

// Whether to ask the "only this / this and following" scope question. It is only
// meaningful for a day move inside the same month — any other date edit is inherently a
// single-occurrence override, and there is nothing to ask before the occurrence loads.
export function shouldShowScope(
  occurrence: Occurrence | null,
  date: string,
  initialDate: string
): boolean {
  return !!occurrence && isPureDayChange(date, initialDate);
}

// Route targets for the two edit entry points on an occurrence row. Built here rather
// than inline in the screens so the param names stay in sync with parseOccurrenceRef.
export function occurrenceEditRoute(
  occurrence: Pick<Occurrence, "kind" | "sourceId" | "installmentIndex" | "period">,
  dueDate: string,
  draft?: EditDraft
) {
  return {
    pathname: "/occurrence-edit" as const,
    params: {
      kind: occurrence.kind,
      sourceId: occurrence.sourceId,
      installmentIndex: occurrence.installmentIndex != null ? String(occurrence.installmentIndex) : "",
      period: occurrence.period ?? "",
      dueDate,
      ...(draft ? { date: draft.date } : {}),
      ...(draft?.scope ? { scope: draft.scope } : {}),
      ...(draft?.amount !== undefined ? { amount: draft.amount } : {}),
    },
  };
}

export function seriesEditRoute(occurrence: Occurrence) {
  return occurrence.kind === "recurring"
    ? { pathname: "/recurring/[id]" as const, params: { id: occurrence.sourceId, period: occurrence.period ?? "" } }
    : { pathname: "/payment/[id]" as const, params: { id: occurrence.sourceId } };
}
