import { join } from "node:path";
import { createFakePluginHost, makeThreadResponse } from "@get-bb/plugin-sdk/testing";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it, vi } from "vitest";
import plugin from "../../server";
import type { BoardCard, BoardSnapshot } from "../contract";
import { fakeBbCli } from "./test-fake-bb-cli";

const STATES = [
  { id: "s_todo", name: "Todo", type: "unstarted", color: "#aaa", position: 1 },
  { id: "s_progress", name: "In Progress", type: "started", color: "#ff0", position: 2 },
  { id: "s_qa", name: "QA", type: "started", color: "#f90", position: 3 },
  { id: "s_done", name: "Done", type: "completed", color: "#00f", position: 4 },
];

const THREAD = "thr_card";

interface QueuedRow {
  id: string;
  threadId: string;
  originPluginId: string | null;
  content: ReadonlyArray<{ type: string; text?: string }>;
  scheduled?: boolean;
}

type TerminalStatus = "starting" | "running" | "disconnected" | "exited";

/**
 * One linked project, one card linked to THREAD, and a bb queue that holds
 * messages sent while the thread works, as bb does; a message to an idle
 * thread starts a turn (`turns` logs when each turn started). The thread's
 * terminals, its automations (a fake `bb` CLI) and a pr-watch database
 * (`prWatchDb`; `prWatch` sets the setting, with or without the file) start empty.
 */
