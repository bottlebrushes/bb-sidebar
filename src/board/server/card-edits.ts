// What the card dialog edits beyond updateCard and moveCard: the Linear
// assignee, and the options its pickers offer (status columns, team members,
// and the issue's labels for display).
import type { BoardCard, CardOptions } from "../contract";
import { assignIssue, fetchIssueOptions, type LinearClient } from "./linear";
import { BoardError, type BoardStore } from "./store";

export interface CardEdits {
  cardOptions(input: { cardId: string }): Promise<CardOptions>;
  setAssignee(input: { cardId: string; assigneeId: string | null }): Promise<BoardCard>;
}

export function createCardEdits(store: BoardStore, linear: LinearClient, publish: () => void): CardEdits {
  function issueId(cardId: string): string {
    const card = store.card(cardId);
    if (!card.linear_issue_id) throw new BoardError("Only Linear-backed cards have assignees");
    return card.linear_issue_id;
  }

  return {
    async cardOptions(input) {
      const card = store.card(input.cardId);
      const columns = store.columns(card.project_id).map((row) => store.toColumn(row));
      if (!card.linear_issue_id) return { columns, assignees: [], labels: [] };
      return { columns, ...(await fetchIssueOptions(linear, card.linear_issue_id)) };
    },
    async setAssignee(input) {
      const assignee = await assignIssue(linear, issueId(input.cardId), input.assigneeId);
      const updated = store.updateCard(input.cardId, {
        assignee_id: assignee?.id ?? null,
        assignee_name: assignee?.name ?? null,
      });
      publish();
      return store.toCard(updated);
    },
  };
}
