// The header chip's card picker: the board's Linear cards, grouped by state,
// to link to (or move to) this chat. Mine-only and open-only by default.
import { useEffect, useMemo, useState } from "react";
import { useBbNavigate, useRpc } from "@get-bb/plugin-sdk/app";
import { Icon } from "../../components/Icon";
import { cn } from "../../lib/utils";
import type { BoardCard, BoardColumn, boardRpcContract } from "../contract";
import type { ColumnCategory } from "../model";
import { CardDescription, CardMeta, chipButtonClass, chipPrimaryButtonClass } from "./card-details";
import { StateIcon } from "./linear-glyphs";

// Linear's own workflow order: in progress first, finished last.
const GROUPS: ReadonlyArray<{ category: ColumnCategory; label: string }> = [
  { category: "started", label: "In progress" },
  { category: "unstarted", label: "Todo" },
  { category: "backlog", label: "Backlog" },
  { category: "completed", label: "Done" },
  { category: "canceled", label: "Canceled" },
];

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

interface Candidates {
  columns: BoardColumn[];
  cards: BoardCard[];
  viewerId: string | null;
}

/** Expanded row: the card's description, loaded on demand, and the link action. */
function CardPreview({
  card,
  column,
  threadId,
  projectId,
  onLinked,
}: {
  card: BoardCard;
  column: BoardColumn | undefined;
  threadId: string;
  projectId: string;
  onLinked(): void;
}) {
  const rpc = useRpc<typeof boardRpcContract>();
  const navigate = useBbNavigate();
  const [full, setFull] = useState<BoardCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    rpc.call("chipCard", { cardId: card.id, projectId }).then(
      (result) => live && setFull(result.status === "card" ? result.card : card),
      (cause: unknown) => live && setError(errorText(cause)),
    );
    return () => {
      live = false;
    };
  }, [rpc, card, projectId]);

  async function link() {
    setBusy(true);
    try {
      await rpc.call("linkThread", { cardId: card.id, threadId, replace: true });
      onLinked();
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  }

  const linked = card.threadId === threadId;
  return (
    <div className="grid gap-3 px-3 pb-3 pt-1">
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <CardMeta card={card} column={column} />
      {full ? <CardDescription card={full} /> : <p className="text-sm text-muted-foreground">Loading…</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {card.linear ? (
          <button type="button" className={chipButtonClass} onClick={() => navigate.openUrl(card.linear!.url)}>
            <Icon name="ExternalLink" className="size-3.5" aria-hidden />
            Open in Linear
          </button>
        ) : null}
        <button type="button" className={chipPrimaryButtonClass} disabled={busy || linked} onClick={() => void link()}>
          {linked
            ? "Linked to this chat"
            : busy
              ? "Linking…"
              : card.threadId
                ? "Move to this chat"
                : "Link to this chat"}
        </button>
      </div>
    </div>
  );
}

export function CardExplorer({
  threadId,
  projectId,
  onLinked,
}: {
  threadId: string;
  projectId: string;
  onLinked(): void;
}) {
  const rpc = useRpc<typeof boardRpcContract>();
  const [data, setData] = useState<Candidates | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [mineOnly, setMineOnly] = useState(true);
  const [includeDone, setIncludeDone] = useState(false);
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    rpc.call("chipCandidates", {}).then(
      (result) => live && setData(result),
      (cause: unknown) => live && setError(errorText(cause)),
    );
    return () => {
      live = false;
    };
  }, [rpc]);

  const columnById = useMemo(() => new Map(data?.columns.map((column) => [column.id, column])), [data]);
  const mine = mineOnly && data?.viewerId ? data.viewerId : null;
  const scoped = useMemo(
    () =>
      (data?.cards ?? []).filter((card) => {
        const category = columnById.get(card.columnId)?.category;
        if (!includeDone && (category === "completed" || category === "canceled")) return false;
        return mine === null || card.assignee?.id === mine;
      }),
    [data, columnById, includeDone, mine],
  );
  const projects = useMemo(
    () => [...new Set(scoped.flatMap((card) => (card.linearProject ? [card.linearProject.name] : [])))].sort(),
    [scoped],
  );
  const needle = query.trim().toLowerCase();
  const visible = scoped.filter(
    (card) =>
      (projectFilter === null || (card.linearProject?.name ?? "") === projectFilter) &&
      (needle === "" ||
        (card.linear?.identifier.toLowerCase().includes(needle) ?? false) ||
        card.title.toLowerCase().includes(needle)),
  );

  return (
    <div className="grid min-h-0 gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-40 flex-1">
          <Icon
            name="Search"
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search cards"
            aria-label="Search cards"
            className="h-8 w-full rounded-md border border-border bg-background pl-8 pr-2.5 text-sm text-foreground outline-none focus:border-ring focus:ring-1 focus:ring-ring"
          />
        </div>
        {data?.viewerId ? (
          <button
            type="button"
            className={chipButtonClass}
            aria-pressed={mineOnly}
            onClick={() => setMineOnly((value) => !value)}
          >
            {mineOnly ? "Everyone's" : "Mine only"}
          </button>
        ) : null}
        <button
          type="button"
          className={chipButtonClass}
          aria-pressed={includeDone}
          onClick={() => setIncludeDone((value) => !value)}
        >
          {includeDone ? "Hide done" : "Show done"}
        </button>
      </div>

      {projects.length > 0 ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by Linear project">
          {[null, ...projects, ""].map((name) => (
            <button
              key={name ?? "\u0000all"}
              type="button"
              aria-pressed={projectFilter === name}
              onClick={() => setProjectFilter(name)}
              className={cn(
                "rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground hover:bg-accent",
                projectFilter === name && "bg-accent text-foreground",
              )}
            >
              {name === null ? "All projects" : name === "" ? "No project" : name}
            </button>
          ))}
        </div>
      ) : null}

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="max-h-[55vh] min-h-24 overflow-y-auto rounded-md border border-border">
        {data === null && !error ? <p className="p-3 text-sm text-muted-foreground">Loading cards…</p> : null}
        {data && visible.length === 0 ? <p className="p-3 text-sm text-muted-foreground">No cards match.</p> : null}
        {GROUPS.map((group) => {
          const rows = visible.filter((card) => columnById.get(card.columnId)?.category === group.category);
          if (rows.length === 0) return null;
          return (
            <section key={group.category} className="border-t border-border first:border-t-0">
              <h3 className="sticky top-0 z-10 border-b border-border bg-popover px-3 py-1.5 text-xs font-medium text-muted-foreground">
                {group.label} <span className="opacity-60">{rows.length}</span>
              </h3>
              <ul>
                {rows.map((card) => {
                  const column = columnById.get(card.columnId);
                  return (
                    <li key={card.id} className="border-b border-border last:border-b-0">
                      <button
                        type="button"
                        aria-expanded={expanded === card.id}
                        onClick={() => setExpanded(expanded === card.id ? null : card.id)}
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-accent"
                      >
                        {column ? <StateIcon column={column} /> : null}
                        <span className="w-20 shrink-0 text-xs tabular-nums text-muted-foreground">
                          {card.linear?.identifier}
                        </span>
                        <span className="min-w-0 flex-1 truncate">{card.title}</span>
                        {card.threadId === threadId ? (
                          <Icon name="Check" className="size-3.5 shrink-0 text-muted-foreground" aria-label="Linked" />
                        ) : card.threadId ? (
                          <span className="shrink-0 text-xs text-muted-foreground">In another chat</span>
                        ) : null}
                        {card.linearProject ? (
                          <span className="hidden max-w-32 shrink-0 truncate text-xs text-muted-foreground sm:inline">
                            {card.linearProject.name}
                          </span>
                        ) : null}
                      </button>
                      {expanded === card.id ? (
                        <CardPreview
                          card={card}
                          column={column}
                          threadId={threadId}
                          projectId={projectId}
                          onLinked={onLinked}
                        />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
