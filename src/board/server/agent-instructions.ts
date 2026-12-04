// What the board tells the agent of a thread that works its cards, through
// bb.agents.contributeInstructions: find or claim the card, move it to the
// board's start column as soon as work begins, keep it current, and each
// board's own workflow. Boards linked to Linear contribute by default; any
// board can be turned on or off and given workflow text per project.
import type Database from "better-sqlite3";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { BoardError, type BoardStore, type CardRow, type ProjectRow } from "./store";

/** Whether the board talks to agents: its instructions, and the stalled-thread verdicts and nudges (card-waits.ts). */
export function instructionsEnabled(board: ProjectRow): boolean {
  return board.agent_instructions_enabled === null
    ? board.linear_team_id !== null
    : board.agent_instructions_enabled === 1;
}

/**
 * Boards whose cards a thread in `projectId` works: the project's own, boards
 * whose card threads start in it, boards of cards its threads have linked to,
 * and the board of the thread's own card. The project's own board comes first.
 */
function boardsFor(db: Database.Database, projectId: string, card: CardRow | undefined): ProjectRow[] {
  return db
    .prepare(
      `SELECT * FROM board_projects
        WHERE project_id IN (?, ?) OR thread_project_id = ?
           OR project_id IN (SELECT c.project_id FROM board_cards c
                               JOIN board_thread_links l ON l.linear_identifier = c.linear_identifier
                              WHERE l.project_id = ?)
        ORDER BY project_id <> ?, project_id`,
    )
    .all(projectId, card?.project_id ?? projectId, projectId, projectId, projectId) as ProjectRow[];
}

function describeBoard(store: BoardStore, board: ProjectRow): string {
  const columns = store.columns(board.project_id);
  const names = (list: typeof columns) => list.map((column) => `"${column.name}"`).join(", ");
  const start = columns.find((column) => column.category === "started");
  const shipped = store.isLinked(board) ? columns.filter((column) => store.isShipped(board.project_id, column)) : [];
  const label = board.linear_team_key
    ? `Linear team ${board.linear_team_key}${board.linear_project_name ? `, project ${board.linear_project_name}` : ""}`
    : `project ${board.project_id}`;
  const workflow = board.agent_instructions?.trim();
  return [
    `### Board: ${label}`,
    columns.length ? `Columns in order: ${names(columns)}.` : null,
    start ? `Start column: "${start.name}".` : null,
    shipped.length
      ? `Shipped columns (the work is live; the board archives the card's thread when the card reaches one): ${names(shipped)}.`
      : null,
    workflow ? `Workflow:\n${workflow}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

/** The instructions for a thread in `projectId`, or null when no board it works on has them on. */
export function boardInstructions(
  store: BoardStore,
  db: Database.Database,
  input: { threadId: string; projectId: string },
): string | null {
  const card = input.threadId ? store.cardByThread(input.threadId) : undefined;
  const boards = boardsFor(db, input.projectId, card).filter(instructionsEnabled);
  if (!boards.length) return null;
  const example = `${boards.find((board) => board.linear_team_key)?.linear_team_key ?? "TRA"}-123`;
  const own = card
    ? `Your thread's card: ${card.linear_identifier ?? card.id} "${card.title}", now in "${store.column(card.column_id).name}".`
    : `Find your thread's card with board_get_card (or \`bb sidebar board show\`). When the task names a different card (an issue key such as ${example}, or its Linear URL), claim that one first with board_link_card.`;
  return [
    "## bb board: keep your card current",
    "The user follows this work on the bb board, so a thread that works a card keeps the card's column current. Use the board_* tools, or the same moves with `bb sidebar board` (show, link, move).",
    own,
    [
      `- When you start working, move a card that is still in a backlog or todo column to its board's start column at once, before the work itself: board_update_card with \`column\`, or \`bb sidebar board move this "<column>"\`. Leave a card that is already further along where it is.`,
      "- Move the card again whenever the work changes state (blocked, in review, merged, released), following its board's workflow below. Move it to a shipped column only when the work is live.",
      '- Work you split off goes on its own card: board_create_card with parent "this".',
      '- Never end a turn with your card open and nothing to wake you. Either close it (a shipped column, once the work is live and your checks are done), or make sure something wakes you (a PR watch, or a message you schedule: `bb thread tell "$BB_THREAD_ID" --send-at <time> "<what to check>"`) and record it with board_set_waiting { on: "event", reason }, or record board_set_waiting { on: "user", reason } when you need the user. The board shows the user which of these each thread is in, and marks a thread with none of them stalled.',
    ].join("\n"),
    ...boards.map((board) => describeBoard(store, board)),
  ].join("\n\n");
}

/** Turn a board's instructions on or off (null: on when linked to Linear) and set its workflow text. */
export function setAgentInstructions(
  store: BoardStore,
  db: Database.Database,
  input: { projectId: string; enabled: boolean | null; text: string | null },
) {
  store.project(input.projectId);
  db.prepare(
    "UPDATE board_projects SET agent_instructions_enabled = ?, agent_instructions = ? WHERE project_id = ?",
  ).run(input.enabled === null ? null : Number(input.enabled), input.text?.trim() || null, input.projectId);
}

/**
 * `board instructions <projectId> [on|off|default] [--text <workflow>|-]`: set the
 * board's instructions, then print what a new thread in that project is told.
 */
export function instructionsCli(
  store: BoardStore,
  db: Database.Database,
  positional: string[],
  text: string | undefined,
): string {
  const [projectId, mode] = positional;
  if (!projectId || (mode !== undefined && !["on", "off", "default"].includes(mode)))
    throw new BoardError("Usage: board instructions <projectId> [on|off|default] [--text <workflow>|-]");
  const board = store.project(projectId);
  if (mode !== undefined || text !== undefined) {
    setAgentInstructions(store, db, {
      projectId,
      enabled:
        mode === undefined
          ? board.agent_instructions_enabled === null
            ? null
            : board.agent_instructions_enabled === 1
          : mode === "default"
            ? null
            : mode === "on",
      text: text === undefined ? board.agent_instructions : text === "-" ? null : text,
    });
  }
  return (
    boardInstructions(store, db, { threadId: "", projectId }) ?? `Threads in ${projectId} get no board instructions.`
  );
}

export function registerBoardInstructions(bb: BbPluginApi, store: BoardStore, db: Database.Database) {
  bb.agents.contributeInstructions((ctx) => boardInstructions(store, db, ctx));
}
