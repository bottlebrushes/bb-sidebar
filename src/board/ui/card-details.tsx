// A Linear card's state line and description, shared by the header chip's
// card view and its explorer rows.
import { Markdown } from "@get-bb/plugin-sdk/app";
import type { BoardCard, BoardColumn } from "../contract";
import { cn } from "../../lib/utils";
import { PRIORITY, StateIcon } from "./linear-glyphs";

export const chipButtonClass =
  "inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50";
export const chipPrimaryButtonClass = cn(
  chipButtonClass,
  "border-transparent bg-primary text-primary-foreground hover:bg-primary/90",
);
export const chipGhostButtonClass = cn(chipButtonClass, "border-transparent bg-transparent");

// Linear attachments need the API key; the plugin's /linear-upload route adds it.
const LINEAR_UPLOAD_URL = /https:\/\/uploads\.linear\.app\/[^\s)"'<>\]]+/gu;

export function CardMeta({ card, column }: { card: BoardCard; column: BoardColumn | undefined }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {column ? (
        <span className="flex items-center gap-1.5">
          <StateIcon column={column} />
          {column.name}
        </span>
      ) : null}
      {card.priority > 0 ? <span>{PRIORITY[card.priority]?.label}</span> : null}
      {card.linearProject ? <span>{card.linearProject.name}</span> : null}
      {card.assignee ? <span>{card.assignee.name}</span> : null}
    </div>
  );
}

export function CardDescription({ card }: { card: BoardCard }) {
  return card.description.trim() ? (
    <div className="max-h-[40vh] overflow-y-auto rounded-md border border-border p-3 text-sm">
      <Markdown
        content={card.description.replace(
          LINEAR_UPLOAD_URL,
          (url) =>
            `${window.location.origin}/api/v1/plugins/bb-sidebar/http/linear-upload?u=${encodeURIComponent(url)}`,
        )}
      />
    </div>
  ) : (
    <p className="text-sm italic text-muted-foreground">No description.</p>
  );
}
