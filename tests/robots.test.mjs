import { test } from "node:test";
import assert from "node:assert/strict";
import { robotsTxt, AI_SEARCH_CRAWLERS, AI_TRAINING_CRAWLERS } from "../src/lib/robots.ts";

const site = "https://hyperborea-labtis.org";
const on = robotsTxt({ site, indexable: true });
const off = robotsTxt({ site, indexable: false });

/** The rules of the group that names `agent`, as lines. */
function group(txt, agent) {
  const blocks = txt.split(/\n\s*\n/);
  const block = blocks.find((b) => b.split("\n").some((l) => l.toLowerCase() === `user-agent: ${agent}`.toLowerCase()));
  return block ? block.split("\n").filter((l) => l && !l.startsWith("#")) : null;
}

test("a non-indexable build (dev domain, previews) disallows everything and says nothing else", () => {
  assert.equal(off, "User-agent: *\nDisallow: /\n");
});

test("the production build declares the licence preference as Content Signals: search and AI answers yes, training no", () => {
  const star = group(on, "*");
  assert.ok(star.includes("Content-Signal: search=yes, ai-input=yes, ai-train=no"));
  assert.ok(star.includes("Allow: /"));
});

test("the CMS and the API stay off limits for every crawler that is let in", () => {
  for (const agent of ["*", ...AI_SEARCH_CRAWLERS]) {
    const g = group(on, agent);
    assert.ok(g, `${agent} has a group`);
    assert.ok(g.includes("Disallow: /admin/"), agent);
    assert.ok(g.includes("Disallow: /api/"), agent);
  }
});

test("AI search and assistant crawlers are named and welcome, with the same signals", () => {
  for (const agent of AI_SEARCH_CRAWLERS) {
    const g = group(on, agent);
    assert.ok(g.includes("Allow: /"), agent);
    assert.ok(g.includes("Content-Signal: search=yes, ai-input=yes, ai-train=no"), agent);
  }
  for (const agent of ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot"])
    assert.ok(AI_SEARCH_CRAWLERS.includes(agent), agent);
});

test("crawlers that only collect training data are blocked, so ai-train=no is enforced and not just declared", () => {
  for (const agent of AI_TRAINING_CRAWLERS) {
    const rules = group(on, agent).filter((l) => !/^user-agent:/i.test(l));
    assert.deepEqual(rules, ["Disallow: /"], agent);
  }
  for (const agent of ["GPTBot", "ClaudeBot", "CCBot", "Google-Extended"])
    assert.ok(AI_TRAINING_CRAWLERS.includes(agent), agent);
});

test("no crawler is in both lists (a group per agent, never contradictory)", () => {
  for (const a of AI_TRAINING_CRAWLERS) assert.ok(!AI_SEARCH_CRAWLERS.includes(a), a);
});

test("the sitemap is declared with an absolute URL on the site's own domain", () => {
  assert.ok(on.includes(`Sitemap: ${site}/sitemap-index.xml`));
});

test("the file ends with a single newline", () => {
  assert.ok(on.endsWith("\n") && !on.endsWith("\n\n"));
});
