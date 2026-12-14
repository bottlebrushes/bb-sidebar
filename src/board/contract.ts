// The board's wire contract, shared by the server (src/board/server.ts) and the
// board UI. Cards, columns and blocking relations live in this plugin's SQLite
// database; a project linked to a Linear team mirrors that team's workflow
// states as columns and its issues as cards, in both directions.
import { defineRpcContract, type NewThreadRequest } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { COLUMN_CATEGORIES, LINEAR_ASSIGNEE_SCOPES } from "./model";

export {
  BOARD_CHANNEL,
  DEFAULT_LOCAL_COLUMNS,
  type ColumnCategory,
} from "./model";

/** A card reference an agent or the CLI may pass: card id, Linear identifier (TRA-123), or "this". */
const cardRefSchema = z.string().trim().min(1).max(200);

export const boardColumnSchema = z
  .object({
    id: z.string(),
    projectId: z.string(),
    name: z.string(),
    category: z.enum(COLUMN_CATEGORIES),
    /** Ascending display order within the project. */
    position: z.number(),
    /** Linear workflow state behind this column; null for local projects. */
    linearStateId: z.string().nullable(),
    /** Hex colour from Linear; null for local columns. */
    color: z.string().nullable(),
  })
  .strict();
export type BoardColumn = z.infer<typeof boardColumnSchema>;

const boardCardLinearSchema = z
  .object({
    issueId: z.string(),
    identifier: z.string(),
    url: z.string(),
  })
  .strict();

const boardCardLinearProjectSchema = z.object({ id: z.string(), name: z.string() }).strict();

const boardAssigneeSchema = z.object({ id: z.string(), name: z.string() }).strict();

export const boardCardSchema = z
  .object({
    id: z.string(),
    projectId: z.string(),
    columnId: z.string(),
    title: z.string(),
    description: z.string(),
    /** Ascending order within the column (Linear sortOrder for synced cards). */
    position: z.number(),
    /** The thread this card opens; at most one card per thread. */
    threadId: z.string().nullable(),
    /** Sub-item of this card (Linear parent issue). */
    parentCardId: z.string().nullable(),
    /** Linear priority: 0 none, 1 urgent, 2 high, 3 medium, 4 low. */
    priority: z.number().int().min(0).max(4),
    linear: boardCardLinearSchema.nullable(),
    /** Linear project containing this issue; null when unassigned or for a card without an issue. */
    linearProject: boardCardLinearProjectSchema.nullable(),
    /** Linear assignee; null when unassigned or for a card without an issue. */
    assignee: boardAssigneeSchema.nullable(),
    createdAt: z.number(),
    updatedAt: z.number(),
  })
  .strict();
export type BoardCard = z.infer<typeof boardCardSchema>;

/** `blockerCardId` blocks `blockedCardId` (Linear "blocks" relation). */
export const boardRelationSchema = z
  .object({
    blockerCardId: z.string(),
    blockedCardId: z.string(),
  })
  .strict();
export type BoardRelation = z.infer<typeof boardRelationSchema>;

/** `duplicateCardId` is a duplicate of `mainCardId` (Linear "duplicate of"). */
const boardDuplicateSchema = z
  .object({
    duplicateCardId: z.string(),
    mainCardId: z.string(),
  })
  .strict();
type BoardDuplicate = z.infer<typeof boardDuplicateSchema>;

const boardProjectLinearSchema = z
  .object({
    teamId: z.string(),
    teamKey: z.string(),
    teamName: z.string(),
    /** Optional Linear project filter inside the team. */
    linearProjectId: z.string().nullable(),
    linearProjectName: z.string().nullable(),
    assignee: z.enum(LINEAR_ASSIGNEE_SCOPES),
  })
  .strict();

export const boardProjectSchema = z
  .object({
    projectId: z.string(),
    linear: boardProjectLinearSchema.nullable(),
    lastSyncedAt: z.number().nullable(),
    syncError: z.string().nullable(),
    /** Explicit shipped Linear state ids; null uses every completed state. */
    shippedStateIds: z.array(z.string()).nullable(),
    /** The bb project a card's thread starts in from the card page; null is the card's own project. */
    threadProjectId: z.string().nullable(),
    /** The environment provider a card's thread starts on (e.g. boxes-dev); null is a git worktree. */
    threadEnvironmentProviderId: z.string().nullable(),
    /** Whether card threads' agents get the board's instructions; null: on when linked to Linear. */
    agentInstructionsEnabled: z.boolean().nullable(),
    /** This board's own workflow for agents, added after the board's default instructions. */
    agentInstructions: z.string().nullable(),
  })
  .strict();
