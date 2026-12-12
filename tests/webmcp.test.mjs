import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clampLimit,
  canonicalUrl,
  plainExcerpt,
  searchTool,
  markdownTool,
  registerSiteTools,
} from "../src/lib/webmcp.ts";

const origin = "https://hyperborea-labtis.org";
const text = (r) => r.content[0].text;

const hit = (n) => ({
  data: async () => ({
    url: `/es/paper/t${n}`,
    excerpt: `un <mark>fragmento</mark> &amp; ${n}`,
    meta: { title: `Título ${n}` },
  }),
});
const pagefind = (n) => ({ search: async () => ({ results: Array.from({ length: n }, (_, i) => hit(i + 1)) }) });

test("clampLimit: 5 by default, never below 1 or above 10, and junk falls back to the default", () => {
  assert.equal(clampLimit(undefined), 5);
  assert.equal(clampLimit(0), 1);
  assert.equal(clampLimit(99), 10);
  assert.equal(clampLimit(3.7), 3);
  assert.equal(clampLimit("x"), 5);
});

test("plainExcerpt: drops the <mark> tags and decodes the entities Pagefind escapes", () => {
  assert.equal(
    plainExcerpt("un <mark>fragmento</mark> &amp; &quot;más&quot; &lt;b&gt; &#39;x&#39;"),
    `un fragmento & "más" <b> 'x'`,
  );
});

test("search_articles: describes itself and requires a query", () => {
  const tool = searchTool(async () => pagefind(1), origin);
  assert.equal(tool.name, "search_articles");
  assert.ok(tool.description.length > 20);
  assert.deepEqual(tool.inputSchema.required, ["query"]);
  assert.equal(tool.inputSchema.properties.limit.maximum, 10);
});

test("search_articles: returns title, absolute url and a plain excerpt, at most `limit` results", async () => {
  const tool = searchTool(async () => pagefind(8), origin);
  const out = JSON.parse(text(await tool.execute({ query: "cine", limit: 2 })));
  assert.equal(out.total, 8);
  assert.equal(out.results.length, 2);
  assert.deepEqual(out.results[0], { title: "Título 1", url: `${origin}/es/paper/t1`, excerpt: "un fragmento & 1" });
});

test("search_articles: an empty or missing query is an error the agent can read, and does not search", async () => {
  let searched = false;
  const tool = searchTool(async () => ({ search: async () => ((searched = true), { results: [] }) }), origin);
  for (const args of [{}, { query: "   " }, { query: 5 }]) {
    const r = await tool.execute(args);
    assert.equal(r.isError, true);
    assert.match(text(r), /query/i);
  }
  assert.equal(searched, false);
});

test("search_articles: no search index (dev build) is reported as an error, not a crash", async () => {
  const r = await searchTool(async () => null, origin).execute({ query: "cine" });
  assert.equal(r.isError, true);
  assert.match(text(r), /index/i);
});

test("get_article_markdown: fetches the twin of the page's own language and returns it", async () => {
  const calls = [];
  const fetchFn = async (url) => (calls.push(url), { ok: true, status: 200, text: async () => "# Título\n" });
  const r = await markdownTool(fetchFn, "es", origin).execute({ slug: "aigokeros" });
  assert.deepEqual(calls, [`${origin}/es/paper/aigokeros.md`]);
  assert.equal(text(r), "# Título\n");
  assert.equal(r.isError, undefined);
});

test("get_article_markdown: a slug that could leave the paper folder is refused without fetching", async () => {
  let fetched = false;
  const fetchFn = async () => ((fetched = true), { ok: true, status: 200, text: async () => "" });
  const tool = markdownTool(fetchFn, "es", origin);
  for (const slug of ["../admin/config", "a/b", "x.md", "", "http://evil.test/x", undefined]) {
    const r = await tool.execute({ slug });
    assert.equal(r.isError, true, String(slug));
  }
  assert.equal(fetched, false);
});

test("get_article_markdown: a missing twin says so (404) instead of returning the error page", async () => {
  const fetchFn = async () => ({ ok: false, status: 404, text: async () => "<html>404</html>" });
  const r = await markdownTool(fetchFn, "fr", origin).execute({ slug: "no-existe" });
  assert.equal(r.isError, true);
  assert.match(text(r), /404|not found/i);
  assert.doesNotMatch(text(r), /<html>/);
});

test("registerSiteTools: uses document.modelContext, else navigator.modelContext, else does nothing", async () => {
  const mk = () => {
    const names = [];
    return { names, ctx: { registerTool: async (t) => void names.push(t.name) } };
  };
  const a = mk();
  assert.equal(await registerSiteTools({ document: { modelContext: a.ctx }, navigator: {} }, []), 0);
  const tools = [{ name: "one" }, { name: "two" }];
  assert.equal(await registerSiteTools({ document: { modelContext: a.ctx }, navigator: {} }, tools), 2);
  assert.deepEqual(a.names, ["one", "two"]);
  const b = mk();
  assert.equal(await registerSiteTools({ document: {}, navigator: { modelContext: b.ctx } }, tools), 2);
  assert.equal(await registerSiteTools({ document: {}, navigator: {} }, tools), 0);
});

test("registerSiteTools: a tool that fails to register (duplicate, old browser) does not stop the others", async () => {
  const names = [];
  const ctx = {
    registerTool: async (t) => (t.name === "bad" ? Promise.reject(new Error("dup")) : void names.push(t.name)),
  };
  const n = await registerSiteTools({ document: { modelContext: ctx }, navigator: {} }, [
    { name: "bad" },
    { name: "good" },
  ]);
  assert.equal(n, 1);
  assert.deepEqual(names, ["good"]);
});

test("canonicalUrl: Pagefind indexes the built files (…/slug.html); agents get the address the site actually uses", () => {
  assert.equal(canonicalUrl("/es/paper/aigokeros.html", origin), `${origin}/es/paper/aigokeros`);
  assert.equal(canonicalUrl("/es.html", origin), `${origin}/es`);
  assert.equal(canonicalUrl("/es/paper/aigokeros", origin), `${origin}/es/paper/aigokeros`);
  assert.equal(canonicalUrl("/es/paper/x.html#nota-1", origin), `${origin}/es/paper/x#nota-1`);
});

test("search_articles: result URLs are canonical (no .html)", async () => {
  const api = {
    search: async () => ({
      results: [{ data: async () => ({ url: "/es/paper/t1.html", excerpt: "x", meta: { title: "T" } }) }],
    }),
  };
  const out = JSON.parse((await searchTool(async () => api, origin).execute({ query: "x" })).content[0].text);
  assert.equal(out.results[0].url, `${origin}/es/paper/t1`);
});
