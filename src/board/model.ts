// Board constants shared by the server and the app bundle. No runtime
// imports: the app must not pull the server SDK in through this file.

/** Realtime channel: payload `{}`. Any board change; clients refetch getBoard. */
export const BOARD_CHANNEL = "board";

/** Realtime channel: payload `{ cardId }`. A card's header chip changed (its short title arrived). */
export const CARD_CHIP_CHANNEL = "board-card-chip";

/** Linear's workflow state types; `triage` is folded into `backlog`. */
export const COLUMN_CATEGORIES = ["backlog", "unstarted", "started", "completed", "canceled"] as const;
export type ColumnCategory = (typeof COLUMN_CATEGORIES)[number];

/** Columns a project without a Linear link starts with. */
export const DEFAULT_LOCAL_COLUMNS: ReadonlyArray<{ name: string; category: ColumnCategory }> = [
  { name: "Backlog", category: "backlog" },
  { name: "Todo", category: "unstarted" },
  { name: "In Progress", category: "started" },
  { name: "In Review", category: "started" },
  { name: "Done", category: "completed" },
  { name: "Canceled", category: "canceled" },
];

export const LINEAR_ASSIGNEE_SCOPES = ["me", "anyone"] as const;

const HOUR_MS = 60 * 60 * 1000;

/**
 * How long a card thread has been waiting on something else (a scheduled
 * wake, a PR watch, a child thread): under 24 hours it is waiting, from 24 to
 * 48 hours it is late, and past 48 hours it is overdue and needs the user
 * like a stalled thread. Null when it is not waiting.
 */
export function waitAge(
  wait: { kind: string; waitingSince: number | null },
  now: number,
): "waiting" | "late" | "overdue" | null {
  if (wait.kind !== "scheduled" && wait.kind !== "event") return null;
  const age = now - (wait.waitingSince ?? now);
  return age > 48 * HOUR_MS ? "overdue" : age >= 24 * HOUR_MS ? "late" : "waiting";
}
