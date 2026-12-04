// The card dialog's property row: status, priority and assignee, each a button
// opening a picker that writes through the board to Linear (moveCard,
// updateCard, setAssignee), then the issue's Linear project and labels.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { Icon } from "../../components/Icon";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/Popover";
import type { BoardCard, BoardColumn, boardRpcContract, CardOptions } from "../contract";
import { personInitials, PRIORITY, PriorityMark, StateIcon } from "./linear-glyphs";

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** A picker lists this many options before it offers a filter field. */
const FILTER_FROM = 8;

interface PickerOption {
  key: string;
  label: string;
  icon: ReactNode;
}

function PersonMark({ name }: { name: string | null }) {
  return name ? (
    <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-muted text-[8px] font-semibold text-foreground">
      {personInitials(name)}
    </span>
  ) : (
    <span className="inline-flex size-4 shrink-0 rounded-full border border-dashed border-muted-foreground" />
  );
}

/** One property: a button showing its value, opening a list to pick another. */
function PropertyPicker({
  label,
  value,
  options,
  disabled,
  onPick,
}: {
  label: string;
  value: { key: string; label: string; icon: ReactNode };
  /** Null while the options load. */
  options: PickerOption[] | null;
  disabled: boolean;
  onPick(key: string): void;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const shown = useMemo(() => {
    const wanted = filter.trim().toLowerCase();
    return wanted ? options?.filter((option) => option.label.toLowerCase().includes(wanted)) : options;
  }, [options, filter]);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setFilter("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={`${label}: ${value.label}`}
          title={`Change ${label.toLowerCase()}`}
          className="-mx-1.5 inline-flex h-7 items-center gap-1.5 rounded-md px-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50 data-[state=open]:bg-accent data-[state=open]:text-foreground"
        >
          {value.icon}
          {value.label}
        </button>
      </PopoverTrigger>
      <PopoverContent aria-label={label} className="w-56 p-1">
        {options && options.length >= FILTER_FROM ? (
          <input
            autoFocus
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={`${label}…`}
            aria-label={`Filter ${label.toLowerCase()}`}
            className="mb-1 h-8 w-full rounded-sm border-b border-border bg-transparent px-2 text-xs outline-none"
          />
        ) : null}
        <div className="max-h-72 overflow-y-auto">
          {shown === null || shown === undefined ? (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">Loading…</p>
          ) : shown.length === 0 ? (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">No matches</p>
          ) : (
            shown.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => {
                  setOpen(false);
                  setFilter("");
                  if (option.key !== value.key) onPick(option.key);
                }}
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
              >
                <span className="flex w-4 shrink-0 justify-center">{option.icon}</span>
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.key === value.key ? (
                  <Icon name="Check" className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                ) : null}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

const NO_PRIORITY_ICON = <span className="text-muted-foreground">—</span>;

const PRIORITY_OPTIONS: PickerOption[] = [0, 1, 2, 3, 4].map((priority) => ({
  key: String(priority),
  label: PRIORITY[priority]?.label ?? "No priority",
  icon: priority === 0 ? NO_PRIORITY_ICON : <PriorityMark priority={priority} />,
}));

const UNASSIGNED = "unassigned";

export function CardProperties({ card, column }: { card: BoardCard; column: BoardColumn }) {
  const rpc = useRpc<typeof boardRpcContract>();
  const [options, setOptions] = useState<CardOptions | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    rpc.call("cardOptions", { cardId: card.id }).then(
      (result) => live && setOptions(result),
      (cause: unknown) => live && setError(errorText(cause)),
    );
    return () => {
      live = false;
    };
  }, [rpc, card.id]);

  // The board publishes each write, and the chip refetches the card from it.
  async function write(change: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await change();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  const statusOptions = options?.columns.map((option) => ({
    key: option.id,
    label: option.name,
    icon: <StateIcon column={option} />,
  }));
  // Someone no longer on the team stays listed while the card is theirs.
  const people =
    card.assignee && options && !options.assignees.some((person) => person.id === card.assignee!.id)
      ? [card.assignee, ...options.assignees]
      : options?.assignees;
  const assigneeOptions = people && [
    { key: UNASSIGNED, label: "No assignee", icon: <PersonMark name={null} /> },
    ...people.map((person) => ({ key: person.id, label: person.name, icon: <PersonMark name={person.name} /> })),
  ];

  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <PropertyPicker
          label="Status"
          value={{ key: column.id, label: column.name, icon: <StateIcon column={column} /> }}
          options={statusOptions ?? null}
          disabled={busy}
          onPick={(columnId) => void write(() => rpc.call("moveCard", { cardId: card.id, columnId }))}
        />
        <PropertyPicker
          label="Priority"
          value={PRIORITY_OPTIONS[card.priority] ?? PRIORITY_OPTIONS[0]!}
          options={PRIORITY_OPTIONS}
          disabled={busy}
          onPick={(key) => void write(() => rpc.call("updateCard", { cardId: card.id, priority: Number(key) }))}
        />
        {card.linear ? (
          <PropertyPicker
            label="Assignee"
            value={{
              key: card.assignee?.id ?? UNASSIGNED,
              label: card.assignee?.name ?? "No assignee",
              icon: <PersonMark name={card.assignee?.name ?? null} />,
            }}
            options={assigneeOptions ?? null}
            disabled={busy}
            onPick={(key) =>
              void write(() =>
                rpc.call("setAssignee", { cardId: card.id, assigneeId: key === UNASSIGNED ? null : key }),
              )
            }
          />
        ) : null}
        {card.linearProject ? <span className="text-xs text-muted-foreground">{card.linearProject.name}</span> : null}
        {options?.labels.map((label) => (
          <span key={label.name} className="flex items-center gap-1 text-xs text-muted-foreground">
            <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: label.color }} />
            {label.name}
          </span>
        ))}
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
