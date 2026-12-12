import { useEffect, useState } from "react";
import { experimental_useSidebarThreads as useSidebarThreads, useRpc } from "@get-bb/plugin-sdk/app";
import { toast } from "../../lib/toast";
import type { BoardProject, boardRpcContract } from "../contract";
import { primaryClass, selectClass } from "./settings-classes";

/**
 * Where the card page starts this project's card threads: a bb project (the
 * card's own by default) and an environment provider (a git worktree by
 * default), e.g. Linear cards filed against one repo but worked in a monorepo
 * on boxes.dev.
 */
export function CardThreadDefaultsEditor({
  projectId,
  boardProject,
}: {
  projectId: string;
  boardProject: BoardProject | null;
}) {
  const rpc = useRpc<typeof boardRpcContract>();
  const { projects } = useSidebarThreads();
  const [threadProjectId, setThreadProjectId] = useState(boardProject?.threadProjectId ?? "");
  const [environmentId, setEnvironmentId] = useState(boardProject?.threadEnvironmentProviderId ?? "");
  const [providers, setProviders] = useState<Array<{ id: string; displayName: string }>>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    rpc.call("listEnvironmentProviders", { projectId: threadProjectId || projectId }).then(
      (result) => live && setProviders(result),
      (caught: unknown) =>
        live &&
        toast.error("Could not list environments", {
          description: caught instanceof Error ? caught.message : undefined,
        }),
    );
    return () => {
      live = false;
    };
  }, [rpc, projectId, threadProjectId]);

  const save = () => {
    setSaving(true);
    rpc
      .call("setCardThreadDefaults", {
        projectId,
        threadProjectId: threadProjectId || null,
        threadEnvironmentProviderId: environmentId || null,
      })
      .then(
        () => toast.success("Card thread defaults saved"),
        (caught: unknown) =>
          toast.error("Could not save card thread defaults", {
            description: caught instanceof Error ? caught.message : undefined,
          }),
      )
      .finally(() => setSaving(false));
  };

  return (
    <div className="mt-3 border-t border-border pt-3">
      <p className="text-xs font-medium text-foreground">Card threads</p>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Where a card's thread starts from its card page. The composer still lets you change both.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select
          aria-label="Card thread project"
          value={threadProjectId}
          disabled={saving}
          className={selectClass}
          onChange={(event) => setThreadProjectId(event.target.value)}
        >
          <option value="">This project</option>
          {projects
            .filter((project) => project.id !== projectId)
            .map((project) => (
              <option key={project.id} value={project.id}>
                {project.isPersonal ? "Personal" : project.name}
              </option>
            ))}
        </select>
        <select
          aria-label="Card thread environment"
          value={environmentId}
          disabled={saving}
          className={selectClass}
          onChange={(event) => setEnvironmentId(event.target.value)}
        >
          <option value="">Worktree</option>
          {providers
            // The worktree is the default above; it needs its own default-branch input.
            .filter((provider) => provider.id !== "git-worktree")
            .map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.displayName}
              </option>
            ))}
          {environmentId && !providers.some((provider) => provider.id === environmentId) ? (
            <option value={environmentId}>{environmentId}</option>
          ) : null}
        </select>
        <button type="button" disabled={saving} className={primaryClass} onClick={save}>
          Save card threads
        </button>
      </div>
    </div>
  );
}
