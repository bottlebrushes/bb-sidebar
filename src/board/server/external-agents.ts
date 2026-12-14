// Agents that work Linear cards outside bb threads (e.g. auto-daniel, from
// Slack on its own sandboxes). Such a card has no thread, so without this it
// reads "Needs agent". The agent's plugin reports its status here through
// `board.v1.externalAgent`, keyed by the card's Linear identifier, and the
// board draws a robot with that status in place of a thread's glyphs.
import type Database from "better-sqlite3";
import { experimental_PluginRpcRefusal, type ExperimentalPluginRpcHandlerContext } from "@get-bb/plugin-sdk";
import type { ExternalAgent } from "../contract";

export interface ExternalAgents {
  /** Store or (with a null status) clear what an outside agent is doing on a card. Plugins only. */
  externalAgent(
    input: { identifier: string; agent: string; status: ExternalAgent["status"] | null; url?: string },
    context: ExperimentalPluginRpcHandlerContext,
  ): Record<string, never>;
  /** Every card an outside agent reports on, for the board snapshot. */
  list(): ExternalAgent[];
}

export function createExternalAgents(db: Database.Database, publish: () => void): ExternalAgents {
  return {
    externalAgent(input, context) {
      if (context.experimental_caller.kind !== "plugin") {
        throw new experimental_PluginRpcRefusal({
          code: "forbidden",
          message: "board.v1.externalAgent is for plugins only",
        });
      }
      const identifier = input.identifier.toUpperCase();
      if (input.status === null) {
        db.prepare("DELETE FROM board_external_agents WHERE identifier = ?").run(identifier);
      } else {
        db.prepare(
          `INSERT INTO board_external_agents (identifier, agent, status, url) VALUES (?, ?, ?, ?)
           ON CONFLICT (identifier) DO UPDATE SET agent = excluded.agent, status = excluded.status, url = excluded.url`,
        ).run(identifier, input.agent, input.status, input.url ?? null);
      }
      publish();
      return {};
    },
    list() {
      return db
        .prepare("SELECT identifier, agent, status, url FROM board_external_agents ORDER BY identifier")
        .all() as ExternalAgent[];
    },
  };
}
