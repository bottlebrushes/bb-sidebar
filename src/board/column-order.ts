// Board column order: the merged view's order saved on this device, and
// where a dragged column lands. Pure, shared by the layout and the app.

/** Where a dragged column lands: beside the column with this key. */
export interface ColumnDrop {
  key: string;
  side: "before" | "after";
}

/** `columns` in `saved` key order; a column `saved` does not name follows the named column before it. */
export function applyColumnOrder<T extends { key: string }>(columns: readonly T[], saved: readonly string[]): T[] {
  if (saved.length === 0) return [...columns];
  const savedIndex = new Map(saved.map((key, index) => [key, index]));
  let anchor = -1;
  const rank = new Map<T, number>();
  for (const column of columns) {
    const index = savedIndex.get(column.key);
    if (index !== undefined) anchor = index;
    rank.set(column, index ?? anchor + 0.5);
  }
  return [...columns].sort((a, b) => rank.get(a)! - rank.get(b)!);
}

/** `keys` with `moved` taken out and put beside `target`; unchanged when `target` is not in `keys`. */
export function moveKey(keys: readonly string[], moved: string, target: ColumnDrop): string[] {
  const rest = keys.filter((key) => key !== moved);
  const at = rest.indexOf(target.key);
  if (at === -1) return [...keys];
  rest.splice(target.side === "before" ? at : at + 1, 0, moved);
  return rest;
}
