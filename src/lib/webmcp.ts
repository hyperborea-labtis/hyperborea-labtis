// WebMCP (https://webmachinelearning.github.io/webmcp/): tools the page offers to an AI agent that runs in the
// reader's browser, through document.modelContext.registerTool() (older Chrome: navigator.modelContext).
//
// Only two read-only tools, both over what the site already publishes:
//   - search_articles: the same Pagefind index as /buscar (loaded only when a tool is actually called)
//   - get_article_markdown: the Markdown twin of a paper (src/lib/markdown-twin.ts)
// Nothing here writes, authenticates or sends anything: the journal has no accounts and no API besides the
// contact form, which is deliberately NOT exposed. The DOM-free logic lives here so it can be tested;
// src/scripts/webmcp.ts is the thin part that runs in the page.

export interface ToolResult {
  content: { type: "text"; text: string }[];
  isError?: boolean;
}

export interface Tool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<ToolResult>;
}

interface PagefindResult {
  data: () => Promise<{ url: string; excerpt: string; meta: { title?: string } }>;
}
export interface PagefindApi {
  search: (query: string) => Promise<{ results: PagefindResult[] }>;
}
export type FetchLike = (url: string) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

const ok = (text: string): ToolResult => ({ content: [{ type: "text", text }] });
const fail = (text: string): ToolResult => ({ content: [{ type: "text", text }], isError: true });

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 10;

export function clampLimit(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(value)));
}

/** Pagefind's excerpt is escaped text with <mark> around the matches: plain text for an agent. */
export function plainExcerpt(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, "&");
}

/** Pagefind indexes the built files (…/slug.html); the site serves them without the extension. */
export function canonicalUrl(url: string, origin: string): string {
  const u = new URL(url, origin);
  u.pathname = u.pathname.replace(/\.html$/, "");
  return u.href;
}

export function searchTool(load: () => Promise<PagefindApi | null>, origin: string): Tool {
  return {
    name: "search_articles",
    description:
      "Full-text search over the articles, issues and pages of Hyperborea, an open-access journal of essays and creative work on literature, visual arts, cinema and theatre. Searches the language of the current page (es, en or fr). Returns title, URL and an excerpt for each match.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Words to look for, e.g. an author, a title or a subject." },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: MAX_LIMIT,
          description: `How many results to return (default ${DEFAULT_LIMIT}).`,
        },
      },
      required: ["query"],
    },
    async execute(args) {
      const query = typeof args.query === "string" ? args.query.trim() : "";
      if (!query) return fail("A non-empty `query` string is required.");
      const api = await load();
      if (!api) return fail("The search index is not available on this build.");
      const found = await api.search(query);
      const results = await Promise.all(
        found.results.slice(0, clampLimit(args.limit)).map(async (r) => {
          const d = await r.data();
          return { title: d.meta.title ?? d.url, url: canonicalUrl(d.url, origin), excerpt: plainExcerpt(d.excerpt) };
        }),
      );
      return ok(JSON.stringify({ query, total: found.results.length, results }));
    },
  };
}

export function markdownTool(fetchFn: FetchLike, lang: string, origin: string): Tool {
  return {
    name: "get_article_markdown",
    description:
      "Returns the full text of one article of the journal as Markdown, with its citation data (author, issue, year, licence CC BY-NC-ND 3.0) in a YAML header. Use the last part of an article URL from search_articles as the slug, e.g. https://…/es/paper/aigokeros gives `aigokeros`.",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string", description: "Article slug: letters, digits, hyphens and underscores only." },
      },
      required: ["slug"],
    },
    async execute(args) {
      const slug = typeof args.slug === "string" ? args.slug : "";
      if (!/^[\w-]+$/.test(slug))
        return fail("`slug` must be the last part of an article URL (letters, digits, hyphens, underscores).");
      const res = await fetchFn(`${origin}/${lang}/paper/${slug}.md`);
      if (!res.ok)
        return fail(
          `No Markdown version of "${slug}" in language "${lang}" (HTTP ${res.status}, not found). Try the Spanish original under /es/.`,
        );
      return ok(await res.text());
    },
  };
}

interface ModelContextLike {
  registerTool: (tool: never) => unknown;
}
export interface Host {
  document: { modelContext?: ModelContextLike };
  navigator: { modelContext?: ModelContextLike };
}

/** Registers each tool where the browser offers WebMCP; returns how many were accepted (0 without WebMCP). */
export async function registerSiteTools(host: Host, tools: Pick<Tool, "name">[]): Promise<number> {
  const ctx = host.document.modelContext ?? host.navigator.modelContext;
  if (!ctx || typeof ctx.registerTool !== "function") return 0;
  let accepted = 0;
  for (const tool of tools) {
    try {
      await ctx.registerTool(tool as never);
      accepted++;
    } catch {
      // already registered, or an early implementation that rejects it: the other tools still matter
    }
  }
  return accepted;
}