export type BoardProject = z.infer<typeof boardProjectSchema>;

/**
 * What an idle card thread is waiting on, judged at the end of its last turn
 * (card-waits.ts). `you`: it needs the user (a question, a failed turn, or the
 * agent said so). `scheduled`: a queued or scheduled message wakes it at
 * `wakesAt`. `event`: the agent said an outside event wakes it. `stalled`:
 * nothing will wake it. A running thread has none. `waitingSince`: when a
 * scheduled or event wait began, kept across re-judgements until the thread
 * runs again; null for the other kinds.
 */
const cardWaitSchema = z
  .object({
    threadId: z.string(),
    kind: z.enum(["you", "scheduled", "event", "stalled"]),
    reason: z.string().nullable(),
    wakesAt: z.number().nullable(),
    judgedAt: z.number(),
    waitingSince: z.number().nullable(),
  })
  .strict();
export type CardWait = z.infer<typeof cardWaitSchema>;

const EXTERNAL_AGENT_STATUSES = ["working", "waiting", "failed"] as const;

/**
 * An agent working a Linear card outside bb threads (e.g. auto-daniel, from
 * Slack), as its plugin last reported through `board.v1.externalAgent`
 * (external-agents.ts). `identifier` is the card's Linear identifier, upper
 * case; `url` is where the work happens, e.g. a Slack thread.
 */
const externalAgentSchema = z
  .object({
    identifier: z.string(),
    agent: z.string(),
    status: z.enum(EXTERNAL_AGENT_STATUSES),
    url: z.string().nullable(),
  })
  .strict();
export type ExternalAgent = z.infer<typeof externalAgentSchema>;

/**
 * The whole board in one payload. `projects` holds a row for every bb project
 * that has board state (columns are created lazily: a project with no row uses
 * DEFAULT_LOCAL_COLUMNS once the server materialises it on first write, and
 * getBoard materialises default columns for every bb project it lists).
 */
export const boardSnapshotSchema = z
  .object({
    projects: z.array(boardProjectSchema),
    columns: z.array(boardColumnSchema),
    cards: z.array(boardCardSchema),
    relations: z.array(boardRelationSchema),
    duplicates: z.array(boardDuplicateSchema),
    waits: z.array(cardWaitSchema),
    externalAgents: z.array(externalAgentSchema),
    linearConfigured: z.boolean(),
    /** The Linear user the API key belongs to; null without a key. */
    linearViewerId: z.string().nullable(),
  })
  .strict();
export type BoardSnapshot = z.infer<typeof boardSnapshotSchema>;
/** The snapshot fields the board's own tables hold (BoardStore.snapshot); the server adds the rest. */
export type StoredSnapshot = Omit<BoardSnapshot, "linearConfigured" | "linearViewerId" | "waits" | "externalAgents">;

/**
 * What the thread header's Linear chip shows: the thread's (or a card page's)
 * Linear card with its column, "No Linear card" where the project works from
 * Linear, or nothing.
 */
const chipCardSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("hidden") }).strict(),
  z.object({ status: z.literal("none") }).strict(),
  z
    .object({
      status: z.literal("card"),
      card: boardCardSchema,
      column: boardColumnSchema,
      /** AI short label for a long title; null while it is generated or when the title is short. */
      shortTitle: z.string().nullable(),
    })
    .strict(),
]);
export type ChipCard = z.infer<typeof chipCardSchema>;

/** The card dialog's pickers: the project's columns, and the Linear team's people and the issue's labels. */
const cardOptionsSchema = z
  .object({
    columns: z.array(boardColumnSchema),
    /** Active members of the issue's team; empty for a card without an issue. */
    assignees: z.array(boardAssigneeSchema),
    labels: z.array(z.object({ name: z.string(), color: z.string() }).strict()),
  })
  .strict();
export type CardOptions = z.infer<typeof cardOptionsSchema>;