async function load(options: { prWatch?: "file" | "missing" } = {}) {
  /** `state`: the issue's state in Linear now; `syncState`: what an issues() page reports, when `listed`. */
  const linear = { state: "s_todo", syncState: "s_todo", listed: false };
  const thread = { status: "active" as "active" | "idle", archivedAt: null as number | null };
  const queue: QueuedRow[] = [];
  const turns: number[] = [];
  const archive = vi.fn(async () => ({ ok: true }));
  const cli = fakeBbCli();
  const prWatchDb = join(cli.dir, "state.db");
  if (options.prWatch === "file") {
    const db = new Database(prWatchDb);
    db.exec("CREATE TABLE subs (repo TEXT, number INTEGER, thread_id TEXT, status TEXT, url TEXT)");
    db.close();
  }
  const terminals = { status: [] as TerminalStatus[], fail: false };
  const issueNode = () => ({
    id: "iss_1",
    identifier: "TRA-1",
    title: "Ship it",
    description: null,
    url: "https://linear.app/i/TRA-1",
    priority: 0,
    sortOrder: 1,
    updatedAt: new Date().toISOString(),
    state: { id: linear.syncState },
    parent: null,
    project: null,
    assignee: null,
    relations: { nodes: [] },
    inverseRelations: { nodes: [] },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: { body: string }) => {
      const { query, variables } = JSON.parse(init.body) as { query: string; variables: Record<string, unknown> };
      const input = variables.input as { stateId?: string } | undefined;
      let data: unknown = {};
      if (query.includes("team(id:"))
        data = { team: { id: "t", key: "TRA", name: "traxy", states: { nodes: STATES } } };
      else if (query.includes("issues("))
        data = {
          issues: { nodes: linear.listed ? [issueNode()] : [], pageInfo: { hasNextPage: false, endCursor: null } },
        };
      else if (query.includes("viewer")) data = { viewer: { id: "user_me", name: "Daniel" } };
      else if (query.includes("issueCreate"))
        data = {
          issueCreate: {
            success: true,
            issue: { id: "iss_1", identifier: "TRA-1", url: "https://linear.app/i/TRA-1", sortOrder: 1 },
          },
        };
      else if (query.includes("children(")) data = { issue: { children: { nodes: [] } } };
      else if (query.includes("issue(id: $id) { state")) data = { issue: { state: { id: linear.state } } };
      else if (query.includes("issueUpdate")) {
        if (input?.stateId) linear.state = linear.syncState = input.stateId;
        data = { issueUpdate: { success: true } };
      }
      return new Response(JSON.stringify({ data }), { status: 200 });
    }),
  );
  const { bb, harness } = createFakePluginHost({
    pluginId: "bb-sidebar",
    settings: { linearApiKey: "lin_test", ...(options.prWatch ? { prWatchDbPath: prWatchDb } : {}) },
    sdk: {
      projects: {
        list: async () => [
          {
            id: "p",
            name: "App",
            kind: "standard" as const,
            gitRemoteUrl: null,
            createdAt: 1,
            updatedAt: 1,
            sources: [],
          },
        ],
      },
      threads: {
        list: async () => [makeThreadResponse({ id: THREAD, projectId: "p" })],
        get: async ({ threadId }: { threadId: string }) =>
          makeThreadResponse({ id: threadId, projectId: "p", status: thread.status, archivedAt: thread.archivedAt }),
        send: async ({ threadId, input }: { threadId: string; input: QueuedRow["content"] }) => {
          if (thread.status === "idle") {
            thread.status = "active";
            turns.push(Date.now());
            return { ok: true, delivery: "sent" };
          }
          const row = { id: `qmsg_${queue.length + 1}`, threadId, originPluginId: "bb-sidebar", content: input };
          queue.push(row);
          return { ok: true, delivery: "queued", queuedMessage: row };
        },
        archive,
        queuedMessages: {
          list: async ({ threadId }: { threadId: string }) => queue.filter((row) => row.threadId === threadId),
          delete: async ({ queuedMessageId }: { queuedMessageId: string }) => {
            queue.splice(
              queue.findIndex((row) => row.id === queuedMessageId),
              1,
            );
            return { ok: true };
          },
        },
        events: {
          list: async ({ threadId }: { threadId: string }) =>
            turns
              .map((createdAt, index) => ({
                id: `evt_${index}`,
                scope: "thread",
                threadId,
                seq: index,
                createdAt,
                type: "turn/started",
                data: { threadId, providerThreadId: "prov" },
              }))
              .reverse() as never,
        },
      },
      terminals: {
        list: async () => {
          if (terminals.fail) throw new Error("host unreachable");
          return {
            sessions: terminals.status.map((status, index) => ({
              closeReason: status === "exited" ? ("process-exit" as const) : null,
              cols: 80,
              createdAt: 1,
              environmentId: null,
              exitCode: status === "exited" ? 0 : null,
              hostId: "host",
              id: `term_${index}`,
              initialCwd: "/",
              lastUserInputAt: null,
              rows: 24,
              status,
              threadId: THREAD,
              title: "dev server",
              updatedAt: 1,
            })),
          };
        },
      },
      system: { experimental_cliCommand: cli.stub },
    },
  });
  await plugin(bb);
  await harness.behavior.callRpc("setProjectLinear", {
    projectId: "p",
    linear: { teamId: "t", linearProjectId: null, assignee: "anyone" },
  });
  const board = async () => (await harness.behavior.callRpc("getBoard", {})) as BoardSnapshot;
  const columns = (await board()).columns;
  const column = (name: string) => columns.find((candidate) => candidate.name === name)!.id;
  const card = (await harness.behavior.callRpc("createCard", {
    projectId: "p",
    title: "Ship it",
    columnId: column("Todo"),
    threadId: THREAD,
  })) as BoardCard;
  const move = (name: string) => harness.behavior.callRpc("moveCard", { cardId: card.id, columnId: column(name) });
  const queued = () => queue.filter((row) => row.threadId === THREAD).map((row) => row.content[0]?.text);
  const idle = async () => {
    thread.status = "idle";
    await harness.behavior.emitThreadEvent("thread.idle", {
      thread: makeThreadResponse({ id: THREAD, projectId: "p", status: "idle" }),
      lastAssistantText: null,
    });
  };
  /** The queue dispatches into one new turn, which ends. */
  const runQueue = async () => {
    // Scheduled rows wait for their time and stay queued.
    queue.splice(0, queue.length, ...queue.filter((row) => row.scheduled));
    turns.push(Date.now());
    await idle();
  };
  const dispose = async () => {
    await harness.lifecycle.dispose();
    cli.dispose();
  };
  return {
    harness,
    board,
    card,
    column,
    move,
    queue,
    queued,
    idle,
    runQueue,
    linear,
    thread,
    archive,
    terminals,
    cli,
    prWatchDb,
    dispose,
  };
}

