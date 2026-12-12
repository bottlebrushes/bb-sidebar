// The Linear card a chat works on, in its header. It reads the board, so the
// chip and the board always show the same card. Clicking opens the card:
// status, priority and assignee (each editable), description, Open in Linear,
// and (for an existing chat) Change card and Unlink. Without a card, where the
// project works from Linear, it reads "No Linear card" and opens a picker of
// the board's Linear cards. A card page (a chat not started yet) shows the
// same chip for its card.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { UrlLink, useRealtime, useRpc } from "@get-bb/plugin-sdk/app";
import type { ThreadHeaderActionProps } from "../../bb-sdk";
import { Icon } from "../../components/Icon";
import { Tooltip } from "../../components/Tooltip";
import { cn } from "../../lib/utils";
import { usePortalScopeProps } from "../../lib/portal-scope";
import type { boardRpcContract, ChipCard } from "../contract";
import { BOARD_CHANNEL, CARD_CHIP_CHANNEL } from "../model";
import { CardDescription, chipButtonClass, chipGhostButtonClass, chipPrimaryButtonClass } from "./card-details";
import { CardExplorer } from "./CardExplorer";
import { CardProperties } from "./CardProperties";
import { LinearLogo } from "./linear-glyphs";

/** The chip's chat: an existing thread, or the card page of a chat about to start. */
type ChipSubject = { threadId: string } | { cardId: string };

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

function useChipCard(subject: ChipSubject, projectId: string) {
  const rpc = useRpc<typeof boardRpcContract>();
  const [chip, setChip] = useState<ChipCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const threadId = "threadId" in subject ? subject.threadId : null;
  const cardId = "cardId" in subject ? subject.cardId : null;
  const refetch = useCallback(() => {
    const input = threadId ? { threadId, projectId } : { cardId: cardId!, projectId };
    rpc.call("chipCard", input).then(
      (result) => {
        setChip(result);
        setError(null);
      },
      (cause: unknown) => setError(errorText(cause)),
    );
  }, [rpc, threadId, cardId, projectId]);
  useEffect(refetch, [refetch]);
  useRealtime(BOARD_CHANNEL, refetch);
  const shownCardId = chip?.status === "card" ? chip.card.id : null;
  useRealtime(
    CARD_CHIP_CHANNEL,
    useCallback(
      (payload: unknown) => {
        if (shownCardId && (payload as { cardId?: unknown } | null)?.cardId === shownCardId) refetch();
      },
      [shownCardId, refetch],
    ),
  );
  return { chip, error, threadId };
}

