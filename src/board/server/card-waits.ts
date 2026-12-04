// What a card's idle thread is waiting on, so the board can say which threads
// will carry on by themselves, which need the user, and which have stalled.
//
// A thread's turn ends; nothing in bb says why it stopped. The board judges it
// at each turn end from what bb knows (a pending question, a failed turn, a
// queued or scheduled message to the thread) and from what the agent recorded
// during that turn with board_set_waiting: the user, or an outside event that
// will wake it (a PR watch, a release, an automation). A record only counts
// for the turn it was made in. Outside services that wake threads (a PR
// watcher) can also register their watches with `board watches`; those hold
// until the service replaces them. A thread with none of these, whose card is
// in flight (started, or completed but not shipped), has stalled: nothing will
// wake it. The board tells it so once per column, which makes the agent close
// its card (Done), schedule its next check, or say what it waits on.
import type Database from "better-sqlite3";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { CardWait } from "../contract";
import { waitAge } from "../model";
import { instructionsEnabled } from "./agent-instructions";
import type { BoardStore, CardRow, ColumnRow } from "./store";
import { setTimeout as sleep } from "node:timers/promises";

interface WaitRow {
  thread_id: string;
  declared_kind: "user" | "event" | null;
  declared_reason: string | null;
  declared_at: number | null;
  turn_started_at: number | null;
  verdict: CardWait["kind"] | null;
  verdict_reason: string | null;
  wakes_at: number | null;
  judged_at: number | null;
  nudged_column_id: string | null;
  nudged_at: number | null;
  waiting_since: number | null;
}

/** One nudge per card per column in this window, so an agent that ignores it is not woken in a loop. */
const NUDGE_WINDOW_MS = 24 * 60 * 60 * 1000;
/** How often verdicts are refreshed without a turn ending (a scheduled wake passed, a question was answered). */
const REFRESH_MS = 5 * 60 * 1000;

/**
 * Columns whose card is in flight: a stalled thread there is nudged and shown
 * as stalled. A completed column counts only on a Linear board that ships in
 * another column (e.g. Production before Done); a local board's Done is done.
 */
function inFlight(store: BoardStore, card: CardRow, column: ColumnRow): boolean {
  if (column.category === "started") return true;
  return (
    column.category === "completed" &&
    store.isLinked(store.project(card.project_id)) &&
    !store.isShipped(card.project_id, column)
  );
}

/** What a stalled card thread is told: close the card, say what wakes it, or say it needs the user. */
function nudgeText(card: CardRow, column: ColumnRow, shippedColumns: readonly string[]): string {
  const identifier = card.linear_identifier ?? card.id;
  const shipped = shippedColumns.length ? shippedColumns.map((name) => `"${name}"`).join(" or ") : '"Done"';
  return [
    `[board] ${identifier} is in ${column.name}, and this thread's turn ended with nothing that will wake it: no scheduled message, no question to the user, no recorded wait. Before you end this turn, do one of these:`,
    `1. The card's work is finished and live in production, and your checks are done: move the card to ${shipped} (board_update_card with \`column\`). That archives this thread.`,
    '2. It waits on something outside this thread (CI, a review, the merge queue, a release, an automation): make sure that thing wakes you (a PR watch, or `bb thread tell "$BB_THREAD_ID" --send-at 2h "<what to check>"`), then record it with board_set_waiting { on: "event", reason }.',
    '3. It needs the user: record it with board_set_waiting { on: "user", reason } and say exactly what you need from them in your reply.',
    "If the card is in the wrong column, move it first.",
  ].join("\n");
}

