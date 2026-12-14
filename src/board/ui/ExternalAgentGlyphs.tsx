import { useBbNavigate } from "@get-bb/plugin-sdk/app";
import { Icon } from "../../components/Icon";
import { cn } from "../../lib/utils";
import type { SidebarIndicator } from "../../RuntimeOverlays";
import { StatusGlyph } from "../../StatusGlyph";
import { TRAILING_GLYPH_BOX_CLASS } from "../../StatusSlot";
import type { ExternalAgent } from "../contract";

/**
 * The thread glyph each outside-agent status borrows, so the board keeps one
 * vocabulary: the blue working pulse, the raised hand of a thread waiting for
 * input, and the red circle-x of a failed turn.
 */
const STATUS: Record<ExternalAgent["status"], { indicator: SidebarIndicator; label: string }> = {
  working: { indicator: "runtime", label: "working" },
  waiting: { indicator: "waiting-for-input", label: "waiting for input" },
  failed: { indicator: "unread-error", label: "failed" },
};

/**
 * A card an agent works outside bb threads (e.g. auto-daniel from Slack): a
 * robot where a thread's provider glyph sits, opening where the work happens
 * when the agent gave a link, and its status where a thread's status sits.
 */
export function ExternalAgentGlyphs({ agent }: { agent: ExternalAgent }) {
  const navigate = useBbNavigate();
  const label = `Handled by ${agent.agent}`;
  const { indicator, label: status } = STATUS[agent.status];
  const robot = <Icon name="Bot" aria-hidden className="size-3 text-muted-foreground/70" />;
  return (
    <>
      {agent.url ? (
        <button
          type="button"
          title={label}
          aria-label={label}
          onClick={(event) => {
            event.stopPropagation();
            navigate.openUrl(agent.url!);
          }}
          // The card opens on Enter and Space; this button opens the agent's link instead.
          onKeyDown={(event) => event.stopPropagation()}
          className={cn(
            TRAILING_GLYPH_BOX_CLASS,
            "size-3 rounded outline-none focus-visible:ring-1 focus-visible:ring-ring",
          )}
        >
          {robot}
        </button>
      ) : (
        <span role="img" title={label} aria-label={label} className={cn(TRAILING_GLYPH_BOX_CLASS, "size-3")}>
          {robot}
        </span>
      )}
      <span title={`${agent.agent}: ${status}`} className="inline-flex shrink-0">
        <StatusGlyph indicator={indicator} label={`${agent.agent} ${status}`} className="size-2.5" />
      </span>
    </>
  );
}
