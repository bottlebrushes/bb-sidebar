// Linear's marks for the board and the header chip: its logo, its
// workflow-state glyph, its priority bars, and a person's initials.
import type { BoardColumn } from "../contract";
import { cn } from "../../lib/utils";
import { CATEGORY_DOT } from "./SubCardList";

/** Linear's logomark (Simple Icons, CC0); inherits the text color. */
export function LinearLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-3.5 shrink-0", className)} fill="currentColor">
      <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" />
    </svg>
  );
}

/**
 * Linear's workflow-state glyph for a card's column: the shape says the state
 * type (dashed = backlog, empty = todo, half = in progress, check = done,
 * cross = canceled) and the color is the team's color for that exact state.
 */
export function StateIcon({ column }: { column: BoardColumn }) {
  const { category } = column;
  const color = column.color ?? CATEGORY_DOT[category];
  const done = category === "completed" || category === "canceled";
  return (
    <svg viewBox="0 0 14 14" className="size-3.5 shrink-0" role="img" aria-label={column.name}>
      <title>{column.name}</title>
      {done ? (
        <>
          <circle cx="7" cy="7" r="6.25" fill={color} />
          <path
            d={category === "completed" ? "M4.3 7.2 6.1 9l3.6-3.8" : "M4.8 4.8l4.4 4.4M9.2 4.8 4.8 9.2"}
            fill="none"
            stroke="var(--background, #fff)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <circle
          cx="7"
          cy="7"
          r="5.5"
          fill="none"
          stroke={color}
          strokeWidth="1.5"
          strokeDasharray={category === "backlog" ? "1.4 1.6" : undefined}
        />
      )}
      {category === "started" ? <path d="M7 3.5A3.5 3.5 0 0 1 7 10.5Z" fill={color} /> : null}
    </svg>
  );
}

export const PRIORITY: Record<number, { label: string; bars: number; className: string }> = {
  1: { label: "Urgent", bars: 3, className: "text-red-500" },
  2: { label: "High", bars: 3, className: "text-orange-500" },
  3: { label: "Medium", bars: 2, className: "text-muted-foreground" },
  4: { label: "Low", bars: 1, className: "text-muted-foreground" },
};

/** Linear's priority bars (urgent is a red "!"); nothing for no priority. */
export function PriorityMark({ priority }: { priority: number }) {
  const spec = PRIORITY[priority];
  if (!spec) return null;
  return (
    <span
      title={`${spec.label} priority`}
      aria-label={`${spec.label} priority`}
      className={cn("inline-flex h-3 items-end gap-px", spec.className)}
    >
      {priority === 1 ? (
        <span className="rounded-sm bg-red-500 px-0.5 text-[9px] font-bold leading-3 text-white">!</span>
      ) : (
        [1, 2, 3].map((bar) => (
          <span
            key={bar}
            className={cn("w-[3px] rounded-[1px] bg-current", bar > spec.bars && "opacity-25")}
            style={{ height: `${bar * 3 + 2}px` }}
          />
        ))
      )}
    </span>
  );
}

/** Up to two initials of a Linear user's name (or email). */
export function personInitials(name: string): string {
  return name
    .split(/[\s@.]+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}
