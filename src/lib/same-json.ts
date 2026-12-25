interface Filterable {
  eq(column: string, value: string): unknown;
  is(column: string, value: null): unknown;
}

// Narrows a write to rows whose JSON column still holds what was read, so that a change made since then
// is not overwritten. The write then returns no row.
export function sameJson<Q extends Filterable>(query: Q, column: string, read: unknown): Q {
  return (read == null ? query.is(column, null) : query.eq(column, JSON.stringify(read))) as Q;
}
