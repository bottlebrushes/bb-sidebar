// Whether a shipped card's thread still has work an archive would cut short.
//
// Archiving a thread stops its runtime and, for a personal or boxes.dev
// workspace, destroys what is on it, so the board archives a shipped card's
// thread only when none of these is left:
// - a turn in progress, or no turn yet since the shipped notice was sent (the
//   thread gets a turn to commit, push or save before it goes);
// - a queued or scheduled message, the shipped notice included (the board's
//   other notices are not work for the thread);
// - a running terminal the thread owns;
// - an active bb-watch subscription in the Traxy pr-watch database, when the
//   board's `prWatchDbPath` setting names it;
// - an enabled automation that targets the thread.
// A source that cannot be read counts as pending work: the board never
// archives on uncertainty. Callers re-check on thread idle, on a cancelled
// queued message, and on each full sync; no source here starts its own poll.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import Database from "better-sqlite3";
import { z } from "zod";

/** A thread as `bb.sdk.threads.get` returns it; the SDK does not export the type by name. */
export type BoardThread = Awaited<ReturnType<BbPluginApi["sdk"]["threads"]["get"]>>;
type QueuedMessage = Awaited<ReturnType<BbPluginApi["sdk"]["threads"]["queuedMessages"]["list"]>>[number];

/** How every board notice to a thread starts; only these are ever withdrawn. */
const NOTICE_PREFIXES = ["[board] ", "[bb board] "];
const SHIPPED_NOTICE_MARK = ": shipped. You will be archived once you have no pending work";

/** The notice a shipped card's thread gets before the board archives it. */
export const shippedNotice = (identifier: string, column: string) =>
  `[board] ${identifier} is in ${column}${SHIPPED_NOTICE_MARK}: no turn running, no queued or scheduled message, no running terminal, no automation that targets you and no active bb-watch subscription. A personal or boxes.dev workspace cannot be restored after the archive, so commit, push or save anything you need now.`;

const noticeText = (message: QueuedMessage) => {
  const first = message.content[0];
  return first?.type === "text" ? first.text : "";
};

/** One of this plugin's own board notices, as opposed to work for the thread. */
export function isBoardNotice(pluginId: string, message: QueuedMessage) {
  if (message.originPluginId !== pluginId) return false;
  const text = noticeText(message);
  return NOTICE_PREFIXES.some((prefix) => text.startsWith(prefix));
}

const isThreadWorking = (thread: BoardThread) =>
  thread.status === "active" ||
  thread.status === "pending" ||
  thread.status === "starting" ||
  thread.status === "stopping" ||
  ("hasPendingInteraction" in thread && thread.hasPendingInteraction) ||
  !["idle", "error"].includes(thread.runtime.displayStatus);

// The automations plugin publishes no RPC to read automations; its CLI
// command is the supported read (`bb automation list --target-thread`).
const automationListSchema = z.array(z.object({ id: z.string(), enabled: z.boolean() }));
const AUTOMATION_CLI_TIMEOUT_MS = 30_000;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

export function createPendingWork(bb: BbPluginApi, prWatchDbPath: () => Promise<string | null>) {
  /** Whether a top-level turn of the thread started at or after `since`. */
  async function turnSince(threadId: string, since: number) {
    const rows = await bb.sdk.threads.events.list({ threadId, types: ["turn/started"], order: "desc", limit: "50" });
    const turn = rows.find((row) => row.type === "turn/started" && row.data.parentToolCallId === undefined);
    return turn !== undefined && turn.createdAt >= since;
  }

  async function queuedWork(threadId: string): Promise<string | null> {
    const rows = await bb.sdk.threads.queuedMessages.list({ threadId });
    const count = rows.filter(
      (row) => !isBoardNotice(bb.pluginId, row) || noticeText(row).includes(SHIPPED_NOTICE_MARK),
    ).length;
    return count > 0 ? plural(count, "queued or scheduled message") : null;
  }

  async function runningTerminals(threadId: string): Promise<string | null> {
    const { sessions } = await bb.sdk.terminals.list({ scope: { kind: "thread", threadId } });
    const count = sessions.filter(
      (session) => session.threadId === threadId && (session.status === "running" || session.status === "starting"),
    ).length;
    return count > 0 ? plural(count, "running terminal") : null;
  }

  /** The skipped pr-watch database last logged, so a skip is logged once until it changes. */
  let loggedSkip: string | null = null;
  function skipPrWatch(key: string, message: string) {
    if (loggedSkip === key) return null;
    loggedSkip = key;
    bb.log.info(message);
    return null;
  }

  async function prWatchSubscription(threadId: string): Promise<string | null> {
    const path = await prWatchDbPath();
    if (!path) return skipPrWatch("", "prWatchDbPath is not set; shipped archives do not check bb-watch subscriptions");
    if (!existsSync(path))
      return skipPrWatch(
        path,
        `pr-watch database ${path} does not exist; shipped archives skip bb-watch subscriptions`,
      );
    loggedSkip = null;
    const db = new Database(path, { readonly: true, fileMustExist: true });
    try {
      const row = db.prepare("SELECT url FROM subs WHERE status = 'active' AND thread_id = ? LIMIT 1").get(threadId) as
        | { url: string | null }
        | undefined;
      return row ? `an active bb-watch subscription${row.url ? ` (${row.url})` : ""}` : null;
    } finally {
      db.close();
    }
  }

  async function automations(threadId: string): Promise<string | null> {
    const cli = (await bb.sdk.system.experimental_cliCommand()).installedPath ?? "bb";
    const stdout = await new Promise<string>((resolve, reject) => {
      execFile(
        cli,
        ["automation", "list", "--target-thread", threadId, "--json"],
        {
          env: { ...process.env, BB_SERVER_URL: bb.server.loopbackBaseUrl },
          timeout: AUTOMATION_CLI_TIMEOUT_MS,
          maxBuffer: 16 * 1024 * 1024,
        },
        (error, out) => (error ? reject(error) : resolve(out)),
      );
    });
    const enabled = automationListSchema.parse(JSON.parse(stdout)).filter((automation) => automation.enabled);
    return enabled.length > 0
      ? `${plural(enabled.length, "automation")} (${enabled.map((a) => a.id).join(", ")})`
      : null;
  }

  const sources: Array<[string, (threadId: string) => Promise<string | null>]> = [
    ["queued messages", queuedWork],
    ["terminals", runningTerminals],
    ["bb-watch subscriptions", prWatchSubscription],
    ["automations", automations],
  ];

  /**
   * Why `thread` must not be archived yet, or null when it has no pending
   * work. `noticeSentAt` is when the shipped notice was sent (null: not yet).
   * Sources are read in order and the first pending one answers.
   */
  async function pendingWork(thread: BoardThread, noticeSentAt: number | null): Promise<string | null> {
    if (isThreadWorking(thread)) return "a turn in progress";
    if (noticeSentAt === null) return "the shipped notice, not sent yet";
    const noticeTurn = async (threadId: string) =>
      (await turnSince(threadId, noticeSentAt)) ? null : "a turn on the shipped notice";
    for (const [source, read] of [["turns", noticeTurn] as const, ...sources]) {
      try {
        const reason = await read(thread.id);
        if (reason) return reason;
      } catch (error) {
        bb.log.warn(`reading ${source} of ${thread.id} failed, so its shipped archive waits: ${errorText(error)}`);
        return `unreadable ${source}`;
      }
    }
    return null;
  }

  return { pendingWork };
}
