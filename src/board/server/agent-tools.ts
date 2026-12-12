// The board_* agent tools: list, show, create, update, relate, and claim cards
// from a thread. createBoardServer registers them with its card operations.
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import type { BoardCard } from "../contract";
import type { BoardHandlers, MoveCardInput } from "./index";
import { BoardError, type BoardStore, type CardRow, type ColumnRow } from "./store";

export function registerAgentTools(
  bb: BbPluginApi,
  deps: {
    store: BoardStore;
    handlers: BoardHandlers;
    moveCard(input: MoveCardInput, byThreadId: string | null): Promise<BoardCard>;
    resolveCard(ref: string, ctx: { threadId?: string; projectId?: string }): Promise<CardRow>;
    columnByName(projectId: string, name: string): ColumnRow;
    describeCard(card: CardRow): string;
    threadProjectId(threadId: string): Promise<string>;
    setCardLinearProjectByName(cardId: string, name: string): Promise<BoardCard>;
    declareWait(threadId: string, kind: "user" | "event", reason: string): void;
  },
) {
  const {
    store,
    handlers,
    moveCard,
    resolveCard,
    columnByName,
    describeCard,
    threadProjectId,
    setCardLinearProjectByName,
    declareWait,
  } = deps;
  const cardRef = z
    .string()
    .trim()
    .min(1)
    .describe('Card id, Linear identifier (e.g. TRA-123), or "this" for your own thread\'s card');
  const fail = (error: unknown) => ({
    content: [{ type: "text" as const, text: error instanceof Error ? error.message : String(error) }],
    isError: true,
  });

  bb.agents.registerTool({
    name: "board_list_cards",
    description:
      "List the cards on the bb board for your project (or a column of it), with status, blockers and parents.",
    parameters: z
      .object({ column: z.string().optional().describe('Only cards in this column, e.g. "In Progress"') })
      .strict(),
    async execute({ column }, ctx) {
      try {
        const projectId = await threadProjectId(ctx.threadId);
        const target = column ? columnByName(projectId, column) : null;
        const cards = store.projectCards(projectId).filter((card) => !target || card.column_id === target.id);
        const columns = store
          .columns(projectId)
          .map((candidate) => candidate.name)
          .join(", ");
        return `${cards.map(describeCard).join("\n") || "No cards."}\nColumns: ${columns}`;
      } catch (error) {
        return fail(error);
      }
    },
  });

  bb.agents.registerTool({
    name: "board_get_card",
    description: "Show one bb board card. Defaults to the card of your own thread.",
    parameters: z.object({ card: cardRef.default("this") }).strict(),
    async execute({ card }, ctx) {
      try {
        return describeCard(await resolveCard(card, ctx));
      } catch (error) {
        return fail(error);
      }
    },
  });

  bb.agents.registerTool({
    name: "board_create_card",
    description:
      "Create a card on the bb board in your project. In a project linked to Linear this creates a Linear issue.",
    parameters: z
      .object({
        title: z.string().trim().min(1).max(500),
        description: z.string().max(50_000).optional(),
        column: z.string().optional().describe("Column name; defaults to the first not-started column"),
        parent: cardRef
          .optional()
          .describe(
            'Make the new card a sub-item of this card. Use "this" when the work is part of your own task: the board then shows it as handled by your thread instead of needing its own agent',
          ),
        blockedBy: z.array(cardRef).max(20).optional().describe("Cards the new card waits on"),
        linearProject: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe("Linear project (epic) name to put the new card in"),
      })
      .strict(),
    async execute(input, ctx) {
      try {
        const projectId = await threadProjectId(ctx.threadId);
        const card = await handlers.createCard({
          projectId,
          title: input.title,
          ...(input.description ? { description: input.description } : {}),
          ...(input.column ? { columnId: columnByName(projectId, input.column).id } : {}),
          ...(input.parent ? { parentCardId: (await resolveCard(input.parent, ctx)).id } : {}),
        });
        for (const ref of input.blockedBy ?? []) {
          await handlers.setBlocked({
            blockerCardId: (await resolveCard(ref, ctx)).id,
            blockedCardId: card.id,
            blocked: true,
          });
        }
        if (input.linearProject) await setCardLinearProjectByName(card.id, input.linearProject);
        return describeCard(store.card(card.id));
      } catch (error) {
        return fail(error);
      }
    },
  });

  bb.agents.registerTool({
    name: "board_update_card",
    description:
      "Change a bb board card: move it to another column (the `column` field), edit its title, description or priority, or put it in a Linear project (the epic it belongs to). Defaults to your own thread's card. A card cannot move to a Done (completed) column while any of its child cards (sub-items) is not Done or Canceled: the call fails and lists each open child with its thread, so finish or cancel those first.",
    parameters: z
      .object({
        card: cardRef.default("this"),
        column: z.string().optional().describe('Target column name, e.g. "In Review" or "Done"'),
        title: z.string().trim().min(1).max(500).optional(),
        description: z.string().max(50_000).optional(),
        priority: z.number().int().min(0).max(4).optional().describe("0 none, 1 urgent, 2 high, 3 medium, 4 low"),
        linearProject: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe('Linear project (epic) name to put the card in, or "-" to take it out of its project'),
      })
      .strict(),
    async execute(input, ctx) {
      try {
        if (Object.entries(input).every(([key, value]) => key === "card" || value === undefined))
          throw new BoardError(
            "Provide at least one card change: column, title, description, priority, or linearProject",
          );
        const card = await resolveCard(input.card, ctx);
        if (input.title !== undefined || input.description !== undefined || input.priority !== undefined) {
          await handlers.updateCard({
            cardId: card.id,
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.priority !== undefined ? { priority: input.priority } : {}),
          });
        }
        if (input.linearProject) await setCardLinearProjectByName(card.id, input.linearProject);
        if (input.column)
          await moveCard({ cardId: card.id, columnId: columnByName(card.project_id, input.column).id }, ctx.threadId);
        return describeCard(store.card(card.id));
      } catch (error) {
        return fail(error);
      }
    },
  });

  bb.agents.registerTool({
    name: "board_set_relation",
    description:
      "Mark a bb board card as blocked by another card (or remove that), make it a sub-item of another card (parent), or mark it a duplicate of a main card. Defaults to your own thread's card.",
    parameters: z
      .object({
        card: cardRef.default("this"),
        blockedBy: cardRef.optional().describe("Add: the card this one waits on"),
        unblockedBy: cardRef.optional().describe("Remove a blocker"),
        parent: z.union([cardRef, z.null()]).optional().describe("Parent card, or null to clear"),
        duplicateOf: z
          .union([cardRef, z.null()])
          .optional()
          .describe("The main card this one duplicates, or null to clear"),
      })
      .strict(),
    async execute(input, ctx) {
      try {
        const card = await resolveCard(input.card, ctx);
        if (input.blockedBy) {
          await handlers.setBlocked({
            blockerCardId: (await resolveCard(input.blockedBy, ctx)).id,
            blockedCardId: card.id,
            blocked: true,
          });
        }
        if (input.unblockedBy) {
          await handlers.setBlocked({
            blockerCardId: (await resolveCard(input.unblockedBy, ctx)).id,
            blockedCardId: card.id,
            blocked: false,
          });
        }
        if (input.parent !== undefined) {
          await handlers.setParent({
            cardId: card.id,
            parentCardId: input.parent === null ? null : (await resolveCard(input.parent, ctx)).id,
          });
        }
        if (input.duplicateOf !== undefined) {
          await handlers.setDuplicate({
            cardId: card.id,
            mainCardId: input.duplicateOf === null ? null : (await resolveCard(input.duplicateOf, ctx)).id,
          });
        }
        return describeCard(store.card(card.id));
      } catch (error) {
        return fail(error);
      }
    },
  });

  bb.agents.registerTool({
    name: "board_link_card",
    description:
      'Claim an existing bb board card (e.g. a Linear issue TRA-123) as your own thread\'s card, so "this" refers to it and the thread header shows it. Fails when another thread already holds the card.',
    parameters: z
      .object({ card: z.string().trim().min(1).describe("Card id or Linear identifier, e.g. TRA-123") })
      .strict(),
    async execute(input, ctx) {
      try {
        if (input.card === "this") throw new BoardError('Name the card to claim (an id or e.g. TRA-123), not "this"');
        const card = await resolveCard(input.card, ctx);
        if (card.thread_id === ctx.threadId) return describeCard(card);
        if (card.thread_id)
          throw new BoardError(`${card.linear_identifier ?? card.id} is already held by thread ${card.thread_id}`);
        const current = store.cardByThread(ctx.threadId);
        if (current) {
          // In a Linear-linked project every card made on the board is an issue, so a card without one is
          // the bare local card "this" made before the thread knew its issue: it gives way. Real work does not.
          const placeholder =
            store.isLinked(store.project(current.project_id)) &&
            !current.linear_issue_id &&
            !current.description.trim() &&
            !store.blockersOf(current.id).length &&
            !store.blockingOf(current.id).length &&
            !store.projectCards(current.project_id).some((row) => row.parent_card_id === current.id);
          if (!placeholder) {
            throw new BoardError(
              `This thread already holds "${current.title}" (${current.linear_identifier ?? current.id}); ask the user to move the thread to ${card.linear_identifier ?? card.id}`,
            );
          }
          await handlers.deleteCard({ cardId: current.id });
        }
        await handlers.linkThread({ cardId: card.id, threadId: ctx.threadId });
        return describeCard(store.card(card.id));
      } catch (error) {
        return fail(error);
      }
    },
  });

  bb.agents.registerTool({
    name: "board_set_waiting",
    description:
      "Say what your card waits on when this turn ends and the card is still open, so the board shows the user whether you need them or will carry on by yourself. Call it at the end of every such turn: it counts only for the turn it is made in. `user`: you need their answer, approval or action (say which in your reply too). `event`: something outside this thread will wake you (a PR watch, CI, a review, the merge queue, a release, an automation, a message you scheduled). Without it, or a scheduled message to this thread, the board marks the thread stalled and tells it so.",
    parameters: z
      .object({
        on: z.enum(["user", "event"]),
        reason: z
          .string()
          .trim()
          .min(1)
          .max(200)
          .describe('What exactly, e.g. "approve the spec change on #512" or "CI on #366, then auto-merge"'),
      })
      .strict(),
    async execute(input, ctx) {
      try {
        const card = store.cardByThread(ctx.threadId);
        if (!card) throw new BoardError("This thread has no board card; link one with board_link_card first");
        declareWait(ctx.threadId, input.on, input.reason);
        return `Recorded: ${card.linear_identifier ?? card.id} waits on ${input.on === "user" ? "the user" : "an outside event"}: ${input.reason}`;
      } catch (error) {
        return fail(error);
      }
    },
  });

  bb.agents.configure(() => ({
    tools: [
      "board_list_cards",
      "board_get_card",
      "board_create_card",
      "board_update_card",
      "board_set_relation",
      "board_link_card",
      "board_set_waiting",
    ],
    skills: [],
  }));
}
