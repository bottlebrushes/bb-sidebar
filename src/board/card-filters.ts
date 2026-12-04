// Which cards the board draws: its assignee and Linear project filters and its search.
import type { BoardCard } from "./contract";

/** "all", "me", "unassigned", or `user:<linear user id>`. */
export type AssigneeFilter = string;

/**
 * Whether a card passes the assignee filter. Cards without a Linear issue
 * (local cards and threads) are the user's own work, so "me" keeps them.
 */
export function assigneeMatches(card: BoardCard, filter: AssigneeFilter, viewerId: string | null): boolean {
  if (filter === "all") return true;
  if (filter === "me") return card.linear === null || (viewerId !== null && card.assignee?.id === viewerId);
  if (filter === "unassigned") return card.linear !== null && card.assignee === null;
  return card.assignee?.id === filter.slice("user:".length);
}

/** "all", "none" (cards outside any Linear project), or `project:<linear project id>`. */
export type LinearProjectFilter = string;

const WORD_CHAR = /[\p{L}\p{N}]/u;

/**
 * Whether `term` occurs in `text` at the start of a word, so "ant" finds
 * "Anthropic" and not "want". A term that begins with punctuation matches anywhere.
 */
function startsWord(text: string, term: string): boolean {
  if (!WORD_CHAR.test(term.charAt(0))) return text.includes(term);
  for (let at = text.indexOf(term); at !== -1; at = text.indexOf(term, at + 1)) {
    if (at === 0 || !WORD_CHAR.test(text.charAt(at - 1))) return true;
  }
  return false;
}

/**
 * Whether a card matches a board search: every whitespace-separated term,
 * case-insensitive, starts a word in its Linear id, title, description, Linear
 * project name, or its thread's title. A blank query matches everything.
 */
export function cardMatchesSearch(card: BoardCard, query: string, threadTitle: string | null = null): boolean {
  const terms = query.toLowerCase().split(/\s+/u).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = [card.linear?.identifier, card.title, card.description, card.linearProject?.name, threadTitle]
    .filter(Boolean)
    .join("\n")
    .toLowerCase();
  return terms.every((term) => startsWord(haystack, term));
}

/** Whether a card is drawn: it passes the assignee and Linear project filters and matches the search. */
export function cardPassesFilters(
  card: BoardCard,
  filter: {
    assignee: AssigneeFilter;
    linearProject: LinearProjectFilter;
    viewerId: string | null;
    search: string;
    threadTitle: string | null;
  },
): boolean {
  const projectMatches =
    filter.linearProject === "all" ||
    (filter.linearProject === "none"
      ? card.linearProject === null
      : card.linearProject?.id === filter.linearProject.slice("project:".length));
  return (
    projectMatches &&
    assigneeMatches(card, filter.assignee, filter.viewerId) &&
    cardMatchesSearch(card, filter.search, filter.threadTitle)
  );
}