const disposers: Array<() => Promise<void>> = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  while (disposers.length) await disposers.pop()!();
});
async function setup(options: { prWatch?: "file" | "missing" } = {}) {
  const loaded = await load(options);
  disposers.push(loaded.dispose);
  return loaded;
}

describe("board notices to a card's thread", () => {
  it("withdraws queued notices when the thread is archived, so an unarchive does not replay a stale Done", async () => {
    const { harness, move, queue, queued, thread } = await setup();
    await move("QA");
    await move("Done");
    // The newer move replaced the queued "Todo to QA" notice.
    expect(queued()).toEqual([
      expect.stringContaining("moved from QA to Done"),
      expect.stringContaining("is in Done: shipped"),
    ]);
    queue.push({
      id: "qmsg_user",
      threadId: THREAD,
      originPluginId: null,
      content: [{ type: "text", text: "Also check the mobile layout" }],
    });
    thread.archivedAt = 1;
    await harness.behavior.emitThreadEvent("thread.archived", {
      thread: makeThreadResponse({ id: THREAD, projectId: "p", archivedAt: 1 }),
    });
    await vi.waitFor(() => expect(queued()).toEqual(["Also check the mobile layout"]));
  });

  it("drops queued Done notices when the thread moves its card back before reading them", async () => {
    const { harness, board, card, column, move, queued, idle, archive } = await setup();
    await move("Done");
    expect(queued()).toHaveLength(2);
    await harness.behavior.callAgentTool(
      "board_update_card",
      { column: "In Progress" },
      { threadId: THREAD, projectId: "p" },
    );
    expect(queued()).toEqual([]);
    await idle();
    expect((await board()).cards.find((candidate) => candidate.id === card.id)!.columnId).toBe(column("In Progress"));
    expect(archive).not.toHaveBeenCalled();
  });

  it("re-reads Linear before archiving and keeps the thread while the issue is not shipped there", async () => {
    const { move, queued, idle, linear, archive, thread } = await setup();
    await move("Done");
    // Someone reopens the issue in Linear before the board's next sync.
    linear.state = "s_progress";
    await idle();
    await vi.waitFor(() => expect(queued()).toEqual([]));
    expect(archive).not.toHaveBeenCalled();
    linear.state = "s_done";
    await idle();
    // The shipped notice, sent again, starts a turn; the archive waits for it to end.
    await vi.waitFor(() => expect(thread.status).toBe("active"));
    expect(archive).not.toHaveBeenCalled();
    await idle();
    await vi.waitFor(() => expect(archive).toHaveBeenCalledWith({ threadId: THREAD }));
  });

  it("does not announce a synced move into Done that Linear has already left", async () => {
    const { harness, board, card, column, queued, idle, linear, archive } = await setup();
    // The sync reads the issue in Done; by the time it reports the move, Linear has it In Progress.
    linear.listed = true;
    linear.syncState = "s_done";
    linear.state = "s_progress";
    await harness.behavior.callRpc("syncNow", {});
    expect((await board()).cards.find((candidate) => candidate.id === card.id)!.columnId).toBe(column("Done"));
    expect(queued()).toEqual([]);
    await idle();
    expect(archive).not.toHaveBeenCalled();
  });
});

