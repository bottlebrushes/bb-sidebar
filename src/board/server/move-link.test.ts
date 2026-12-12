import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { statesToColumns } from "./linear";
import { BOARD_MIGRATIONS } from "./migrations";
import { BoardStore } from "./store";
import { applyIssues } from "./sync";

const STATES = [
  { id: "s_todo", name: "Todo", type: "unstarted", color: "#aaa", position: 1 },
  { id: "s_progress", name: "In Progress", type: "started", color: "#ff0", position: 2 },
  { id: "s_done", name: "Done", type: "completed", color: "#00f", position: 3 },
];

function linkedStore() {
  const db = new Database(":memory:");
  db.exec("CREATE TABLE thread_projects (thread_id TEXT PRIMARY KEY, project_id TEXT NOT NULL)");
  for (const statement of BOARD_MIGRATIONS) db.exec(statement);
  const store = new BoardStore(db, () => 1_000_000);
  store.linkProject(
    "frontend",
    {
      teamId: "t",
      teamKey: "TRA",
      teamName: "traxy",
      linearProjectId: null,
      linearProjectName: null,
      assignee: "anyone",
    },
    statesToColumns(STATES),
  );
  return store;
}

describe("moving a Linear link", () => {
  it("moves Linear cards with their threads and settings, and leaves local cards behind", () => {
    const store = linkedStore();
    applyIssues(
      store,
      "frontend",
      [
        {
          id: "i1",
          identifier: "TRA-1",
          title: "Ship it",
          description: null,
          url: "https://linear.app/traxy/issue/TRA-1",
          priority: 0,
          sortOrder: 1,
          updatedAt: new Date(500_000).toISOString(),
          state: { id: "s_progress" },
          parent: null,
          project: null,
          assignee: null,
          relations: { nodes: [] },
          inverseRelations: { nodes: [] },
        },
      ],
      true,
    );
    const linearCard = store.cardByIssue("i1")!;
    store.updateCard(linearCard.id, { thread_id: "thr_linear" });
    const progress = store.columns("frontend").find((column) => column.name === "In Progress")!;
    const local = store.insertCard({
      projectId: "frontend",
      columnId: progress.id,
      title: "Local",
      threadId: "thr_local",
    });
    store.setShippedStateIds("frontend", ["s_done"]);
    store.setCardThreadDefaults("frontend", "monorepo", "boxes-dev");
    const monorepoColumns = store.ensureColumns("monorepo");
    const monorepoCard = store.insertCard({
      projectId: "monorepo",
      columnId: monorepoColumns.find((column) => column.category === "started")!.id,
      title: "Already here",
    });

    store.moveLinearLink("frontend", "monorepo");

    const moved = store.card(linearCard.id);
    expect(moved).toMatchObject({ project_id: "monorepo", column_id: progress.id, thread_id: "thr_linear" });
    expect(store.card(monorepoCard.id).column_id).toBe(progress.id);
    expect(store.toProject(store.project("monorepo"))).toMatchObject({
      linear: { teamKey: "TRA" },
      shippedStateIds: ["s_done"],
      threadProjectId: null,
      threadEnvironmentProviderId: "boxes-dev",
    });

    const left = store.card(local.id);
    expect(left).toMatchObject({ project_id: "frontend", thread_id: "thr_local" });
    expect(store.column(left.column_id)).toMatchObject({
      project_id: "frontend",
      category: "started",
      linear_state_id: null,
    });
    expect(store.toProject(store.project("frontend"))).toMatchObject({
      linear: null,
      shippedStateIds: null,
      threadProjectId: null,
      threadEnvironmentProviderId: null,
    });
    expect(() => store.moveLinearLink("frontend", "monorepo")).toThrow("not linked");
  });
});
