import { test } from "node:test";
import assert from "node:assert/strict";
import { homeLinkHeader, homeDiscoveryHeaders } from "../src/lib/discovery.ts";
import { homeLinkProblems } from "../src/lib/headers-check.ts";

test("the Link header of each home page passes the live check for its own language", () => {
  for (const lang of ["es", "en", "fr"])
    assert.deepEqual(homeLinkProblems(lang, { link: homeLinkHeader(lang) }), [], lang);
});

test("the feed in the header is the one of the page's own language", () => {
  assert.match(homeLinkHeader("fr"), /<\/fr\/rss\.xml>/);
  assert.doesNotMatch(homeLinkHeader("fr"), /\/es\/rss\.xml/);
});

test("only the three home paths get discovery headers, as `_headers` lines", () => {
  const h = homeDiscoveryHeaders();
  assert.deepEqual(Object.keys(h), ["/es", "/en", "/fr"]);
  for (const lines of Object.values(h)) assert.match(lines[0], /^Link: </);
});