export function createCardWaits(
  bb: BbPluginApi,
  store: BoardStore,
  db: Database.Database,
  deps: { sendNotice(threadId: string, text: string): Promise<void>; publish(): void; now?: () => number },
) {
  const now = deps.now ?? Date.now;
  const row = (threadId: string) =>
    db.prepare("SELECT * FROM board_thread_waits WHERE thread_id = ?").get(threadId) as WaitRow | undefined;
  const ensure = (threadId: string) =>
    db.prepare("INSERT OR IGNORE INTO board_thread_waits (thread_id) VALUES (?)").run(threadId);

  /** The agent's own account of what its turn leaves the card waiting on. */
  function declare(threadId: string, kind: "user" | "event", reason: string) {
    ensure(threadId);
    db.prepare(
      "UPDATE board_thread_waits SET declared_kind = ?, declared_reason = ?, declared_at = ? WHERE thread_id = ?",
    ).run(kind, reason, now(), threadId);
  }

  function turnStarted(threadId: string) {
    if (!store.cardByThread(threadId)) return;
    ensure(threadId);
    db.prepare("UPDATE board_thread_waits SET turn_started_at = ? WHERE thread_id = ?").run(now(), threadId);
  }

  /**
   * Store a verdict. `waiting_since` marks when the thread started waiting on something else (scheduled or
   * event): kept while it stays waiting across re-judgements, cleared by anything else, including a new turn.
   */
  function setVerdict(threadId: string, kind: CardWait["kind"] | null, reason: string | null, wakesAt: number | null) {
    ensure(threadId);
    const at = now();
    db.prepare(
      `UPDATE board_thread_waits SET
         waiting_since = CASE WHEN :kind IN ('scheduled', 'event')
           THEN COALESCE(CASE WHEN verdict IN ('scheduled', 'event') THEN waiting_since END, :at) END,
         verdict = :kind, verdict_reason = :reason, wakes_at = :wakesAt, judged_at = :at
       WHERE thread_id = :threadId`,
    ).run({ kind, reason, wakesAt, at, threadId });
  }

  /** Judge an idle card thread; with `nudge`, tell a stalled one once per column. Returns the verdict. */
  async function judge(threadId: string, options: { nudge: boolean }) {
    const card = store.cardByThread(threadId);
    if (!card) return null;
    const column = store.column(card.column_id);
    if (!instructionsEnabled(store.project(card.project_id)) || !inFlight(store, card, column)) {
      setVerdict(threadId, null, null, null);
      return null;
    }
    const thread = await bb.sdk.threads.get({ threadId });
    const running =
      ["active", "pending", "starting", "stopping"].includes(thread.status) ||
      !["idle", "error"].includes(thread.runtime.displayStatus);
    if (thread.archivedAt !== null || running) {
      setVerdict(threadId, null, null, null);
      return null;
    }
    const current = row(threadId);
    const declared =
      current?.declared_kind && (current.declared_at ?? 0) >= (current.turn_started_at ?? 0) ? current : null;
    const queued = (await bb.sdk.threads.queuedMessages.list({ threadId })).filter((message) =>
      ["waiting", "scheduled"].includes(String(message.state)),
    );
    const nextWake = queued.reduce<number | null>((earliest, message) => {
      const at = message.sendAt ?? now();
      return earliest === null || at < earliest ? at : earliest;
    }, null);
    let verdict: CardWait["kind"];
    let reason: string | null = null;
    if (thread.status === "error") {
      verdict = "you";
      reason = "Its last turn failed";
    } else if ("hasPendingInteraction" in thread && thread.hasPendingInteraction) {
      verdict = "you";
      reason = "A question or approval is waiting";
    } else if (declared?.declared_kind === "user") {
      verdict = "you";
      reason = declared.declared_reason;
    } else if (nextWake !== null) {
      verdict = "scheduled";
      reason = declared?.declared_reason ?? null;
    } else if (declared?.declared_kind === "event") {
      verdict = "event";
      reason = declared.declared_reason;
    } else {
      const watch = db
        .prepare("SELECT reason FROM board_thread_watches WHERE thread_id = ? ORDER BY source LIMIT 1")
        .get(threadId) as { reason: string } | undefined;
      // A child thread or background agent still working reports back to this thread when it finishes.
      const workingChildren = watch
        ? 0
        : (await bb.sdk.threads.list({ parentThreadId: threadId, archived: false })).filter(
            (child) => !["idle", "error"].includes(child.status),
          ).length;
      const agents = thread.activeBackgroundAgentCount;
      verdict = watch || workingChildren || agents ? "event" : "stalled";
      reason =
        watch?.reason ??
        (workingChildren
          ? `${workingChildren} child thread${workingChildren === 1 ? "" : "s"} working`
          : agents
            ? `${agents} background agent${agents === 1 ? "" : "s"} working`
            : null);
    }
    setVerdict(threadId, verdict, reason, verdict === "scheduled" ? nextWake : null);
    const nudged = current?.nudged_column_id === card.column_id && now() - (current.nudged_at ?? 0) < NUDGE_WINDOW_MS;
    if (verdict === "stalled" && options.nudge && !nudged) {
      try {
        const shipped = store
          .columns(card.project_id)
          .filter((candidate) => store.isShipped(card.project_id, candidate))
          .map((candidate) => candidate.name);
        await deps.sendNotice(threadId, nudgeText(card, column, shipped));
        db.prepare("UPDATE board_thread_waits SET nudged_column_id = ?, nudged_at = ? WHERE thread_id = ?").run(
          card.column_id,
          now(),
          threadId,
        );
      } catch (error) {
        bb.log.warn(`nudging stalled ${threadId} failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return verdict;
  }

  /** Judge without nudging every in-flight card thread (start-up and periodic refresh). */
  async function judgeAll() {
    const threadIds = (
      db
        .prepare(
          `SELECT c.thread_id FROM board_cards c JOIN board_columns col ON col.id = c.column_id
            WHERE c.thread_id IS NOT NULL AND col.category IN ('started', 'completed')`,
        )
        .all() as Array<{ thread_id: string }>
    ).map((entry) => entry.thread_id);
    let changed = false;
    for (const threadId of threadIds) {
      try {
        const before = row(threadId)?.verdict ?? null;
        const after = await judge(threadId, { nudge: false });
        changed ||= before !== after;
      } catch (error) {
        bb.log.warn(`judging ${threadId} failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (changed) deps.publish();
  }

  /** Replace every watch `source` holds (`board watches`), then re-judge so the board shows them now. */
  async function setWatches(source: string, entries: ReadonlyArray<{ threadId: string; reason: string }>) {
    db.transaction(() => {
      db.prepare("DELETE FROM board_thread_watches WHERE source = ?").run(source);
      const insert = db.prepare(
        "INSERT OR REPLACE INTO board_thread_watches (source, thread_id, reason) VALUES (?, ?, ?)",
      );
      for (const entry of entries) insert.run(source, entry.threadId, entry.reason);
    })();
    await judgeAll();
  }

  /** Verdicts for the board snapshot. */
  function waits(): CardWait[] {
    return (db.prepare("SELECT * FROM board_thread_waits WHERE verdict IS NOT NULL").all() as WaitRow[]).map(
      (entry) => ({
        threadId: entry.thread_id,
        kind: entry.verdict!,
        reason: entry.verdict_reason,
        wakesAt: entry.wakes_at,
        judgedAt: entry.judged_at ?? 0,
        waitingSince: entry.waiting_since,
      }),
    );
  }

  /** `board waits`: each judged card thread of `projectId` (null: every project), needs-you and stalled first. */
  function report(projectId: string | null): string {
    const order: Record<CardWait["kind"], number> = { you: 0, stalled: 1, scheduled: 2, event: 3 };
    const lines = waits()
      .flatMap((wait) => {
        const card = store.cardByThread(wait.threadId);
        if (!card || (projectId !== null && card.project_id !== projectId)) return [];
        const label = { you: "needs you", stalled: "stalled", scheduled: "scheduled", event: "waiting" }[wait.kind];
        const wakes = wait.wakesAt === null ? "" : ` wakes ${new Date(wait.wakesAt).toISOString()}`;
        const hours = wait.waitingSince === null ? 0 : Math.floor((now() - wait.waitingSince) / 3_600_000);
        const waited =
          wait.waitingSince === null ? "" : ` for ${hours}h${waitAge(wait, now()) === "overdue" ? " (overdue)" : ""}`;
        const reason = wait.reason ? `: ${wait.reason}` : "";
        const column = store.column(card.column_id).name;
        return [
          {
            rank: order[wait.kind],
            text: `${card.linear_identifier ?? card.id} [${column}] ${label}${waited}${wakes}${reason} thread=${wait.threadId}`,
          },
        ];
      })
      .sort((a, b) => a.rank - b.rank);
    return lines.map((line) => line.text).join("\n") || "No idle in-flight card threads.";
  }

  function register() {
    bb.events.on("thread.active", ({ thread }) => {
      turnStarted(thread.id);
      if (row(thread.id)?.verdict) {
        setVerdict(thread.id, null, null, null);
        deps.publish();
      }
    });
    for (const event of ["thread.idle", "thread.failed"] as const) {
      bb.events.on(event, ({ thread }) => {
        void judge(thread.id, { nudge: event === "thread.idle" })
          .then(() => deps.publish())
          .catch((error: unknown) => {
            bb.log.warn(`judging ${thread.id} failed: ${error instanceof Error ? error.message : String(error)}`);
          });
      });
    }
    bb.background.service("board-card-waits", {
      async start(signal) {
        while (!signal.aborted) {
          await judgeAll();
          await sleep(REFRESH_MS, undefined, { signal }).catch(() => undefined);
        }
      },
    });
  }

  return { declare, waits, report, setWatches, register };
}
