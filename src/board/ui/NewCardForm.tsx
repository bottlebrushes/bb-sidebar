// The form a column's + opens: a card title and, in a column several projects
// share, the project the card goes to.
import { useEffect, useRef, useState } from "react";
import type { LayoutColumn } from "../layout";
import { ToolbarSelect } from "./ToolbarSelect";

export function NewCardForm({
  column,
  projectNames,
  draft,
  onChange,
  onCancel,
  onSubmit,
}: {
  column: LayoutColumn;
  projectNames: Readonly<Record<string, string>>;
  draft: { key: string; projectId: string; title: string };
  onChange(next: { key: string; projectId: string; title: string }): void;
  onCancel(): void;
  onSubmit(): Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const projectIds = Object.keys(column.columnIdByProject);
  // A press anywhere outside the form drops the draft, like Escape; a save in flight finishes first.
  useEffect(() => {
    if (busy) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!formRef.current?.contains(event.target as Node)) onCancel();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [busy, onCancel]);
  return (
    <form
      ref={formRef}
      className="mx-1.5 mb-1 flex flex-col gap-1 rounded-md border border-ring bg-background p-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!draft.title.trim() || busy) return;
        setBusy(true);
        onSubmit()
          .catch(() => {})
          .finally(() => setBusy(false));
      }}
    >
      <input
        autoFocus
        aria-label="New card title"
        placeholder="Card title"
        value={draft.title}
        disabled={busy}
        onChange={(event) => onChange({ ...draft, title: event.target.value })}
        onKeyDown={(event) => {
          if (event.key === "Escape") onCancel();
        }}
        className="w-full bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
      />
      {projectIds.length > 1 ? (
        <ToolbarSelect
          aria-label="Project for the new card"
          value={draft.projectId}
          onChange={(event) => onChange({ ...draft, projectId: event.target.value })}
        >
          {projectIds.map((id) => (
            <option key={id} value={id}>
              {projectNames[id] ?? id}
            </option>
          ))}
        </ToolbarSelect>
      ) : null}
    </form>
  );
}
