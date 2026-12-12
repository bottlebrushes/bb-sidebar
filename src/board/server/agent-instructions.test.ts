import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { boardInstructions, instructionsCli } from "./agent-instructions";
import { statesToColumns } from "./linear";
import { BOARD_MIGRATIONS } from "./migrations";
import { BoardStore } from "./store";
import { applyIssues } from "./sync";

const STATES = [
  { id: "s_todo", name: "Todo", type: "unstarted", color: "#aaa", position: 1 },
  { id: "s_progress", name: "In Progress", type: "started", color: "#ff0", position: 2 },
  { id: "s_qa", name: "QA", type: "started", color: "#f0f", position: 3 },
  { id: "s_done", name: "Done", type: "completed", color: "#00f", position: 4 },
];

function setup() {
  const db = new Database(":memory:");
  db.exec("CREATE TABLE thread_projects (thread_id TEXT PRIMARY KEY, project_id TEXT NOT NULL)");
  for (const statement of BOARD_MIGRATIONS) db.exec(statement);
  const store = new BoardStore(db, () => 1_000_000);
  store.linkProject(
    "traxy",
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
  applyIssues(
    store,
    "traxy",
    [
      {
        id: "i1",
        identifier: "TRA-1",
        title: "Strip names",
        description: null,
        url: "https://linear.app/traxy/issue/TRA-1",
        priority: 0,
        sortOrder: 1,
        updatedAt: new Date(500_000).toISOString(),
        state: { id: "s_todo" },
        parent: null,
        project: null,
        assignee: null,
        relations: { nodes: [] },
        inverseRelations: { nodes: [] },
      },
    ],
    true,
  );
  const instructions = (projectId: string, threadId = "thr_new") =>
    boardInstructions(store, db, { threadId, projectId });
  return { db, store, instructions };
}

describe("board agent instructions", () => {
  it("tells threads of a Linear board's project to start their card, with the board's columns", () => {
    const { instructions } = setup();
    const text = instructions("traxy")!;
    expect(text).toContain("move a card that is still in a backlog or todo column to its board's start column at once");
    expect(text).toContain("### Board: Linear team TRA");
    expect(text).toContain('Start column: "In Progress".');
    expect(text).toContain(
      'Shipped columns (the work is live; the board archives the card\'s thread when the card reaches one): "Done".',
    );
    expect(text).toContain("such as TRA-123");
  });

  it("reaches other projects only through card threads or linked cards", () => {
    const { db, store, instructions } = setup();
    expect(instructions("frontend")).toBeNull();
    db.prepare("INSERT INTO board_thread_links (thread_id, project_id, linear_identifier) VALUES (?, ?, ?)").run(
      "thr_old",
      "frontend",
      "TRA-1",
    );
    expect(instructions("frontend")).toContain("### Board: Linear team TRA");
    expect(instructions("backend")).toBeNull();
    store.setCardThreadDefaults("traxy", "backend", null);
    expect(instructions("backend")).toContain("### Board: Linear team TRA");
  });

  it("names the thread's own card and where it is", () => {
    const { store, instructions } = setup();
    const card = store.cardByIdentifier("TRA-1")!;
    store.updateCard(card.id, { thread_id: "thr_1" });
    expect(instructions("elsewhere", "thr_1")).toContain('Your thread\'s card: TRA-1 "Strip names", now in "Todo".');
  });

  it("adds each board's workflow, and turns off or on per project", () => {
    const { db, store, instructions } = setup();
    instructionsCli(store, db, ["traxy"], "Pull request opened: move to QA.");
    expect(instructions("traxy")).toContain("Workflow:\nPull request opened: move to QA.");

    instructionsCli(store, db, ["traxy", "off"], undefined);
    expect(instructions("traxy")).toBeNull();
    expect(instructionsCli(store, db, ["traxy"], undefined)).toBe("Threads in traxy get no board instructions.");

    instructionsCli(store, db, ["traxy", "default"], "-");
    expect(instructions("traxy")).not.toContain("Workflow:");

    // A local board stays quiet until it is turned on.
    store.ensureColumns("personal");
    expect(instructions("personal")).toBeNull();
    instructionsCli(store, db, ["personal", "on"], undefined);
    expect(instructions("personal")).toContain("### Board: project personal");
  });
});
