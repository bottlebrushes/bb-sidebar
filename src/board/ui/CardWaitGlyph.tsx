import { Icon } from "../../components/Icon";
import { cn } from "../../lib/utils";
import { StatusGlyph, syncWorkingPulse } from "../../StatusGlyph";
import { statusToneClass } from "../../StatusSlot";
import type { CardWait } from "../contract";
import { waitAge } from "../model";

/** "5:35 PM" today, "Fri 9:00 AM" on another day. */
function wakeTime(at: number, now: number): string {
  const when = new Date(at);
  const time = when.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return when.toDateString() === new Date(now).toDateString()
    ? time
    : `${when.toLocaleDateString([], { weekday: "short" })} ${time}`;
}

/** "for 30h", "for 3d": how long the thread has been waiting, once it is a day or more. */
function waitedFor(since: number | null, now: number): string {
  const hours = Math.floor((now - (since ?? now)) / 3_600_000);
  return hours < 24 ? "" : hours < 72 ? ` for ${hours}h` : ` for ${Math.floor(hours / 24)}d`;
}

/**
 * The trailing glyph of a card whose thread is idle, from what it waits on
 * (card-waits.ts on the server). While something else will wake it (a
 * scheduled message, a PR watch, a child thread, a release): an hourglass in
 * the working glyph's blue, breathing like it; yellow once it has waited 24
 * hours; past 48 hours the failure circle-x, since a wait that long needs the
 * user. The green dot when it needs the user, including a thread that stalled
 * with nothing to wake it. The reason is in the tooltip.
 */
export function CardWaitGlyph({ wait, now, className }: { wait: CardWait; now: number; className?: string }) {
  const age = waitAge(wait, now);
  if (age) {
    const when = wait.kind === "scheduled" && wait.wakesAt ? `Wakes ${wakeTime(wait.wakesAt, now)}` : "Waiting";
    const label = `${when}${waitedFor(wait.waitingSince, now)}${wait.reason ? `: ${wait.reason}` : ""}`;
    if (age === "overdue") {
      return (
        <span title={label} className="inline-flex shrink-0">
          <StatusGlyph indicator="stalled" label={label} className={className} />
        </span>
      );
    }
    const tone = statusToneClass(age === "late" ? "host-waking" : "runtime");
    return (
      <span title={label} className="bb-sidebar-working-pulse inline-flex shrink-0" onAnimationStart={syncWorkingPulse}>
        <Icon name="Hourglass" aria-label={label} className={cn("shrink-0", tone, className)} />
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