function ChipDialog({ onClose, children }: { onClose(): void; children: ReactNode }) {
  const portalScope = usePortalScopeProps();
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay {...portalScope} className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content
          {...portalScope}
          aria-describedby={undefined}
          className="fixed left-1/2 top-[10vh] z-50 box-border flex max-h-[80vh] w-[calc(100%_-_2rem)] max-w-2xl -translate-x-1/2 flex-col gap-4 overflow-y-auto rounded-xl border border-border bg-popover p-6 text-popover-foreground shadow-lg outline-none"
        >
          {children}
          <Dialog.Close
            aria-label="Close"
            className="absolute right-4 top-4 rounded-sm p-1 text-muted-foreground opacity-70 hover:bg-accent hover:text-foreground hover:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <Icon name="Close" className="size-4" aria-hidden />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** The chat's card, with Open in Linear and, once the chat exists, Change card and Unlink. */
function CardView({
  chip,
  threadId,
  onChange,
}: {
  chip: Extract<ChipCard, { status: "card" }>;
  threadId: string | null;
  onChange(): void;
}) {
  const rpc = useRpc<typeof boardRpcContract>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { card, column } = chip;

  async function unlink() {
    setBusy(true);
    try {
      await rpc.call("linkThread", { cardId: card.id, threadId: null });
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="grid gap-1.5">
        <p className="text-xs text-muted-foreground">
          {card.linear?.identifier}
          {threadId ? " · linked to this chat" : " · the chat you start here will be linked to it"}
        </p>
        <Dialog.Title className="pr-6 text-base font-semibold leading-snug">{card.title}</Dialog.Title>
        <CardProperties card={card} column={column} />
      </div>
      <CardDescription card={card} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex flex-wrap justify-end gap-2">
        {threadId ? (
          <>
            <button type="button" className={chipGhostButtonClass} disabled={busy} onClick={() => void unlink()}>
              Unlink
            </button>
            <button type="button" className={chipButtonClass} onClick={onChange}>
              Change card
            </button>
          </>
        ) : null}
        {card.linear ? (
          // A link, so Cmd/Ctrl-click opens Linear in a browser tab; a plain click follows bb's link preference.
          <UrlLink href={card.linear.url} className={chipPrimaryButtonClass}>
            <Icon name="ExternalLink" className="size-3.5" aria-hidden />
            Open in Linear
          </UrlLink>
        ) : null}
      </div>
    </>
  );
}

function LinearCardChip({
  subject,
  projectId,
  isCompactViewport,
}: {
  subject: ChipSubject;
  projectId: string;
  isCompactViewport: boolean;
}) {
  const { chip, error, threadId } = useChipCard(subject, projectId);
  const [open, setOpen] = useState(false);
  const [exploring, setExploring] = useState(false);

  // Nothing until the server answers, so a project without Linear never flashes a chip.
  if (!error && (chip === null || chip.status === "hidden")) return null;

  let content: ReactNode;
  let label: string;
  if (error) {
    content = <span>Linear error</span>;
    label = `Linear card failed to load: ${error}`;
  } else if (chip?.status === "card") {
    content = (
      <>
        <span className="shrink-0 whitespace-nowrap tabular-nums text-foreground">{chip.card.linear?.identifier}</span>
        {isCompactViewport ? null : <span className="min-w-0 truncate">{chip.shortTitle ?? chip.card.title}</span>}
      </>
    );
    label = `Linear card ${chip.card.linear?.identifier} (${chip.column.name}): ${chip.card.title}`;
  } else {
    content = <span>{isCompactViewport ? "No card" : "No Linear card"}</span>;
    label = "No Linear card linked: pick one";
  }

  const close = () => {
    setOpen(false);
    setExploring(false);
  };
  const showExplorer = threadId !== null && (exploring || chip?.status === "none");

  return (
    <>
      <Tooltip label={label} side="bottom">
        <button
          type="button"
          aria-label={label}
          onClick={() => setOpen(true)}
          className={cn(
            "flex h-7 min-w-0 max-w-full items-center gap-1.5 rounded-full border border-border px-2 text-2xs text-muted-foreground",
            "hover:bg-accent hover:text-foreground",
            chip?.status === "none" && "border-dashed",
          )}
        >
          <LinearLogo className={chip?.status === "card" ? "text-foreground" : undefined} />
          {content}
        </button>
      </Tooltip>
      {open ? (
        <ChipDialog onClose={close}>
          {chip?.status === "card" && !showExplorer ? (
            <CardView chip={chip} threadId={threadId} onChange={() => setExploring(true)} />
          ) : showExplorer && threadId ? (
            <>
              <div className="grid gap-1">
                <Dialog.Title className="text-base font-semibold">
                  {chip?.status === "card" ? "Change Linear card" : "Link a Linear card"}
                </Dialog.Title>
                <p className="text-xs text-muted-foreground">
                  {chip?.status === "card"
                    ? `Linked to ${chip.card.linear?.identifier}. Pick another to replace it.`
                    : "No Linear card is linked to this chat. Pick one to link it."}
                </p>
              </div>
              <CardExplorer threadId={threadId} projectId={projectId} onLinked={() => setExploring(false)} />
            </>
          ) : (
            <Dialog.Title className="text-sm text-muted-foreground">{error ?? "Loading…"}</Dialog.Title>
          )}
        </ChipDialog>
      ) : null}
    </>
  );
}

/** Thread header action: the thread's Linear card. */
export function ThreadLinearCardChip({ threadId, projectId, isCompactViewport }: ThreadHeaderActionProps) {
  return <LinearCardChip subject={{ threadId }} projectId={projectId} isCompactViewport={isCompactViewport} />;
}

/** A card page's header: the card its chat will be linked to. */
export function DraftLinearCardChip({ cardId, projectId }: { cardId: string; projectId: string }) {
  return (
    <LinearCardChip
      subject={{ cardId }}
      projectId={projectId}
      isCompactViewport={window.matchMedia("(max-width: 640px), (pointer: coarse)").matches}
    />
  );
}
