// The thread header's Linear chip: which Linear card a thread works on, read
// straight from the board, so the chip and the board cannot disagree. Long
// titles get a short AI label (Claude Haiku through the Account Pooler), and
// `GET /linear-upload` proxies Linear's login-only attachments with the API key.
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import type { BoardCard, BoardColumn, ChipCard } from "../contract";
import { CARD_CHIP_CHANNEL } from "../model";
import type { BoardStore, CardRow } from "./store";
import type { ThreadLinks } from "./thread-links";

const LINEAR_UPLOADS_HOST = "uploads.linear.app";
/** Titles longer than this get an AI short label in the header chip. */
const SHORT_TITLE_MIN_CHARS = 40;
const SHORT_TITLE_MODEL = "claude-haiku-4-5";
const SHORT_TITLE_PROMPT = `Rewrite the Linear issue title you are given as a short ticket label of at most 6 words and 40 characters.
Keep the specific feature, screen, or error it is about. Plain words, no quotes, no issue id, no trailing period.
Reply with only the label.`;

const messageResponseSchema = z.object({
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
});
const ACCOUNT_POOL_ROUTE_METHOD = "account-pool.v1.route";
const accountPoolRouteSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("routed"),
      baseUrl: z.string().url(),
      token: z.string().min(1),
    })
    .strict(),
  z.object({ kind: z.literal("unavailable") }).strict(),
]);
type AccountPoolRoute = z.infer<typeof accountPoolRouteSchema>;
const shortTitleCacheSchema = z.object({ title: z.string(), short: z.string() });

async function accountPoolRoute(bb: BbPluginApi): Promise<AccountPoolRoute | undefined> {
  const found = (
    await bb.sdk.plugins.experimental_discoverRpc({
      method: ACCOUNT_POOL_ROUTE_METHOD,
    })
  )[0];
  if (!found) return undefined;
  return bb.sdk.plugins.callRpc({
    pluginId: found.pluginId,
    method: ACCOUNT_POOL_ROUTE_METHOD,
    input: { api: "anthropic-messages" },
    outputSchema: accountPoolRouteSchema,
    signal: AbortSignal.timeout(10_000),
  });
}

export interface CardChip {
  chipCard(input: { threadId?: string; cardId?: string; projectId: string }): Promise<ChipCard>;
  chipCandidates(): Promise<{ columns: BoardColumn[]; cards: BoardCard[]; viewerId: string | null }>;
}

