import type { BbPluginApi } from "@get-bb/plugin-sdk";
import {
  pausedHosts,
  threadStates,
  type HostLifecycleRow,
  type RuntimeOverlaySnapshot,
  type ThreadRuntimeRow,
} from "./runtime-overlays";

/** Every open window polls this; one listing serves them all for a few seconds. */
const CACHE_MS = 3_000;

/** The `getRuntimeOverlays` RPC: machine waits and stuck queues, which bb's sidebar snapshot leaves out. */
export function createRuntimeOverlayLookup(bb: BbPluginApi) {
  const queuedSince = new Map<string, number>();
  let cached: RuntimeOverlaySnapshot = { threads: [], hosts: [] };
  let listedAt = -Infinity;
  let pending: Promise<RuntimeOverlaySnapshot> | null = null;

  async function list(): Promise<RuntimeOverlaySnapshot> {
    const threads: ThreadRuntimeRow[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const page = await bb.sdk.threads.list({ archived: false, includeHidden: true, limit: pageSize, offset });
      threads.push(...page);
      if (page.length < pageSize) break;
    }
    const hosts: readonly HostLifecycleRow[] = await bb.sdk.hosts.list();
    const now = Date.now();
    // A queue of messages scheduled for later is a thread waiting on purpose; only read the queue when some
    // stopped thread has one.
    const scheduledOnly = new Set<string>();
    if (threads.some((thread) => thread.queuedWork === "waiting")) {
      const due = new Set<string>();
      for (const message of await bb.sdk.threads.queue.list()) {
        if (message.sendAt !== null && message.sendAt > now) scheduledOnly.add(message.threadId);
        else due.add(message.threadId);
      }
      for (const threadId of due) scheduledOnly.delete(threadId);
    }
    return { threads: threadStates(threads, now, queuedSince, scheduledOnly), hosts: pausedHosts(hosts) };
  }

  return function getRuntimeOverlays(): Promise<RuntimeOverlaySnapshot> {
    if (pending) return pending;
    if (Date.now() - listedAt < CACHE_MS) return Promise.resolve(cached);
    pending = list()
      .then((snapshot) => {
        cached = snapshot;
        listedAt = Date.now();
        return snapshot;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  };
}
