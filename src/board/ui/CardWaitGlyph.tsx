import { Icon } from "../../components/Icon";
import { cn } from "../../lib/utils";
import { StatusGlyph, syncWorkingPulse } from "../../StatusGlyph";
import { statusToneClass } from "../../StatusSlot";
import type { CardWait } from "../contract";

/** "5:35 PM" today, "Fri 9:00 AM" on another day. */
function wakeTime(at: number, now: number): string {
  const when = new Date(at);
  const time = when.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return when.toDateString() === new Date(now).toDateString()
    ? time
    : `${when.toLocaleDateString([], { weekday: "short" })} ${time}`;
}

/**
 * The trailing glyph of a card whose thread is idle, from what it waits on
 * (card-waits.ts on the server): an hourglass, in the working glyph's blue
 * and breathing like it, while something else will wake it (a scheduled
 * message, a PR watch, a child thread, a release), and the green dot when it
 * needs the user, including a thread that stalled with nothing to wake it.
 * The reason is in the tooltip.
 */
export function CardWaitGlyph({ wait, now, className }: { wait: CardWait; now: number; className?: string }) {
  if (wait.kind === "scheduled" || wait.kind === "event") {
    const when = wait.kind === "scheduled" && wait.wakesAt ? `Wakes ${wakeTime(wait.wakesAt, now)}` : "Waiting";
    const label = wait.reason ? `${when}: ${wait.reason}` : when;
    return (
      <span title={label} className="bb-sidebar-working-pulse inline-flex shrink-0" onAnimationStart={syncWorkingPulse}>
        <Icon name="Hourglass" aria-label={label} className={cn("shrink-0", statusToneClass("runtime"), className)} />
      </span>
    );
  }
  const label =
    wait.kind === "stalled"
      ? "Needs you: its turn ended with nothing that will wake it"
      : `Needs you${wait.reason ? `: ${wait.reason}` : ""}`;
  return (
    <span title={label} className="inline-flex shrink-0">
      <StatusGlyph indicator="unread-success" label={label} className={className} />
    </span>
  );
}
