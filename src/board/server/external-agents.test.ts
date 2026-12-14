import { createFakePluginHost, makeThreadResponse } from "@get-bb/plugin-sdk/testing";
import { afterEach, describe, expect, it } from "vitest";
import plugin from "../../server";
import type { BoardSnapshot } from "../contract";
import { BOARD_CHANNEL } from "../model";

const METHOD = "board.v1.externalAgent";
const FROM_PLUGIN = { experimental_caller: { kind: "plugin", pluginId: "auto-daniel" } } as const;

describe("board.v1.externalAgent", () => {
  const disposers: Array<() => Promise<void>> = [];
  afterEach(async () => {
    while (disposers.length) await disposers.pop()!();
  });

  async function load() {
    // A reload keeps only these options, so everything the board reads is passed here.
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
          list: async () => [],
          get: async ({ threadId }: { threadId: string }) => makeThreadResponse({ id: threadId, projectId: "p" }),
        },
      },
    });
    await plugin(bb);
    disposers.push(() => harness.lifecycle.dispose());
    return harness;
  }
  const agentsOf = async (harness: { behavior: { callRpc(method: string, input: unknown): Promise<unknown> } }) =>
    ((await harness.behavior.callRpc("getBoard", {})) as BoardSnapshot).externalAgents;

  it("stores a plugin's report by Linear identifier, replaces it, clears it with null, and tells the board", async () => {
    const harness = await load();
    const signals = () =>
      harness.inspection.realtimeSignals.filter((signal) => signal.channel === BOARD_CHANNEL).length;
    const before = signals();
    await expect(
      harness.behavior.callRpc(
        METHOD,
        { identifier: "tra-4198", agent: "auto-daniel", status: "working", url: "https://slack.example/p1" },
        FROM_PLUGIN,
      ),
    ).resolves.toEqual({});
    expect(await agentsOf(harness)).toEqual([
      { identifier: "TRA-4198", agent: "auto-daniel", status: "working", url: "https://slack.example/p1" },
    ]);
    expect(signals()).toBe(before + 1);

    await harness.behavior.callRpc(
      METHOD,
      { identifier: "TRA-4198", agent: "auto-daniel", status: "waiting" },
      FROM_PLUGIN,
    );
    expect(await agentsOf(harness)).toEqual([
      { identifier: "TRA-4198", agent: "auto-daniel", status: "waiting", url: null },
    ]);

    await harness.behavior.callRpc(METHOD, { identifier: "TRA-4198", agent: "auto-daniel", status: null }, FROM_PLUGIN);
    expect(await agentsOf(harness)).toEqual([]);
    expect(signals()).toBe(before + 3);
  });

  it("keeps reports across a reload", async () => {
    const harness = await load();
    await harness.behavior.callRpc(
      METHOD,
      { identifier: "TRA-1", agent: "auto-daniel", status: "failed" },
      FROM_PLUGIN,
    );
    const reloaded = (await harness.lifecycle.reload(plugin)).harness;
    disposers.push(() => reloaded.lifecycle.dispose());
    expect(await agentsOf(reloaded)).toEqual([
      { identifier: "TRA-1", agent: "auto-daniel", status: "failed", url: null },
    ]);
  });

  it("refuses callers that are not plugins, and links that are not http(s)", async () => {
    const harness = await load();
    await expect(
      harness.behavior.callRpc(METHOD, { identifier: "TRA-1", agent: "auto-daniel", status: "working" }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      harness.behavior.callRpc(
        METHOD,
        { identifier: "TRA-1", agent: "auto-daniel", status: "working", url: "javascript:alert(1)" },
        FROM_PLUGIN,
      ),
    ).rejects.toThrow();
    expect(await agentsOf(harness)).toEqual([]);
  });
});
