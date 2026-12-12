import { Popover, PopoverContent, PopoverTrigger } from "../../components/Popover";

/** The board toolbar's column picker: which columns show, in board order. */
export function ColumnFilter({
  options,
  onToggle,
  onShowAll,
}: {
  options: Array<{ key: string; name: string; hidden: boolean; count: number }>;
  onToggle(name: string): void;
  onShowAll(): void;
}) {
  const hidden = options.filter((option) => option.hidden);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="h-6 shrink-0 rounded border border-border bg-background px-1.5 text-[11px] text-foreground hover:bg-accent"
        >
          Columns{hidden.length ? ` · ${hidden.length} hidden` : ""}
        </button>
      </PopoverTrigger>
      <PopoverContent aria-label="Columns" className="w-56 p-1">
        <ul className="flex max-h-80 flex-col overflow-y-auto">
          {options.map((option) => (
            <li key={option.key}>
              <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-accent">
                <input type="checkbox" checked={!option.hidden} onChange={() => onToggle(option.name)} />
                <span className="min-w-0 flex-1 truncate">{option.name}</span>
                <span className="tabular-nums text-muted-foreground">{option.count}</span>
              </label>
            </li>
          ))}
        </ul>
        {hidden.length ? (
          <button
            type="button"
            onClick={onShowAll}
            className="mt-1 w-full rounded px-2 py-1 text-left text-xs text-muted-foreground hover:bg-accent"
          >
            Show all columns
          </button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
