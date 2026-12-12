// A card linked to a thread and that thread carry one title. A Linear card's
// title wins when the link is made; afterwards a rename on either side (the
// thread in bb, the card on the board or in Linear) is copied to the other.
// The title both last agreed on, kept per link, tells the side that changed
// from the side that did not.
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { type LinearClient, updateIssue } from "./linear";
import type { BoardStore, CardRow } from "./store";

type TitleSync =
  /** Already one title. */
  | { kind: "none" }
  /** Both sides read `title`; remember it as agreed. */
  | { kind: "agreed"; title: string }
  /** Rename the thread to `title`. */
  | { kind: "thread"; title: string }
  /** Rename the card (and its Linear issue) to `title`. */
  | { kind: "card"; title: string };

/**
 * What to do so a linked card and its thread read the same. `agreed` is null
 * for a new link; `threadTitle` is null while bb has not named the thread.
 * `cardRenamed`: the card's title was just set on purpose, so it wins over a
 * thread rename not yet copied.
 */
function titleSync(
  card: Pick<CardRow, "title" | "linear_issue_id">,
  agreed: string | null,
  threadTitle: string | null,
  cardRenamed: boolean,
): TitleSync {
  const thread = threadTitle?.trim() || null;
  if (thread === card.title) return agreed === card.title ? { kind: "none" } : { kind: "agreed", title: card.title };
  // A Linear card names its thread from the start. A local thread card was
  // made from its thread, so it waits for the thread's name and takes it.
  if (thread === null) return card.linear_issue_id ? { kind: "thread", title: card.title } : { kind: "none" };
  if (cardRenamed) return { kind: "thread", title: card.title };
  if (agreed === null)
    return card.linear_issue_id ? { kind: "thread", title: card.title } : { kind: "card", title: thread };
  // The thread was renamed (it wins when both were), else the card was.
  return thread !== agreed ? { kind: "card", title: thread } : { kind: "thread", title: card.title };
}

export function createTitleSync(bb: BbPluginApi, store: BoardStore, linear: LinearClient, publish: () => void) {
  const agreedTitle = store.db.prepare<[string, string], { title: string }>(
    "SELECT title FROM board_thread_titles WHERE card_id = ? AND thread_id = ?",
  );
  const agree = store.db.prepare<[string, string, string]>(
    `INSERT INTO board_thread_titles (card_id, thread_id, title) VALUES (?, ?, ?)
     ON CONFLICT(card_id) DO UPDATE SET thread_id = excluded.thread_id, title = excluded.title`,
  );

  /**
   * Make a linked card and its thread read the same title, renaming the
   * thread, or the card and its Linear issue. Returns whether the card changed.
   */
  async function syncCard(card: CardRow, threadTitle: string | null, cardRenamed = false): Promise<boolean> {
    const threadId = card.thread_id;
    if (!threadId) return false;
    const agreed = agreedTitle.get(card.id, threadId)?.title ?? null;
    const action = titleSync(card, agreed, threadTitle, cardRenamed);
    if (action.kind === "none") return false;
    if (action.kind === "thread") await bb.sdk.threads.update({ threadId, title: action.title });
    if (action.kind === "card") {
      if (card.linear_issue_id) await updateIssue(linear, card.linear_issue_id, { title: action.title });
      store.updateCard(card.id, { title: action.title });
    }
    agree.run(card.id, threadId, action.title);
    return action.kind === "card";
  }

  /** `syncCard`, reading the card's thread; a failure is logged, never thrown. */
  async function syncLinked(card: CardRow, cardRenamed = false): Promise<boolean> {
    if (!card.thread_id) return false;
    try {
      const thread = await bb.sdk.threads.get({ threadId: card.thread_id });
      if (thread.archivedAt !== null || thread.deletedAt !== null) return false;
      return await syncCard(card, thread.title, cardRenamed);
    } catch (error) {
      bb.log.warn(`title sync for ${card.id} failed: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }

  /** Sync every linked card whose thread is open. */
  async function syncAll() {
    const cards = store.db.prepare("SELECT * FROM board_cards WHERE thread_id IS NOT NULL").all() as CardRow[];
    if (!cards.length) return;
    const titles = new Map<string, string | null>();
    for (let offset = 0; ; offset += 500) {
      const page = await bb.sdk.threads.list({ archived: false, includeHidden: true, limit: 500, offset });
      for (const thread of page) titles.set(thread.id, thread.title);
      if (page.length < 500) break;
    }
    let changed = false;
    for (const card of cards) {
      if (!titles.has(card.thread_id!)) continue;
      try {
        if (await syncCard(card, titles.get(card.thread_id!) ?? null)) changed = true;
      } catch (error) {
        bb.log.warn(`title sync for ${card.id} failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (changed) publish();
  }

  return { syncCard, syncLinked, syncAll };
}
