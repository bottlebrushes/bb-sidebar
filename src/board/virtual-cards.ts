// Cards the board draws for threads that have no stored card yet.
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import type { BoardCard, BoardColumn, BoardSnapshot } from "./contract";
import { threadDisplayTitle } from "../inbox";

/** UI id of a thread that has no stored card yet. */
export const VIRTUAL_PREFIX = "thread:";

/** Days a settled thread stays on the board, like a finished Linear issue. */
const SETTLED_THREAD_DAYS = 14;

/**
 * Cards for threads that have none. An open thread sits in the project's
 * first "started" column; a settled one in its last "completed" column (a
 * Linear team's Done, after states like Staging) until it has been quiet for
 * SETTLED_THREAD_DAYS.
 */
export function virtualCards(
  snapshot: BoardSnapshot,
  threads: readonly PluginSidebarThread[],
  isSettled: (thread: PluginSidebarThread) => boolean,
  now: number,
): BoardCard[] {
  const carded = new Set(snapshot.cards.flatMap((card) => (card.threadId ? [card.threadId] : [])));
  const columnsByProject = new Map<string, BoardColumn[]>();
  for (const column of snapshot.columns) {
    const list = columnsByProject.get(column.projectId) ?? [];
    list.push(column);
    columnsByProject.set(column.projectId, list);
  }
  const cards: BoardCard[] = [];
  for (const thread of threads) {
    if (thread.isArchived || thread.parentThreadId || carded.has(thread.id)) continue;
    const settled = isSettled(thread);
    if (settled && now - thread.updatedAt > SETTLED_THREAD_DAYS * 86_400_000) continue;
    const columns = [...(columnsByProject.get(thread.projectId) ?? [])].sort((a, b) => a.position - b.position);
    const column =
      (settled
        ? [...columns].reverse().find((candidate) => candidate.category === "completed")
        : columns.find((candidate) => candidate.category === "started")) ?? columns[0];
    if (!column) continue;
    cards.push({
      id: `${VIRTUAL_PREFIX}${thread.id}`,
      projectId: thread.projectId,
      columnId: column.id,
      title: threadDisplayTitle(thread),
      description: "",
      // After every stored card, newest thread first.
      position: Number.MAX_SAFE_INTEGER - thread.createdAt / 1000,
      threadId: thread.id,
      parentCardId: null,
      priority: 0,
      linear: null,
      linearProject: null,
      assignee: null,
      createdAt: thread.createdAt,
      updatedAt: thread.updatedAt,
    });
  }
  return cards;
}
