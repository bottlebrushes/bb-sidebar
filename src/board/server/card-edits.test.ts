import Database from "better-sqlite3";
import { describe, expect, it, vi } from "vitest";
import { createCardEdits } from "./card-edits";
import type { LinearClient } from "./linear";
import { BOARD_MIGRATIONS } from "./migrations";
import { BoardStore } from "./store";

function setup(linearAssignee: { id: string; name: string } | null) {
  const db = new Database(":memory:");
  db.exec("CREATE TABLE thread_projects (thread_id TEXT PRIMARY KEY, project_id TEXT NOT NULL)");
  for (const statement of BOARD_MIGRATIONS) db.exec(statement);
  const store = new BoardStore(db, () => 1_000);
  const [column] = store.ensureColumns("p1");
  const request = vi.fn(
    async (_query: string, _variables: Record<string, unknown>, schema: { parse(value: unknown): unknown }) =>
      schema.parse({ issueUpdate: { success: true, issue: { assignee: linearAssignee } } }),
  );
  const publish = vi.fn();
  const edits = createCardEdits(store, { request } as unknown as LinearClient, publish);
  const card = (linear: boolean) =>
    store.insertCard({
      projectId: "p1",
      columnId: column!.id,
      title: "Card",
      assignee: { id: "u_old", name: "Old Owner" },
      linear: linear ? { issueId: "issue_1", identifier: "TRA-1", url: "https://linear.app/x/issue/TRA-1" } : null,
    });
  return { edits, card, request, publish };
}

describe("setAssignee", () => {
  it("sends the pick to Linear and keeps the assignee Linear recorded", async () => {
    const { edits, card, request, publish } = setup({ id: "u_ben", name: "Ben Buaron" });
    const updated = await edits.setAssignee({ cardId: card(true).id, assigneeId: "u_ben" });
    expect(request.mock.calls[0]![1]).toEqual({ id: "issue_1", assigneeId: "u_ben" });
    expect(updated.assignee).toEqual({ id: "u_ben", name: "Ben Buaron" });
    expect(publish).toHaveBeenCalled();
  });

  it("unassigns with null", async () => {
    const { edits, card } = setup(null);
    expect((await edits.setAssignee({ cardId: card(true).id, assigneeId: null })).assignee).toBeNull();
  });

  it("refuses a card without a Linear issue and leaves its assignee", async () => {
    const { edits, card, request } = setup(null);
    const local = card(false);
    await expect(edits.setAssignee({ cardId: local.id, assigneeId: "u_ben" })).rejects.toThrow(/Linear-backed/);
    expect(request).not.toHaveBeenCalled();
  });
});
