// A thread's board link as the user or the board last set it, kept apart from
// `board_cards.thread_id` so it outlives the card's link: an archived thread
// frees its card, and unarchiving it links the same card again. A NULL issue
// means the user unlinked the thread; branch and first-message detection then
// leave it alone. `project_id` is the thread's bb project, so the header chip
// knows which projects work from Linear.
import type Database from "better-sqlite3";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";

interface ThreadLinkRow {
  thread_id: string;
  project_id: string;
  linear_identifier: string | null;
}

/** What the retired Linear Card plugin kept per thread, imported once. */
const linearCardMetadataSchema = z.object({
  identifier: z.string().optional().catch(undefined),
  unlinked: z.boolean().optional().catch(undefined),
});

const IMPORTED_KEY = "imported-linear-card-links";
/** experimental_listPluginMetadata takes at most this many thread ids. */
const METADATA_BATCH = 200;

export interface ThreadLinks {
  /** The thread's remembered link: an issue, null when unlinked, undefined when never set. */
  remembered(threadId: string): string | null | undefined;
  /** Remember the issue a thread was linked to; projectId saves a lookup when the caller has it. */
  remember(threadId: string, identifier: string | null, projectId?: string): Promise<void>;
  /** Whether any thread in this bb project has worked on a Linear issue. */
  worksFromLinear(projectId: string): boolean;
  /**
   * Linear Card's per-thread links (before it merged into the board) become
   * board links: the issue it showed, or its "unlinked" choice. Called per
   * page of the first full pass over open threads, before they are reconciled.
   */
  importLinearCardLinks(threads: ReadonlyArray<{ id: string; projectId: string }>): Promise<void>;
  /** The full pass imported every open thread; later passes skip the import. */
  finishLinearCardImport(): Promise<void>;
}

export function createThreadLinks(bb: BbPluginApi, db: Database.Database): ThreadLinks {
  const get = db.prepare<[string], ThreadLinkRow>("SELECT * FROM board_thread_links WHERE thread_id = ?");
  const upsert = db.prepare<[string, string, string | null]>(
    `INSERT INTO board_thread_links (thread_id, project_id, linear_identifier) VALUES (?, ?, ?)
     ON CONFLICT (thread_id) DO UPDATE SET project_id = excluded.project_id, linear_identifier = excluded.linear_identifier`,
  );
  const insertMissing = db.prepare<[string, string, string | null]>(
    "INSERT OR IGNORE INTO board_thread_links (thread_id, project_id, linear_identifier) VALUES (?, ?, ?)",
  );
  const worksFromLinear = db.prepare<[string]>(
    "SELECT 1 FROM board_thread_links WHERE project_id = ? AND linear_identifier IS NOT NULL LIMIT 1",
  );

  async function projectOf(threadId: string): Promise<string> {
    return get.get(threadId)?.project_id ?? (await bb.sdk.threads.get({ threadId })).projectId;
  }

  let imported: boolean | null = null;
  async function importLinearCardLinks(page: ReadonlyArray<{ id: string; projectId: string }>) {
    imported ??= (await bb.storage.kv.get(IMPORTED_KEY)) === true;
    if (imported) return;
    const projectByThread = new Map(page.map((thread) => [thread.id, thread.projectId]));
    for (let start = 0; start < page.length; start += METADATA_BATCH) {
      const { threads } = await bb.sdk.threads.experimental_listPluginMetadata({
        pluginId: "linear-card",
        threadIds: page.slice(start, start + METADATA_BATCH).map((thread) => thread.id),
      });
      for (const { threadId, metadata } of threads) {
        const parsed = linearCardMetadataSchema.safeParse(metadata);
        const projectId = projectByThread.get(threadId);
        if (!parsed.success || !projectId) continue;
        if (parsed.data.unlinked) insertMissing.run(threadId, projectId, null);
        else if (parsed.data.identifier) insertMissing.run(threadId, projectId, parsed.data.identifier.toUpperCase());
      }
    }
  }

  return {
    remembered(threadId) {
      const row = get.get(threadId);
      return row ? row.linear_identifier : undefined;
    },
    async remember(threadId, identifier, projectId) {
      upsert.run(threadId, projectId ?? (await projectOf(threadId)), identifier);
    },
    worksFromLinear(projectId) {
      return worksFromLinear.get(projectId) !== undefined;
    },
    importLinearCardLinks,
    async finishLinearCardImport() {
      if (imported) return;
      await bb.storage.kv.set(IMPORTED_KEY, true);
      imported = true;
    },
  };
}