export function createCardChip(
  bb: BbPluginApi,
  store: BoardStore,
  threadLinks: ThreadLinks,
  linear: { apiKey(): Promise<string | null>; viewerId(): Promise<string | null> },
): CardChip {
  async function summarizeTitle(title: string): Promise<string> {
    const route = await accountPoolRoute(bb);
    if (!route || route.kind === "unavailable") throw new Error("No Claude subscription available.");
    const res = await fetch(`${route.baseUrl.replace(/\/+$/u, "")}/v1/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "anthropic-version": "2023-06-01",
        Authorization: `Bearer ${route.token}`,
      },
      body: JSON.stringify({
        model: SHORT_TITLE_MODEL,
        max_tokens: 40,
        system: SHORT_TITLE_PROMPT,
        messages: [{ role: "user", content: title }],
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`summarizer HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = messageResponseSchema.parse(await res.json());
    const short = data.content
      .map((part) => part.text ?? "")
      .join("")
      .trim()
      .replace(/^["']|["'.]$/gu, "");
    if (!short) throw new Error("summarizer returned no text");
    return short;
  }

  // One summary per card title at a time; a failure is not retried until reload.
  const pendingShortTitles = new Map<string, Promise<void>>();
  const failedShortTitles = new Set<string>();

  /** The cached short label, or null while one is generated in the background. */
  async function shortTitle(card: CardRow): Promise<string | null> {
    if (card.title.length <= SHORT_TITLE_MIN_CHARS) return null;
    const cacheKey = `short-title:${card.id}`;
    const cached = shortTitleCacheSchema.safeParse(await bb.storage.kv.get(cacheKey));
    if (cached.success && cached.data.title === card.title) return cached.data.short;
    const jobKey = `${card.id}\n${card.title}`;
    if (failedShortTitles.has(jobKey) || pendingShortTitles.has(jobKey)) return null;
    const job = summarizeTitle(card.title)
      .then(async (short) => {
        await bb.storage.kv.set(cacheKey, { title: card.title, short });
        // Every chip showing this card refetches once the label is stored.
        bb.realtime.publish(CARD_CHIP_CHANNEL, { cardId: card.id });
      })
      .catch((error: unknown) => {
        failedShortTitles.add(jobKey);
        bb.log.warn(
          `short title for ${card.linear_identifier ?? card.id} failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      })
      .finally(() => pendingShortTitles.delete(jobKey));
    pendingShortTitles.set(jobKey, job);
    return null;
  }

  /**
   * Where a thread without a card still gets a "No Linear card" chip: projects
   * linked to Linear, projects their card threads start in, and projects whose
   * threads have worked on a Linear card.
   */
  async function worksFromLinear(projectId: string): Promise<boolean> {
    if (!(await linear.apiKey())) return false;
    const linked = store.linkedProjects();
    if (!linked.length) return false;
    return (
      linked.some((project) => project.project_id === projectId || project.thread_project_id === projectId) ||
      threadLinks.worksFromLinear(projectId)
    );
  }

  async function chipCard(input: { threadId?: string; cardId?: string; projectId: string }): Promise<ChipCard> {
    const card = input.threadId ? store.cardByThread(input.threadId) : store.card(input.cardId ?? "");
    if (card) {
      // Local cards have no Linear issue to show.
      if (!card.linear_identifier) return { status: "hidden" };
      return {
        status: "card",
        card: store.toCard(card),
        column: store.toColumn(store.column(card.column_id)),
        shortTitle: await shortTitle(card),
      };
    }
    return (await worksFromLinear(input.projectId)) ? { status: "none" } : { status: "hidden" };
  }

  async function chipCandidates() {
    const linked = store.linkedProjects();
    return {
      columns: linked.flatMap((project) => store.columns(project.project_id).map((row) => store.toColumn(row))),
      // Descriptions load per card when a row is expanded.
      cards: linked.flatMap((project) =>
        store
          .projectCards(project.project_id)
          .filter((row) => row.linear_identifier)
          .map((row) => ({ ...store.toCard(row), description: "" })),
      ),
      viewerId: await linear.viewerId(),
    };
  }

  // Linear attachments (uploads.linear.app) answer 401 without the API key, so
  // the card dialog loads them through this route. Only that host is proxied,
  // and the CSP sandbox keeps an uploaded HTML/SVG file from running on bb's origin.
  bb.http.route("GET", "/linear-upload", async (c) => {
    let url: URL;
    try {
      url = new URL(c.req.query("u") ?? "");
    } catch {
      return c.text("Expected ?u=<Linear upload URL>", 400);
    }
    if (url.protocol !== "https:" || url.hostname !== LINEAR_UPLOADS_HOST) {
      return c.text("Only Linear upload URLs are proxied", 400);
    }
    const apiKey = await linear.apiKey();
    if (!apiKey) return c.text("Linear API key is not set", 503);
    const upstream = await fetch(url, { headers: { authorization: apiKey }, signal: AbortSignal.timeout(120_000) });
    const headers = new Headers({
      "content-type": upstream.headers.get("content-type") ?? "application/octet-stream",
      "cache-control": "private, max-age=3600",
      "content-security-policy": "sandbox; default-src 'none'; img-src 'self'; media-src 'self'",
      "x-content-type-options": "nosniff",
    });
    const length = upstream.headers.get("content-length");
    if (length) headers.set("content-length", length);
    return new Response(upstream.body, { status: upstream.status, headers });
  });

  return { chipCard, chipCandidates };
}