describe("archiving a shipped card's thread waits for its pending work", () => {
  type Loaded = Awaited<ReturnType<typeof setup>>;
  /** Move the card to Done and let the thread take its turn on the notices; settle with a full sync. */
  async function shipAndRunNotice(loaded: Loaded) {
    await loaded.move("Done");
    loaded.linear.listed = true;
    await loaded.runQueue();
    await loaded.harness.behavior.callRpc("syncNow", {});
  }

  it("tells the thread what it waits for, and archives only after a turn on that notice", async () => {
    const loaded = await setup();
    await loaded.move("Done");
    expect(loaded.queued()).toContain(
      "[board] TRA-1 is in Done: shipped. You will be archived once you have no pending work: no turn running, no queued or scheduled message, no running terminal, no automation that targets you and no active bb-watch subscription. A personal or boxes.dev workspace cannot be restored after the archive, so commit, push or save anything you need now.",
    );
    // Idle with the notice still queued (a paused queue): no turn on it yet.
    loaded.linear.listed = true;
    await loaded.idle();
    await loaded.harness.behavior.callRpc("syncNow", {});
    expect(loaded.archive).not.toHaveBeenCalled();
    await loaded.runQueue();
    await vi.waitFor(() => expect(loaded.archive).toHaveBeenCalledWith({ threadId: THREAD }));
  });

  const prWatchRow = (loaded: Loaded, status: string) => {
    const db = new Database(loaded.prWatchDb);
    db.prepare("DELETE FROM subs").run();
    db.prepare("INSERT INTO subs (repo, number, thread_id, status, url) VALUES (?, ?, ?, ?, ?)").run(
      "bottlebrushes/app",
      7,
      THREAD,
      status,
      "https://github.com/bottlebrushes/app/pull/7",
    );
    db.close();
  };
  it.each<{
    source: string;
    prWatch?: "file";
    block(loaded: Loaded): void;
    clear(loaded: Loaded): Promise<unknown>;
  }>([
    {
      source: "a scheduled message (re-checked when it is cancelled)",
      block: ({ queue }) =>
        queue.push({
          id: "qmsg_later",
          threadId: THREAD,
          originPluginId: null,
          content: [{ type: "text", text: "Check the deploy tomorrow" }],
          scheduled: true,
        }),
      clear: async ({ queue, harness }) => {
        queue.splice(0, queue.length);
        await harness.behavior.emitThreadEvent("message.cancelled", {
          entry: { id: "qmsg_later", threadId: THREAD } as never,
        });
      },
    },
    {
      source: "a running terminal (re-checked by the full sync)",
      block: ({ terminals }) => {
        terminals.status = ["exited", "running"];
      },
      clear: async ({ terminals, harness }) => {
        terminals.status = ["exited", "exited"];
        await harness.behavior.callRpc("syncNow", {});
      },
    },
    {
      source: "an unreadable terminal list",
      block: ({ terminals }) => {
        terminals.fail = true;
      },
      clear: async ({ terminals, idle }) => {
        terminals.fail = false;
        await idle();
      },
    },
    {
      source: "an enabled automation that targets the thread",
      block: ({ cli }) => cli.automations([{ id: "auto_1", enabled: true }]),
      clear: async ({ cli, idle }) => {
        expect(cli.lastCall()).toBe(`http://127.0.0.1:38886 automation list --target-thread ${THREAD} --json`);
        cli.automations([{ id: "auto_1", enabled: false }]);
        await idle();
      },
    },
    {
      source: "a failing automation read",
      block: ({ cli }) => cli.automations("fail"),
      clear: async ({ cli, idle }) => {
        cli.automations([]);
        await idle();
      },
    },
    {
      source: "an active bb-watch subscription",
      prWatch: "file",
      block: (loaded) => prWatchRow(loaded, "active"),
      clear: async (loaded) => {
        prWatchRow(loaded, "done");
        await loaded.idle();
      },
    },
  ])("$source", async ({ prWatch, block, clear }) => {
    const loaded = await setup({ prWatch });
    block(loaded);
    await shipAndRunNotice(loaded);
    expect(loaded.archive).not.toHaveBeenCalled();
    await clear(loaded);
    await vi.waitFor(() => expect(loaded.archive).toHaveBeenCalledWith({ threadId: THREAD }));
  });

  it("skips the bb-watch check when the pr-watch database is missing", async () => {
    const loaded = await setup({ prWatch: "missing" });
    await shipAndRunNotice(loaded);
    await vi.waitFor(() => expect(loaded.archive).toHaveBeenCalledWith({ threadId: THREAD }));
  });
});
