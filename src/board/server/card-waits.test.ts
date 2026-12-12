import { createFakePluginHost, makeThreadResponse } from "@get-bb/plugin-sdk/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import plugin from "../../server";
import type { BoardCard, BoardSnapshot } from "../contract";

const THREAD = "thr_card";

/** A local board with agent instructions on, one card in In Progress linked to THREAD, and bb's queue for it. */
async function load() {
  let clock = 1_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => (clock += 1_000));
  const thread = { status: "idle" as "active" | "idle" | "error", hasPendingInteraction: false };
  const queue: Array<{ threadId: string; state: string; sendAt: number | null }> = [];
  const sent: string[] = [];
  const children: Array<ReturnType<typeof makeThreadResponse>> = [];
  const { bb, harness } = createFakePluginHost({
    pluginId: "bb-sidebar",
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
        list: async (args?: { parentThreadId?: string }) =>
          args?.parentThreadId ? children : [makeThreadResponse({ id: THREAD, projectId: "p" })],
        get: async ({ threadId }: { threadId: string }) => ({
          ...makeThreadResponse({ id: threadId, projectId: "p", status: thread.status }),
          hasPendingInteraction: thread.hasPendingInteraction,
        }),
        send: async ({ input }: { input: ReadonlyArray<{ type: string; text?: string }> }) => {
          sent.push(input[0]?.text ?? "");
          return { ok: true, delivery: "sent" };
        },
        queuedMessages: {
          list: async ({ threadId }: { threadId: string }) => queue.filter((row) => row.threadId === threadId),
        },
      },
    },
  });
  await plugin(bb);
  await harness.behavior.callRpc("setAgentInstructions", { projectId: "p", enabled: true, text: null });
  const board = async () => (await harness.behavior.callRpc("getBoard", {})) as BoardSnapshot;
  const column = (await board()).columns.find((candidate) => candidate.name === "In Progress")!;
  const card = (await harness.behavior.callRpc("createCard", {
    projectId: "p",
    title: "Ship it",
    columnId: column.id,
    threadId: THREAD,
  })) as BoardCard;
  const turnStarts = () =>
    harness.behavior.emitThreadEvent("thread.active", { thread: makeThreadResponse({ id: THREAD, projectId: "p" }) });
  const turnEnds = async () => {
    await harness.behavior.emitThreadEvent("thread.idle", {
      thread: makeThreadResponse({ id: THREAD, projectId: "p", status: "idle" }),
      lastAssistantText: null,
    });
  };
  const wait = async () => (await board()).waits.find((entry) => entry.threadId === THREAD) ?? null;
  const declare = (on: "user" | "event", reason: string) =>
    harness.behavior.callAgentTool("board_set_waiting", { on, reason }, { threadId: THREAD, projectId: "p" });
  return { harness, card, thread, queue, sent, children, turnStarts, turnEnds, wait, declare };
}

