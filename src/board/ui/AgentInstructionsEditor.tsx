import { useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { toast } from "../../lib/toast";
import type { BoardProject, boardRpcContract } from "../contract";
import { primaryClass, selectClass } from "./settings-classes";

/**
 * What the board tells the agents of threads that work this project's cards:
 * keep the card current (move it to the start column when work begins), plus
 * this board's own workflow. On by default for a Linear-linked project.
 */
export function AgentInstructionsEditor({
  projectId,
  boardProject,
}: {
  projectId: string;
  boardProject: BoardProject | null;
}) {
  const rpc = useRpc<typeof boardRpcContract>();
  const initial = boardProject?.agentInstructionsEnabled;
  const [mode, setMode] = useState(initial === null || initial === undefined ? "default" : initial ? "on" : "off");
  const [text, setText] = useState(boardProject?.agentInstructions ?? "");
  const [saving, setSaving] = useState(false);
  const linked = boardProject?.linear !== null && boardProject?.linear !== undefined;

  const save = () => {
    setSaving(true);
    rpc
      .call("setAgentInstructions", {
        projectId,
        enabled: mode === "default" ? null : mode === "on",
        text: text.trim() || null,
      })
      .then(
        () => toast.success("Agent instructions saved"),
        (caught: unknown) =>
          toast.error("Could not save agent instructions", {
            description: caught instanceof Error ? caught.message : undefined,
          }),
      )
      .finally(() => setSaving(false));
  };

  return (
    <div className="mt-3 border-t border-border pt-3">
      <p className="text-xs font-medium text-foreground">Agent instructions</p>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Threads that work this board's cards are told to move their card to the start column as soon as they begin and
        to keep it current. Add this board's workflow below, e.g. which column a pull request or a release moves the
        card to. New threads get the change.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select
          aria-label="Agent instructions"
          value={mode}
          disabled={saving}
          className={selectClass}
          onChange={(event) => setMode(event.target.value)}
        >
          <option value="default">
            Default ({linked ? "on" : "off"} for {linked ? "Linear" : "local"} boards)
          </option>
          <option value="on">On</option>
          <option value="off">Off</option>
        </select>
        <button type="button" disabled={saving} className={primaryClass} onClick={save}>
          Save agent instructions
        </button>
      </div>
      <textarea
        aria-label="Board workflow for agents"
        value={text}
        disabled={saving}
        maxLength={8000}
        rows={4}
        placeholder="Workflow, e.g. Open a pull request: move to QA. Merged to main: Staging. Released: Production."
        className="mt-2 w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground outline-none focus:border-ring focus:ring-1 focus:ring-ring disabled:opacity-50"
        onChange={(event) => setText(event.target.value)}
      />
    </div>
  );
}