const id = z.string().trim().min(1);
const title = z.string().trim().min(1).max(500);
const description = z.string().max(50_000);

export const boardRpcContract = defineRpcContract({
  getBoard: {
    input: z.object({}).strict(),
    output: boardSnapshotSchema,
  },
  createCard: {
    input: z
      .object({
        projectId: id,
        title,
        description: description.optional(),
        /** Defaults to the project's first `unstarted` column, else its first column. */
        columnId: id.optional(),
        parentCardId: id.nullable().optional(),
        threadId: id.nullable().optional(),
      })
      .strict(),
    output: boardCardSchema,
  },
  updateCard: {
    input: z
      .object({
        cardId: id,
        title: title.optional(),
        description: description.optional(),
        priority: z.number().int().min(0).max(4).optional(),
      })
      .strict(),
    output: boardCardSchema,
  },
  /**
   * Move a card to a column, placed before `beforeCardId` (null/omitted = end).
   * Pass `threadId` + `projectId` instead of `cardId` to move a thread that has
   * no card yet: the server creates its card (titled from the thread) first.
   * Refused (with the open sub-items listed) when the column is completed and
   * a sub-item is not completed or canceled.
   */
  moveCard: {
    input: z
      .object({
        cardId: id.optional(),
        threadId: id.optional(),
        projectId: id.optional(),
        columnId: id,
        beforeCardId: id.nullable().optional(),
      })
      .strict()
      .refine((v) => v.cardId !== undefined || (v.threadId !== undefined && v.projectId !== undefined), {
        message: "Pass cardId, or threadId with projectId",
      }),
    output: boardCardSchema,
  },
  /** Local cards only; a Linear-backed card is moved to a canceled column instead. */
  deleteCard: {
    input: z.object({ cardId: id }).strict(),
    output: z.object({ ok: z.boolean() }).strict(),
  },
  /**
   * Link a card to a thread, or unlink it with null. A thread that already
   * holds another card is refused unless `replace` frees that card first.
   */
  linkThread: {
    input: z.object({ cardId: id, threadId: id.nullable(), replace: z.boolean().optional() }).strict(),
    output: boardCardSchema,
  },
  setBlocked: {
    input: z.object({ blockerCardId: id, blockedCardId: id, blocked: z.boolean() }).strict(),
    output: z.object({ ok: z.boolean() }).strict(),
  },
  /** Mark a card a duplicate of `mainCardId`, or clear it with null. */
  setDuplicate: {
    input: z.object({ cardId: id, mainCardId: id.nullable() }).strict(),
    output: boardCardSchema,
  },
  setParent: {
    input: z.object({ cardId: id, parentCardId: id.nullable() }).strict(),
    output: boardCardSchema,
  },
  /** The first message of a card's thread, seeded into the card page's composer. */
  cardThreadPrompt: {
    input: z.object({ cardId: id }).strict(),
    output: z.object({ prompt: z.string() }).strict(),
  },
  /**
   * Start a card's thread from the card page: spawn it and link it to the card
   * and its Linear Card chip. The card keeps its column; the thread moves it.
   */
  startCardThread: {
    input: z
      .object({
        cardId: id,
        // The host composer builds this; threads.spawn validates every field.
        request: z.custom<NewThreadRequest>(
          (value) => typeof value === "object" && value !== null && !Array.isArray(value),
          "Invalid thread request",
        ),
      })
      .strict(),
    output: z.object({ threadId: z.string() }).strict(),
  },
  listLinearTeams: {
    input: z.object({}).strict(),
    output: z
      .object({
        teams: z.array(z.object({ id: z.string(), key: z.string(), name: z.string() }).strict()),
        projects: z.array(z.object({ id: z.string(), name: z.string(), teamIds: z.array(z.string()) }).strict()),
      })
      .strict(),
  },
  listLinearProjects: {
    input: z.object({ cardId: id }).strict(),
    output: z.array(z.object({ id: z.string(), name: z.string(), state: z.string() }).strict()),
  },
  setCardLinearProject: {
    input: z.object({ cardId: id, linearProjectId: id.nullable() }).strict(),
    output: boardCardSchema,
  },
  /** Link (or unlink with null) a bb project to a Linear team; columns follow the team's states. */
  setProjectLinear: {
    input: z
      .object({
        projectId: id,
        linear: z
          .object({
            teamId: id,
            linearProjectId: id.nullable(),
            assignee: z.enum(LINEAR_ASSIGNEE_SCOPES),
          })
          .strict()
          .nullable(),
      })
      .strict(),
    output: boardProjectSchema,
  },
  /**
   * Replace an unlinked project's columns. Entries with an `id` keep that
   * column; cards in removed columns move to the first remaining column of the
   * same category, else the first column.
   */
  setLocalColumns: {
    input: z
      .object({
        projectId: id,
        columns: z
          .array(
            z
              .object({
                id: id.optional(),
                name: z.string().trim().min(1).max(60),
                category: z.enum(COLUMN_CATEGORIES),
              })
              .strict(),
          )
          .min(1)
          .max(20),
      })
      .strict(),
    output: z.object({ columns: z.array(boardColumnSchema) }).strict(),
  },
  /**
   * Reorder a Linear-linked project's columns. The order is kept across syncs;
   * states new in Linear are added after it. `null` returns to Linear's order.
   */
  setColumnOrder: {
    input: z.object({ projectId: id, columnIds: z.array(id).min(1).max(50).nullable() }).strict(),
    output: z.object({ columns: z.array(boardColumnSchema) }).strict(),
  },
  /** Select the Linear workflow states that mean the work shipped; null uses completed states. */
  setShippedColumns: {
    input: z.object({ projectId: id, linearStateIds: z.array(id).max(50).nullable() }).strict(),
    output: boardProjectSchema,
  },
  /** Where this project's card threads start: bb project and environment provider; null keeps the default. */
  setCardThreadDefaults: {
    input: z
      .object({ projectId: id, threadProjectId: id.nullable(), threadEnvironmentProviderId: id.nullable() })
      .strict(),
    output: boardProjectSchema,
  },
  /** Whether and what the board tells agents of threads that work its cards (see agent-instructions.ts). */
  setAgentInstructions: {
    input: z.object({ projectId: id, enabled: z.boolean().nullable(), text: z.string().max(8000).nullable() }).strict(),
    output: boardProjectSchema,
  },
  /** Environment providers a card thread can start on, for the settings picker. */
  listEnvironmentProviders: {
    input: z.object({ projectId: id }).strict(),
    output: z.array(z.object({ id: z.string(), displayName: z.string() }).strict()),
  },
  syncNow: {
    input: z.object({ projectId: id.optional() }).strict(),
    output: z.object({ ok: z.boolean() }).strict(),
  },
  /** The header chip of a thread (`threadId`) or of a card page (`cardId`) in `projectId`. */
  chipCard: {
    input: z
      .object({ threadId: id.optional(), cardId: id.optional(), projectId: id })
      .strict()
      .refine((v) => (v.threadId === undefined) !== (v.cardId === undefined), {
        message: "Pass threadId or cardId",
      }),
    output: chipCardSchema,
  },
  /** What the card dialog's status, priority and assignee pickers offer, plus the issue's labels. */
  cardOptions: {
    input: z.object({ cardId: id }).strict(),
    output: cardOptionsSchema,
  },
  /** Assign a Linear-backed card's issue to a team member, or unassign it with null. */
  setAssignee: {
    input: z.object({ cardId: id, assigneeId: id.nullable() }).strict(),
    output: boardCardSchema,
  },
  /** Linear cards the chip can link a thread to, without descriptions, and the key's Linear user. */
  chipCandidates: {
    input: z.object({}).strict(),
    output: z
      .object({ columns: z.array(boardColumnSchema), cards: z.array(boardCardSchema), viewerId: z.string().nullable() })
      .strict(),
  },
  /**
   * Plugins only: an agent working a Linear card outside bb threads reports
   * what it is doing, shown on the card instead of "Needs agent". A null
   * status clears it.
   */
  "board.v1.externalAgent": {
    input: z
      .object({
        identifier: z.string().trim().min(1).max(200),
        agent: z.string().trim().min(1).max(100),
        status: z.enum(EXTERNAL_AGENT_STATUSES).nullable(),
        url: z
          .url({ protocol: /^https?$/ })
          .max(2000)
          .optional(),
      })
      .strict(),
    output: z.object({}).strict(),
  },
});