describe("what a card's idle thread waits on", () => {
  const disposers: Array<() => Promise<void>> = [];
  afterEach(async () => {
    vi.restoreAllMocks();
    while (disposers.length) await disposers.pop()!();
  });
  async function setup() {
    const loaded = await load();
    disposers.push(() => loaded.harness.lifecycle.dispose());
    return loaded;
  }

  it("marks a turn that ends with nothing to wake it stalled, and tells the thread once per column", async () => {
    const { turnStarts, turnEnds, wait, sent } = await setup();
    await turnStarts();
    await turnEnds();
    await vi.waitFor(async () => expect((await wait())?.kind).toBe("stalled"));
    expect(sent).toEqual([expect.stringContaining("nothing that will wake it")]);
    expect(sent[0]).toContain('move the card to "Done"');

    // The agent ignores the nudge: it is not woken again for the same column.
    await turnStarts();
    await turnEnds();
    await vi.waitFor(async () => expect((await wait())?.kind).toBe("stalled"));
    expect(sent).toHaveLength(1);
  });

  it("counts a recorded wait only for the turn it was made in", async () => {
    const { turnStarts, turnEnds, wait, declare, sent } = await setup();
    await turnStarts();
    await expect(declare("user", "approve the spec change on #512")).resolves.toContain("waits on the user");
    await turnEnds();
    await vi.waitFor(async () =>
      expect(await wait()).toMatchObject({ kind: "you", reason: "approve the spec change on #512" }),
    );
    expect(sent).toEqual([]);

    // A running thread has no verdict.
    await turnStarts();
    expect(await wait()).toBeNull();
    // The next turn records nothing: last turn's answer no longer holds.
    await turnEnds();
    await vi.waitFor(async () => expect((await wait())?.kind).toBe("stalled"));
  });

  it("waits on a child thread that is still working, since it reports back when it finishes", async () => {
    const { children, turnStarts, turnEnds, wait, sent } = await setup();
    children.push(makeThreadResponse({ id: "thr_child", projectId: "p", status: "active", parentThreadId: THREAD }));
    await turnStarts();
    await turnEnds();
    await vi.waitFor(async () =>
      expect(await wait()).toMatchObject({ kind: "event", reason: "1 child thread working" }),
    );
    expect(sent).toEqual([]);
  });

  it("holds an outside service's watch across turns until the service replaces it, timing the wait", async () => {
    const { harness, turnStarts, turnEnds, wait, sent } = await setup();
    const watches = (entries: unknown[]) =>
      harness.behavior.runCli(["board", "watches", "pr-watch", JSON.stringify(entries)], {});
    await watches([{ threadId: THREAD, reason: "PR traxy#366: CI, review, merge" }]);
    await vi.waitFor(async () =>
      expect(await wait()).toMatchObject({ kind: "event", reason: "PR traxy#366: CI, review, merge" }),
    );
    const since = (await wait())!.waitingSince!;
    // Re-judging while it still waits keeps when the wait began.
    await watches([{ threadId: THREAD, reason: "PR traxy#366: auto-merge on" }]);
    await vi.waitFor(async () => expect((await wait())?.reason).toBe("PR traxy#366: auto-merge on"));
    expect((await wait())?.waitingSince).toBe(since);
    // A turn in between starts a new wait.
    await turnStarts();
    await turnEnds();
    await vi.waitFor(async () => expect((await wait())?.kind).toBe("event"));
    expect((await wait())!.waitingSince!).toBeGreaterThan(since);
    expect(sent).toEqual([]);

    // The PR merged: the watcher drops it, and the thread has nothing left to wake it.
    await watches([]);
    await vi.waitFor(async () => expect(await wait()).toMatchObject({ kind: "stalled", waitingSince: null }));
  });

  it("shows a scheduled wake, an outside event, a pending question and a failed turn", async () => {
    const { turnStarts, turnEnds, wait, declare, queue, thread, sent } = await setup();
    await turnStarts();
    await declare("event", "CI on #366, then auto-merge");
    await turnEnds();
    await vi.waitFor(async () =>
      expect(await wait()).toMatchObject({ kind: "event", reason: "CI on #366, then auto-merge" }),
    );

    await turnStarts();
    queue.push({ threadId: THREAD, state: "scheduled", sendAt: 9_000_000_000 });
    await turnEnds();
    await vi.waitFor(async () => expect(await wait()).toMatchObject({ kind: "scheduled", wakesAt: 9_000_000_000 }));
    queue.length = 0;

    await turnStarts();
    thread.hasPendingInteraction = true;
    await turnEnds();
    await vi.waitFor(async () =>
      expect(await wait()).toMatchObject({ kind: "you", reason: "A question or approval is waiting" }),
    );
    thread.hasPendingInteraction = false;

    await turnStarts();
    thread.status = "error";
    await turnEnds();
    await vi.waitFor(async () => expect(await wait()).toMatchObject({ kind: "you", reason: "Its last turn failed" }));
    expect(sent).toEqual([]);
  });

  it("leaves cards that are not in flight alone", async () => {
    const { harness, card, turnStarts, turnEnds, wait, sent } = await setup();
    const done = ((await harness.behavior.callRpc("getBoard", {})) as BoardSnapshot).columns.find(
      (candidate) => candidate.name === "Done",
    )!;
    await harness.behavior.callRpc("moveCard", { cardId: card.id, columnId: done.id });
    await turnStarts();
    await turnEnds();
    expect(await wait()).toBeNull();
    expect(sent.filter((text) => text.includes("nothing that will wake it"))).toEqual([]);
  });
});
